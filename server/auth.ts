import crypto from 'node:crypto';
import type { Request, Response, NextFunction } from 'express';
import { loadDatabase, saveDatabase } from './db.ts';

const EPHEMERAL_SESSION_SECRET = crypto.randomBytes(32).toString('hex');

function getSessionSecret(): string {
  return process.env.SESSION_SECRET || EPHEMERAL_SESSION_SECRET;
}

export interface AdminTokenPayload {
  sub: string;
  role: 'admin';
  iat: number;
  exp: number;
}

export function getAdminAuthStatus(): {
  configuredViaEnv: boolean;
  needsInitialClaim: boolean;
} {
  const envPasscode = (process.env.ADMIN_PASSCODE || '').trim();
  if (envPasscode.length > 0) {
    return { configuredViaEnv: true, needsInitialClaim: false };
  }
  const db = loadDatabase();
  return {
    configuredViaEnv: false,
    needsInitialClaim: db.adminCredential === null,
  };
}

function hashPasscode(passcode: string, salt: string): string {
  return crypto.scryptSync(passcode, salt, 64).toString('hex');
}

export function claimInitialAdminPasscode(passcode: string): boolean {
  const status = getAdminAuthStatus();
  if (status.configuredViaEnv || !status.needsInitialClaim) {
    return false;
  }
  const db = loadDatabase();
  const salt = crypto.randomBytes(16).toString('hex');
  const passcodeHash = hashPasscode(passcode, salt);
  db.adminCredential = {
    passcodeHash,
    salt,
    claimedAt: new Date().toISOString(),
  };
  saveDatabase(db);
  return true;
}

export function verifyAdminPasscode(passcode: string): boolean {
  const envPasscode = (process.env.ADMIN_PASSCODE || '').trim();
  if (envPasscode.length > 0) {
    const a = Buffer.from(passcode, 'utf8');
    const b = Buffer.from(envPasscode, 'utf8');
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
  }
  const db = loadDatabase();
  if (!db.adminCredential) return false;
  const computedHex = hashPasscode(passcode, db.adminCredential.salt);
  const a = Buffer.from(computedHex, 'hex');
  const b = Buffer.from(db.adminCredential.passcodeHash, 'hex');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function signAdminToken(adminLabel = 'Municipal Coordinator'): string {
  const now = Math.floor(Date.now() / 1000);
  const payload: AdminTokenPayload = {
    sub: adminLabel,
    role: 'admin',
    iat: now,
    exp: now + 60 * 60 * 8, // 8 hours
  };
  const encodedPayload = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const signature = crypto
    .createHmac('sha256', getSessionSecret())
    .update(encodedPayload)
    .digest('base64url');
  return `${encodedPayload}.${signature}`;
}

export function verifyAdminToken(token: string): AdminTokenPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encodedPayload, signature] = parts;
  const expectedSig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(encodedPayload)
    .digest('base64url');

  const sigBuf = Buffer.from(signature, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expectedBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) return null;

  try {
    const decoded = JSON.parse(
      Buffer.from(encodedPayload, 'base64url').toString('utf8')
    ) as AdminTokenPayload;
    if (decoded.role !== 'admin') return null;
    const now = Math.floor(Date.now() / 1000);
    if (decoded.exp < now) return null;
    return decoded;
  } catch {
    return null;
  }
}

export interface AuthenticatedRequest extends Request {
  adminUser?: AdminTokenPayload;
}

export function requireAdmin(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): void {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({
      error: 'Administrator authorization required. Please sign in on the Admin Dashboard.',
    });
    return;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  const payload = verifyAdminToken(token);
  if (!payload) {
    res.status(401).json({
      error: 'Administrator session is invalid or expired. Please sign in again.',
    });
    return;
  }
  req.adminUser = payload;
  next();
}
