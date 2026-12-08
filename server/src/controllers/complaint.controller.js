import { prisma } from '../lib/prisma.js';
import { badRequest, notFound } from '../lib/errors.js';
import { logActivity, notify } from '../services/notify.js';

export async function create(req, res) {
  const { category, subject, description, requestId, donorId } = req.valid.body;
  let targetUserId = null;
  let linkedRequestId = null;

  if (requestId) {
    const request = await prisma.bloodRequest.findUnique({ where: { id: requestId } });
    if (!request) throw notFound('The request you are reporting was not found');
    linkedRequestId = request.id;
    targetUserId = request.requesterId;
  }
  if (donorId) {
    const donor = await prisma.donorProfile.findUnique({ where: { id: donorId } });
    if (!donor) throw notFound('The donor you are reporting was not found');
    targetUserId = donor.userId;
  }
  if (targetUserId === req.user.id) throw badRequest('You cannot file a complaint about yourself.');

  const complaint = await prisma.complaint.create({
    data: { reporterId: req.user.id, targetUserId, requestId: linkedRequestId, category, subject, description },
  });
  await logActivity(req, { action: 'COMPLAINT_FILED', entity: 'Complaint', entityId: complaint.id, detail: `${category}: ${subject}` });

  const admins = await prisma.user.findMany({ where: { role: 'ADMIN', status: 'ACTIVE' }, select: { id: true } });
  await notify(
    prisma,
    admins.map((a) => ({
      userId: a.id,
      type: 'COMPLAINT',
      title: 'New complaint received',
      message: `${category.replace('_', ' ').toLowerCase()}: ${subject}`,
      link: '/admin/complaints',
    })),
  );
  res.status(201).json({ complaint });
}

export async function mine(req, res) {
  const complaints = await prisma.complaint.findMany({
    where: { reporterId: req.user.id },
    orderBy: { createdAt: 'desc' },
    select: {
      id: true, category: true, subject: true, description: true, status: true,
      adminResponse: true, createdAt: true, resolvedAt: true, request: { select: { code: true } },
    },
  });
  res.json({ data: complaints });
}
