// Creates server/.env from .env.example with a freshly generated JWT secret (only if .env is missing).
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { SERVER_ROOT } from '../src/config/dbUrl.js';

const envPath = path.join(SERVER_ROOT, '.env');
const examplePath = path.join(SERVER_ROOT, '.env.example');

if (fs.existsSync(envPath)) {
  console.log('✔ server/.env already exists – leaving it untouched.');
} else {
  const secret = crypto.randomBytes(48).toString('hex');
  const content = fs
    .readFileSync(examplePath, 'utf8')
    .replace('JWT_SECRET=replace-me-with-a-long-random-string', `JWT_SECRET=${secret}`);
  fs.writeFileSync(envPath, content, { mode: 0o600 });
  console.log('✔ Created server/.env with a new random JWT_SECRET.');
}
