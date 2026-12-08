import { Router } from 'express';
import { z } from 'zod';
import * as notifications from '../controllers/notification.controller.js';
import * as complaints from '../controllers/complaint.controller.js';
import { meta, publicStats } from '../controllers/public.controller.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { idParam } from '../validators/common.js';
import { complaintSchema, notificationsQuery } from '../validators/schemas.js';
import authRoutes from './auth.routes.js';
import adminRoutes from './admin.routes.js';
import donorRoutes from './donor.routes.js';
import recipientRoutes from './recipient.routes.js';

const api = Router();

// ---- public
api.get('/health', (req, res) => res.json({ status: 'ok', time: new Date().toISOString() }));
api.get('/meta', meta);
api.get('/public/stats', publicStats);
api.use('/auth', authRoutes);

// ---- any signed-in user
const notifRoutes = Router();
notifRoutes.get('/', validate({ query: notificationsQuery }), notifications.list);
notifRoutes.get('/unread-count', notifications.unreadCount);
notifRoutes.post('/read-all', notifications.markAllRead);
notifRoutes.patch('/:id/read', validate({ params: idParam }), notifications.markRead);
notifRoutes.delete('/:id', validate({ params: idParam }), notifications.remove);
api.use('/notifications', authenticate, notifRoutes);

const complaintRoutes = Router();
complaintRoutes.post('/', validate({ body: complaintSchema }), complaints.create);
complaintRoutes.get('/mine', complaints.mine);
api.use('/complaints', authenticate, requireRole('DONOR', 'RECIPIENT'), complaintRoutes);

// ---- role-restricted
api.use('/donor', authenticate, requireRole('DONOR'), donorRoutes);
api.use('/recipient', authenticate, requireRole('RECIPIENT'), recipientRoutes);
api.use('/admin', authenticate, requireRole('ADMIN'), adminRoutes);

export default api;
