import { prisma } from '../lib/prisma.js';
import { BLOOD_GROUPS, CAN_DONATE_TO, RECEIVES_FROM } from '../lib/blood.js';
import { CITIES } from '../lib/geo.js';
import {
  MAX_AGE,
  MEDICAL_DISCLAIMER,
  MIN_AGE,
  MIN_WEIGHT_KG,
  URGENCIES,
} from '../lib/constants.js';
import { env } from '../config/env.js';

/** Reference data used by the UI (single source of truth for blood rules and cities). */
export function meta(req, res) {
  res.json({
    bloodGroups: BLOOD_GROUPS,
    receivesFrom: RECEIVES_FROM,
    canDonateTo: CAN_DONATE_TO,
    cities: CITIES,
    urgencies: URGENCIES,
    disclaimer: MEDICAL_DISCLAIMER,
    eligibility: { minAge: MIN_AGE, maxAge: MAX_AGE, minWeightKg: MIN_WEIGHT_KG, intervalDays: env.donationIntervalDays },
  });
}

/** Anonymous, aggregate numbers for the landing page. */
export async function publicStats(req, res) {
  const [donors, fulfilled, donations, openRequests, cities] = await Promise.all([
    prisma.donorProfile.count({ where: { verificationStatus: 'VERIFIED', user: { status: 'ACTIVE' } } }),
    prisma.bloodRequest.count({ where: { status: 'FULFILLED' } }),
    prisma.donation.count(),
    prisma.bloodRequest.count({ where: { status: { in: ['OPEN', 'IN_PROGRESS'] } } }),
    prisma.donorProfile.groupBy({ by: ['city'], where: { verificationStatus: 'VERIFIED' } }),
  ]);
  res.json({ verifiedDonors: donors, requestsFulfilled: fulfilled, donationsRecorded: donations, openRequests, citiesCovered: cities.length });
}
