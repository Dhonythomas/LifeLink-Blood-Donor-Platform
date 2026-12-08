import crypto from 'node:crypto';

export const addDays = (date, days) => new Date(new Date(date).getTime() + days * 86_400_000);
export const daysBetween = (a, b) => Math.floor((new Date(b).getTime() - new Date(a).getTime()) / 86_400_000);

/** "Rahul Sharma" -> "Rahul S."  (first name + last initial is all other users ever see). */
export function publicName(fullName) {
  const parts = String(fullName ?? '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'Donor';
  if (parts.length === 1) return parts[0];
  return `${parts[0]} ${parts[parts.length - 1][0].toUpperCase()}.`;
}

export function initials(fullName) {
  return String(fullName ?? '')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((p) => p[0].toUpperCase())
    .slice(0, 3)
    .join('.');
}

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
/** Short tracking code such as "LL-7K2M9Q". */
export function randomCode(prefix = 'LL', length = 6) {
  let out = '';
  for (let i = 0; i < length; i++) out += CODE_ALPHABET[crypto.randomInt(CODE_ALPHABET.length)];
  return `${prefix}-${out}`;
}

export const clampInt = (value, min, max, fallback) => {
  const n = Number.parseInt(value, 10);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(Math.max(n, min), max);
};

export const pageMeta = (total, page, pageSize) => ({
  page,
  pageSize,
  total,
  totalPages: Math.max(1, Math.ceil(total / pageSize)),
});

export const paginateArray = (items, page, pageSize) => ({
  data: items.slice((page - 1) * pageSize, page * pageSize),
  meta: pageMeta(items.length, page, pageSize),
});
