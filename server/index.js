// AI Database Architect — Express server
// Serves the frontend as static files + JSON APIs for AI proxy, projects, reverse-engineering, validation.

import express from 'express';
import cors from 'cors';
import { rateLimit } from 'express-rate-limit';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import aiRouter from './routes/ai.js';
import projectsRouter from './routes/projects.js';
import reverseRouter from './routes/reverse.js';
import validateRouter from './routes/validate.js';

const __dir = dirname(fileURLToPath(import.meta.url));
const PORT  = process.env.PORT || 3000;

const app = express();

// ── Middleware ────────────────────────────────────────────────────────────────
app.use(cors({ origin: true, credentials: true }));
app.use(express.json({ limit: '4mb' }));
app.use(express.urlencoded({ extended: true }));

// Request logging middleware
app.use((req, res, next) => {
  console.log(`[${new Date().toISOString()}] ${req.method} ${req.url}`);
  next();
});

// Per-IP rate limits
const apiLimit = rateLimit({
  windowMs: 60 * 1000, max: 60,
  message: { error: 'Too many requests — try again in a minute.' },
  standardHeaders: true, legacyHeaders: false,
});
const aiLimit = rateLimit({
  windowMs: 60 * 1000, max: 15,
  message: { error: 'AI rate limit reached — wait a moment.' },
  standardHeaders: true, legacyHeaders: false,
});

// ── API Routes ────────────────────────────────────────────────────────────────
app.use('/api/ai',       aiLimit,  aiRouter);
app.use('/api/projects', apiLimit, projectsRouter);
app.use('/api/reverse',  apiLimit, reverseRouter);
app.use('/api/validate', apiLimit, validateRouter);

// Health check
app.get('/api/health', (_req, res) =>
  res.json({ ok: true, version: '1.0.0', time: new Date().toISOString() }));

// ── Serve frontend static files ───────────────────────────────────────────────
const STATIC = join(__dir, '..');
app.use(express.static(STATIC, {
  setHeaders: (res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
  }
}));
app.get('*', (_req, res) => res.sendFile(join(STATIC, 'index.html')));

// ── Start ─────────────────────────────────────────────────────────────────────
const server = app.listen(PORT, () => {
  console.log(`\n  AI Database Architect`);
  console.log(`  → http://localhost:${PORT}\n`);
});
// Keep connections alive long enough for slow local AI models (qwen3 can take 30-90 s)
server.setTimeout(420_000);       // inactivity timeout per socket
server.keepAliveTimeout = 420_000; // don't close keep-alive connections early
server.headersTimeout   = 420_000; // headers must arrive within this window
