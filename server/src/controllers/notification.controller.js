import { prisma } from '../lib/prisma.js';
import { notFound } from '../lib/errors.js';
import { pageMeta } from '../lib/utils.js';
import { notificationDTO } from '../services/serializers.js';

export async function list(req, res) {
  const { unreadOnly, page, pageSize } = req.valid.query;
  const where = { userId: req.user.id, ...(unreadOnly ? { readAt: null } : {}) };
  const [rows, total, unread] = await Promise.all([
    prisma.notification.findMany({ where, orderBy: { createdAt: 'desc' }, skip: (page - 1) * pageSize, take: pageSize }),
    prisma.notification.count({ where }),
    prisma.notification.count({ where: { userId: req.user.id, readAt: null } }),
  ]);
  res.json({ data: rows.map(notificationDTO), meta: { ...pageMeta(total, page, pageSize), unread } });
}

export async function unreadCount(req, res) {
  res.json({ unread: await prisma.notification.count({ where: { userId: req.user.id, readAt: null } }) });
}

export async function markRead(req, res) {
  const { count } = await prisma.notification.updateMany({
    where: { id: req.params.id, userId: req.user.id, readAt: null },
    data: { readAt: new Date() },
  });
  if (!count) {
    const exists = await prisma.notification.findFirst({ where: { id: req.params.id, userId: req.user.id }, select: { id: true } });
    if (!exists) throw notFound('Notification not found');
  }
  res.json({ ok: true });
}

export async function markAllRead(req, res) {
  await prisma.notification.updateMany({ where: { userId: req.user.id, readAt: null }, data: { readAt: new Date() } });
  res.json({ ok: true });
}

export async function remove(req, res) {
  const { count } = await prisma.notification.deleteMany({ where: { id: req.params.id, userId: req.user.id } });
  if (!count) throw notFound('Notification not found');
  res.json({ ok: true });
}
