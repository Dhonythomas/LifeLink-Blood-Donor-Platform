// End-to-end API test against a running server (uses the seeded demo data).
//   1) npm run dev            (or npm start)  – in one terminal
//   2) npm run test:api       – in another        (BASE_URL=http://localhost:4000 by default)
//
// It walks through the real user journeys: registration → admin verification → request →
// donor matching → consent → donation → complaint → admin management, and also checks
// role isolation and privacy guarantees.

import assert from 'node:assert/strict';
import { BLOOD_GROUPS, donorsFor, isCompatible, recipientsFor } from '../src/lib/blood.js';

const BASE = process.env.BASE_URL || 'http://localhost:4000';
let passed = 0;
let failed = 0;

class Client {
  constructor(label) {
    this.label = label;
    this.cookie = '';
  }
  async call(method, path, body, headers = {}) {
    const res = await fetch(`${BASE}/api${path}`, {
      method,
      headers: { 'Content-Type': 'application/json', ...(this.cookie ? { Cookie: this.cookie } : {}), ...headers },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const set = res.headers.getSetCookie?.() ?? [];
    const token = set.map((c) => c.split(';')[0]).find((c) => c.startsWith('ll_token='));
    if (token) this.cookie = token.endsWith('=') ? '' : token;
    const text = await res.text();
    let json = null;
    try { json = JSON.parse(text); } catch { /* not json */ }
    return { status: res.status, body: json, text, headers: res.headers };
  }
  get = (p) => this.call('GET', p);
  post = (p, b = {}, h) => this.call('POST', p, b, h);
  put = (p, b) => this.call('PUT', p, b);
  patch = (p, b) => this.call('PATCH', p, b);
  del = (p) => this.call('DELETE', p);
  async login(email, password) {
    const r = await this.post('/auth/login', { email, password });
    assert.equal(r.status, 200, `${this.label} login failed: ${r.text}`);
    return r.body.user;
  }
}

async function test(name, fn) {
  try {
    await fn();
    passed++;
    console.log(`  ✔ ${name}`);
  } catch (err) {
    failed++;
    console.log(`  ✖ ${name}\n      ${String(err.message).split('\n').join('\n      ')}`);
  }
}

const admin = new Client('admin');
const donor = new Client('seed donor');
const recipient = new Client('seed recipient');
const guest = new Client('guest');
const newDonor = new Client('new donor');
const newRecipient = new Client('new recipient');

const uid = Date.now().toString(36);
const newDonorEmail = `smoke.donor.${uid}@lifelink.test`;
const newRecipientEmail = `smoke.recipient.${uid}@lifelink.test`;
const state = {};

console.log(`\nLifeLink API smoke test → ${BASE}\n`);

console.log('Blood compatibility rules');
await test('matrix is medically consistent (O- universal donor, AB+ universal recipient)', () => {
  for (const g of BLOOD_GROUPS) assert.ok(isCompatible('O-', g), `O- must donate to ${g}`);
  assert.equal(donorsFor('AB+').length, 8);
  assert.deepEqual(donorsFor('O-'), ['O-']);
  assert.deepEqual([...donorsFor('A+')].sort(), ['A+', 'A-', 'O+', 'O-']);
  assert.deepEqual([...recipientsFor('A-')].sort(), ['A+', 'A-', 'AB+', 'AB-']);
  assert.ok(!isCompatible('A+', 'O+'));
  assert.ok(!isCompatible('B+', 'A+'));
});

console.log('\nPublic endpoints & security basics');
await test('health + meta + public stats work without login', async () => {
  assert.equal((await guest.get('/health')).status, 200);
  const meta = await guest.get('/meta');
  assert.equal(meta.body.bloodGroups.length, 8);
  const stats = await guest.get('/public/stats');
  assert.ok(stats.body.verifiedDonors > 0);
});
await test('protected routes return 401 without a session', async () => {
  for (const p of ['/auth/me', '/donor/dashboard', '/recipient/dashboard', '/admin/stats', '/notifications']) {
    assert.equal((await guest.get(p)).status, 401, p);
  }
});
await test('unknown API route returns JSON 404', async () => {
  const r = await guest.get('/nope');
  assert.equal(r.status, 404);
  assert.ok(r.body.error.message);
});
await test('cross-site Origin on a state-changing request is rejected', async () => {
  const r = await guest.post('/auth/login', { email: 'a@b.co', password: 'x' }, { Origin: 'https://evil.example' });
  assert.equal(r.status, 403);
});
await test('login with wrong password fails with a generic message', async () => {
  const r = await guest.post('/auth/login', { email: 'donor@lifelink.test', password: 'WrongPass1' });
  assert.equal(r.status, 401);
  const unknown = await guest.post('/auth/login', { email: 'nobody@lifelink.test', password: 'WrongPass1' });
  assert.equal(unknown.body.error.message, r.body.error.message);
});
await test('auth cookie is httpOnly', async () => {
  const res = await fetch(`${BASE}/api/auth/login`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'admin@lifelink.test', password: 'Admin@12345' }),
  });
  const cookie = res.headers.getSetCookie().find((c) => c.startsWith('ll_token='));
  assert.match(cookie, /HttpOnly/i);
  assert.match(cookie, /SameSite=Lax/i);
});

console.log('\nRegistration validation');
await test('weak password / bad email / missing donor details are rejected with field errors', async () => {
  const r = await guest.post('/auth/register', { name: 'A', email: 'nope', password: 'short', phone: '1', role: 'DONOR', acceptTerms: false });
  assert.equal(r.status, 422);
  for (const f of ['name', 'email', 'password', 'phone', 'acceptTerms']) assert.ok(r.body.error.fieldErrors[f], `missing error for ${f}`);
});
await test('cannot self-register as ADMIN', async () => {
  const r = await guest.post('/auth/register', { name: 'Evil Admin', email: `evil.${uid}@lifelink.test`, password: 'Passw0rd!x', phone: '+91 90000 99999', role: 'ADMIN', acceptTerms: true });
  assert.equal(r.status, 422);
});
await test('under-age donor is rejected', async () => {
  const dob = new Date(Date.now() - 16 * 365 * 86_400_000).toISOString().slice(0, 10);
  const r = await guest.post('/auth/register', {
    name: 'Young Person', email: `young.${uid}@lifelink.test`, password: 'Passw0rd!x', phone: '+91 90000 99998', role: 'DONOR', acceptTerms: true,
    donor: { bloodGroup: 'O+', dateOfBirth: dob, weightKg: 60, city: 'Mumbai' },
  });
  assert.equal(r.status, 422);
  assert.ok(r.body.error.fieldErrors.dateOfBirth);
});

console.log('\nRole-based access');
await test('seeded users can sign in', async () => {
  await admin.login('admin@lifelink.test', 'Admin@12345');
  await donor.login('donor@lifelink.test', 'Donor@12345');
  await recipient.login('recipient@lifelink.test', 'Recipient@12345');
});
await test('donor cannot reach admin or recipient APIs; recipient cannot reach donor APIs', async () => {
  assert.equal((await donor.get('/admin/stats')).status, 403);
  assert.equal((await donor.get('/recipient/dashboard')).status, 403);
  assert.equal((await recipient.get('/donor/dashboard')).status, 403);
  assert.equal((await recipient.get('/admin/users')).status, 403);
});
await test('/auth/me never exposes the password hash', async () => {
  const r = await donor.get('/auth/me');
  assert.equal(r.status, 200);
  assert.ok(!r.text.includes('passwordHash'));
  assert.equal(r.body.user.role, 'DONOR');
});

console.log('\nDonor onboarding → admin verification');
await test('new donor registers and is signed in', async () => {
  const r = await newDonor.post('/auth/register', {
    name: 'Smoke Donor', email: newDonorEmail, password: 'Passw0rd!x', phone: '+91 90000 77777', role: 'DONOR', acceptTerms: true,
    donor: { bloodGroup: 'A+', dateOfBirth: '1995-05-05', weightKg: 68, city: 'Mumbai', area: 'Andheri', travelRadiusKm: 30 },
  });
  assert.equal(r.status, 201, r.text);
  assert.equal(r.body.user.donorProfile.verificationStatus, 'PENDING');
  state.newDonorProfileId = r.body.user.donorProfile.id;
});
await test('duplicate email is rejected', async () => {
  const r = await guest.post('/auth/register', { name: 'Dup Donor', email: newDonorEmail, password: 'Passw0rd!x', phone: '+91 90000 77777', role: 'RECIPIENT', acceptTerms: true });
  assert.equal(r.status, 409);
});
await test('unverified donor cannot accept requests', async () => {
  const feed = await newDonor.get('/donor/requests?scope=feed');
  assert.equal(feed.status, 200);
  const target = feed.body.data[0]?.request.id ?? (await donor.get('/donor/requests?scope=pending')).body.data[0].request.id;
  const r = await newDonor.post(`/donor/requests/${target}/respond`, { action: 'accept', shareContact: true });
  assert.equal(r.status, 403);
});
await test('admin sees the donor in the verification queue and verifies them', async () => {
  const list = await admin.get(`/admin/donors?verification=PENDING&q=${encodeURIComponent(newDonorEmail)}`);
  assert.equal(list.status, 200);
  assert.equal(list.body.data.length, 1);
  assert.equal(list.body.data[0].id, state.newDonorProfileId);
  const reject = await admin.post(`/admin/donors/${state.newDonorProfileId}/verify`, { decision: 'REJECTED' });
  assert.equal(reject.status, 422, 'rejecting needs a reason');
  const ok = await admin.post(`/admin/donors/${state.newDonorProfileId}/verify`, { decision: 'VERIFIED', note: 'ID checked' });
  assert.equal(ok.status, 200);
  assert.equal(ok.body.profile.verificationStatus, 'VERIFIED');
  const me = await newDonor.get('/auth/me');
  assert.equal(me.body.user.donorProfile.verificationStatus, 'VERIFIED');
  assert.ok(me.body.unreadNotifications >= 2, 'donor should have welcome + verification notifications');
});

console.log('\nRecipient: search, request, matching');
await test('new recipient registers', async () => {
  const r = await newRecipient.post('/auth/register', { name: 'Smoke Recipient', email: newRecipientEmail, password: 'Passw0rd!x', phone: '+91 90000 66666', role: 'RECIPIENT', acceptTerms: true });
  assert.equal(r.status, 201, r.text);
});
await test('donor search applies compatibility rules', async () => {
  const o = await recipient.get(`/recipient/donors?bloodGroup=${encodeURIComponent('O-')}&includeCompatible=true&pageSize=50`);
  assert.equal(o.status, 200);
  assert.ok(o.body.data.every((d) => d.bloodGroup === 'O-'), 'O- patients can only receive O-');
  const ab = await recipient.get(`/recipient/donors?bloodGroup=${encodeURIComponent('AB+')}&includeCompatible=true&pageSize=50`);
  assert.ok(new Set(ab.body.data.map((d) => d.bloodGroup)).size > 3, 'AB+ patients can receive many groups');
  const exactOnly = await recipient.get(`/recipient/donors?bloodGroup=${encodeURIComponent('AB+')}&includeCompatible=false&pageSize=50`);
  assert.ok(exactOnly.body.data.every((d) => d.bloodGroup === 'AB+'));
});
await test('donor search results never expose contact details or coordinates', async () => {
  const r = await recipient.get('/recipient/donors?city=Mumbai&radiusKm=25&pageSize=50');
  assert.equal(r.status, 200);
  assert.ok(r.body.data.length > 0);
  assert.ok(r.body.data.every((d) => d.distanceBand != null));
  for (const forbidden of ['phone', 'email', 'latitude', 'longitude', 'passwordHash', 'dateOfBirth', 'weightKg']) {
    assert.ok(!r.text.includes(`"${forbidden}"`), `search results leak "${forbidden}"`);
  }
});
await test('recipient creates a request – compatible nearby donors are notified', async () => {
  const r = await newRecipient.post('/recipient/requests', {
    patientName: 'Test Patient', bloodGroup: 'A+', units: 1, urgency: 'CRITICAL', hospitalName: 'Sunrise Memorial Hospital',
    hospitalAddress: 'Andheri East, Mumbai', city: 'Mumbai', contactName: 'Smoke Recipient', contactPhone: '+91 90000 66666', notes: 'Smoke test',
  });
  assert.equal(r.status, 201, r.text);
  assert.ok(r.body.matchedCount > 0, 'expected at least one matched donor');
  state.requestId = r.body.request.id;
  state.requestCode = r.body.request.code;
});
await test('request validation rejects bad input', async () => {
  const r = await newRecipient.post('/recipient/requests', { patientName: '', bloodGroup: 'Z+', units: 99, urgency: 'NOW', hospitalName: '', city: '', contactName: '', contactPhone: 'abc' });
  assert.equal(r.status, 422);
  assert.ok(Object.keys(r.body.error.fieldErrors).length >= 6);
});
await test('newly verified donor (A+, Mumbai) received the request; O+ seed donor too (compatible)', async () => {
  const mine = await newDonor.get('/donor/requests?scope=pending');
  assert.ok(mine.body.data.some((i) => i.request.code === state.requestCode), 'new A+ donor should be matched');
  const seed = await donor.get('/donor/requests?scope=pending&pageSize=50');
  assert.ok(seed.body.data.some((i) => i.request.code === state.requestCode), 'O+ donor can donate to A+ patient');
  const item = mine.body.data.find((i) => i.request.code === state.requestCode);
  assert.equal(item.contact, null, 'contact details are hidden until the donor accepts');
});
await test('incompatible donor cannot respond (A+ donor vs B+ patient) and is not matched', async () => {
  const created = await newRecipient.post('/recipient/requests', {
    patientName: 'Incompat Patient', bloodGroup: 'B+', units: 1, urgency: 'NORMAL', hospitalName: 'Lakeview Medical Centre', city: 'Mumbai',
    contactName: 'Smoke Recipient', contactPhone: '+91 90000 66666',
  });
  assert.equal(created.status, 201, created.text);
  state.incompatibleRequestId = created.body.request.id;
  const pending = await newDonor.get('/donor/requests?scope=pending&pageSize=50');
  assert.ok(!pending.body.data.some((i) => i.request.id === state.incompatibleRequestId), 'A+ donor must not be matched to a B+ request');
  const feed = await newDonor.get('/donor/requests?scope=feed&pageSize=50');
  assert.ok(!feed.body.data.some((i) => i.request.id === state.incompatibleRequestId), 'B+ request must not appear in the A+ donor feed');
  const r = await newDonor.post(`/donor/requests/${state.incompatibleRequestId}/respond`, { action: 'accept', shareContact: false });
  assert.equal(r.status, 403);
  assert.match(r.body.error.message, /not compatible/i);
});

console.log('\nConsent-based contact sharing');
await test('donor accepts WITHOUT sharing phone → recipient does not see it', async () => {
  const r = await newDonor.post(`/donor/requests/${state.requestId}/respond`, { action: 'accept', shareContact: false });
  assert.equal(r.status, 200, r.text);
  assert.equal(r.body.item.status, 'ACCEPTED');
  assert.equal(r.body.item.contact.contactPhone, '+91 90000 66666', 'donor now sees the requester contact');
  state.matchId = r.body.item.matchId;
  const detail = await newRecipient.get(`/recipient/requests/${state.requestId}`);
  assert.equal(detail.body.request.status, 'IN_PROGRESS');
  assert.equal(detail.body.request.responders.length, 1);
  assert.equal(detail.body.request.responders[0].phone, null);
  assert.ok(!detail.text.includes('90000 77777'), "donor's phone must not leak");
  assert.equal(detail.body.request.responders[0].donor.displayName, 'Smoke D.');
});
await test('donor grants consent → recipient sees the phone; revoke → hidden again', async () => {
  assert.equal((await newDonor.patch(`/donor/matches/${state.matchId}/consent`, { shareContact: true })).status, 200);
  let detail = await newRecipient.get(`/recipient/requests/${state.requestId}`);
  assert.equal(detail.body.request.responders[0].phone, '+91 90000 77777');
  assert.equal((await newDonor.patch(`/donor/matches/${state.matchId}/consent`, { shareContact: false })).status, 200);
  detail = await newRecipient.get(`/recipient/requests/${state.requestId}`);
  assert.equal(detail.body.request.responders[0].phone, null);
});
await test("other recipients cannot see someone else's request", async () => {
  assert.equal((await recipient.get(`/recipient/requests/${state.requestId}`)).status, 404);
});

console.log('\nDonation completion & history');
await test('recipient confirms the donation → request fulfilled, donor history updated', async () => {
  const r = await newRecipient.post(`/recipient/requests/${state.requestId}/matches/${state.matchId}/donated`, {});
  assert.equal(r.status, 200, r.text);
  assert.equal(r.body.request.status, 'FULFILLED');
  const donations = await newDonor.get('/donor/donations');
  assert.equal(donations.body.data.length, 1);
  assert.equal(donations.body.data[0].requestCode, state.requestCode);
  assert.equal(donations.body.meta.livesImpacted, 3);
  const dash = await newDonor.get('/donor/dashboard');
  assert.equal(dash.body.stats.totalDonations, 1);
  assert.equal(dash.body.profile.eligibility.eligible, false, 'must wait after donating');
});
await test('fulfilled requests disappear from other donors’ pending lists and cannot be answered', async () => {
  const seed = await donor.get('/donor/requests?scope=pending&pageSize=50');
  assert.ok(!seed.body.data.some((i) => i.request.code === state.requestCode));
  const late = await donor.post(`/donor/requests/${state.requestId}/respond`, { action: 'accept', shareContact: false });
  assert.equal(late.status, 409, 'closed requests cannot be accepted');
});
await test('manual donation logging and deletion', async () => {
  const r = await donor.post('/donor/donations', { donatedAt: '2025-01-10', location: 'Camp', notes: 'test' });
  assert.equal(r.status, 201, r.text);
  const del = await donor.del(`/donor/donations/${r.body.donation.id}`);
  assert.equal(del.status, 200);
});
await test('donor can toggle availability and update profile', async () => {
  const off = await donor.patch('/donor/availability', { isAvailable: false });
  assert.equal(off.body.profile.isAvailable, false);
  const on = await donor.patch('/donor/availability', { isAvailable: true });
  assert.equal(on.body.profile.isAvailable, true);
  const p = await donor.get('/donor/profile');
  const put = await donor.put('/donor/profile', { ...p.body.profile, dateOfBirth: p.body.profile.dateOfBirth.slice(0, 10), lastDonationDate: undefined, bio: 'Updated by smoke test' });
  assert.equal(put.status, 200, put.text);
  assert.equal(put.body.profile.bio, 'Updated by smoke test');
  assert.equal(put.body.profile.verificationStatus, 'VERIFIED', 'verification kept when blood group unchanged');
});

console.log('\nCancel & direct invitation flows');
await test('recipient directly invites a compatible donor, then cancels the request', async () => {
  const created = await newRecipient.post('/recipient/requests', {
    patientName: 'Second Patient', bloodGroup: 'O+', units: 1, urgency: 'NORMAL', hospitalName: 'Lakeview Medical Centre', city: 'Mumbai',
    contactName: 'Smoke Recipient', contactPhone: '+91 90000 66666',
  });
  assert.equal(created.status, 201);
  const rid = created.body.request.id;
  // pick an available O+ donor from another city – they are compatible but were not auto-matched
  const search = await newRecipient.get(`/recipient/donors?bloodGroup=${encodeURIComponent('O+')}&includeCompatible=false&pageSize=50`);
  const target = search.body.data.find((d) => d.city !== 'Mumbai' && d.isAvailable);
  assert.ok(target, 'an O+ donor outside Mumbai should exist in the seed data');
  const invite = await newRecipient.post(`/recipient/donors/${target.id}/invite`, { requestId: rid });
  assert.equal(invite.status, 201, invite.text);
  assert.equal((await newRecipient.post(`/recipient/donors/${target.id}/invite`, { requestId: rid })).status, 409, 'cannot invite twice');
  const incompatible = await newRecipient.get(`/recipient/donors?bloodGroup=${encodeURIComponent('A-')}&includeCompatible=false&pageSize=5`);
  if (incompatible.body.data[0]) {
    assert.equal((await newRecipient.post(`/recipient/donors/${incompatible.body.data[0].id}/invite`, { requestId: rid })).status, 400, 'A- donor cannot serve an O+ patient');
  }
  const detail = await newRecipient.get(`/recipient/requests/${rid}`);
  assert.equal(detail.body.request.responders.length, 1, 'directly invited donor is listed');
  assert.equal(detail.body.request.responders[0].phone, null);
  const cancel = await newRecipient.post(`/recipient/requests/${rid}/cancel`);
  assert.equal(cancel.status, 200);
  assert.equal(cancel.body.request.status, 'CANCELLED');
  assert.equal((await newRecipient.post(`/recipient/requests/${rid}/cancel`)).status, 409, 'cannot cancel twice');
});

console.log('\nNotifications & complaints');
await test('notifications can be listed and marked read', async () => {
  const list = await newDonor.get('/notifications');
  assert.ok(list.body.data.length >= 3);
  assert.ok(list.body.meta.unread >= 1);
  assert.equal((await newDonor.patch(`/notifications/${list.body.data[0].id}/read`)).status, 200);
  assert.equal((await newDonor.post('/notifications/read-all')).status, 200);
  assert.equal((await newDonor.get('/notifications/unread-count')).body.unread, 0);
});
await test('recipient files a complaint; admin responds and resolves it; reporter is notified', async () => {
  const bad = await newRecipient.post('/complaints', { category: 'OTHER', subject: 'x', description: 'short' });
  assert.equal(bad.status, 422);
  const c = await newRecipient.post('/complaints', { category: 'FAKE_PROFILE', subject: 'Suspicious donor profile', description: 'Smoke test complaint about a profile.', donorId: state.newDonorProfileId });
  assert.equal(c.status, 201, c.text);
  const list = await admin.get('/admin/complaints?status=OPEN&q=Suspicious');
  const found = list.body.data.find((x) => x.id === c.body.complaint.id);
  assert.ok(found && found.targetUser.email === newDonorEmail);
  assert.equal((await admin.patch(`/admin/complaints/${found.id}`, { status: 'RESOLVED' })).status, 422, 'needs a response to close');
  assert.equal((await admin.patch(`/admin/complaints/${found.id}`, { status: 'RESOLVED', adminResponse: 'Checked – profile is genuine.' })).status, 200);
  const mine = await newRecipient.get('/complaints/mine');
  assert.equal(mine.body.data[0].status, 'RESOLVED');
});

console.log('\nAdministration');
await test('admin stats, analytics and activity feed', async () => {
  const s = await admin.get('/admin/stats');
  assert.equal(s.status, 200);
  assert.ok(s.body.users.total > 30 && s.body.requests.total > 30);
  assert.ok(s.body.donors.pending >= 1);
  for (const days of [30, 90, 365]) {
    const a = await admin.get(`/admin/analytics?days=${days}`);
    assert.equal(a.status, 200, a.text);
    assert.ok(a.body.registrations.length > 3 && a.body.demandSupply.length === 8 && a.body.byStatus.length > 0);
  }
  const act = await admin.get('/admin/activity?action=LOGIN&pageSize=5');
  assert.equal(act.body.data.length, 5);
  assert.ok(act.body.meta.total > 5);
});
await test('admin user management: search, filter, details, suspend → login blocked → reactivate', async () => {
  const users = await admin.get(`/admin/users?q=${encodeURIComponent('smoke.recipient')}&role=RECIPIENT`);
  assert.equal(users.body.data.length, 1);
  const id = users.body.data[0].id;
  const detail = await admin.get(`/admin/users/${id}`);
  assert.equal(detail.status, 200);
  assert.ok(detail.body.user.requests.length >= 2);
  assert.ok(!detail.text.includes('passwordHash'));
  assert.equal((await admin.patch(`/admin/users/${id}/status`, { status: 'SUSPENDED' })).status, 200);
  const blocked = await new Client('x').post('/auth/login', { email: newRecipientEmail, password: 'Passw0rd!x' });
  assert.equal(blocked.status, 403);
  assert.equal((await newRecipient.get('/recipient/dashboard')).status, 403, 'existing sessions are cut off too');
  assert.equal((await admin.patch(`/admin/users/${id}/status`, { status: 'ACTIVE' })).status, 200);
  assert.equal((await newRecipient.get('/recipient/dashboard')).status, 200);
});
await test('admin cannot suspend or delete administrators or themselves', async () => {
  const me = (await admin.get('/auth/me')).body.user;
  assert.equal((await admin.patch(`/admin/users/${me.id}/status`, { status: 'SUSPENDED' })).status, 400);
  assert.equal((await admin.del(`/admin/users/${me.id}`)).status, 400);
});
await test('admin request management: filter, flag, close', async () => {
  const list = await admin.get('/admin/requests?status=FULFILLED&bloodGroup=' + encodeURIComponent('A+'));
  assert.ok(list.body.data.every((r) => r.status === 'FULFILLED' && r.bloodGroup === 'A+'));
  const open = await admin.get('/admin/requests?status=OPEN&urgency=CRITICAL');
  assert.ok(open.body.data.length >= 1);
  const rid = open.body.data[0].id;
  const flagged = await admin.patch(`/admin/requests/${rid}`, { flagged: true, adminNote: 'smoke' });
  assert.equal(flagged.body.request.flagged, true);
  assert.equal((await admin.patch(`/admin/requests/${rid}`, { flagged: false })).body.request.flagged, false);
  const detail = await admin.get(`/admin/requests/${rid}`);
  assert.ok(detail.body.request.requester.email);
});
await test('admin can delete a (non-admin) user and cascades their data', async () => {
  const users = await admin.get(`/admin/users?q=${encodeURIComponent('smoke.donor')}`);
  const id = users.body.data[0].id;
  assert.equal((await admin.del(`/admin/users/${id}`)).status, 200);
  assert.equal((await admin.get(`/admin/users/${id}`)).status, 404);
});
await test('logout clears the session', async () => {
  assert.equal((await donor.post('/auth/logout')).status, 200);
  assert.equal((await donor.get('/auth/me')).status, 401);
});

console.log(`\n${failed === 0 ? '✅' : '❌'} ${passed} passed, ${failed} failed\n`);
process.exit(failed === 0 ? 0 : 1);
