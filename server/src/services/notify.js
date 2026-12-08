import { prisma } from '../lib/prisma.js';

/** Creates one or many in-app notifications. `db` can be the prisma client or a transaction. */
export async function notify(db, rows) {
  const data = (Array.isArray(rows) ? rows : [rows]).map((r) => ({ type: 'SYSTEM', ...r }));
  if (data.length === 0) return;
  await db.notification.createMany({ data });
}

export async function logActivity(req, { userId, action, entity, entityId, detail }) {
  try {
    await prisma.activityLog.create({
      data: {
        userId: userId ?? req?.user?.id ?? null,
        action,
        entity: entity ?? null,
        entityId: entityId ?? null,
        detail: detail ? String(detail).slice(0, 300) : null,
        ip: req?.ip ?? null,
      },
    });
  } catch (err) {
    console.error('[activity] could not write log entry:', err.message); // never break a request because of logging
  }
}
