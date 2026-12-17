/** Portal login: one admin from .env (PORTAL_ADMIN_EMAIL / PORTAL_ADMIN_PASSWORD), session = signed JWT in an HttpOnly cookie. */
import crypto from 'node:crypto';
import { NextFunction, Request, Response, Router } from 'express';
import jwt from 'jsonwebtoken';

const COOKIE = 'qa_session';
const HOURS = 12;
const need = (name: string) => { const v = process.env[name]; if (!v) throw new Error(`${name} is not set in .env (see .env.example)`); return v; };
/** Called at startup so a missing setting fails immediately with a clear message. */
export const assertAuthConfig = () => ['JWT_SECRET', 'ENCRYPTION_KEY', 'PORTAL_ADMIN_EMAIL', 'PORTAL_ADMIN_PASSWORD'].forEach(need);

export interface PortalUser { email: string; role: 'admin' }
const sameText = (a: string, b: string) => crypto.timingSafeEqual(crypto.createHash('sha256').update(a).digest(), crypto.createHash('sha256').update(b).digest());

export function currentUser(req: Request): PortalUser | undefined {
  const token = new RegExp(`(?:^|;\\s*)${COOKIE}=([^;]+)`).exec(req.headers.cookie || '')?.[1];
  if (!token) return undefined;
  try { const p = jwt.verify(token, need('JWT_SECRET'), { algorithms: ['HS256'] }) as PortalUser; return { email: p.email, role: p.role }; } catch { return undefined; }
}
export function requireAuth(req: Request, res: Response, next: NextFunction) {
  if (!currentUser(req)) return void res.status(401).json({ error: 'Not logged in', message: 'Sign in to continue.' });
  next();
}

export const authRouter = Router();
authRouter.post('/login', (req, res) => {
  const email = String(req.body?.email ?? '').trim().toLowerCase(), password = String(req.body?.password ?? '');
  const ok = [sameText(email, need('PORTAL_ADMIN_EMAIL').toLowerCase()), sameText(password, need('PORTAL_ADMIN_PASSWORD'))].every(Boolean);
  if (!ok) return void res.status(401).json({ error: 'Invalid email or password', message: 'Invalid email or password' });
  const user: PortalUser = { email, role: 'admin' };
  res.cookie(COOKIE, jwt.sign(user, need('JWT_SECRET'), { algorithm: 'HS256', expiresIn: `${HOURS}h` }), { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', maxAge: HOURS * 3600_000, path: '/' });
  res.json({ user });
});
authRouter.post('/logout', (_req, res) => { res.clearCookie(COOKIE, { path: '/' }); res.json({ ok: true }); });
authRouter.get('/me', requireAuth, (req, res) => void res.json({ user: currentUser(req) }));
/** Like /me but never 401s, so the dashboard can ask "is anyone signed in?" without a failed request. */
authRouter.get('/session', (req, res) => void res.json({ user: currentUser(req) ?? null }));
