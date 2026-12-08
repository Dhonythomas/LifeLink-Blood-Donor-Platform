// Demo data for LifeLink. Run with:  npm run db:seed   (WARNING: wipes existing data)
//
// Demo logins (also listed in the README):
//   Admin      admin@lifelink.test       Admin@12345
//   Donor      donor@lifelink.test       Donor@12345       (verified, O+, Mumbai, has history + open requests)
//   Donor      pending.donor@lifelink.test Donor@12345     (waiting for admin verification)
//   Recipient  recipient@lifelink.test   Recipient@12345   (Mumbai, several requests)

import bcrypt from 'bcryptjs';
import { env } from '../src/config/env.js';
import { prisma } from '../src/lib/prisma.js';
import { CITIES, coarsen } from '../src/lib/geo.js';
import { donorsFor } from '../src/lib/blood.js';
import { randomCode } from '../src/lib/utils.js';
import { createBloodRequest, syncRequestStatus } from '../src/services/requests.js';

if (env.isProd && !process.argv.includes('--force')) {
  console.error('Refusing to wipe a production database. Re-run with --force if you really mean it.');
  process.exit(1);
}

// ---------------------------------------------------------------- helpers
let seedState = 20260101;
const rand = () => {
  // mulberry32 – deterministic so every run produces the same demo data
  seedState |= 0;
  seedState = (seedState + 0x6d2b79f5) | 0;
  let t = Math.imul(seedState ^ (seedState >>> 15), 1 | seedState);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const pick = (arr) => arr[Math.floor(rand() * arr.length)];
const between = (min, max) => Math.floor(rand() * (max - min + 1)) + min;
const weighted = (entries) => {
  const total = entries.reduce((s, [, w]) => s + w, 0);
  let r = rand() * total;
  for (const [value, w] of entries) {
    if ((r -= w) <= 0) return value;
  }
  return entries[0][0];
};

const NOW = Date.now();
const daysAgo = (n, extraHours = 0) => new Date(NOW - n * 86_400_000 - extraHours * 3_600_000);
const dobYearsAgo = (years) => new Date(Date.UTC(new Date().getUTCFullYear() - years, between(0, 11), between(1, 28)));

const FIRST = ['Aarav', 'Vivaan', 'Aditya', 'Arjun', 'Rohan', 'Karan', 'Siddharth', 'Ishaan', 'Kabir', 'Rahul', 'Neha', 'Priya', 'Ananya', 'Diya', 'Kavya', 'Meera', 'Sneha', 'Pooja', 'Riya', 'Isha', 'Aisha', 'Fatima', 'Zoya', 'Imran', 'Harpreet', 'Gurpreet', 'Lakshmi', 'Suresh', 'Ramesh', 'Deepak', 'Anjali', 'Tanvi', 'Nikhil', 'Varun', 'Manish', 'Swati'];
const LAST = ['Sharma', 'Verma', 'Patel', 'Nair', 'Reddy', 'Iyer', 'Khan', 'Singh', 'Gupta', 'Mehta', 'Joshi', 'Desai', 'Kulkarni', 'Das', 'Banerjee', 'Menon', 'Rao', 'Chopra', 'Malhotra', 'Bose', 'Shah', 'Pillai', 'Kapoor', 'Saxena'];
const AREAS = {
  Mumbai: ['Andheri', 'Bandra', 'Powai', 'Dadar', 'Borivali', 'Thane West'],
  Pune: ['Kothrud', 'Hinjewadi', 'Viman Nagar', 'Baner'],
  Delhi: ['Dwarka', 'Saket', 'Rohini', 'Lajpat Nagar', 'Karol Bagh'],
  Bengaluru: ['Indiranagar', 'Whitefield', 'Koramangala', 'Jayanagar', 'Hebbal'],
  Hyderabad: ['Gachibowli', 'Madhapur', 'Banjara Hills', 'Secunderabad'],
  Chennai: ['Adyar', 'T Nagar', 'Velachery', 'Anna Nagar'],
  Kolkata: ['Salt Lake', 'Howrah', 'Park Street', 'Dum Dum'],
  Ahmedabad: ['Navrangpura', 'Satellite', 'Maninagar'],
  Jaipur: ['Malviya Nagar', 'Vaishali Nagar', 'C Scheme'],
  Lucknow: ['Gomti Nagar', 'Hazratganj', 'Aliganj'],
};
const HOSPITALS = ['Sunrise Memorial Hospital', 'Riverside General Hospital', 'Lakeview Medical Centre', 'Metro Care Hospital', 'Hope Community Hospital', 'Unity Multispecialty Hospital', 'Lotus Heart Institute', 'City Trauma & Emergency Centre'];
const CITY_WEIGHTS = [['Mumbai', 9], ['Delhi', 5], ['Bengaluru', 5], ['Pune', 4], ['Hyderabad', 3], ['Chennai', 3], ['Kolkata', 2], ['Ahmedabad', 2], ['Jaipur', 1], ['Lucknow', 1]];
const GROUP_WEIGHTS = [['O+', 34], ['B+', 24], ['A+', 20], ['AB+', 6], ['O-', 5], ['B-', 4], ['A-', 4], ['AB-', 3]];

const cityByName = Object.fromEntries(CITIES.map((c) => [c.name, c]));
const jitter = (city) => {
  const c = cityByName[city];
  return { latitude: coarsen(c.lat + (rand() - 0.5) * 0.16), longitude: coarsen(c.lng + (rand() - 0.5) * 0.16) };
};
let phoneCounter = 10000;
const nextPhone = () => `+91 90000 ${phoneCounter++}`;

// ------------------------------------------------------------------- main
async function main() {
  console.log('🌱 Seeding LifeLink demo data…');

  // wipe (children first)
  await prisma.activityLog.deleteMany();
  await prisma.complaint.deleteMany();
  await prisma.notification.deleteMany();
  await prisma.donation.deleteMany();
  await prisma.requestMatch.deleteMany();
  await prisma.bloodRequest.deleteMany();
  await prisma.donorProfile.deleteMany();
  await prisma.user.deleteMany();

  const hash = Object.fromEntries(
    await Promise.all(
      [['admin', 'Admin@12345'], ['donor', 'Donor@12345'], ['recipient', 'Recipient@12345']].map(async ([k, p]) => [k, await bcrypt.hash(p, env.bcryptRounds)]),
    ),
  );

  // ---- admin
  const admin = await prisma.user.create({
    data: { name: 'LifeLink Admin', email: 'admin@lifelink.test', passwordHash: hash.admin, role: 'ADMIN', phone: '+91 90000 00001', createdAt: daysAgo(200), lastLoginAt: daysAgo(0, 2) },
  });

  // ---- donors
  const donors = []; // { user, profile }
  const emailsUsed = new Set(['admin@lifelink.test']);

  async function createDonor({ name, email, bloodGroup, city, area, verification = 'VERIFIED', available = true, age, weight, createdDaysAgo, lastDonation = null, note = null, radius = 25 }) {
    const [first, last] = name.split(' ');
    const mail = email ?? `${first}.${last}${emailsUsed.size}@lifelink.test`.toLowerCase();
    emailsUsed.add(mail);
    const created = daysAgo(createdDaysAgo);
    const user = await prisma.user.create({
      data: {
        name, email: mail, passwordHash: hash.donor, role: 'DONOR', phone: nextPhone(), createdAt: created,
        lastLoginAt: daysAgo(between(0, 20)),
        donorProfile: {
          create: {
            bloodGroup, dateOfBirth: dobYearsAgo(age ?? between(20, 52)), weightKg: weight ?? between(55, 92),
            city, state: cityByName[city].state, area: area ?? pick(AREAS[city]), ...jitter(city),
            travelRadiusKm: radius, isAvailable: available, lastDonationDate: lastDonation,
            verificationStatus: verification,
            verificationNote: note,
            verifiedAt: verification === 'VERIFIED' ? new Date(created.getTime() + 86_400_000) : null,
            verifiedById: verification === 'PENDING' ? null : admin.id,
            bio: verification === 'VERIFIED' && rand() > 0.6 ? 'Happy to help whenever I can. Please call before heading out.' : null,
            createdAt: created,
          },
        },
      },
      include: { donorProfile: true },
    });
    donors.push({ user, profile: user.donorProfile });
    await prisma.activityLog.create({ data: { userId: user.id, action: 'REGISTER', entity: 'User', entityId: user.id, detail: 'DONOR account created', createdAt: created } });
    return { user, profile: user.donorProfile };
  }

  // hand-crafted demo donors
  const aarav = await createDonor({ name: 'Aarav Sharma', email: 'donor@lifelink.test', bloodGroup: 'O+', city: 'Mumbai', area: 'Andheri', age: 29, weight: 72, createdDaysAgo: 190, radius: 30 });
  const meera = await createDonor({ name: 'Meera Joshi', email: 'pending.donor@lifelink.test', bloodGroup: 'B+', city: 'Pune', area: 'Kothrud', verification: 'PENDING', age: 26, weight: 58, createdDaysAgo: 1 });
  await createDonor({ name: 'Vikram Rao', bloodGroup: 'A-', city: 'Bengaluru', verification: 'REJECTED', note: 'Unable to confirm identity details. Please update your profile.', createdDaysAgo: 25 });
  await createDonor({ name: 'Sanjay Kulkarni', bloodGroup: 'O-', city: 'Mumbai', area: 'Powai', available: false, createdDaysAgo: 120 });
  await createDonor({ name: 'Nisha Menon', bloodGroup: 'A+', city: 'Mumbai', area: 'Bandra', lastDonation: daysAgo(30), createdDaysAgo: 150 }); // recently donated → not yet eligible
  await createDonor({ name: 'Farhan Khan', bloodGroup: 'B+', city: 'Mumbai', area: 'Dadar', createdDaysAgo: 140 });
  await createDonor({ name: 'Rhea Shah', bloodGroup: 'O-', city: 'Mumbai', area: 'Borivali', createdDaysAgo: 100 });
  await createDonor({ name: 'Tarun Bose', bloodGroup: 'AB+', city: 'Kolkata', area: 'Salt Lake', verification: 'PENDING', createdDaysAgo: 3 });
  await createDonor({ name: 'Ira Kapoor', bloodGroup: 'A+', city: 'Delhi', area: 'Saket', verification: 'PENDING', createdDaysAgo: 2 });

  // generated donors
  for (let i = 0; i < 26; i++) {
    const city = weighted(CITY_WEIGHTS);
    await createDonor({
      name: `${pick(FIRST)} ${pick(LAST)}`,
      bloodGroup: weighted(GROUP_WEIGHTS),
      city,
      verification: weighted([['VERIFIED', 90], ['PENDING', 10]]),
      available: rand() > 0.12,
      createdDaysAgo: between(5, 175),
      lastDonation: rand() > 0.7 ? daysAgo(between(100, 400)) : null,
      radius: pick([15, 25, 25, 40]),
    });
  }

  // ---- recipients
  const recipients = [];
  const recipientDefs = [
    ['Priya Nair', 'recipient@lifelink.test', 'Mumbai', 160],
    ['Rohan Desai', 'recipient2@lifelink.test', 'Pune', 130],
    ['Kavya Reddy', 'recipient3@lifelink.test', 'Hyderabad', 110],
    ['Amit Banerjee', 'recipient4@lifelink.test', 'Kolkata', 90],
    ['Sunita Verma', 'recipient5@lifelink.test', 'Delhi', 70],
    ['Rajesh Iyer', 'recipient6@lifelink.test', 'Chennai', 45],
  ];
  for (const [name, email, city, age] of recipientDefs) {
    const user = await prisma.user.create({
      data: { name, email, passwordHash: hash.recipient, role: 'RECIPIENT', phone: nextPhone(), createdAt: daysAgo(age), lastLoginAt: daysAgo(between(0, 10)) },
    });
    recipients.push({ user, city });
    await prisma.activityLog.create({ data: { userId: user.id, action: 'REGISTER', entity: 'User', entityId: user.id, detail: 'RECIPIENT account created', createdAt: daysAgo(age) } });
  }
  const recipientIn = (city) => recipients.find((r) => r.city === city) ?? recipients[0];

  // ---- historical requests (fulfilled / cancelled / expired) with matches + donations
  const verifiedDonors = () => donors.filter((d) => d.profile.verificationStatus === 'VERIFIED' && d.user.status === 'ACTIVE');

  async function historicalRequest({ requester, bloodGroup, city, ageDays, status, urgency, units = 1, donorsToUse = null, flagged = false, adminNote = null }) {
    const created = daysAgo(ageDays, between(0, 20));
    const hospital = pick(HOSPITALS);
    const request = await prisma.bloodRequest.create({
      data: {
        code: randomCode('LL'), requesterId: requester.id, patientName: `${pick(FIRST)} ${pick(LAST)}`, bloodGroup, units, urgency,
        hospitalName: hospital, hospitalAddress: `${pick(AREAS[city])}, ${city}`, city, ...jitter(city),
        contactName: requester.name, contactPhone: requester.phone,
        neededBy: status === 'EXPIRED' ? new Date(created.getTime() + 2 * 86_400_000) : null,
        notes: urgency === 'CRITICAL' ? 'Surgery scheduled – please respond as soon as possible.' : null,
        status, flagged, adminNote,
        fulfilledAt: status === 'FULFILLED' ? new Date(created.getTime() + between(1, 3) * 86_400_000) : null,
        createdAt: created, updatedAt: new Date(created.getTime() + 2 * 86_400_000),
      },
    });
    await prisma.activityLog.create({ data: { userId: requester.id, action: 'REQUEST_CREATED', entity: 'BloodRequest', entityId: request.id, detail: `${request.code} – ${bloodGroup} x${units} (${urgency})`, createdAt: created } });

    const pool = donorsToUse ?? verifiedDonors().filter((d) => donorsFor(bloodGroup).includes(d.profile.bloodGroup));
    const chosen = [...pool].sort(() => rand() - 0.5).slice(0, status === 'FULFILLED' ? units : between(0, 2));
    const used = new Set();
    for (const [i, d] of chosen.entries()) {
      if (used.has(d.profile.id)) continue;
      used.add(d.profile.id);
      const respondedAt = new Date(created.getTime() + between(1, 10) * 3_600_000);
      if (status === 'FULFILLED') {
        const donatedAt = new Date(created.getTime() + between(1, 3) * 86_400_000);
        await prisma.requestMatch.create({ data: { requestId: request.id, donorId: d.profile.id, status: 'COMPLETED', source: i === 0 ? 'AUTO' : 'DIRECT', shareContact: rand() > 0.4, respondedAt, completedAt: donatedAt, createdAt: created } });
        await prisma.donation.create({ data: { donorId: d.profile.id, requestId: request.id, donatedAt, units: 1, bloodGroup: d.profile.bloodGroup, location: hospital, source: 'REQUEST', confirmed: true, createdAt: donatedAt } });
        await prisma.activityLog.create({ data: { userId: requester.id, action: 'DONATION_CONFIRMED', entity: 'BloodRequest', entityId: request.id, detail: request.code, createdAt: donatedAt } });
      } else {
        await prisma.requestMatch.create({ data: { requestId: request.id, donorId: d.profile.id, status: rand() > 0.5 ? 'DECLINED' : 'CANCELLED', source: 'AUTO', respondedAt, createdAt: created } });
      }
    }
    return request;
  }

  // Aarav's personal history: two request-based donations + three manual entries
  const aaravFirst = await historicalRequest({ requester: recipientIn('Mumbai').user, bloodGroup: 'A+', city: 'Mumbai', ageDays: 118, status: 'FULFILLED', urgency: 'URGENT', donorsToUse: [aarav] });
  const aaravSecond = await historicalRequest({ requester: recipientIn('Mumbai').user, bloodGroup: 'O+', city: 'Mumbai', ageDays: 205 - 60, status: 'FULFILLED', urgency: 'NORMAL', donorsToUse: [aarav] });
  void aaravFirst; void aaravSecond;
  for (const [ago, place] of [[300, 'Riverside General Hospital – blood camp'], [390, 'Lakeview Medical Centre'], [480, 'Community blood drive, Andheri']]) {
    await prisma.donation.create({ data: { donorId: aarav.profile.id, donatedAt: daysAgo(ago), units: 1, bloodGroup: 'O+', location: place, source: 'MANUAL', confirmed: false, createdAt: daysAgo(ago) } });
  }

  const statusPlan = [
    ...Array(26).fill('FULFILLED'),
    ...Array(4).fill('CANCELLED'),
    ...Array(5).fill('EXPIRED'),
  ];
  for (const status of statusPlan) {
    const { user, city } = pick(recipients);
    await historicalRequest({
      requester: user, bloodGroup: weighted(GROUP_WEIGHTS), city: rand() > 0.35 ? city : weighted(CITY_WEIGHTS),
      ageDays: between(8, 160), status, urgency: weighted([['NORMAL', 45], ['URGENT', 35], ['CRITICAL', 20]]), units: weighted([[1, 60], [2, 30], [3, 10]]),
    });
  }
  // a request an admin has flagged for review
  await historicalRequest({ requester: recipientIn('Delhi').user, bloodGroup: 'B-', city: 'Delhi', ageDays: 6, status: 'OPEN', urgency: 'CRITICAL', flagged: true, adminNote: 'Contact number looked invalid – waiting for the requester to confirm.' });

  // ---- live requests created through the real service (auto-matching + notifications)
  const live = [
    { r: recipientIn('Mumbai'), bloodGroup: 'A+', urgency: 'CRITICAL', units: 2, hospital: 'Sunrise Memorial Hospital', patient: 'Sandeep Nair', notes: 'Emergency surgery this evening. Two units needed urgently.' },
    { r: recipientIn('Mumbai'), bloodGroup: 'B+', urgency: 'URGENT', units: 1, hospital: 'Riverside General Hospital', patient: 'Leela Nair', notes: 'Scheduled procedure tomorrow morning.' },
    { r: recipientIn('Mumbai'), bloodGroup: 'O+', urgency: 'NORMAL', units: 1, hospital: 'Lakeview Medical Centre', patient: 'Kunal Nair', notes: null },
    { r: recipientIn('Pune'), bloodGroup: 'O-', urgency: 'URGENT', units: 1, hospital: 'Metro Care Hospital', patient: 'Asha Desai', notes: 'Rare group – please share with friends and family.' },
    { r: recipientIn('Hyderabad'), bloodGroup: 'AB+', urgency: 'NORMAL', units: 1, hospital: 'Unity Multispecialty Hospital', patient: 'Sridhar Reddy', notes: null },
    { r: recipientIn('Delhi'), bloodGroup: 'A+', urgency: 'URGENT', units: 1, hospital: 'Hope Community Hospital', patient: 'Mohan Verma', notes: 'Dengue – platelets/blood support.' },
  ];
  const liveRequests = [];
  for (const [i, item] of live.entries()) {
    const { request } = await createBloodRequest(item.r.user, {
      patientName: item.patient, bloodGroup: item.bloodGroup, units: item.units, urgency: item.urgency, hospitalName: item.hospital,
      hospitalAddress: `${pick(AREAS[item.r.city])}, ${item.r.city}`, city: item.r.city, contactName: item.r.user.name, contactPhone: item.r.user.phone,
      neededBy: i === 0 ? new Date(NOW + 2 * 86_400_000) : null, notes: item.notes,
    });
    liveRequests.push(request);
    await prisma.activityLog.create({ data: { userId: item.r.user.id, action: 'REQUEST_CREATED', entity: 'BloodRequest', entityId: request.id, detail: `${request.code} – ${request.bloodGroup} x${request.units} (${request.urgency})` } });
  }
  // make one live request "in progress": an AUTO-matched donor (not Aarav) accepts it
  for (const request of liveRequests.slice(0, 2)) {
    const match = await prisma.requestMatch.findFirst({ where: { requestId: request.id, status: 'PENDING', donorId: { not: aarav.profile.id } }, include: { donor: { include: { user: true } } } });
    if (!match) continue;
    await prisma.requestMatch.update({ where: { id: match.id }, data: { status: 'ACCEPTED', shareContact: request === liveRequests[0], respondedAt: new Date() } });
    await syncRequestStatus(prisma, request.id);
    await prisma.notification.create({ data: { userId: request.requesterId, type: 'DONOR_RESPONSE', title: `A donor accepted request ${request.code}`, message: `${match.donor.user.name.split(' ')[0]} (${match.donor.bloodGroup}) can donate.`, link: `/recipient/requests/${request.id}` } });
  }

  // ---- complaints
  const complaintDefs = [
    { reporter: aarav.user, target: recipientIn('Delhi').user, category: 'FAKE_REQUEST', subject: 'Phone number did not connect', description: 'I accepted the request but the contact number provided was switched off for two days.', status: 'OPEN', ago: 2 },
    { reporter: recipientIn('Pune').user, target: null, category: 'FAKE_PROFILE', subject: 'Donor profile seems duplicated', description: 'Two donor profiles list the same neighbourhood and the same phone number.', status: 'IN_REVIEW', ago: 6 },
    { reporter: donors[5].user, target: recipientIn('Kolkata').user, category: 'HARASSMENT', subject: 'Repeated calls after I declined', description: 'After declining a request I received many repeated calls from the contact person.', status: 'OPEN', ago: 4 },
    { reporter: recipientIn('Chennai').user, target: null, category: 'OTHER', subject: 'Request expired too early', description: 'My request expired before the required-by time I entered. Please check.', status: 'RESOLVED', ago: 20, response: 'Thanks for flagging this – the time zone handling has been corrected and your request was re-posted.' },
    { reporter: donors[6].user, target: null, category: 'PRIVACY', subject: 'Is my phone number visible?', description: 'I want to be sure my phone number is only shared after I tick the consent box.', status: 'DISMISSED', ago: 30, response: 'Your number is only shared when you tick “Share my phone number” while accepting a request. You can withdraw consent at any time.' },
  ];
  for (const c of complaintDefs) {
    const created = daysAgo(c.ago);
    await prisma.complaint.create({
      data: {
        reporterId: c.reporter.id, targetUserId: c.target?.id ?? null, category: c.category, subject: c.subject, description: c.description,
        status: c.status, adminResponse: c.response ?? null, resolvedById: c.response ? admin.id : null, resolvedAt: c.response ? new Date(created.getTime() + 86_400_000) : null,
        createdAt: created, updatedAt: created,
      },
    });
    await prisma.activityLog.create({ data: { userId: c.reporter.id, action: 'COMPLAINT_FILED', entity: 'Complaint', detail: `${c.category}: ${c.subject}`, createdAt: created } });
  }

  // ---- extra activity (logins, admin actions) for the monitoring page
  const allUsers = await prisma.user.findMany({ select: { id: true, role: true } });
  for (let i = 0; i < 55; i++) {
    const u = pick(allUsers);
    await prisma.activityLog.create({ data: { userId: u.id, action: 'LOGIN', entity: 'User', entityId: u.id, ip: `10.0.0.${between(2, 200)}`, createdAt: daysAgo(between(0, 28), between(0, 23)) } });
  }
  for (const d of donors.filter((x) => x.profile.verificationStatus !== 'PENDING').slice(0, 14)) {
    await prisma.activityLog.create({ data: { userId: admin.id, action: `DONOR_${d.profile.verificationStatus}`, entity: 'DonorProfile', entityId: d.profile.id, detail: d.user.email, createdAt: d.profile.verifiedAt ?? daysAgo(between(1, 60)) } });
  }
  await prisma.activityLog.create({ data: { userId: null, action: 'LOGIN_FAILED', detail: 'Failed sign-in for unknown@example.test', ip: '10.0.0.77', createdAt: daysAgo(1) } });

  // ---- a few notifications for the demo accounts
  const prof = await prisma.donorProfile.findMany({ where: { verificationStatus: 'VERIFIED' }, select: { userId: true } });
  void prof;
  await prisma.notification.createMany({
    data: [
      { userId: aarav.user.id, type: 'VERIFICATION', title: 'Your donor profile is verified ✅', message: 'You can now receive and accept compatible blood requests. Thank you for joining LifeLink!', link: '/donor/profile', readAt: daysAgo(180), createdAt: daysAgo(189) },
      { userId: aarav.user.id, type: 'REQUEST_UPDATE', title: 'Donation recorded – thank you! 🩸', message: 'Your donation was confirmed and added to your history.', link: '/donor/donations', readAt: daysAgo(115), createdAt: daysAgo(116) },
      { userId: recipientIn('Mumbai').user.id, type: 'SYSTEM', title: 'Welcome to LifeLink 👋', message: 'You can now search for donors and submit blood requests from your dashboard.', link: '/recipient/requests/new', readAt: daysAgo(150), createdAt: daysAgo(160) },
      { userId: meera.user.id, type: 'SYSTEM', title: 'Welcome to LifeLink 👋', message: 'Your donor profile is awaiting verification by our team. Once verified you will start receiving compatible requests.', link: '/donor/profile', createdAt: daysAgo(1) },
      { userId: admin.id, type: 'COMPLAINT', title: 'New complaint received', message: 'fake request: Phone number did not connect', link: '/admin/complaints', createdAt: daysAgo(2) },
    ],
  });

  const counts = {
    users: await prisma.user.count(), donors: await prisma.donorProfile.count(), requests: await prisma.bloodRequest.count(),
    donations: await prisma.donation.count(), complaints: await prisma.complaint.count(), activity: await prisma.activityLog.count(),
  };
  console.log('✔ Done:', counts);
  console.log('\n  Admin      admin@lifelink.test        Admin@12345');
  console.log('  Donor      donor@lifelink.test        Donor@12345');
  console.log('  Donor      pending.donor@lifelink.test Donor@12345   (awaiting verification)');
  console.log('  Recipient  recipient@lifelink.test    Recipient@12345\n');
}

main()
  .catch((err) => {
    console.error('Seeding failed:', err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
