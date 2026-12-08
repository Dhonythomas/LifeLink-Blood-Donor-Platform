// Response shapes. Everything that leaves the API goes through one of these so that
// sensitive columns (passwordHash, exact coordinates, other people's phone numbers…)
// can never leak by accident.

import { checkEligibility } from '../lib/eligibility.js';
import { distanceBand } from '../lib/geo.js';
import { initials, publicName } from '../lib/utils.js';

export function donorOwnDTO(profile) {
  if (!profile) return null;
  const eligibility = checkEligibility(profile);
  return {
    id: profile.id,
    bloodGroup: profile.bloodGroup,
    dateOfBirth: profile.dateOfBirth,
    weightKg: profile.weightKg,
    city: profile.city,
    state: profile.state,
    area: profile.area,
    latitude: profile.latitude, // already coarsened (~1 km); only ever returned to the owner
    longitude: profile.longitude,
    travelRadiusKm: profile.travelRadiusKm,
    isAvailable: profile.isAvailable,
    lastDonationDate: profile.lastDonationDate,
    verificationStatus: profile.verificationStatus,
    verificationNote: profile.verificationNote,
    verifiedAt: profile.verifiedAt,
    bio: profile.bio,
    eligibility: {
      eligible: eligibility.eligible,
      reasons: eligibility.reasons,
      nextEligibleDate: eligibility.nextEligibleDate,
    },
    createdAt: profile.createdAt,
  };
}

export function userDTO(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    phone: user.phone,
    role: user.role,
    status: user.status,
    createdAt: user.createdAt,
    lastLoginAt: user.lastLoginAt,
    donorProfile: donorOwnDTO(user.donorProfile),
  };
}

/** What a recipient is allowed to see about a donor while searching. No contact info, no coordinates. */
export function donorPublicDTO(profile, { distanceKm = null, totalDonations = 0 } = {}) {
  const eligibility = checkEligibility(profile);
  return {
    id: profile.id,
    displayName: publicName(profile.user?.name),
    bloodGroup: profile.bloodGroup,
    city: profile.city,
    area: profile.area,
    distanceBand: distanceBand(distanceKm),
    isAvailable: profile.isAvailable,
    verified: profile.verificationStatus === 'VERIFIED',
    eligibleNow: eligibility.eligible,
    nextEligibleDate: eligibility.nextEligibleDate,
    lastDonationDate: profile.lastDonationDate,
    totalDonations,
    memberSince: profile.createdAt,
    bio: profile.bio,
  };
}

export function requestDTO(request, extra = {}) {
  return {
    id: request.id,
    code: request.code,
    patientName: request.patientName,
    bloodGroup: request.bloodGroup,
    units: request.units,
    urgency: request.urgency,
    hospitalName: request.hospitalName,
    hospitalAddress: request.hospitalAddress,
    city: request.city,
    contactName: request.contactName,
    contactPhone: request.contactPhone,
    neededBy: request.neededBy,
    notes: request.notes,
    status: request.status,
    flagged: request.flagged,
    adminNote: request.adminNote,
    fulfilledAt: request.fulfilledAt,
    createdAt: request.createdAt,
    updatedAt: request.updatedAt,
    ...extra,
  };
}

export function matchCounts(matches = []) {
  const count = (s) => matches.filter((m) => m.status === s).length;
  return {
    total: matches.length,
    pending: count('PENDING'),
    accepted: count('ACCEPTED'),
    declined: count('DECLINED'),
    completed: count('COMPLETED'),
  };
}

/** 0 = submitted, 1 = donors notified, 2 = a donor accepted, 3 = fulfilled */
export function progressStage(request, counts) {
  if (request.status === 'FULFILLED') return 3;
  if (counts.accepted + counts.completed > 0) return 2;
  if (counts.total > 0) return 1;
  return 0;
}

/** What a donor sees about a request. Contact details are only revealed after they accept. */
export function requestForDonorDTO(request, match, { distanceKm = null } = {}) {
  const revealed = match && ['ACCEPTED', 'COMPLETED'].includes(match.status);
  return {
    matchId: match?.id ?? null,
    status: match?.status ?? null,
    source: match?.source ?? null,
    shareContact: match?.shareContact ?? false,
    respondedAt: match?.respondedAt ?? null,
    receivedAt: match?.createdAt ?? request.createdAt,
    distanceBand: distanceBand(distanceKm),
    request: {
      id: request.id,
      code: request.code,
      bloodGroup: request.bloodGroup,
      units: request.units,
      urgency: request.urgency,
      status: request.status,
      hospitalName: request.hospitalName,
      city: request.city,
      neededBy: request.neededBy,
      notes: request.notes,
      createdAt: request.createdAt,
      patientInitials: initials(request.patientName),
    },
    contact: revealed
      ? {
          patientName: request.patientName,
          contactName: request.contactName,
          contactPhone: request.contactPhone,
          hospitalAddress: request.hospitalAddress,
        }
      : null,
  };
}

export const notificationDTO = (n) => ({
  id: n.id,
  type: n.type,
  title: n.title,
  message: n.message,
  link: n.link,
  read: Boolean(n.readAt),
  createdAt: n.createdAt,
});

export const donationDTO = (d) => ({
  id: d.id,
  donatedAt: d.donatedAt,
  units: d.units,
  bloodGroup: d.bloodGroup,
  location: d.location,
  notes: d.notes,
  source: d.source,
  confirmed: d.confirmed,
  requestCode: d.request?.code ?? null,
});
