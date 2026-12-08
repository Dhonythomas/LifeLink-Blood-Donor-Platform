import { prisma } from '../lib/prisma.js';
import { AUTO_MATCH_LIMIT, CLOSED_REQUEST_STATUSES, ACTIVE_REQUEST_STATUSES } from '../lib/constants.js';
import { resolveLocation } from '../lib/geo.js';
import { randomCode } from '../lib/utils.js';
import { findMatchingDonors } from './matching.js';
import { notify } from './notify.js';

async function uniqueCode(db) {
  for (let i = 0; i < 8; i++) {
    const code = randomCode('LL');
    if (!(await db.bloodRequest.findUnique({ where: { code }, select: { id: true } }))) return code;
  }
  return randomCode('LL', 8);
}

/** Creates a blood request and automatically notifies compatible, nearby, verified donors. */
export async function createBloodRequest(user, input) {
  const location = resolveLocation({ city: input.city, latitude: input.latitude, longitude: input.longitude });
  const code = await uniqueCode(prisma);

  const request = await prisma.bloodRequest.create({
    data: {
      code,
      requesterId: user.id,
      patientName: input.patientName,
      bloodGroup: input.bloodGroup,
      units: input.units,
      urgency: input.urgency,
      hospitalName: input.hospitalName,
      hospitalAddress: input.hospitalAddress ?? null,
      city: input.city,
      latitude: location.latitude,
      longitude: location.longitude,
      contactName: input.contactName,
      contactPhone: input.contactPhone,
      neededBy: input.neededBy ?? null,
      notes: input.notes ?? null,
    },
  });

  const matches = await findMatchingDonors(request, { limit: AUTO_MATCH_LIMIT[request.urgency] });
  if (matches.length) {
    await prisma.requestMatch.createMany({
      data: matches.map((m) => ({ requestId: request.id, donorId: m.donor.id, source: 'AUTO' })),
    });
    await notify(
      prisma,
      matches.map((m) => ({
        userId: m.donor.userId,
        type: 'REQUEST_MATCH',
        title: `${request.urgency === 'CRITICAL' ? '🚨 ' : ''}${request.bloodGroup} blood needed in ${request.city}`,
        message: `${request.units} unit(s) needed at ${request.hospitalName}. You are a compatible donor – open the request to respond.`,
        link: '/donor/requests',
      })),
    );
  }
  return { request, matchedCount: matches.length };
}

/** Cancels every pending / accepted response of a request that has just been closed. */
async function closeOpenMatches(db, request, reason) {
  const open = await db.requestMatch.findMany({
    where: { requestId: request.id, status: { in: ['PENDING', 'ACCEPTED'] } },
    include: { donor: { select: { userId: true } } },
  });
  if (open.length === 0) return;
  await db.requestMatch.updateMany({
    where: { id: { in: open.map((m) => m.id) } },
    data: { status: 'CANCELLED' },
  });
  await notify(
    db,
    open.map((m) => ({
      userId: m.donor.userId,
      type: 'REQUEST_UPDATE',
      title: `Request ${request.code} closed`,
      message: `${reason} Thank you for being ready to help.`,
      link: '/donor/requests',
    })),
  );
}

/**
 * Recomputes OPEN / IN_PROGRESS / FULFILLED from the donor responses.
 * Terminal states (FULFILLED, CANCELLED, EXPIRED) are never changed here.
 */
export async function syncRequestStatus(db, requestId) {
  const request = await db.bloodRequest.findUnique({
    where: { id: requestId },
    include: { matches: { select: { status: true } } },
  });
  if (!request || CLOSED_REQUEST_STATUSES.includes(request.status)) return request;

  const completed = request.matches.filter((m) => m.status === 'COMPLETED').length;
  const accepted = request.matches.filter((m) => m.status === 'ACCEPTED').length;

  let next = 'OPEN';
  if (completed >= request.units) next = 'FULFILLED';
  else if (accepted + completed > 0) next = 'IN_PROGRESS';
  if (next === request.status) return request;

  const updated = await db.bloodRequest.update({
    where: { id: requestId },
    data: { status: next, ...(next === 'FULFILLED' ? { fulfilledAt: new Date() } : {}) },
  });
  if (next === 'FULFILLED') {
    await closeOpenMatches(db, updated, 'The requested units have been collected.');
    await notify(db, {
      userId: updated.requesterId,
      type: 'REQUEST_UPDATE',
      title: `Request ${updated.code} fulfilled`,
      message: 'All required units have been donated. We hope the patient recovers soon.',
      link: `/recipient/requests/${updated.id}`,
    });
  }
  return updated;
}

/** Moves a request to a terminal (or re-opened) status with the right side effects. */
export async function changeRequestStatus(db, request, status, { by = 'owner' } = {}) {
  if (status === request.status) return request;

  if (status === 'CANCELLED' || status === 'FULFILLED' || status === 'EXPIRED') {
    const updated = await db.bloodRequest.update({
      where: { id: request.id },
      data: { status, ...(status === 'FULFILLED' ? { fulfilledAt: new Date() } : {}) },
    });
    const reasons = {
      CANCELLED: by === 'admin' ? 'The request was closed by an administrator.' : 'The requester cancelled this request.',
      FULFILLED: 'The patient’s blood requirement has been met.',
      EXPIRED: 'The request has expired.',
    };
    await closeOpenMatches(db, updated, reasons[status]);
    if (by === 'admin') {
      await notify(db, {
        userId: updated.requesterId,
        type: 'REQUEST_UPDATE',
        title: `Request ${updated.code} marked ${status.toLowerCase()}`,
        message: 'An administrator updated the status of your request.',
        link: `/recipient/requests/${updated.id}`,
      });
    }
    return updated;
  }

  // Re-opening: let the donor responses decide between OPEN and IN_PROGRESS.
  await db.bloodRequest.update({ where: { id: request.id }, data: { status: 'OPEN', fulfilledAt: null } });
  return syncRequestStatus(db, request.id);
}

/** Marks an accepted donor as having donated: records the donation and updates the request. */
export async function completeMatch(request, match, donatedAt) {
  return prisma.$transaction(async (tx) => {
    const when = donatedAt ?? new Date();
    await tx.requestMatch.update({ where: { id: match.id }, data: { status: 'COMPLETED', completedAt: new Date() } });
    await tx.donation.create({
      data: {
        donorId: match.donorId,
        requestId: request.id,
        donatedAt: when,
        units: 1,
        bloodGroup: match.donor.bloodGroup,
        location: request.hospitalName,
        source: 'REQUEST',
        confirmed: true,
      },
    });
    if (!match.donor.lastDonationDate || match.donor.lastDonationDate < when) {
      await tx.donorProfile.update({ where: { id: match.donorId }, data: { lastDonationDate: when } });
    }
    await notify(tx, {
      userId: match.donor.userId,
      type: 'REQUEST_UPDATE',
      title: 'Donation recorded – thank you! 🩸',
      message: `Your donation for request ${request.code} was confirmed and added to your history.`,
      link: '/donor/donations',
    });
    return syncRequestStatus(tx, request.id);
  });
}

/** Marks overdue open requests as expired. Called periodically and before listing requests. */
export async function expireOverdueRequests() {
  const overdue = await prisma.bloodRequest.findMany({
    where: { status: { in: ACTIVE_REQUEST_STATUSES }, neededBy: { lt: new Date() } },
  });
  for (const request of overdue) {
    await prisma.$transaction(async (tx) => {
      await changeRequestStatus(tx, request, 'EXPIRED');
      await notify(tx, {
        userId: request.requesterId,
        type: 'REQUEST_UPDATE',
        title: `Request ${request.code} expired`,
        message: 'The required-by time has passed. You can submit a new request if blood is still needed.',
        link: `/recipient/requests/${request.id}`,
      });
    });
  }
  return overdue.length;
}
