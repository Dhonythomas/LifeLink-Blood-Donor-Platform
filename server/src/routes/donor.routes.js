import { Router } from 'express';
import * as c from '../controllers/donor.controller.js';
import { requireDonorProfile } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { idParam, pagination } from '../validators/common.js';
import { z } from 'zod';
import {
  availabilitySchema,
  consentSchema,
  donorProfileSchema,
  donorRequestsQuery,
  logDonationSchema,
  respondSchema,
} from '../validators/schemas.js';

const r = Router();
r.use(requireDonorProfile);

r.get('/dashboard', c.dashboard);
r.get('/profile', c.getProfile);
r.put('/profile', validate({ body: donorProfileSchema }), c.updateProfile);
r.patch('/availability', validate({ body: availabilitySchema }), c.setAvailability);

r.get('/requests', validate({ query: donorRequestsQuery }), c.listRequests);
r.post(
  '/requests/:requestId/respond',
  validate({ params: z.object({ requestId: z.string().min(1).max(40) }), body: respondSchema }),
  c.respond,
);
r.patch(
  '/matches/:matchId/consent',
  validate({ params: z.object({ matchId: z.string().min(1).max(40) }), body: consentSchema }),
  c.updateConsent,
);

r.get('/donations', validate({ query: z.object(pagination) }), c.listDonations);
r.post('/donations', validate({ body: logDonationSchema }), c.logDonation);
r.delete('/donations/:id', validate({ params: idParam }), c.deleteDonation);
export default r;
