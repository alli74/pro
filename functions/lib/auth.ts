import {
  ALL_PERMISSION_KEYS,
  hasAnyPermission,
  resolveEffectivePermissions,
  sanitizePermissionList,
  sanitizePermissionOverrides,
} from '../../src/lib/rbac';
import type {
  CustomRoleDefinition,
  PermissionKey,
  PermissionOverrides,
  SecurityAuditLog,
} from '../../src/types';
import type { AdminRole, Env } from './types';

export interface AuthUserPayload {
  id: number;
  email: string;
  name: string;
  role: AdminRole;
  custom_role_id?: string | null;
  permission_overrides?: PermissionOverrides;
  permissions?: PermissionKey[];
  iat?: number;
  exp: number;
}

export async function loadCustomRolesFromD1(db: D1Database): Promise<CustomRoleDefinition[]> {
  try {
    const res = await db
      .prepare('SELECT id, name, name_ar, description, description_ar, permissions_json, is_system, created_at, updated_at FROM custom_roles ORDER BY created_at ASC')
      .all<Record<string, unknown>>();
    return (res.results || []).map((r) => {
      let perms: PermissionKey[] = [];
      try {
        perms = sanitizePermissionList(JSON.parse(String(r.permissions_json || '[]')));
      } catch {
        perms = [];
      }
      return {
        id: String(r.id),
        name: String(r.name || ''),
        name_ar: String(r.name_ar || r.name || ''),
        description: String(r.description || ''),
        description_ar: String(r.description_ar || r.description || ''),
        permissions: perms,
        is_system: Boolean(Number(r.is_system || 0)),
        created_at: String(r.created_at || ''),
        updated_at: String(r.updated_at || ''),
      };
    });
  } catch {
    return [];
  }
}

export function parsePermissionOverridesJson(raw: unknown): PermissionOverrides {
  if (!raw) return { granted: [], revoked: [] };
  if (typeof raw === 'string') {
    try {
      return sanitizePermissionOverrides(JSON.parse(raw));
    } catch {
      return { granted: [], revoked: [] };
    }
  }
  return sanitizePermissionOverrides(raw);
}

export async function logSecurityAuditD1(
  db: D1Database,
  userId: number | null,
  userName: string,
  action: SecurityAuditLog['action'],
  entityType: SecurityAuditLog['entity_type'],
  entityId: string,
  details: string,
  severity: NonNullable<SecurityAuditLog['severity']> = 'info',
  metadata?: SecurityAuditLog['metadata']
): Promise<void> {
  try {
    await db
      .prepare(
        `INSERT INTO security_audit_logs (
          user_id, user_name, action, entity_type, entity_id, details, severity, metadata_json, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))`
      )
      .bind(
        userId && userId > 0 ? userId : null,
        userName || 'System',
        action,
        entityType,
        entityId.slice(0, 200),
        details.slice(0, 500),
        severity,
        JSON.stringify(metadata || {})
      )
      .run();
  } catch {
    // non-fatal
  }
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
  const now = Date.now();
  const payload: AuthUserPayload = {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    iat: now,
    exp: now + 1000 * 60 * 60 * 24 * 7,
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
  requiredPermission?: PermissionKey | PermissionKey[]
): Promise<{ user: AuthUserPayload & { permissions: PermissionKey[]; custom_role_id: string | null; permission_overrides: PermissionOverrides } } | { error: Response }> {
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

  let effectivePermissions: PermissionKey[];
  let customRoleId: string | null = null;
  let permissionOverrides: PermissionOverrides = { granted: [], revoked: [] };

  if (user.id > 0) {
    const dbUser = await db
      .prepare('SELECT id, name, role, custom_role_id, permission_overrides_json, is_active, session_revoked_at FROM users WHERE id = ?')
      .bind(user.id)
      .first<{
        id: number;
        name: string;
        role: AdminRole;
        custom_role_id?: string | null;
        permission_overrides_json?: string | null;
        is_active: number;
        session_revoked_at?: number;
      }>();
    if (!dbUser || !dbUser.is_active) {
      return {
        error: jsonResponse({ error: 'Account disabled or removed' }, 401),
      };
    }
    const revokedAt = Number(dbUser.session_revoked_at || 0);
    const issuedAt = Number(user.iat || 0);
    if (revokedAt > 0 && issuedAt < revokedAt) {
      return {
        error: jsonResponse({ error: 'Session revoked. Please sign in again.' }, 401),
      };
    }
    user.role = dbUser.role;
    user.name = dbUser.name;
    customRoleId = dbUser.custom_role_id || null;
    permissionOverrides = parsePermissionOverridesJson(dbUser.permission_overrides_json);
    const customRoles = customRoleId ? await loadCustomRolesFromD1(db) : [];
    effectivePermissions = resolveEffectivePermissions(user.role, customRoleId, permissionOverrides, customRoles);
  } else {
    effectivePermissions = [...ALL_PERMISSION_KEYS];
  }

  const requiredList = requiredPermission
    ? Array.isArray(requiredPermission)
      ? requiredPermission
      : [requiredPermission]
    : [];

  if (requiredList.length > 0 && !hasAnyPermission(effectivePermissions, requiredList)) {
    const reqUrl = new URL(request.url);
    await logSecurityAuditD1(
      db,
      user.id,
      user.name,
      'access_denied',
      'permission',
      requiredList.join('|'),
      `Blocked ${request.method} ${reqUrl.pathname} (missing ${requiredList.join(' or ')})`,
      'warning',
      {
        required_permission: requiredList.join(' | '),
        path: `${request.method} ${reqUrl.pathname}`,
      }
    );
    return {
      error: jsonResponse(
        {
          error: 'Insufficient permissions for this action',
          code: 'PERMISSION_DENIED',
          required: requiredList,
        },
        403
      ),
    };
  }

  return {
    user: {
      ...user,
      custom_role_id: customRoleId,
      permission_overrides: permissionOverrides,
      permissions: effectivePermissions,
    },
  };
}

export function stripProofQuery(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed.startsWith('/uploads/proofs/')) return trimmed;
  const qIdx = trimmed.indexOf('?');
  return qIdx >= 0 ? trimmed.slice(0, qIdx) : trimmed;
}

export async function signProofUrl(
  rawUrl: string | null | undefined,
  secret: string,
  ttlSeconds = 86400
): Promise<string | null> {
  if (!rawUrl) return null;
  const clean = stripProofQuery(rawUrl);
  const match = clean.match(/^\/uploads\/proofs\/([a-zA-Z0-9._-]+)$/);
  if (!match) return rawUrl;
  const filename = match[1];
  const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sigBuf = await crypto.subtle.sign('HMAC', key, encoder.encode(`proof:${filename}:${exp}`));
  const sig = bytesToHex(new Uint8Array(sigBuf)).slice(0, 32);
  return `/uploads/proofs/${filename}?exp=${exp}&sig=${sig}`;
}

export async function verifyProofToken(
  filename: string,
  expParam: string | null,
  sigParam: string | null,
  secret: string
): Promise<boolean> {
  if (!expParam || !sigParam) return false;
  const exp = Number(expParam);
  if (!Number.isInteger(exp) || Math.floor(Date.now() / 1000) > exp) return false;
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sigBuf = await crypto.subtle.sign('HMAC', key, encoder.encode(`proof:${filename}:${exp}`));
  const expected = bytesToHex(new Uint8Array(sigBuf)).slice(0, 32);
  return timingSafeEqualStrings(sigParam, expected);
}

export function jsonResponse(data: unknown, status = 200, extraHeaders?: Record<string, string>): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'strict-origin-when-cross-origin',
      'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
      'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
      'X-Robots-Tag': 'noindex, nofollow, noarchive',
      'Cache-Control': 'no-store, no-cache, must-revalidate',
      Pragma: 'no-cache',
      Expires: '0',
      'X-App-Runtime': 'cloudflare-pages-d1',
      ...(extraHeaders || {}),
    },
  });
}
