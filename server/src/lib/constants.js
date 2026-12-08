// Allowed values for the "enum-like" string columns (SQLite has no native enums).

export const ROLES = ['DONOR', 'RECIPIENT', 'ADMIN'];
export const PUBLIC_ROLES = ['DONOR', 'RECIPIENT'];
export const USER_STATUSES = ['ACTIVE', 'SUSPENDED'];

export const URGENCIES = ['NORMAL', 'URGENT', 'CRITICAL'];
export const URGENCY_RANK = { CRITICAL: 3, URGENT: 2, NORMAL: 1 };

export const REQUEST_STATUSES = ['OPEN', 'IN_PROGRESS', 'FULFILLED', 'CANCELLED', 'EXPIRED'];
export const ACTIVE_REQUEST_STATUSES = ['OPEN', 'IN_PROGRESS'];
export const CLOSED_REQUEST_STATUSES = ['FULFILLED', 'CANCELLED', 'EXPIRED'];

export const MATCH_STATUSES = ['PENDING', 'ACCEPTED', 'DECLINED', 'COMPLETED', 'CANCELLED'];

export const VERIFICATION_STATUSES = ['PENDING', 'VERIFIED', 'REJECTED'];

export const COMPLAINT_STATUSES = ['OPEN', 'IN_REVIEW', 'RESOLVED', 'DISMISSED'];
export const COMPLAINT_CATEGORIES = [
  'MISUSE',
  'HARASSMENT',
  'FAKE_REQUEST',
  'FAKE_PROFILE',
  'PRIVACY',
  'OTHER',
];

// Maximum number of donors automatically notified per request, by urgency.
export const AUTO_MATCH_LIMIT = { CRITICAL: 40, URGENT: 25, NORMAL: 15 };

// Eligibility guidance (general rules – a licensed blood bank has the final say).
export const MIN_AGE = 18;
export const MAX_AGE = 65;
export const MIN_WEIGHT_KG = 50;

export const LIVES_PER_DONATION = 3; // widely quoted estimate: one donation can help up to three people

export const MEDICAL_DISCLAIMER =
  'Blood group compatibility shown here follows standard guidelines, but every match must be confirmed by a licensed blood bank or healthcare professional before any transfusion. LifeLink does not provide medical advice.';
