import { z } from 'zod';
import {
  COMPLAINT_CATEGORIES,
  COMPLAINT_STATUSES,
  PUBLIC_ROLES,
  REQUEST_STATUSES,
  URGENCIES,
  USER_STATUSES,
  VERIFICATION_STATUSES,
} from '../lib/constants.js';
import { BLOOD_GROUPS } from '../lib/blood.js';
import {
  bloodGroup,
  dateOfBirth,
  email,
  emptyToUndefined,
  latitude,
  longitude,
  optionalCoord,
  optionalDate,
  optionalText,
  pagination,
  password,
  phone,
  queryBool,
  queryEnum,
  queryText,
  requiredText,
} from './common.js';

// ---------- Auth ----------
const donorFields = {
  bloodGroup,
  dateOfBirth,
  weightKg: z.coerce.number({ error: 'Enter your weight in kg' }).int('Enter a whole number').min(30, 'Enter a valid weight').max(250, 'Enter a valid weight'),
  city: requiredText(2, 60, 'City'),
  state: optionalText(60),
  area: optionalText(60, 'Area'),
  latitude: optionalCoord(latitude),
  longitude: optionalCoord(longitude),
  travelRadiusKm: z.coerce.number().int().min(2).max(200).default(25),
  lastDonationDate: optionalDate,
  bio: optionalText(280, 'Bio'),
};

export const registerSchema = z
  .object({
    name: requiredText(2, 80, 'Full name'),
    email,
    password,
    phone,
    role: z.enum(PUBLIC_ROLES, { error: 'Choose whether you are a donor or a recipient' }),
    acceptTerms: z.literal(true, { error: 'You must accept the terms and privacy policy' }),
    donor: z.object(donorFields).optional(),
  })
  .superRefine((data, ctx) => {
    if (data.role === 'DONOR' && !data.donor) {
      ctx.addIssue({ code: 'custom', path: ['donor'], message: 'Donor details are required' });
    }
  });

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().min(1, 'Email is required'),
  password: z.string().min(1, 'Password is required'),
});

export const accountSchema = z.object({ name: requiredText(2, 80, 'Full name'), phone });

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Enter your current password'),
  newPassword: password,
});

// ---------- Donor ----------
export const donorProfileSchema = z.object({
  ...donorFields,
  isAvailable: z.boolean().default(true),
});

export const availabilitySchema = z.object({ isAvailable: z.boolean() });

export const respondSchema = z.object({
  action: z.enum(['accept', 'decline']),
  shareContact: z.boolean().optional().default(false),
});

export const consentSchema = z.object({ shareContact: z.boolean() });

export const logDonationSchema = z.object({
  donatedAt: z.coerce
    .date({ error: 'Enter the donation date' })
    .refine((d) => d.getTime() <= Date.now() + 86_400_000, 'The donation date cannot be in the future'),
  location: optionalText(120, 'Location'),
  notes: optionalText(300, 'Notes'),
});

export const donorRequestsQuery = z.object({
  scope: z.enum(['pending', 'active', 'history', 'feed']).default('pending'),
  ...pagination,
});

// ---------- Recipient ----------
export const bloodRequestSchema = z.object({
  patientName: requiredText(2, 80, 'Patient name'),
  bloodGroup,
  units: z.coerce.number({ error: 'Enter the number of units' }).int().min(1, 'At least 1 unit').max(10, 'At most 10 units'),
  urgency: z.enum(URGENCIES, { error: 'Select an urgency level' }),
  hospitalName: requiredText(2, 120, 'Hospital name'),
  hospitalAddress: optionalText(200, 'Hospital address'),
  city: requiredText(2, 60, 'City'),
  latitude: optionalCoord(latitude),
  longitude: optionalCoord(longitude),
  contactName: requiredText(2, 80, 'Contact name'),
  contactPhone: phone,
  neededBy: optionalDate.refine((d) => !d || d.getTime() > Date.now() - 3_600_000, 'The required-by time cannot be in the past'),
  notes: optionalText(500, 'Notes'),
});

export const bloodRequestUpdateSchema = bloodRequestSchema
  .pick({ units: true, urgency: true, neededBy: true, notes: true, contactName: true, contactPhone: true, hospitalAddress: true })
  .partial();

export const recipientRequestsQuery = z.object({
  status: queryEnum(REQUEST_STATUSES),
  urgency: queryEnum(URGENCIES),
  q: queryText,
  ...pagination,
});

export const donorSearchQuery = z.object({
  bloodGroup: queryEnum(BLOOD_GROUPS),
  includeCompatible: queryBool(true),
  city: queryText,
  radiusKm: emptyToUndefined(z.coerce.number().int().min(1).max(500).optional()),
  lat: emptyToUndefined(z.coerce.number().min(-90).max(90).optional()),
  lng: emptyToUndefined(z.coerce.number().min(-180).max(180).optional()),
  availableOnly: queryBool(true),
  includeUnverified: queryBool(false),
  eligibleOnly: queryBool(false),
  sort: z.enum(['distance', 'experience', 'rested']).default('distance'),
  ...pagination,
});

export const inviteSchema = z.object({ requestId: z.string().min(1) });
export const completeMatchSchema = z.object({ donatedAt: optionalDate });

// ---------- Complaints ----------
export const complaintSchema = z.object({
  category: z.enum(COMPLAINT_CATEGORIES, { error: 'Select a category' }),
  subject: requiredText(4, 120, 'Subject'),
  description: requiredText(10, 1500, 'Description'),
  requestId: emptyToUndefined(z.string().max(40).optional()),
  donorId: emptyToUndefined(z.string().max(40).optional()),
});

// ---------- Admin ----------
export const adminUsersQuery = z.object({
  q: queryText,
  role: queryEnum(['DONOR', 'RECIPIENT', 'ADMIN']),
  status: queryEnum(USER_STATUSES),
  ...pagination,
});
export const userStatusSchema = z.object({ status: z.enum(USER_STATUSES) });

export const adminDonorsQuery = z.object({
  verification: z.enum([...VERIFICATION_STATUSES, 'ALL']).default('PENDING'),
  bloodGroup: queryEnum(BLOOD_GROUPS),
  q: queryText,
  ...pagination,
});
export const verifyDonorSchema = z.object({
  decision: z.enum(VERIFICATION_STATUSES),
  note: optionalText(300, 'Note'),
});

export const adminRequestsQuery = z.object({
  status: queryEnum(REQUEST_STATUSES),
  urgency: queryEnum(URGENCIES),
  bloodGroup: queryEnum(BLOOD_GROUPS),
  flagged: queryBool(false),
  q: queryText,
  ...pagination,
});
export const adminRequestUpdateSchema = z.object({
  status: z.enum(REQUEST_STATUSES).optional(),
  flagged: z.boolean().optional(),
  adminNote: optionalText(300, 'Note'),
});

export const adminComplaintsQuery = z.object({
  status: queryEnum(COMPLAINT_STATUSES),
  category: queryEnum(COMPLAINT_CATEGORIES),
  q: queryText,
  ...pagination,
});
export const adminComplaintUpdateSchema = z.object({
  status: z.enum(COMPLAINT_STATUSES),
  adminResponse: optionalText(1000, 'Response'),
});

export const activityQuery = z.object({ action: queryText, q: queryText, ...pagination });
export const analyticsQuery = z.object({ days: z.coerce.number().int().min(7).max(365).default(90) });

export const notificationsQuery = z.object({ unreadOnly: queryBool(false), ...pagination });
