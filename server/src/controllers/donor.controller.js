import { prisma } from '../lib/prisma.js';
import { recipientsFor, isCompatible } from '../lib/blood.js';
import { ACTIVE_REQUEST_STATUSES, LIVES_PER_DONATION, URGENCY_RANK } from '../lib/constants.js';
import { checkEligibility } from '../lib/eligibility.js';
import { badRequest, conflict, forbidden, notFound } from '../lib/errors.js';
import { distanceBetween, resolveLocation, sameCity } from '../lib/geo.js';
import { paginateArray, pageMeta, publicName } from '../lib/utils.js';
import { isNearby } from '../services/matching.js';
import { logActivity, notify } from '../services/notify.js';
import { syncRequestStatus } from '../services/requests.js';
import { donationDTO, donorOwnDTO, requestForDonorDTO } from '../services/serializers.js';

const byUrgencyThenNewest = (a, b) =>
  (URGENCY_RANK[b.request.urgency] ?? 0) - (URGENCY_RANK[a.request.urgency] ?? 0) ||
  new Date(b.receivedAt) - new Date(a.receivedAt);

// ---------------------------------------------------------------- dashboard
export async function dashboard(req, res) {
  const donor = req.donor;
  const [donations, pendingMatches, activeCount] = await Promise.all([
    prisma.donation.findMany({ where: { donorId: donor.id }, orderBy: { donatedAt: 'desc' } }),
    prisma.requestMatch.findMany({
      where: { donorId: donor.id, status: 'PENDING', request: { status: { in: ACTIVE_REQUEST_STATUSES } } },
      include: { request: true },
    }),
    prisma.requestMatch.count({ where: { donorId: donor.id, status: 'ACCEPTED' } }),
  ]);

  // donations per month for the last 12 months (oldest first)
  const now = new Date();
  const months = Array.from({ length: 12 }, (_, i) => {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - (11 - i), 1));
    return { key: d.toISOString().slice(0, 7), label: d.toLocaleString('en', { month: 'short', timeZone: 'UTC' }), donations: 0 };
  });
  for (const d of donations) {
    const slot = months.find((m) => m.key === new Date(d.donatedAt).toISOString().slice(0, 7));
    if (slot) slot.donations += d.units;
  }

  const totalUnits = donations.reduce((sum, d) => sum + d.units, 0);
  const recent = pendingMatches
    .map((m) => requestForDonorDTO(m.request, m, { distanceKm: distanceBetween(m.request, donor) }))
    .sort(byUrgencyThenNewest)
    .slice(0, 3);

  res.json({
    profile: donorOwnDTO(donor),
    stats: {
      totalDonations: totalUnits,
      livesImpacted: totalUnits * LIVES_PER_DONATION,
      pendingRequests: pendingMatches.length,
      activeCommitments: activeCount,
      lastDonationDate: donor.lastDonationDate,
    },
    monthly: months.map(({ label, donations: n }) => ({ label, donations: n })),
    recentRequests: recent,
  });
}

// ------------------------------------------------------------------ profile
export async function getProfile(req, res) {
  res.json({ profile: donorOwnDTO(req.donor) });
}

export async function updateProfile(req, res) {
  const input = req.valid.body;
  const existing = req.donor;

  const providedCoords = typeof input.latitude === 'number' && typeof input.longitude === 'number';
  const cityChanged = !sameCity(input.city, existing.city);
  const location = providedCoords || cityChanged
    ? resolveLocation(input)
    : { latitude: existing.latitude, longitude: existing.longitude };

  // Verification covers the blood group, so changing it (or fixing a rejected profile) needs a fresh review.
  const bloodGroupChanged = input.bloodGroup !== existing.bloodGroup;
  const needsReview = bloodGroupChanged || existing.verificationStatus === 'REJECTED';

  const profile = await prisma.donorProfile.update({
    where: { id: existing.id },
    data: {
      bloodGroup: input.bloodGroup,
      dateOfBirth: input.dateOfBirth,
      weightKg: input.weightKg,
      city: input.city,
      state: input.state ?? null,
      area: input.area ?? null,
      ...location,
      travelRadiusKm: input.travelRadiusKm,
      isAvailable: input.isAvailable,
      lastDonationDate: input.lastDonationDate ?? existing.lastDonationDate,
      bio: input.bio ?? null,
      ...(needsReview && existing.verificationStatus !== 'PENDING'
        ? { verificationStatus: 'PENDING', verificationNote: null, verifiedAt: null, verifiedById: null }
        : {}),
    },
  });
  await logActivity(req, { action: 'DONOR_PROFILE_UPDATED', entity: 'DonorProfile', entityId: profile.id });
  res.json({ profile: donorOwnDTO(profile), reverification: needsReview && existing.verificationStatus !== 'PENDING' });
}

export async function setAvailability(req, res) {
  const profile = await prisma.donorProfile.update({
    where: { id: req.donor.id },
    data: { isAvailable: req.valid.body.isAvailable },
  });
  await logActivity(req, {
    action: 'AVAILABILITY_CHANGED',
    entity: 'DonorProfile',
    entityId: profile.id,
    detail: profile.isAvailable ? 'Available' : 'Unavailable',
  });
  res.json({ profile: donorOwnDTO(profile) });
}

// ----------------------------------------------------------------- requests
export async function listRequests(req, res) {
  const { scope, page, pageSize } = req.valid.query;
  const donor = req.donor;

  if (scope === 'feed') {
    const candidates = await prisma.bloodRequest.findMany({
      where: {
        status: { in: ACTIVE_REQUEST_STATUSES },
        bloodGroup: { in: recipientsFor(donor.bloodGroup) },
        requesterId: { not: req.user.id },
        matches: { none: { donorId: donor.id } },
      },
      orderBy: { createdAt: 'desc' },
      take: 200,
    });
    const items = candidates
      .map((r) => ({ r, ...isNearby(r, donor) }))
      .filter((x) => x.nearby)
      .map((x) => requestForDonorDTO(x.r, null, { distanceKm: x.km }))
      .sort(byUrgencyThenNewest);
    return res.json(paginateArray(items, page, pageSize));
  }

  const statuses = { pending: ['PENDING'], active: ['ACCEPTED'], history: ['COMPLETED', 'DECLINED', 'CANCELLED'] }[scope];
  const matches = await prisma.requestMatch.findMany({
    where: {
      donorId: donor.id,
      status: { in: statuses },
      ...(scope === 'pending' ? { request: { status: { in: ACTIVE_REQUEST_STATUSES } } } : {}),
    },
    include: { request: true },
    orderBy: { updatedAt: 'desc' },
  });
  const items = matches.map((m) => requestForDonorDTO(m.request, m, { distanceKm: distanceBetween(m.request, donor) }));
  if (scope === 'pending') items.sort(byUrgencyThenNewest);
  res.json(paginateArray(items, page, pageSize));
}

export async function respond(req, res) {
  const { action, shareContact } = req.valid.body;
  const donor = req.donor;

  const request = await prisma.bloodRequest.findUnique({ where: { id: req.params.requestId } });
  if (!request) throw notFound('Request not found');
  if (!ACTIVE_REQUEST_STATUSES.includes(request.status)) throw conflict('This request is no longer open.');
  if (!isCompatible(donor.bloodGroup, request.bloodGroup)) {
    throw forbidden(`A ${donor.bloodGroup} donor is not compatible with a ${request.bloodGroup} patient.`);
  }

  const existing = await prisma.requestMatch.findUnique({
    where: { requestId_donorId: { requestId: request.id, donorId: donor.id } },
  });
  if (existing?.status === 'COMPLETED') throw conflict('You have already completed a donation for this request.');
  if (existing?.status === 'CANCELLED') throw conflict('This request response was closed.');

  if (action === 'accept') {
    if (donor.verificationStatus !== 'VERIFIED') {
      throw forbidden('Your profile must be verified by an administrator before you can accept requests.');
    }
    if (!donor.isAvailable) throw conflict('You are marked as unavailable. Turn availability on to accept requests.');
    const eligibility = checkEligibility(donor);
    if (!eligibility.eligible) throw conflict(eligibility.reasons[0]);
    if (existing?.status === 'ACCEPTED') throw conflict('You have already accepted this request.');
  } else if (existing?.status === 'DECLINED') {
    throw conflict('You have already declined this request.');
  }

  const status = action === 'accept' ? 'ACCEPTED' : 'DECLINED';
  const match = await prisma.$transaction(async (tx) => {
    const saved = await tx.requestMatch.upsert({
      where: { requestId_donorId: { requestId: request.id, donorId: donor.id } },
      create: {
        requestId: request.id,
        donorId: donor.id,
        status,
        source: 'SELF',
        shareContact: action === 'accept' ? shareContact : false,
        respondedAt: new Date(),
      },
      update: {
        status,
        shareContact: action === 'accept' ? shareContact : false,
        respondedAt: new Date(),
      },
    });
    await syncRequestStatus(tx, request.id);

    if (action === 'accept') {
      await notify(tx, {
        userId: request.requesterId,
        type: 'DONOR_RESPONSE',
        title: `A donor accepted request ${request.code}`,
        message: `${publicName(req.user.name)} (${donor.bloodGroup}) can donate. ${
          shareContact ? 'They chose to share their phone number with you.' : 'They will contact the number you provided.'
        }`,
        link: `/recipient/requests/${request.id}`,
      });
    } else if (existing?.status === 'ACCEPTED') {
      await notify(tx, {
        userId: request.requesterId,
        type: 'DONOR_RESPONSE',
        title: `A donor withdrew from request ${request.code}`,
        message: 'A donor who had accepted is no longer available. We are still looking for other donors.',
        link: `/recipient/requests/${request.id}`,
      });
    }
    return saved;
  });

  await logActivity(req, {
    action: action === 'accept' ? 'REQUEST_ACCEPTED' : 'REQUEST_DECLINED',
    entity: 'BloodRequest',
    entityId: request.id,
    detail: request.code,
  });

  const fresh = await prisma.bloodRequest.findUnique({ where: { id: request.id } });
  res.json({ item: requestForDonorDTO(fresh, match, { distanceKm: distanceBetween(fresh, donor) }) });
}

export async function updateConsent(req, res) {
  const match = await prisma.requestMatch.findFirst({
    where: { id: req.params.matchId, donorId: req.donor.id, status: { in: ['ACCEPTED', 'COMPLETED'] } },
  });
  if (!match) throw notFound('Accepted request not found');
  const updated = await prisma.requestMatch.update({
    where: { id: match.id },
    data: { shareContact: req.valid.body.shareContact },
  });
  await logActivity(req, {
    action: 'CONTACT_CONSENT_CHANGED',
    entity: 'RequestMatch',
    entityId: match.id,
    detail: updated.shareContact ? 'Sharing phone number' : 'Stopped sharing phone number',
  });
  res.json({ shareContact: updated.shareContact });
}

// ---------------------------------------------------------------- donations
export async function listDonations(req, res) {
  const { page, pageSize } = req.valid.query;
  const where = { donorId: req.donor.id };
  const [rows, total, all] = await Promise.all([
    prisma.donation.findMany({
      where,
      include: { request: { select: { code: true } } },
      orderBy: { donatedAt: 'desc' },
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    prisma.donation.count({ where }),
    prisma.donation.aggregate({ where, _sum: { units: true } }),
  ]);
  const units = all._sum.units ?? 0;
  res.json({
    data: rows.map(donationDTO),
    meta: { ...pageMeta(total, page, pageSize), totalUnits: units, livesImpacted: units * LIVES_PER_DONATION },
  });
}

export async function logDonation(req, res) {
  const { donatedAt, location, notes } = req.valid.body;
  const donation = await prisma.donation.create({
    data: {
      donorId: req.donor.id,
      donatedAt,
      bloodGroup: req.donor.bloodGroup,
      location: location ?? null,
      notes: notes ?? null,
      source: 'MANUAL',
      confirmed: false,
    },
  });
  if (!req.donor.lastDonationDate || req.donor.lastDonationDate < donatedAt) {
    await prisma.donorProfile.update({ where: { id: req.donor.id }, data: { lastDonationDate: donatedAt } });
  }
  await logActivity(req, { action: 'DONATION_LOGGED', entity: 'Donation', entityId: donation.id });
  res.status(201).json({ donation: donationDTO(donation) });
}

export async function deleteDonation(req, res) {
  const donation = await prisma.donation.findFirst({ where: { id: req.params.id, donorId: req.donor.id } });
  if (!donation) throw notFound('Donation not found');
  if (donation.source !== 'MANUAL') throw badRequest('Donations confirmed through a request cannot be deleted.');
  await prisma.donation.delete({ where: { id: donation.id } });

  const latest = await prisma.donation.findFirst({ where: { donorId: req.donor.id }, orderBy: { donatedAt: 'desc' } });
  await prisma.donorProfile.update({ where: { id: req.donor.id }, data: { lastDonationDate: latest?.donatedAt ?? null } });
  res.json({ ok: true });
}
