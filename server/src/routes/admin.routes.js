import { Router } from 'express';
import * as c from '../controllers/admin.controller.js';
import { validate } from '../middleware/validate.js';
import { idParam } from '../validators/common.js';
import {
  activityQuery,
  adminComplaintUpdateSchema,
  adminComplaintsQuery,
  adminDonorsQuery,
  adminRequestUpdateSchema,
  adminRequestsQuery,
  adminUsersQuery,
  analyticsQuery,
  userStatusSchema,
  verifyDonorSchema,
} from '../validators/schemas.js';

const r = Router();
r.get('/stats', c.stats);
r.get('/analytics', validate({ query: analyticsQuery }), c.analytics);

r.get('/users', validate({ query: adminUsersQuery }), c.listUsers);
r.get('/users/:id', validate({ params: idParam }), c.getUser);
r.patch('/users/:id/status', validate({ params: idParam, body: userStatusSchema }), c.setUserStatus);
r.delete('/users/:id', validate({ params: idParam }), c.deleteUser);

r.get('/donors', validate({ query: adminDonorsQuery }), c.listDonors);
r.post('/donors/:id/verify', validate({ params: idParam, body: verifyDonorSchema }), c.verifyDonor);

r.get('/requests', validate({ query: adminRequestsQuery }), c.listRequests);
r.get('/requests/:id', validate({ params: idParam }), c.getRequest);
r.patch('/requests/:id', validate({ params: idParam, body: adminRequestUpdateSchema }), c.updateRequest);

r.get('/complaints', validate({ query: adminComplaintsQuery }), c.listComplaints);
r.patch('/complaints/:id', validate({ params: idParam, body: adminComplaintUpdateSchema }), c.updateComplaint);

r.get('/activity', validate({ query: activityQuery }), c.listActivity);
export default r;
