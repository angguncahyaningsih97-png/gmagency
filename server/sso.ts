import crypto from 'crypto';

export const SSO_ISSUER = 'gmsolution.store';
export const SSO_AUDIENCE = 'console.gmsolution.store';
export const DEFAULT_SSO_CONSOLE_ORIGIN = 'https://console.gmsolution.store';
export const DEFAULT_SSO_SUPER_ADMIN_ROLE = 'super_admin';
export const SSO_TOKEN_TTL_SECONDS = 600; // 10 menit

export interface ConsoleSsoPayload {
  sub: string;
  email: string;
  name: string;
  role: string;
  iss: string;
  aud: string;
  iat: number;
  exp: number;
  jti: string;
}

export interface VerifyConsoleSsoResult {
  valid: boolean;
  status: number;
  error?: string;
  role?: string;
  user?: {
    name: string;
    email: string;
    role: string;
  };
}

export function getRequiredSuperAdminRole(rawRole?: string): string {
  const candidate = (rawRole ?? process.env.SSO_SUPER_ADMIN_ROLE ?? DEFAULT_SSO_SUPER_ADMIN_ROLE)
    .trim()
    .toLowerCase();
  return candidate || DEFAULT_SSO_SUPER_ADMIN_ROLE;
}

export function isExactSuperAdminRole(role: unknown, requiredRole?: string): boolean {
  if (typeof role !== 'string') return false;
  const normalized = role.trim().toLowerCase();
  if (!normalized) return false;
  return normalized === getRequiredSuperAdminRole(requiredRole);
}

export function resolveConsoleOrigin(rawOrigin?: string): string | null {
  const candidate = (rawOrigin ?? process.env.SSO_CONSOLE_ORIGIN ?? DEFAULT_SSO_CONSOLE_ORIGIN).trim();
  if (!candidate) return null;
  try {
    const parsed = new URL(candidate);
    const isLocalHost = parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1';
    if (parsed.protocol !== 'https:' && !(parsed.protocol === 'http:' && isLocalHost)) {
      return null;
    }
    return parsed.origin;
  } catch {
    return null;
  }
}

export function signConsoleSsoJwt(
  input: { sub: string; email: string; name: string; role: string },
  secret: string,
  nowSeconds: number = Math.floor(Date.now() / 1000)
): { token: string; payload: ConsoleSsoPayload } {
  const header = { alg: 'HS256', typ: 'JWT' };
  const payload: ConsoleSsoPayload = {
    sub: input.sub,
    email: input.email,
    name: input.name,
    role: input.role.trim().toLowerCase(),
    iss: SSO_ISSUER,
    aud: SSO_AUDIENCE,
    iat: nowSeconds,
    exp: nowSeconds + SSO_TOKEN_TTL_SECONDS,
    jti: crypto.randomUUID(),
  };

  const headerB64 = Buffer.from(JSON.stringify(header), 'utf8').toString('base64url');
  const payloadB64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const signingInput = `${headerB64}.${payloadB64}`;
  const signatureB64 = crypto
    .createHmac('sha256', secret)
    .update(signingInput)
    .digest('base64url');

  return {
    token: `${signingInput}.${signatureB64}`,
    payload,
  };
}

function decodeBase64UrlJson(segment: string): Record<string, unknown> | null {
  if (!segment || !/^[A-Za-z0-9_-]+$/.test(segment)) return null;
  try {
    const decoded = Buffer.from(segment, 'base64url').toString('utf8');
    const parsed = JSON.parse(decoded);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

export function verifyConsoleSsoJwt(
  token: unknown,
  secret: string,
  requiredRole?: string,
  nowSeconds: number = Math.floor(Date.now() / 1000)
): VerifyConsoleSsoResult {
  const denied = (status: number): VerifyConsoleSsoResult => ({
    valid: false,
    status,
    error: 'Akses khusus Super Admin',
  });

  if (typeof token !== 'string') return denied(401);
  const trimmed = token.trim();
  const parts = trimmed.split('.');
  if (parts.length !== 3) return denied(401);

  const [headerB64, payloadB64, signatureB64] = parts;
  if (!headerB64 || !payloadB64 || !signatureB64) return denied(401);

  const header = decodeBase64UrlJson(headerB64);
  if (!header || header.alg !== 'HS256') return denied(401);

  if (!/^[A-Za-z0-9_-]+$/.test(signatureB64)) return denied(401);

  const expectedSigBuf = crypto
    .createHmac('sha256', secret)
    .update(`${headerB64}.${payloadB64}`)
    .digest();
  const providedSigBuf = Buffer.from(signatureB64, 'base64url');

  if (expectedSigBuf.length !== providedSigBuf.length) return denied(401);
  if (!crypto.timingSafeEqual(expectedSigBuf, providedSigBuf)) return denied(401);

  const payload = decodeBase64UrlJson(payloadB64);
  if (!payload) return denied(401);

  if (payload.iss !== SSO_ISSUER || payload.aud !== SSO_AUDIENCE) return denied(401);
  if (typeof payload.exp !== 'number' || !Number.isFinite(payload.exp) || payload.exp <= nowSeconds) {
    return denied(401);
  }
  if (typeof payload.iat !== 'number' || !Number.isFinite(payload.iat) || payload.iat > nowSeconds + 60) {
    return denied(401);
  }

  const rawRole = typeof payload.role === 'string' ? payload.role.trim().toLowerCase() : '';
  if (!isExactSuperAdminRole(rawRole, requiredRole)) {
    return denied(403);
  }

  const name = typeof payload.name === 'string' ? payload.name.trim() : '';
  const email = typeof payload.email === 'string' ? payload.email.trim().toLowerCase() : '';

  return {
    valid: true,
    status: 200,
    role: rawRole,
    user: {
      name,
      email,
      role: rawRole,
    },
  };
}
