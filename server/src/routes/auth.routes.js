import { Router } from 'express';
import * as c from '../controllers/auth.controller.js';
import { authenticate } from '../middleware/auth.js';
import { authLimiter } from '../middleware/security.js';
import { validate } from '../middleware/validate.js';
import { accountSchema, changePasswordSchema, loginSchema, registerSchema } from '../validators/schemas.js';

const r = Router();
r.post('/register', authLimiter, validate({ body: registerSchema }), c.register);
r.post('/login', authLimiter, validate({ body: loginSchema }), c.login);
r.post('/logout', c.logout);
r.get('/me', authenticate, c.me);
r.patch('/account', authenticate, validate({ body: accountSchema }), c.updateAccount);
r.post('/change-password', authenticate, authLimiter, validate({ body: changePasswordSchema }), c.changePassword);
export default r;
