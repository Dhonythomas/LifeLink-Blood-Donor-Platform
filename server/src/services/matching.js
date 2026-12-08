import { prisma } from '../lib/prisma.js';
import { donorsFor } from '../lib/blood.js';
import { distanceBetween, sameCity } from '../lib/geo.js';
import { checkEligibility } from '../lib/eligibility.js';

/** Is the donor close enough to the request (within their travel radius, or in the same city)? */
export function isNearby(request, donor) {
  const km = distanceBetween(request, donor);
  if (km != null) return { nearby: km <= donor.travelRadiusKm, km };
  return { nearby: sameCity(request.city, donor.city), km: null };
}

/**
 * Finds donors that should be notified about a request:
 *  - blood group compatible with the patient
 *  - verified by an admin, account active, marked available
 *  - passes basic eligibility screening (age, weight, time since last donation)
 *  - within their own travel radius of the hospital (or in the same city)
 * Exact blood-group matches are ranked first, then by distance.
 */
export async function findMatchingDonors(request, { limit = 15, excludeDonorIds = [] } = {}) {
  const candidates = await prisma.donorProfile.findMany({
    where: {
      bloodGroup: { in: donorsFor(request.bloodGroup) },
      isAvailable: true,
      verificationStatus: 'VERIFIED',
      user: { status: 'ACTIVE' },
      userId: { not: request.requesterId },
      ...(excludeDonorIds.length ? { id: { notIn: excludeDonorIds } } : {}),
    },
    include: { user: { select: { id: true, name: true } } },
  });

  const matches = [];
  for (const donor of candidates) {
    if (!checkEligibility(donor).eligible) continue;
    const { nearby, km } = isNearby(request, donor);
    if (!nearby) continue;
    matches.push({ donor, distanceKm: km });
  }

  matches.sort((a, b) => {
    const exactA = a.donor.bloodGroup === request.bloodGroup ? 0 : 1;
    const exactB = b.donor.bloodGroup === request.bloodGroup ? 0 : 1;
    if (exactA !== exactB) return exactA - exactB;
    return (a.distanceKm ?? 9999) - (b.distanceKm ?? 9999);
  });
  return matches.slice(0, limit);
}
