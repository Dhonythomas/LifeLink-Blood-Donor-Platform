// Location helpers. Donor coordinates are always coarsened (≈1 km) and are never
// returned by any API – clients only ever see an approximate distance band.

export const CITIES = [
  { name: 'Mumbai', state: 'Maharashtra', lat: 19.076, lng: 72.8777 },
  { name: 'Pune', state: 'Maharashtra', lat: 18.5204, lng: 73.8567 },
  { name: 'Delhi', state: 'Delhi', lat: 28.6139, lng: 77.209 },
  { name: 'Bengaluru', state: 'Karnataka', lat: 12.9716, lng: 77.5946 },
  { name: 'Hyderabad', state: 'Telangana', lat: 17.385, lng: 78.4867 },
  { name: 'Chennai', state: 'Tamil Nadu', lat: 13.0827, lng: 80.2707 },
  { name: 'Kolkata', state: 'West Bengal', lat: 22.5726, lng: 88.3639 },
  { name: 'Ahmedabad', state: 'Gujarat', lat: 23.0225, lng: 72.5714 },
  { name: 'Jaipur', state: 'Rajasthan', lat: 26.9124, lng: 75.7873 },
  { name: 'Lucknow', state: 'Uttar Pradesh', lat: 26.8467, lng: 80.9462 },
];

const norm = (s) => String(s ?? '').trim().toLowerCase();

export const findCity = (name) => CITIES.find((c) => norm(c.name) === norm(name)) ?? null;
export const sameCity = (a, b) => norm(a) !== '' && norm(a) === norm(b);

/** Rounds to 2 decimals (~1.1 km) so a stored point can never identify a home. */
export const coarsen = (n) => (typeof n === 'number' && Number.isFinite(n) ? Math.round(n * 100) / 100 : null);

const toRad = (deg) => (deg * Math.PI) / 180;

export function haversineKm(lat1, lng1, lat2, lng2) {
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

const hasPoint = (p) => typeof p?.latitude === 'number' && typeof p?.longitude === 'number';

/** Distance in km between two {latitude, longitude} objects, or null if either is unknown. */
export function distanceBetween(a, b) {
  if (!hasPoint(a) || !hasPoint(b)) return null;
  return haversineKm(a.latitude, a.longitude, b.latitude, b.longitude);
}

/** Buckets a distance so clients never learn a precise position. */
export function distanceBand(km) {
  if (km == null) return null;
  if (km <= 2) return 2;
  if (km <= 5) return 5;
  if (km <= 10) return 10;
  if (km <= 25) return 25;
  if (km <= 50) return 50;
  return 100;
}

/**
 * Decides which coordinates to store for a profile / request:
 * explicit coordinates win (coarsened), otherwise the centre of a known city.
 */
export function resolveLocation({ city, latitude, longitude }) {
  if (typeof latitude === 'number' && typeof longitude === 'number') {
    return { latitude: coarsen(latitude), longitude: coarsen(longitude) };
  }
  const known = findCity(city);
  if (known) return { latitude: coarsen(known.lat), longitude: coarsen(known.lng) };
  return { latitude: null, longitude: null };
}
