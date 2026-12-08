import { z } from 'zod';
import { BLOOD_GROUPS } from '../lib/blood.js';
import { MAX_AGE, MIN_AGE } from '../lib/constants.js';
import { ageFrom } from '../lib/eligibility.js';

// Treat empty strings sent by HTML forms as "not provided".
export const emptyToUndefined = (schema) =>
  z.preprocess((v) => (typeof v === 'string' && v.trim() === '' ? undefined : v), schema);

export const optionalText = (max, label = 'This field') =>
  emptyToUndefined(z.string().trim().max(max, `${label} must be at most ${max} characters`).optional());

export const requiredText = (min, max, label) =>
  z
    .string({ error: `${label} is required` })
    .trim()
    .min(min, `${label} must be at least ${min} characters`)
    .max(max, `${label} must be at most ${max} characters`);

export const bloodGroup = z.enum(BLOOD_GROUPS, { error: 'Select a valid blood group' });

export const email = z
  .string({ error: 'Email is required' })
  .trim()
  .toLowerCase()
  .max(120)
  .regex(/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Enter a valid email address');

export const password = z
  .string({ error: 'Password is required' })
  .min(8, 'Password must be at least 8 characters')
  .max(72, 'Password must be at most 72 characters')
  .regex(/[A-Za-z]/, 'Password must contain a letter')
  .regex(/[0-9]/, 'Password must contain a number');

export const phone = z
  .string({ error: 'Phone number is required' })
  .trim()
  .regex(/^\+?[0-9][0-9\s\-()]{7,17}$/, 'Enter a valid phone number');

export const optionalPhone = emptyToUndefined(phone.optional());

export const optionalDate = emptyToUndefined(z.coerce.date({ error: 'Enter a valid date' }).optional());

export const latitude = z.number().min(-90).max(90);
export const longitude = z.number().min(-180).max(180);
export const optionalCoord = (schema) => z.preprocess((v) => (v === '' ? null : v), schema.nullish());

export const dateOfBirth = z.coerce
  .date({ error: 'Enter a valid date of birth' })
  .refine((d) => ageFrom(d) >= MIN_AGE, `Donors must be at least ${MIN_AGE} years old`)
  .refine((d) => ageFrom(d) <= MAX_AGE, `Donors must be ${MAX_AGE} years old or younger`);

export const pagination = {
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(10),
};

export const idParam = z.object({ id: z.string().min(1).max(40) });

/** Enum from a query string where '' means "no filter". */
export const queryEnum = (values) => emptyToUndefined(z.enum(values).optional());
export const queryBool = (fallback) =>
  z.preprocess((v) => (v === undefined || v === '' ? fallback : v === true || v === 'true' || v === '1'), z.boolean());
export const queryText = emptyToUndefined(z.string().trim().max(80).optional());
