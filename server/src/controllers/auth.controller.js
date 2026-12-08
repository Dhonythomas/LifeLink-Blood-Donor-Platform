import bcrypt from 'bcryptjs';
import { env } from '../config/env.js';
import { prisma } from '../lib/prisma.js';
import { AppError, forbidden, unauthorized } from '../lib/errors.js';
import { resolveLocation } from '../lib/geo.js';
import { clearAuthCookie, setAuthCookie, signToken } from '../middleware/auth.js';
import { logActivity, notify } from '../services/notify.js';
import { userDTO } from '../services/serializers.js';

// Compared against when an email is unknown so response time doesn't reveal which emails exist.
const DUMMY_HASH = bcrypt.hashSync('lifelink-dummy-password', 10);

export async function register(req, res) {
  const { name, email, password, phone, role, donor } = req.valid.body;

  if (await prisma.user.findUnique({ where: { email }, select: { id: true } })) {
    throw new AppError(409, 'An account with this email already exists.', { email: 'This email is already registered' });
  }

  const passwordHash = await bcrypt.hash(password, env.bcryptRounds);
  const profile =
    role === 'DONOR'
      ? {
          donorProfile: {
            create: {
              bloodGroup: donor.bloodGroup,
              dateOfBirth: donor.dateOfBirth,
              weightKg: donor.weightKg,
              city: donor.city,
              state: donor.state ?? null,
              area: donor.area ?? null,
              ...resolveLocation(donor),
              travelRadiusKm: donor.travelRadiusKm,
              lastDonationDate: donor.lastDonationDate ?? null,
              bio: donor.bio ?? null,
            },
          },
        }
      : {};

  const user = await prisma.user.create({
    data: { name, email, passwordHash, phone, role, lastLoginAt: new Date(), ...profile },
    include: { donorProfile: true },
  });

  await notify(prisma, {
    userId: user.id,
    type: 'SYSTEM',
    title: 'Welcome to LifeLink 👋',
    message:
      role === 'DONOR'
        ? 'Your donor profile is awaiting verification by our team. Once verified you will start receiving compatible requests.'
        : 'You can now search for donors and submit blood requests from your dashboard.',
    link: role === 'DONOR' ? '/donor/profile' : '/recipient/requests/new',
  });
  await logActivity(req, { userId: user.id, action: 'REGISTER', entity: 'User', entityId: user.id, detail: `${role} account created` });

  setAuthCookie(res, signToken(user));
  res.status(201).json({ user: userDTO(user) });
}

export async function login(req, res) {
  const { email, password } = req.valid.body;
  const user = await prisma.user.findUnique({ where: { email }, include: { donorProfile: true } });
  const valid = await bcrypt.compare(password, user?.passwordHash ?? DUMMY_HASH);

  if (!user || !valid) {
    await logActivity(req, { userId: user?.id, action: 'LOGIN_FAILED', detail: `Failed sign-in for ${email}` });
    throw unauthorized('Incorrect email or password.');
  }
  if (user.status !== 'ACTIVE') throw forbidden('Your account has been suspended. Please contact support.');

  await prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
  await logActivity(req, { userId: user.id, action: 'LOGIN', entity: 'User', entityId: user.id });

  setAuthCookie(res, signToken(user));
  res.json({ user: userDTO(user) });
}

export async function logout(req, res) {
  clearAuthCookie(res);
  res.json({ ok: true });
}

export async function me(req, res) {
  const unread = await prisma.notification.count({ where: { userId: req.user.id, readAt: null } });
  res.json({ user: userDTO(req.user), unreadNotifications: unread });
}

export async function updateAccount(req, res) {
  const { name, phone } = req.valid.body;
  const user = await prisma.user.update({
    where: { id: req.user.id },
    data: { name, phone },
    include: { donorProfile: true },
  });
  res.json({ user: userDTO(user) });
}

export async function changePassword(req, res) {
  const { currentPassword, newPassword } = req.valid.body;
  if (!(await bcrypt.compare(currentPassword, req.user.passwordHash))) {
    throw new AppError(422, 'Your current password is incorrect.', { currentPassword: 'Current password is incorrect' });
  }
  await prisma.user.update({
    where: { id: req.user.id },
    data: { passwordHash: await bcrypt.hash(newPassword, env.bcryptRounds) },
  });
  await logActivity(req, { action: 'PASSWORD_CHANGED', entity: 'User', entityId: req.user.id });
  res.json({ ok: true });
}
