import { Router } from 'express';
import { z } from 'zod';
import * as c from '../controllers/recipient.controller.js';
import { validate } from '../middleware/validate.js';
import { idParam } from '../validators/common.js';
import {
  bloodRequestSchema,
  bloodRequestUpdateSchema,
  completeMatchSchema,
  donorSearchQuery,
  inviteSchema,
  recipientRequestsQuery,
} from '../validators/schemas.js';

const r = Router();
const matchParams = z.object({ id: z.string().min(1).max(40), matchId: z.string().min(1).max(40) });

r.get('/dashboard', c.dashboard);

r.get('/donors', validate({ query: donorSearchQuery }), c.searchDonors);
r.post(
  '/donors/:donorId/invite',
  validate({ params: z.object({ donorId: z.string().min(1).max(40) }), body: inviteSchema }),
  c.inviteDonor,
);

r.post('/requests', validate({ body: bloodRequestSchema }), c.createRequest);
r.get('/requests', validate({ query: recipientRequestsQuery }), c.listRequests);
r.get('/requests/:id', validate({ params: idParam }), c.getRequest);
r.patch('/requests/:id', validate({ params: idParam, body: bloodRequestUpdateSchema }), c.updateRequest);
r.post('/requests/:id/cancel', validate({ params: idParam }), c.cancelRequest);
r.post('/requests/:id/fulfill', validate({ params: idParam }), c.fulfillRequest);
r.post('/requests/:id/matches/:matchId/donated', validate({ params: matchParams, body: completeMatchSchema }), c.markDonated);
export default r;
