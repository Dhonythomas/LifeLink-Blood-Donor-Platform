import { prisma } from '../lib/prisma.js';
import { BLOOD_GROUPS, donorsFor, isCompatible } from '../lib/blood.js';
import { ACTIVE_REQUEST_STATUSES, CLOSED_REQUEST_STATUSES } from '../lib/constants.js';
import { checkEligibility } from '../lib/eligibility.js';
import { badRequest, conflict, notFound } from '../lib/errors.js';
import { distanceBetween, findCity } from '../lib/geo.js';
import { paginateArray, pageMeta, publicName } from '../lib/utils.js';
import { logActivity, notify } from '../services/notify.js';
import {
  changeRequestStatus,
  completeMatch,
  createBloodRequest,
  expireOverdueRequests,
} from '../services/requests.js';
import { donorPublicDTO, matchCounts, progressStage, requestDTO } from '../services/serializers.js';

const withCounts = (request) => {
  const counts = matchCounts(request.matches);
  const { matches, ...rest } = request;
  return requestDTO(rest, { matchCounts: counts, stage: progressStage(rest, counts) });
};

async function ownRequest(req, include) {
  const request = await prisma.bloodRequest.findFirst({
    where: { id: req.params.id, requesterId: req.user.id },
    include,
  });
  if (!request) throw notFound('Request not found');
  return request;
}

// ---------------------------------------------------------------- dashboard
export async function dashboard(req, res) {
  await expireOverdueRequests();
  const requests = await prisma.bloodRequest.findMany({
    where: { requesterId: req.user.id },
    include: { matches: { select: { status: true } } },
    orderBy: { createdAt: 'desc' },
  });
  const count = (s) => requests.filter((r) => r.status === s).length;
  const responded = requests.reduce((n, r) => n + r.matches.filter((m) => ['ACCEPTED', 'COMPLETED'].includes(m.status)).length, 0);
  const notified = requests.reduce((n, r) => n + r.matches.length, 0);

  res.json({
    stats: {
      total: requests.length,
      open: count('OPEN'),
      inProgress: count('IN_PROGRESS'),
      fulfilled: count('FULFILLED'),
      closed: count('CANCELLED') + count('EXPIRED'),
      donorsNotified: notified,
      donorsResponded: responded,
    },
    active: requests.filter((r) => ACTIVE_REQUEST_STATUSES.includes(r.status)).slice(0, 4).map(withCounts),
    recent: requests.slice(0, 5).map(withCounts),
  });
}

// ------------------------------------------------------------ donor search
export async function searchDonors(req, res) {
  const q = req.valid.query;
  const cityCenter = findCity(q.city);
  const origin =
    q.lat != null && q.lng != null
      ? { latitude: q.lat, longitude: q.lng }
      : cityCenter
        ? { latitude: cityCenter.lat, longitude: cityCenter.lng }
        : null;
  const useRadius = Boolean(q.radiusKm && origin);

  const groups = q.bloodGroup ? (q.includeCompatible ? donorsFor(q.bloodGroup) : [q.bloodGroup]) : BLOOD_GROUPS;

  const profiles = await prisma.donorProfile.findMany({
    where: {
      bloodGroup: { in: groups },
      user: { status: 'ACTIVE' },
      verificationStatus: q.includeUnverified ? { in: ['VERIFIED', 'PENDING'] } : 'VERIFIED',
      ...(q.availableOnly ? { isAvailable: true } : {}),
      ...(q.city && !useRadius ? { city: { contains: q.city } } : {}),
    },
    include: { user: { select: { name: true } }, _count: { select: { donations: true } } },
  });

  let rows = profiles.map((p) => ({
    p,
    km: origin ? distanceBetween(origin, p) : null,
    eligible: checkEligibility(p).eligible,
  }));
  if (q.eligibleOnly) rows = rows.filter((r) => r.eligible);
  if (useRadius) rows = rows.filter((r) => r.km != null && r.km <= q.radiusKm);

  const exact = (r) => (q.bloodGroup && r.p.bloodGroup === q.bloodGroup ? 0 : 1);
  const lastTime = (r) => (r.p.lastDonationDate ? new Date(r.p.lastDonationDate).getTime() : 0);
  rows.sort((a, b) => {
    if (q.sort === 'experience') return b.p._count.donations - a.p._count.donations;
    if (q.sort === 'rested') return lastTime(a) - lastTime(b);
    return exact(a) - exact(b) || (a.km ?? 9999) - (b.km ?? 9999) || b.p._count.donations - a.p._count.donations;
  });

  const dtos = rows.map((r) => ({
    ...donorPublicDTO(r.p, { distanceKm: r.km, totalDonations: r.p._count.donations }),
    exactMatch: q.bloodGroup ? r.p.bloodGroup === q.bloodGroup : null,
  }));
  const result = paginateArray(dtos, q.page, q.pageSize);

  // Which of the caller's own open requests has each donor on this page already been asked about?
  // (lets the UI skip requests that would be rejected as duplicates)
  const contacted = await prisma.requestMatch.findMany({
    where: {
      donorId: { in: result.data.map((d) => d.id) },
      request: { requesterId: req.user.id, status: { in: ACTIVE_REQUEST_STATUSES } },
    },
    select: { donorId: true, requestId: true },
  });
  result.data = result.data.map((d) => ({
    ...d,
    contactedRequestIds: contacted.filter((m) => m.donorId === d.id).map((m) => m.requestId),
  }));

  res.json({
    ...result,
    meta: { ...result.meta, compatibleGroups: q.bloodGroup ? groups : null, hasOrigin: Boolean(origin) },
  });
}

/** A recipient asks one specific donor to help with one of their requests. */
export async function inviteDonor(req, res) {
  const { requestId } = req.valid.body;
  const request = await prisma.bloodRequest.findFirst({ where: { id: requestId, requesterId: req.user.id } });
  if (!request) throw notFound('Request not found');
  if (!ACTIVE_REQUEST_STATUSES.includes(request.status)) throw conflict('This request is no longer open.');

  const donor = await prisma.donorProfile.findUnique({
    where: { id: req.params.donorId },
    include: { user: { select: { id: true, name: true, status: true } } },
  });
  if (!donor || donor.user.status !== 'ACTIVE' || donor.verificationStatus === 'REJECTED') throw notFound('Donor not found');
  if (!isCompatible(donor.bloodGroup, request.bloodGroup)) {
    throw badRequest(`A ${donor.bloodGroup} donor is not compatible with a ${request.bloodGroup} patient.`);
  }
  if (!donor.isAvailable) throw conflict('This donor is currently unavailable.');
  if (await prisma.requestMatch.findUnique({ where: { requestId_donorId: { requestId, donorId: donor.id } } })) {
    throw conflict('This donor has already been contacted about this request.');
  }

  const match = await prisma.requestMatch.create({ data: { requestId, donorId: donor.id, source: 'DIRECT' } });
  await notify(prisma, {
    userId: donor.userId,
    type: 'REQUEST_MATCH',
    title: `You were asked to help – ${request.bloodGroup} needed in ${request.city}`,
    message: `A recipient asked you directly to donate at ${request.hospitalName}. Open the request to respond.`,
    link: '/donor/requests',
  });
  await logActivity(req, { action: 'DONOR_INVITED', entity: 'RequestMatch', entityId: match.id, detail: request.code });
  res.status(201).json({ ok: true, donor: publicName(donor.user.name) });
}

// ----------------------------------------------------------------- requests
export async function createRequest(req, res) {
  const { request, matchedCount } = await createBloodRequest(req.user, req.valid.body);
  await logActivity(req, {
    action: 'REQUEST_CREATED',
    entity: 'BloodRequest',
    entityId: request.id,
    detail: `${request.code} – ${request.bloodGroup} x${request.units} (${request.urgency})`,
  });
  res.status(201).json({ request: requestDTO(request), matchedCount });
}

export async function listRequests(req, res) {
  await expireOverdueRequests();
  const { status, urgency, q, page, pageSize } = req.valid.query;
  const where = {
    requesterId: req.user.id,
    ...(status ? { status } : {}),
    ...(urgency ? { urgency } : {}),
    ...(q ? { OR: [{ patientName: { contains: q } }, { hospitalName: { contains: q } }, { code: { contains: q.toUpperCase() } }] } : {}),
  };
  const [rows, total] = await Promise.all([
    prisma.bloodRequest.findMany({
      where,
      include: { matches: { select: { status: true } } },
      orderBy: { createdAt: 'desc' },
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    prisma.bloodRequest.count({ where }),
  ]);
  res.json({ data: rows.map(withCounts), meta: pageMeta(total, page, pageSize) });
}

export async function getRequest(req, res) {
  await expireOverdueRequests();
  const request = await ownRequest(req, {
    matches: {
      include: { donor: { include: { user: { select: { name: true, phone: true } } } } },
      orderBy: { updatedAt: 'desc' },
    },
  });
  const counts = matchCounts(request.matches);

  // Recipients see donors who responded (or whom they invited directly). The phone number is
  // only included when the donor has explicitly consented to share it.
  const responders = request.matches
    .filter((m) => ['ACCEPTED', 'COMPLETED'].includes(m.status) || m.source === 'DIRECT')
    .map((m) => ({
      matchId: m.id,
      status: m.status,
      source: m.source,
      respondedAt: m.respondedAt,
      completedAt: m.completedAt,
      shareContact: m.shareContact,
      phone: m.shareContact && ['ACCEPTED', 'COMPLETED'].includes(m.status) ? m.donor.user.phone : null,
      donor: {
        id: m.donor.id,
        displayName: publicName(m.donor.user.name),
        bloodGroup: m.donor.bloodGroup,
        city: m.donor.city,
        area: m.donor.area,
        verified: m.donor.verificationStatus === 'VERIFIED',
      },
    }));

  const { matches, ...rest } = request;
  res.json({ request: requestDTO(rest, { matchCounts: counts, stage: progressStage(rest, counts), responders }) });
}

export async function updateRequest(req, res) {
  const request = await ownRequest(req);
  if (CLOSED_REQUEST_STATUSES.includes(request.status)) throw conflict('Closed requests can no longer be edited.');
  const updated = await prisma.bloodRequest.update({ where: { id: request.id }, data: req.valid.body });
  await logActivity(req, { action: 'REQUEST_UPDATED', entity: 'BloodRequest', entityId: request.id, detail: request.code });
  res.json({ request: requestDTO(updated) });
}

export async function cancelRequest(req, res) {
  const request = await ownRequest(req);
  if (CLOSED_REQUEST_STATUSES.includes(request.status)) throw conflict(`This request is already ${request.status.toLowerCase()}.`);
  const updated = await prisma.$transaction((tx) => changeRequestStatus(tx, request, 'CANCELLED'));
  await logActivity(req, { action: 'REQUEST_CANCELLED', entity: 'BloodRequest', entityId: request.id, detail: request.code });
  res.json({ request: requestDTO(updated) });
}

export async function fulfillRequest(req, res) {
  const request = await ownRequest(req);
  if (CLOSED_REQUEST_STATUSES.includes(request.status)) throw conflict(`This request is already ${request.status.toLowerCase()}.`);
  const updated = await prisma.$transaction((tx) => changeRequestStatus(tx, request, 'FULFILLED'));
  await logActivity(req, { action: 'REQUEST_FULFILLED', entity: 'BloodRequest', entityId: request.id, detail: request.code });
  res.json({ request: requestDTO(updated) });
}

export async function markDonated(req, res) {
  const request = await ownRequest(req);
  if (CLOSED_REQUEST_STATUSES.includes(request.status)) throw conflict('This request is already closed.');
  const match = await prisma.requestMatch.findFirst({
    where: { id: req.params.matchId, requestId: request.id },
    include: { donor: { select: { bloodGroup: true, userId: true, lastDonationDate: true } } },
  });
  if (!match) throw notFound('Donor response not found');
  if (match.status !== 'ACCEPTED') throw conflict('Only donors who accepted the request can be marked as donated.');

  const updated = await completeMatch(request, match, req.valid.body.donatedAt);
  await logActivity(req, { action: 'DONATION_CONFIRMED', entity: 'BloodRequest', entityId: request.id, detail: request.code });
  res.json({ request: requestDTO(updated) });
}
