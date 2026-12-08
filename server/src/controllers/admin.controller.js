import { prisma } from '../lib/prisma.js';
import { BLOOD_GROUPS } from '../lib/blood.js';
import { checkEligibility } from '../lib/eligibility.js';
import { AppError, badRequest, notFound } from '../lib/errors.js';
import { pageMeta, publicName } from '../lib/utils.js';
import { logActivity, notify } from '../services/notify.js';
import { changeRequestStatus, expireOverdueRequests } from '../services/requests.js';
import { donationDTO, donorOwnDTO, matchCounts, requestDTO } from '../services/serializers.js';

const paging = (page, pageSize) => ({ skip: (page - 1) * pageSize, take: pageSize });
const daysAgo = (n) => new Date(Date.now() - n * 86_400_000);

// ---------------------------------------------------------------- overview
export async function stats(req, res) {
  await expireOverdueRequests();
  const w1 = daysAgo(7);
  const w2 = daysAgo(14);

  const [
    users, donors, recipients, admins, suspended, usersWeek, usersPrevWeek,
    donorsTotal, donorsVerified, donorsPending, donorsRejected, donorsAvailable,
    reqTotal, reqOpen, reqProgress, reqFulfilled, reqCancelled, reqExpired, reqCritical, reqFlagged, reqWeek, reqPrevWeek,
    complaintsOpen, complaintsReview, complaintsTotal,
    donationsTotal, donationsMonth, recentActivity,
  ] = await Promise.all([
    prisma.user.count(),
    prisma.user.count({ where: { role: 'DONOR' } }),
    prisma.user.count({ where: { role: 'RECIPIENT' } }),
    prisma.user.count({ where: { role: 'ADMIN' } }),
    prisma.user.count({ where: { status: 'SUSPENDED' } }),
    prisma.user.count({ where: { createdAt: { gte: w1 } } }),
    prisma.user.count({ where: { createdAt: { gte: w2, lt: w1 } } }),
    prisma.donorProfile.count(),
    prisma.donorProfile.count({ where: { verificationStatus: 'VERIFIED' } }),
    prisma.donorProfile.count({ where: { verificationStatus: 'PENDING' } }),
    prisma.donorProfile.count({ where: { verificationStatus: 'REJECTED' } }),
    prisma.donorProfile.count({ where: { isAvailable: true, verificationStatus: 'VERIFIED' } }),
    prisma.bloodRequest.count(),
    prisma.bloodRequest.count({ where: { status: 'OPEN' } }),
    prisma.bloodRequest.count({ where: { status: 'IN_PROGRESS' } }),
    prisma.bloodRequest.count({ where: { status: 'FULFILLED' } }),
    prisma.bloodRequest.count({ where: { status: 'CANCELLED' } }),
    prisma.bloodRequest.count({ where: { status: 'EXPIRED' } }),
    prisma.bloodRequest.count({ where: { urgency: 'CRITICAL', status: { in: ['OPEN', 'IN_PROGRESS'] } } }),
    prisma.bloodRequest.count({ where: { flagged: true } }),
    prisma.bloodRequest.count({ where: { createdAt: { gte: w1 } } }),
    prisma.bloodRequest.count({ where: { createdAt: { gte: w2, lt: w1 } } }),
    prisma.complaint.count({ where: { status: 'OPEN' } }),
    prisma.complaint.count({ where: { status: 'IN_REVIEW' } }),
    prisma.complaint.count(),
    prisma.donation.count(),
    prisma.donation.count({ where: { donatedAt: { gte: daysAgo(30) } } }),
    prisma.activityLog.findMany({ orderBy: { createdAt: 'desc' }, take: 8, include: { user: { select: { name: true, role: true } } } }),
  ]);

  const closedOut = reqFulfilled + reqExpired + reqCancelled;
  res.json({
    users: { total: users, donors, recipients, admins, suspended, newThisWeek: usersWeek, newLastWeek: usersPrevWeek },
    donors: { total: donorsTotal, verified: donorsVerified, pending: donorsPending, rejected: donorsRejected, available: donorsAvailable },
    requests: {
      total: reqTotal, open: reqOpen, inProgress: reqProgress, fulfilled: reqFulfilled, cancelled: reqCancelled,
      expired: reqExpired, criticalActive: reqCritical, flagged: reqFlagged, thisWeek: reqWeek, lastWeek: reqPrevWeek,
      fulfillmentRate: closedOut ? Math.round((reqFulfilled / closedOut) * 100) : 0,
    },
    complaints: { open: complaintsOpen, inReview: complaintsReview, total: complaintsTotal },
    donations: { total: donationsTotal, last30Days: donationsMonth },
    recentActivity: recentActivity.map((a) => ({
      id: a.id, action: a.action, detail: a.detail, createdAt: a.createdAt,
      user: a.user ? { name: a.user.name, role: a.user.role } : null,
    })),
  });
}

// --------------------------------------------------------------- analytics
function makeBuckets(days) {
  const end = new Date();
  const start = daysAgo(days);
  const unit = days <= 31 ? 'day' : days <= 120 ? 'week' : 'month';
  const iso = (d) => d.toISOString();

  const keyOf = (value) => {
    const d = new Date(value);
    if (unit === 'day') return iso(d).slice(0, 10);
    if (unit === 'month') return iso(d).slice(0, 7);
    const offset = (d.getUTCDay() + 6) % 7; // Monday-based weeks
    return iso(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - offset))).slice(0, 10);
  };
  const labelOf = (key) =>
    unit === 'month'
      ? new Date(`${key}-01T00:00:00Z`).toLocaleString('en', { month: 'short', year: '2-digit', timeZone: 'UTC' })
      : new Date(`${key}T00:00:00Z`).toLocaleString('en', { day: 'numeric', month: 'short', timeZone: 'UTC' });

  const keys = [];
  let cursor = unit === 'month' ? new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), 1)) : new Date(`${keyOf(start)}T00:00:00Z`);
  while (cursor <= end) {
    keys.push(keyOf(cursor));
    cursor =
      unit === 'month'
        ? new Date(Date.UTC(cursor.getUTCFullYear(), cursor.getUTCMonth() + 1, 1))
        : new Date(cursor.getTime() + (unit === 'week' ? 7 : 1) * 86_400_000);
  }
  return { keys, keyOf, labelOf, unit, start };
}

function series(buckets, zero) {
  const rows = buckets.keys.map((key) => ({ label: buckets.labelOf(key), ...zero }));
  const index = new Map(buckets.keys.map((k, i) => [k, i]));
  return {
    rows,
    add(date, field, n = 1) {
      const i = index.get(buckets.keyOf(date));
      if (i !== undefined) rows[i][field] += n;
    },
  };
}

const toNamedValues = (counts) => Object.entries(counts).map(([name, value]) => ({ name, value }));

export async function analytics(req, res) {
  const { days } = req.valid.query;
  const b = makeBuckets(days);
  const since = b.start;

  const [users, requests, donations, donorsByGroup, fundedRequests, cityDonors] = await Promise.all([
    prisma.user.findMany({ where: { createdAt: { gte: since }, role: { not: 'ADMIN' } }, select: { createdAt: true, role: true } }),
    prisma.bloodRequest.findMany({ where: { createdAt: { gte: since } }, select: { createdAt: true, status: true, urgency: true, bloodGroup: true, city: true } }),
    prisma.donation.findMany({ where: { donatedAt: { gte: since } }, select: { donatedAt: true } }),
    prisma.donorProfile.groupBy({ by: ['bloodGroup'], where: { verificationStatus: 'VERIFIED', isAvailable: true }, _count: { _all: true } }),
    prisma.bloodRequest.count({ where: { createdAt: { gte: since }, matches: { some: { status: { in: ['ACCEPTED', 'COMPLETED'] } } } } }),
    prisma.donorProfile.groupBy({ by: ['city'], where: { verificationStatus: 'VERIFIED' }, _count: { _all: true } }),
  ]);

  const registrations = series(b, { donors: 0, recipients: 0 });
  users.forEach((u) => registrations.add(u.createdAt, u.role === 'DONOR' ? 'donors' : 'recipients'));

  const requestTrend = series(b, { requests: 0, fulfilled: 0 });
  const donationTrend = series(b, { donations: 0 });
  donations.forEach((d) => donationTrend.add(d.donatedAt, 'donations'));

  const byStatus = {};
  const byUrgency = { NORMAL: 0, URGENT: 0, CRITICAL: 0 };
  const demand = Object.fromEntries(BLOOD_GROUPS.map((g) => [g, 0]));
  const byCity = {};
  for (const r of requests) {
    requestTrend.add(r.createdAt, 'requests');
    if (r.status === 'FULFILLED') requestTrend.add(r.createdAt, 'fulfilled');
    byStatus[r.status] = (byStatus[r.status] ?? 0) + 1;
    byUrgency[r.urgency] += 1;
    demand[r.bloodGroup] += 1;
    byCity[r.city] = (byCity[r.city] ?? 0) + 1;
  }
  const supply = Object.fromEntries(donorsByGroup.map((g) => [g.bloodGroup, g._count._all]));
  const donorsInCity = Object.fromEntries(cityDonors.map((c) => [c.city, c._count._all]));

  const fulfilled = byStatus.FULFILLED ?? 0;
  res.json({
    range: { days, unit: b.unit },
    totals: { newUsers: users.length, requests: requests.length, donations: donations.length, fulfilled },
    registrations: registrations.rows,
    requestTrend: requestTrend.rows,
    donationTrend: donationTrend.rows,
    byStatus: toNamedValues(byStatus),
    byUrgency: toNamedValues(byUrgency),
    demandSupply: BLOOD_GROUPS.map((g) => ({ group: g, requests: demand[g], donors: supply[g] ?? 0 })),
    topCities: Object.entries(byCity)
      .sort((a, c) => c[1] - a[1])
      .slice(0, 8)
      .map(([city, count]) => ({ city, requests: count, donors: donorsInCity[city] ?? 0 })),
    funnel: [
      { stage: 'Requests submitted', value: requests.length },
      { stage: 'Donor accepted', value: fundedRequests },
      { stage: 'Fulfilled', value: fulfilled },
    ],
  });
}

// ------------------------------------------------------------------- users
export async function listUsers(req, res) {
  const { q, role, status, page, pageSize } = req.valid.query;
  const where = {
    ...(role ? { role } : {}),
    ...(status ? { status } : {}),
    ...(q ? { OR: [{ name: { contains: q } }, { email: { contains: q.toLowerCase() } }, { phone: { contains: q } }] } : {}),
  };
  const [rows, total] = await Promise.all([
    prisma.user.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      ...paging(page, pageSize),
      select: {
        id: true, name: true, email: true, phone: true, role: true, status: true, createdAt: true, lastLoginAt: true,
        donorProfile: { select: { bloodGroup: true, city: true, verificationStatus: true } },
        _count: { select: { requests: true } },
      },
    }),
    prisma.user.count({ where }),
  ]);
  res.json({ data: rows.map(({ _count, ...u }) => ({ ...u, requestCount: _count.requests })), meta: pageMeta(total, page, pageSize) });
}

export async function getUser(req, res) {
  const user = await prisma.user.findUnique({
    where: { id: req.params.id },
    include: {
      donorProfile: { include: { donations: { orderBy: { donatedAt: 'desc' }, take: 10, include: { request: { select: { code: true } } } } } },
      requests: { orderBy: { createdAt: 'desc' }, take: 10, include: { matches: { select: { status: true } } } },
      complaintsAgainst: { orderBy: { createdAt: 'desc' }, take: 5, select: { id: true, subject: true, status: true, createdAt: true } },
      activities: { orderBy: { createdAt: 'desc' }, take: 10 },
    },
  });
  if (!user) throw notFound('User not found');
  res.json({
    user: {
      id: user.id, name: user.name, email: user.email, phone: user.phone, role: user.role, status: user.status,
      createdAt: user.createdAt, lastLoginAt: user.lastLoginAt,
      donorProfile: donorOwnDTO(user.donorProfile),
      donations: (user.donorProfile?.donations ?? []).map(donationDTO),
      requests: user.requests.map((r) => requestDTO(r, { matchCounts: matchCounts(r.matches) })),
      complaintsAgainst: user.complaintsAgainst,
      activities: user.activities.map((a) => ({ id: a.id, action: a.action, detail: a.detail, createdAt: a.createdAt })),
    },
  });
}

async function guardAdminTarget(req, user) {
  if (user.id === req.user.id) throw badRequest('You cannot change or delete your own account from here.');
  if (user.role === 'ADMIN') throw badRequest('Administrator accounts cannot be modified from the user list.');
}

export async function setUserStatus(req, res) {
  const user = await prisma.user.findUnique({ where: { id: req.params.id } });
  if (!user) throw notFound('User not found');
  await guardAdminTarget(req, user);
  const { status } = req.valid.body;
  const updated = await prisma.user.update({ where: { id: user.id }, data: { status } });
  await logActivity(req, { action: status === 'SUSPENDED' ? 'USER_SUSPENDED' : 'USER_REACTIVATED', entity: 'User', entityId: user.id, detail: user.email });
  res.json({ user: { id: updated.id, status: updated.status } });
}

export async function deleteUser(req, res) {
  const user = await prisma.user.findUnique({ where: { id: req.params.id } });
  if (!user) throw notFound('User not found');
  await guardAdminTarget(req, user);
  await prisma.user.delete({ where: { id: user.id } });
  await logActivity(req, { action: 'USER_DELETED', entity: 'User', entityId: user.id, detail: user.email });
  res.json({ ok: true });
}

// ------------------------------------------------------- donor verification
export async function listDonors(req, res) {
  const { verification, bloodGroup, q, page, pageSize } = req.valid.query;
  const where = {
    ...(verification !== 'ALL' ? { verificationStatus: verification } : {}),
    ...(bloodGroup ? { bloodGroup } : {}),
    ...(q ? { user: { OR: [{ name: { contains: q } }, { email: { contains: q.toLowerCase() } }] } } : {}),
  };
  const [rows, total] = await Promise.all([
    prisma.donorProfile.findMany({
      where,
      orderBy: [{ createdAt: 'asc' }],
      ...paging(page, pageSize),
      include: { user: { select: { id: true, name: true, email: true, phone: true, status: true } }, _count: { select: { donations: true } } },
    }),
    prisma.donorProfile.count({ where }),
  ]);
  res.json({
    data: rows.map((p) => ({
      ...donorOwnDTO(p),
      user: p.user,
      totalDonations: p._count.donations,
    })),
    meta: pageMeta(total, page, pageSize),
  });
}

export async function verifyDonor(req, res) {
  const { decision, note } = req.valid.body;
  const profile = await prisma.donorProfile.findUnique({ where: { id: req.params.id }, include: { user: true } });
  if (!profile) throw notFound('Donor profile not found');
  if (decision === 'REJECTED' && !note) {
    throw new AppError(422, 'Please add a note explaining why the profile was rejected.', { note: 'A reason is required' });
  }

  const updated = await prisma.donorProfile.update({
    where: { id: profile.id },
    data: {
      verificationStatus: decision,
      verificationNote: note ?? null,
      verifiedAt: decision === 'VERIFIED' ? new Date() : null,
      verifiedById: decision === 'PENDING' ? null : req.user.id,
    },
  });

  const messages = {
    VERIFIED: ['Your donor profile is verified ✅', 'You can now receive and accept compatible blood requests. Thank you for joining LifeLink!'],
    REJECTED: ['Your donor profile needs changes', `Reason: ${note}. Update your profile and it will be reviewed again.`],
    PENDING: ['Your donor profile is under review', 'An administrator moved your profile back to review.'],
  };
  await notify(prisma, { userId: profile.userId, type: 'VERIFICATION', title: messages[decision][0], message: messages[decision][1], link: '/donor/profile' });
  await logActivity(req, { action: `DONOR_${decision}`, entity: 'DonorProfile', entityId: profile.id, detail: profile.user.email });
  res.json({ profile: donorOwnDTO(updated) });
}

// ---------------------------------------------------------------- requests
export async function listRequests(req, res) {
  await expireOverdueRequests();
  const { status, urgency, bloodGroup, flagged, q, page, pageSize } = req.valid.query;
  const where = {
    ...(status ? { status } : {}),
    ...(urgency ? { urgency } : {}),
    ...(bloodGroup ? { bloodGroup } : {}),
    ...(flagged ? { flagged: true } : {}),
    ...(q
      ? { OR: [{ patientName: { contains: q } }, { hospitalName: { contains: q } }, { city: { contains: q } }, { code: { contains: q.toUpperCase() } }] }
      : {}),
  };
  const [rows, total] = await Promise.all([
    prisma.bloodRequest.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      ...paging(page, pageSize),
      include: { requester: { select: { id: true, name: true, email: true } }, matches: { select: { status: true } } },
    }),
    prisma.bloodRequest.count({ where }),
  ]);
  res.json({
    data: rows.map(({ requester, matches, ...r }) => requestDTO(r, { requester, matchCounts: matchCounts(matches) })),
    meta: pageMeta(total, page, pageSize),
  });
}

export async function getRequest(req, res) {
  const request = await prisma.bloodRequest.findUnique({
    where: { id: req.params.id },
    include: {
      requester: { select: { id: true, name: true, email: true, phone: true } },
      matches: { include: { donor: { include: { user: { select: { name: true } } } } }, orderBy: { updatedAt: 'desc' } },
      complaints: { select: { id: true, subject: true, status: true } },
    },
  });
  if (!request) throw notFound('Request not found');
  const { requester, matches, complaints, ...rest } = request;
  res.json({
    request: requestDTO(rest, {
      requester,
      matchCounts: matchCounts(matches),
      complaints,
      matches: matches.map((m) => ({
        id: m.id, status: m.status, source: m.source, shareContact: m.shareContact, respondedAt: m.respondedAt,
        donor: { id: m.donor.id, displayName: publicName(m.donor.user.name), bloodGroup: m.donor.bloodGroup, city: m.donor.city },
      })),
    }),
  });
}

export async function updateRequest(req, res) {
  const { status, flagged, adminNote } = req.valid.body;
  const request = await prisma.bloodRequest.findUnique({ where: { id: req.params.id } });
  if (!request) throw notFound('Request not found');

  const updated = await prisma.$transaction(async (tx) => {
    let current = request;
    if (flagged !== undefined || adminNote !== undefined) {
      current = await tx.bloodRequest.update({
        where: { id: request.id },
        data: { ...(flagged !== undefined ? { flagged } : {}), ...(adminNote !== undefined ? { adminNote } : {}) },
      });
    }
    if (status && status !== current.status) current = await changeRequestStatus(tx, current, status, { by: 'admin' });
    return current;
  });
  await logActivity(req, {
    action: 'ADMIN_REQUEST_UPDATED', entity: 'BloodRequest', entityId: request.id,
    detail: `${request.code}${status ? ` → ${status}` : ''}${flagged !== undefined ? (flagged ? ' flagged' : ' unflagged') : ''}`,
  });
  res.json({ request: requestDTO(updated) });
}

// -------------------------------------------------------------- complaints
export async function listComplaints(req, res) {
  const { status, category, q, page, pageSize } = req.valid.query;
  const where = {
    ...(status ? { status } : {}),
    ...(category ? { category } : {}),
    ...(q ? { OR: [{ subject: { contains: q } }, { description: { contains: q } }] } : {}),
  };
  const [rows, total] = await Promise.all([
    prisma.complaint.findMany({
      where,
      orderBy: [{ createdAt: 'desc' }],
      ...paging(page, pageSize),
      include: {
        reporter: { select: { id: true, name: true, email: true, role: true } },
        targetUser: { select: { id: true, name: true, email: true, role: true, status: true } },
        request: { select: { id: true, code: true } },
      },
    }),
    prisma.complaint.count({ where }),
  ]);
  res.json({ data: rows, meta: pageMeta(total, page, pageSize) });
}

export async function updateComplaint(req, res) {
  const { status, adminResponse } = req.valid.body;
  const complaint = await prisma.complaint.findUnique({ where: { id: req.params.id }, include: { reporter: { select: { role: true } } } });
  if (!complaint) throw notFound('Complaint not found');
  const closing = ['RESOLVED', 'DISMISSED'].includes(status);
  if (closing && !adminResponse && !complaint.adminResponse) {
    throw new AppError(422, 'Please write a response before closing the complaint.', { adminResponse: 'A response is required' });
  }

  const updated = await prisma.complaint.update({
    where: { id: complaint.id },
    data: {
      status,
      adminResponse: adminResponse ?? complaint.adminResponse,
      resolvedById: closing ? req.user.id : null,
      resolvedAt: closing ? new Date() : null,
    },
  });
  await notify(prisma, {
    userId: complaint.reporterId,
    type: 'COMPLAINT',
    title: `Your complaint is ${status.replace('_', ' ').toLowerCase()}`,
    message: adminResponse ? `Response from the team: ${adminResponse}` : `Status updated for “${complaint.subject}”.`,
    link: `/${complaint.reporter.role.toLowerCase()}/support`,
  });
  await logActivity(req, { action: 'COMPLAINT_UPDATED', entity: 'Complaint', entityId: complaint.id, detail: `→ ${status}` });
  res.json({ complaint: updated });
}

// ---------------------------------------------------------------- activity
export async function listActivity(req, res) {
  const { action, q, page, pageSize } = req.valid.query;
  const where = {
    ...(action ? { action: { contains: action.toUpperCase() } } : {}),
    ...(q ? { OR: [{ detail: { contains: q } }, { user: { name: { contains: q } } }, { user: { email: { contains: q.toLowerCase() } } }] } : {}),
  };
  const [rows, total] = await Promise.all([
    prisma.activityLog.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      ...paging(page, pageSize),
      include: { user: { select: { name: true, email: true, role: true } } },
    }),
    prisma.activityLog.count({ where }),
  ]);
  res.json({
    data: rows.map((a) => ({ id: a.id, action: a.action, entity: a.entity, detail: a.detail, ip: a.ip, createdAt: a.createdAt, user: a.user })),
    meta: pageMeta(total, page, pageSize),
  });
}
