import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import morgan from 'morgan';
import { env } from './config/env.js';
import { errorHandler, notFoundHandler } from './middleware/error.js';
import { apiLimiter, originGuard } from './middleware/security.js';
import api from './routes/index.js';

const clientDist = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'client', 'dist');

export function createApp() {
  const app = express();
  app.disable('x-powered-by');

  app.use(
    helmet({
      contentSecurityPolicy: {
        useDefaults: true,
        directives: { 'upgrade-insecure-requests': null }, // keep http://localhost working
      },
    }),
  );
  app.use(cors({ origin: env.clientOrigins, credentials: true }));
  if (env.nodeEnv !== 'test') app.use(morgan(env.isProd ? 'combined' : 'dev'));
  app.use(express.json({ limit: '100kb' }));
  app.use(cookieParser());

  app.use('/api', apiLimiter, originGuard, api);
  app.use('/api', notFoundHandler);

  // Serve the production React build (npm start) with SPA fallback.
  const indexFile = path.join(clientDist, 'index.html');
  if (env.serveClient && fs.existsSync(indexFile)) {
    app.use(express.static(clientDist, { index: false, maxAge: env.isProd ? '1h' : 0 }));
    app.use((req, res, next) => {
      if (req.method !== 'GET') return next();
      res.sendFile(indexFile);
    });
  }

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
