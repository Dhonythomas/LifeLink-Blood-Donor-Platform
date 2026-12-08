import { env } from '../config/env.js';
import { MAX_AGE, MIN_AGE, MIN_WEIGHT_KG } from './constants.js';
import { addDays } from './utils.js';

export function ageFrom(dateOfBirth, now = new Date()) {
  const dob = new Date(dateOfBirth);
  let age = now.getFullYear() - dob.getFullYear();
  const m = now.getMonth() - dob.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < dob.getDate())) age -= 1;
  return age;
}

export function nextEligibleDate(lastDonationDate) {
  return lastDonationDate ? addDays(lastDonationDate, env.donationIntervalDays) : null;
}

/**
 * General donation-eligibility screening. This is guidance only – the blood bank's
 * own medical screening always has the final say.
 */
export function checkEligibility(profile, now = new Date()) {
  const reasons = [];
  const age = ageFrom(profile.dateOfBirth, now);
  if (age < MIN_AGE) reasons.push(`Donors must be at least ${MIN_AGE} years old.`);
  if (age > MAX_AGE) reasons.push(`Donors must be ${MAX_AGE} or younger.`);
  if (profile.weightKg < MIN_WEIGHT_KG) reasons.push(`Donors must weigh at least ${MIN_WEIGHT_KG} kg.`);

  const next = nextEligibleDate(profile.lastDonationDate);
  if (next && next > now) {
    reasons.push(
      `Please wait until ${next.toISOString().slice(0, 10)} (${env.donationIntervalDays} days after your last donation).`,
    );
  }
  return {
    eligible: reasons.length === 0,
    reasons,
    age,
    nextEligibleDate: next && next > now ? next : null,
  };
}
