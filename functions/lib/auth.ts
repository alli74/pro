import type { AdminRole, Env } from './types';

export interface AuthUserPayload {
  id: number;
  email: string;
  name: string;
  role: AdminRole;
  exp: number;
}

export type Permission =
  | 'overview:read'
  | 'products:manage'
  | 'categories:manage'
  | 'orders:manage'
  | 'customers:read'
  | 'inventory:manage'
  | 'homepage:manage'
  | 'cms:manage'
  | 'coupons:manage'
  | 'settings:manage'
  | 'users:manage'
  | 'reports:read';

const ROLE_PERMISSIONS: Record<AdminRole, Permission[]> = {
  super_admin: [
    'overview:read',
    'products:manage',
    'categories:manage',
    'orders:manage',
    'customers:read',
    'inventory:manage',
    'homepage:manage',
    'cms:manage',
    'coupons:manage',
    'settings:manage',
    'users:manage',
    'reports:read',
  ],
  admin: [
    'overview:read',
    'products:manage',
    'categories:manage',
    'orders:manage',
    'customers:read',
    'inventory:manage',
    'homepage:manage',
    'cms:manage',
    'coupons:manage',
    'settings:manage',
    'reports:read',
  ],
  order_manager: ['overview:read', 'orders:manage', 'customers:read', 'reports:read'],
  product_manager: ['overview:read', 'products:manage', 'categories:manage', 'inventory:manage', 'homepage:manage'],
};

export function hasPermission(role: AdminRole, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role]?.includes(permission) ?? false;
}

const encoder = new TextEncoder();
const decoder = new TextDecoder();

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function hexToBytes(hex: string): Uint8Array {
  const clean = hex.trim();
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function timingSafeEqualBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

export function timingSafeEqualStrings(a: string, b: string): boolean {
  return timingSafeEqualBytes(encoder.encode(a), encoder.encode(b));
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(b64u: string): Uint8Array {
  const pad = b64u.length % 4 === 0 ? '' : '='.repeat(4 - (b64u.length % 4));
  const b64 = b64u.replace(/-/g, '+').replace(/_/g, '/') + pad;
  const binary = atob(b64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

// Cloudflare Workers supports up to 100,000 PBKDF2 iterations via Web Crypto
const PBKDF2_ITERATIONS = 100000;

export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const keyMaterial = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits']);
  const derived = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt, iterations: PBKDF2_ITERATIONS, hash: 'SHA-256' },
    keyMaterial,
    256
  );
  return `pbkdf2:${PBKDF2_ITERATIONS}:${bytesToHex(salt)}:${bytesToHex(new Uint8Array(derived))}`;
}

export async function verifyPassword(password: string, storedHash: string): Promise<boolean> {
  const parts = storedHash.split(':');
  if (parts.length !== 4 || parts[0] !== 'pbkdf2') return false;
  const iterations = Math.min(PBKDF2_ITERATIONS, Math.max(1000, Number(parts[1]) || PBKDF2_ITERATIONS));
  const salt = hexToBytes(parts[2]);
  const expected = hexToBytes(parts[3]);
  const keyMaterial = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits']);
  const derived = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt, iterations, hash: 'SHA-256' },
    keyMaterial,
    expected.length * 8
  );
  return timingSafeEqualBytes(new Uint8Array(derived), expected);
}

let cachedHmacSecret: string | null = null;

export async function getHmacSecret(env: Env, db: D1Database): Promise<string> {
  if (env.SESSION_SECRET && env.SESSION_SECRET.trim()) {
    return env.SESSION_SECRET.trim();
  }
  if (cachedHmacSecret) return cachedHmacSecret;

  const row = await db
    .prepare('SELECT value_json FROM store_settings WHERE key = ?')
    .bind('auth_hmac_secret')
    .first<{ value_json: string }>();
  if (row?.value_json) {
    cachedHmacSecret = row.value_json;
    return cachedHmacSecret;
  }

  const generated = bytesToHex(crypto.getRandomValues(new Uint8Array(32)));
  await db
    .prepare(
      "INSERT INTO store_settings (key, value_json, updated_at) VALUES ('auth_hmac_secret', ?, datetime('now')) ON CONFLICT(key) DO NOTHING"
    )
    .bind(generated)
    .run();

  const persisted = await db
    .prepare('SELECT value_json FROM store_settings WHERE key = ?')
    .bind('auth_hmac_secret')
    .first<{ value_json: string }>();
  cachedHmacSecret = persisted?.value_json || generated;
  return cachedHmacSecret;
}

export async function signAuthToken(
  user: { id: number; email: string; name: string; role: AdminRole },
  secret: string
): Promise<string> {
  const payload: AuthUserPayload = {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    exp: Date.now() + 1000 * 60 * 60 * 24 * 7,
  };
  const payloadB64 = toBase64Url(encoder.encode(JSON.stringify(payload)));
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sigBuf = await crypto.subtle.sign('HMAC', key, encoder.encode(payloadB64));
  return `${payloadB64}.${toBase64Url(new Uint8Array(sigBuf))}`;
}

export async function verifyAuthToken(token: string, secret: string): Promise<AuthUserPayload | null> {
  try {
    const parts = token.split('.');
    if (parts.length !== 2) return null;
    const [payloadB64, sigB64] = parts;
    const key = await crypto.subtle.importKey(
      'raw',
      encoder.encode(secret),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['sign']
    );
    const expectedSig = new Uint8Array(await crypto.subtle.sign('HMAC', key, encoder.encode(payloadB64)));
    const actualSig = fromBase64Url(sigB64);
    if (!timingSafeEqualBytes(actualSig, expectedSig)) return null;

    const payload = JSON.parse(decoder.decode(fromBase64Url(payloadB64))) as AuthUserPayload;
    if (!payload.exp || Date.now() > payload.exp) return null;
    return payload;
  } catch {
    return null;
  }
}

export async function authenticateAdminRequest(
  request: Request,
  env: Env,
  db: D1Database,
  requiredPermission?: Permission
): Promise<{ user: AuthUserPayload } | { error: Response }> {
  const authHeader = request.headers.get('Authorization') || request.headers.get('authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return {
      error: jsonResponse({ error: 'Authentication required' }, 401),
    };
  }
  const token = authHeader.slice(7).trim();
  const secret = await getHmacSecret(env, db);
  const user = await verifyAuthToken(token, secret);
  if (!user) {
    return {
      error: jsonResponse({ error: 'Invalid or expired session' }, 401),
    };
  }
  if (user.id > 0) {
    const dbUser = await db
      .prepare('SELECT id, name, role, is_active FROM users WHERE id = ?')
      .bind(user.id)
      .first<{ id: number; name: string; role: AdminRole; is_active: number }>();
    if (!dbUser || !dbUser.is_active) {
      return {
        error: jsonResponse({ error: 'Account disabled or removed' }, 401),
      };
    }
    user.role = dbUser.role;
    user.name = dbUser.name;
  }
  if (requiredPermission && !hasPermission(user.role, requiredPermission)) {
    return {
      error: jsonResponse({ error: 'Insufficient permissions for this action' }, 403),
    };
  }
  return { user };
}

export function jsonResponse(data: unknown, status = 200, extraHeaders?: Record<string, string>): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'no-store',
      'X-13PlayX-Runtime': 'cloudflare-pages-d1',
      ...(extraHeaders || {}),
    },
  });
}
