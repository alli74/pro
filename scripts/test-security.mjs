import crypto from 'crypto';
import fs from 'fs';
import path from 'path';

const BASE = 'http://127.0.0.1:3000';
const DB_PATH = path.resolve(process.cwd(), '.data', 'bimmypo-db.json');
const MEDIA_DIR = path.resolve(process.cwd(), '.data', 'uploads', 'media');
const PROOFS_DIR = path.resolve(process.cwd(), '.data', 'uploads', 'proofs');

function sha256(buf) {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

const results = [];
function assert(name, condition, detail = '') {
  if (condition) {
    results.push({ name, pass: true, detail });
    console.log(`  [PASS] ${name}${detail ? ` — ${detail}` : ''}`);
  } else {
    results.push({ name, pass: false, detail });
    console.error(`  [FAIL] ${name}${detail ? ` — ${detail}` : ''}`);
  }
}

async function api(pathname, options = {}) {
  const res = await fetch(`${BASE}${pathname}`, options);
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = null;
  }
  return { status: res.status, headers: res.headers, text, json };
}

function listFilesSafe(dir) {
  if (!fs.existsSync(dir)) return new Set();
  return new Set(fs.readdirSync(dir));
}

// Valid minimal 1x1 PNG binary (authentic PNG header + IHDR + IDAT + IEND)
const MINIMAL_PNG = Buffer.from(
  '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c63000100000500010d0a2db40000000049454e44ae426082',
  'hex'
);

async function run() {
  if (!fs.existsSync(DB_PATH)) {
    throw new Error(`Production DB not found at ${DB_PATH}`);
  }
  const originalDbBuffer = fs.readFileSync(DB_PATH);
  const originalSha = sha256(originalDbBuffer);
  const mediaBefore = listFilesSafe(MEDIA_DIR);
  const proofsBefore = listFilesSafe(PROOFS_DIR);
  console.log(`\n=== 2b SAYS NON-DESTRUCTIVE SECURITY VERIFICATION SUITE ===`);
  console.log(`Backed up DB (${originalDbBuffer.length} bytes, SHA-256: ${originalSha.slice(0, 16)}...)`);

  try {
    // ---------------------------------------------------------
    // 1. Security Headers & Tech Fingerprint Suppression
    // ---------------------------------------------------------
    console.log('\n[1] Security Headers & Fingerprint');
    const health = await api('/api/health');
    assert('Health endpoint responds 200', health.status === 200 && health.json?.ok === true);
    assert('X-Powered-By suppressed', !health.headers.get('x-powered-by'));
    assert('X-Content-Type-Options: nosniff', health.headers.get('x-content-type-options') === 'nosniff');
    assert('Referrer-Policy set', health.headers.get('referrer-policy') === 'strict-origin-when-cross-origin');
    assert('Permissions-Policy set', Boolean(health.headers.get('permissions-policy')?.includes('camera=()')));
    assert('X-Robots-Tag noindex on /api/*', Boolean(health.headers.get('x-robots-tag')?.includes('noindex')));

    // ---------------------------------------------------------
    // 2. Path Traversal & Sensitive File Exposure
    // ---------------------------------------------------------
    console.log('\n[2] Path Traversal & Sensitive File Protection');
    for (const badPath of [
      '/.data/bimmypo-db.json',
      '/.env',
      '/.git/config',
      '/server.ts',
      '/package.json',
      '/schema.sql',
      '/wrangler.toml',
      '/api/store/products/..%2f..%2f.env',
      '/uploads/media/%2e%2e/%2e%2e/.env',
    ]) {
      const r = await api(badPath);
      assert(`Blocked sensitive/traversal path ${badPath}`, r.status === 400 || r.status === 403, `status=${r.status}`);
    }

    // ---------------------------------------------------------
    // 3. Unauthenticated Admin Access Control
    // ---------------------------------------------------------
    console.log('\n[3] Unauthenticated & Forged-Token Admin Protection');
    for (const ep of [
      '/api/admin/overview',
      '/api/admin/orders',
      '/api/admin/users',
      '/api/admin/finance/summary',
      '/api/admin/audit-logs',
      '/api/admin/settings',
    ]) {
      const r1 = await api(ep);
      assert(`Unauthenticated GET ${ep} rejected`, r1.status === 401, `status=${r1.status}`);
      const r2 = await api(ep, { headers: { Authorization: 'Bearer forged.invalid.token.123456' } });
      assert(`Forged token GET ${ep} rejected`, r2.status === 401, `status=${r2.status}`);
    }

    // ---------------------------------------------------------
    // 4. Cross-Origin Admin Protection
    // ---------------------------------------------------------
    console.log('\n[4] Cross-Origin Admin Request Guard');
    const evilOrigin = await api('/api/admin/auth/status', {
      headers: { Origin: 'https://evil-attacker.example' },
    });
    assert('Cross-origin Origin header blocked on /api/admin/*', evilOrigin.status === 403, `status=${evilOrigin.status}`);
    const sameOrigin = await api('/api/admin/auth/status', {
      headers: { Origin: 'http://127.0.0.1:3000' },
    });
    assert('Same-origin Origin header permitted on /api/admin/*', sameOrigin.status === 200, `status=${sameOrigin.status}`);

    // ---------------------------------------------------------
    // 5. Password Policy (Min 8 / Max 128) & Setup Protection
    // ---------------------------------------------------------
    console.log('\n[5] Password Policy & Setup Hardening');
    const shortSetup = await api('/api/admin/auth/setup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'SecTest Owner', email: 'sectest-owner@2bsays.test', password: '123456' }),
    });
    assert('Setup rejects weak 6-char password', shortSetup.status === 400, `status=${shortSetup.status}`);

    const longSetup = await api('/api/admin/auth/setup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'SecTest Owner', email: 'sectest-owner@2bsays.test', password: 'A'.repeat(200) }),
    });
    assert('Setup rejects >128-char CPU-DoS password', longSetup.status === 400, `status=${longSetup.status}`);

    const validSetup = await api('/api/admin/auth/setup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'SecTest Owner', email: 'sectest-owner@2bsays.test', password: 'StrongOwner#2026!' }),
    });
    assert('Setup succeeds with valid 8+ char password', validSetup.status === 201 && Boolean(validSetup.json?.token));
    const superToken = validSetup.json?.token || '';
    const superAuth = { Authorization: `Bearer ${superToken}`, 'Content-Type': 'application/json' };

    const secondSetup = await api('/api/admin/auth/setup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Attacker', email: 'attacker@evil.test', password: 'StrongPassword#99' }),
    });
    assert('Second setup attempt permanently blocked (403)', secondSetup.status === 403, `status=${secondSetup.status}`);

    const longLogin = await api('/api/admin/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'sectest-owner@2bsays.test', password: 'B'.repeat(250) }),
    });
    assert('Login rejects >128-char password immediately (400)', longLogin.status === 400, `status=${longLogin.status}`);

    // ---------------------------------------------------------
    // 6. Per-Account Brute-Force Lockout & Audit Log Safety
    // ---------------------------------------------------------
    console.log('\n[6] Brute-Force Account Lockout & Audit Log Hygiene');
    const lockEmail = 'lockout-target@2bsays.test';
    const createLockUser = await api('/api/admin/users', {
      method: 'POST',
      headers: superAuth,
      body: JSON.stringify({
        name: 'Lockout Target',
        email: lockEmail,
        password: 'ValidUserPass#2026',
        role: 'content_manager',
      }),
    });
    assert('Created staff user for lockout test', createLockUser.status === 201);

    const wrongStatuses = [];
    for (let i = 0; i < 5; i++) {
      const r = await api('/api/admin/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: lockEmail, password: `WrongSecretPwd_${i}` }),
      });
      wrongStatuses.push(r.status);
    }
    assert(
      'First 4 failed logins return 401 and 5th triggers 429 lockout',
      wrongStatuses.slice(0, 4).every((s) => s === 401) && wrongStatuses[4] === 429,
      `statuses=${wrongStatuses.join(',')}`
    );

    const lockedEvenValid = await api('/api/admin/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: lockEmail, password: 'ValidUserPass#2026' }),
    });
    assert('Locked account rejects even valid password during cooldown (429)', lockedEvenValid.status === 429);

    const auditLogsRes = await api('/api/admin/audit-logs', { headers: { Authorization: `Bearer ${superToken}` } });
    const auditLogsText = auditLogsRes.text || '';
    const hasLockedEvent = Array.isArray(auditLogsRes.json?.logs) && auditLogsRes.json.logs.some((l) => l.action === 'account_locked');
    assert('Audit log records account_locked event', hasLockedEvent);
    assert(
      'Audit log leaks ZERO passwords or Bearer tokens',
      !auditLogsText.includes('WrongSecretPwd_') &&
        !auditLogsText.includes('ValidUserPass#2026') &&
        !auditLogsText.includes('StrongOwner#2026!') &&
        !auditLogsText.includes(superToken)
    );

    // ---------------------------------------------------------
    // 7. RBAC, Privilege Escalation & Immediate Session Revocation
    // ---------------------------------------------------------
    console.log('\n[7] RBAC Enforcement, Privilege Escalation & Session Revocation');
    const cmEmail = 'content-staff@2bsays.test';
    const createCm = await api('/api/admin/users', {
      method: 'POST',
      headers: superAuth,
      body: JSON.stringify({
        name: 'Content Staff',
        email: cmEmail,
        password: 'ContentPass#2026',
        role: 'content_manager',
      }),
    });
    assert('Created content_manager staff account', createCm.status === 201);
    const cmId = createCm.json?.id;

    const cmLogin = await api('/api/admin/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: cmEmail, password: 'ContentPass#2026' }),
    });
    assert('content_manager can sign in', cmLogin.status === 200 && Boolean(cmLogin.json?.token));
    const cmToken = cmLogin.json?.token || '';
    const cmAuth = { Authorization: `Bearer ${cmToken}`, 'Content-Type': 'application/json' };

    for (const forbidden of [
      ['GET', '/api/admin/orders'],
      ['GET', '/api/admin/finance/summary'],
      ['GET', '/api/admin/users'],
      ['GET', '/api/admin/audit-logs'],
      ['PUT', '/api/admin/settings'],
    ]) {
      const r = await api(forbidden[1], {
        method: forbidden[0],
        headers: cmAuth,
        body: forbidden[0] === 'PUT' ? JSON.stringify({}) : undefined,
      });
      assert(`content_manager blocked from ${forbidden[0]} ${forbidden[1]} (403)`, r.status === 403, `status=${r.status}`);
    }

    const cmProducts = await api('/api/admin/products', { headers: { Authorization: `Bearer ${cmToken}` } });
    assert(
      'content_manager product list strips cost_price',
      cmProducts.status === 200 &&
        Array.isArray(cmProducts.json) &&
        cmProducts.json.length > 0 &&
        cmProducts.json.every((p) => p.cost_price === undefined)
    );

    // Non-super-admin with users.manage trying to escalate privileges
    const hrEmail = 'hr-manager@2bsays.test';
    const createHr = await api('/api/admin/users', {
      method: 'POST',
      headers: superAuth,
      body: JSON.stringify({
        name: 'HR Manager',
        email: hrEmail,
        password: 'HrManagerPass#2026',
        role: 'content_manager',
        permission_overrides: { granted: ['users.manage', 'users.view'], revoked: [] },
      }),
    });
    assert('Created delegated users.manage staff', createHr.status === 201);
    const hrLogin = await api('/api/admin/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: hrEmail, password: 'HrManagerPass#2026' }),
    });
    const hrToken = hrLogin.json?.token || '';
    const escalateAttempt = await api('/api/admin/users', {
      method: 'POST',
      headers: { Authorization: `Bearer ${hrToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Escalated Admin',
        email: 'escalated@2bsays.test',
        password: 'EscalatedPass#2026',
        role: 'finance_manager',
      }),
    });
    assert('Delegated manager cannot grant permissions they do not hold (403)', escalateAttempt.status === 403);

    // Disable content_manager and verify immediate session revocation
    const disableCm = await api(`/api/admin/users/${cmId}`, {
      method: 'PUT',
      headers: superAuth,
      body: JSON.stringify({ is_active: false }),
    });
    assert('Super Admin disables content_manager', disableCm.status === 200);
    const cmAfterDisable = await api('/api/admin/products', { headers: { Authorization: `Bearer ${cmToken}` } });
    assert('Disabled staff token is immediately invalidated (401)', cmAfterDisable.status === 401);

    // ---------------------------------------------------------
    // 8. XSS / Malicious Scheme / Color Validation
    // ---------------------------------------------------------
    console.log('\n[8] XSS & Malicious Scheme / Color Validation');
    const badProdJs = await api('/api/admin/products', {
      method: 'POST',
      headers: superAuth,
      body: JSON.stringify({
        name: 'XSS Prod',
        sku: 'XSS-JS-1',
        regular_price: 500,
        main_image: 'javascript:alert(1)',
      }),
    });
    assert('Product rejects javascript: image URL (400)', badProdJs.status === 400);

    const badProdSvg = await api('/api/admin/products', {
      method: 'POST',
      headers: superAuth,
      body: JSON.stringify({
        name: 'XSS SVG Prod',
        sku: 'XSS-SVG-1',
        regular_price: 500,
        main_image: 'data:image/svg+xml;base64,PHN2ZyBvbmxvYWQ9YWxlcnQoMSk+PC9zdmc+',
      }),
    });
    assert('Product rejects data:image/svg+xml URL (400)', badProdSvg.status === 400);

    const badCat = await api('/api/admin/categories', {
      method: 'POST',
      headers: superAuth,
      body: JSON.stringify({
        name: 'XSS Cat',
        image_url: 'data:text/html,<script>alert(1)</script>',
      }),
    });
    assert('Category rejects data:text/html URL (400)', badCat.status === 400);

    const badColor = await api('/api/admin/settings', {
      method: 'PUT',
      headers: superAuth,
      body: JSON.stringify({ appearance: { accentColor: '#EC4858; background:url(javascript:alert(1))' } }),
    });
    assert('Settings rejects CSS-injection accentColor (400)', badColor.status === 400);

    const badSocial = await api('/api/admin/settings', {
      method: 'PUT',
      headers: superAuth,
      body: JSON.stringify({ general: { instagram: 'javascript:alert(1)' } }),
    });
    assert('Settings rejects javascript: social URL (400)', badSocial.status === 400);

    const badHomepage = await api('/api/admin/homepage', {
      method: 'PUT',
      headers: superAuth,
      body: JSON.stringify({
        sections: [{ section_key: 'hero', title: 'Test', content: { primaryCtaLink: 'javascript:alert(1)' } }],
      }),
    });
    assert('Homepage rejects javascript: CTA link (400)', badHomepage.status === 400);

    // ---------------------------------------------------------
    // 9. File Upload Magic-Bytes & Sandbox Headers
    // ---------------------------------------------------------
    console.log('\n[9] File Upload Magic-Bytes Validation & Sandbox Headers');
    const fakeAdminForm = new FormData();
    fakeAdminForm.append('file', new Blob(['<script>alert(1)</script>'], { type: 'image/jpeg' }), 'evil.jpg');
    const fakeAdminUpload = await api('/api/admin/upload', {
      method: 'POST',
      headers: { Authorization: `Bearer ${superToken}` },
      body: fakeAdminForm,
    });
    assert('Admin upload rejects spoofed HTML-as-JPEG (400)', fakeAdminUpload.status === 400);

    const validAdminForm = new FormData();
    validAdminForm.append('file', new Blob([MINIMAL_PNG], { type: 'image/png' }), 'ok.png');
    const validAdminUpload = await api('/api/admin/upload', {
      method: 'POST',
      headers: { Authorization: `Bearer ${superToken}` },
      body: validAdminForm,
    });
    assert('Admin upload accepts authentic PNG', validAdminUpload.status === 200 && Boolean(validAdminUpload.json?.url));
    if (validAdminUpload.json?.url) {
      const served = await api(validAdminUpload.json.url);
      assert(
        'Served media upload has CSP sandbox & nosniff & no-referrer',
        served.status === 200 &&
          served.headers.get('content-security-policy') === "default-src 'none'; sandbox" &&
          served.headers.get('x-content-type-options') === 'nosniff' &&
          served.headers.get('referrer-policy') === 'no-referrer'
      );
    }

    const fakeProofForm = new FormData();
    fakeProofForm.append('file', new Blob(['not a real image'], { type: 'image/png' }), 'fake.png');
    const fakeProofUpload = await api('/api/store/upload-proof', { method: 'POST', body: fakeProofForm });
    assert('Public proof upload rejects spoofed PNG (400)', fakeProofUpload.status === 400);

    const validProofForm = new FormData();
    validProofForm.append('file', new Blob([MINIMAL_PNG], { type: 'image/png' }), 'receipt.png');
    const validProofUpload = await api('/api/store/upload-proof', { method: 'POST', body: validProofForm });
    assert(
      'Public proof upload returns signed URL',
      validProofUpload.status === 200 &&
        Boolean(validProofUpload.json?.url?.includes('?exp=')) &&
        Boolean(validProofUpload.json?.canonicalUrl)
    );
    if (validProofUpload.json?.canonicalUrl && validProofUpload.json?.url) {
      const unsignedProof = await api(validProofUpload.json.canonicalUrl);
      assert('Unsigned /uploads/proofs/* request rejected (401)', unsignedProof.status === 401);
      const signedProof = await api(validProofUpload.json.url);
      assert(
        'Signed /uploads/proofs/* served with CSP sandbox + CORP same-origin + private no-store',
        signedProof.status === 200 &&
          signedProof.headers.get('content-security-policy') === "default-src 'none'; sandbox" &&
          signedProof.headers.get('cross-origin-resource-policy') === 'same-origin' &&
          Boolean(signedProof.headers.get('cache-control')?.includes('no-store'))
      );
    }

    // ---------------------------------------------------------
    // 10. Public Data Minimization, Checkout Price Integrity & IDOR
    // ---------------------------------------------------------
    console.log('\n[10] Public Data Minimization, Price Tampering & Order IDOR');
    const boot = await api('/api/store/bootstrap');
    const products = boot.json?.products || [];
    const safi = products.find((p) => p.slug === 'safi');
    assert(
      'Public bootstrap strips cost_price from all products',
      boot.status === 200 && products.length === 14 && products.every((p) => p.cost_price === undefined)
    );
    assert('Safi product intact (id: 14, regular_price: 1600)', Boolean(safi && safi.id === 14 && safi.regular_price === 1600));

    const negQtyOrder = await api('/api/store/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        customerName: 'Price Test',
        phone: '01012345678',
        governorate: 'Cairo',
        city: 'Nasr City',
        address: '10 Test St',
        paymentMethod: 'whatsapp',
        items: [{ productId: safi.id, quantity: -2 }],
      }),
    });
    assert('Checkout rejects negative item quantity (400)', negQtyOrder.status === 400);

    const tamperedOrder = await api('/api/store/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        customerName: 'Tamper Test',
        phone: '01012345678',
        governorate: 'Cairo',
        city: 'Nasr City',
        address: '10 Test St',
        paymentMethod: 'whatsapp',
        subtotal: 1,
        total_amount: 1,
        shipping_cost: 0,
        items: [{ productId: safi.id, quantity: 1, unit_price: 1, price: 1 }],
      }),
    });
    const expectedPrice = safi.sale_price ?? safi.regular_price;
    assert(
      'Checkout ignores client-tampered prices & computes server subtotal',
      tamperedOrder.status === 201 &&
        tamperedOrder.json?.order?.subtotal === expectedPrice &&
        tamperedOrder.json?.order?.total_amount >= expectedPrice,
      `subtotal=${tamperedOrder.json?.order?.subtotal}, total=${tamperedOrder.json?.order?.total_amount}`
    );

    const orderNum = tamperedOrder.json?.order?.order_number;
    const wrongPhoneTrack = await api(`/api/store/orders/track/${encodeURIComponent(orderNum)}?phone=01099999999`);
    assert('Order tracking blocks IDOR with mismatched phone (404)', wrongPhoneTrack.status === 404);

    const validTrack = await api(`/api/store/orders/track/${encodeURIComponent(orderNum)}?phone=01012345678`);
    assert(
      'Order tracking returns sanitized public order (strips internal_notes & proof hash)',
      validTrack.status === 200 &&
        validTrack.json?.internal_notes === '' &&
        validTrack.json?.payment_proof_hash === null
    );

    // ---------------------------------------------------------
    // 11. Cloudflare Pages Config & D1 Static Hardening Check
    // ---------------------------------------------------------
    console.log('\n[11] Cloudflare Pages Headers & D1 Hardening Checks');
    const headersFile = fs.readFileSync(path.resolve(process.cwd(), 'public/_headers'), 'utf8');
    assert('public/_headers defines Content-Security-Policy', headersFile.includes('Content-Security-Policy:'));
    assert('public/_headers defines Cross-Origin-Opener-Policy', headersFile.includes('Cross-Origin-Opener-Policy:'));
    assert('public/_headers sandboxes /uploads/*', headersFile.includes("Content-Security-Policy: default-src 'none'; sandbox"));

    const d1Api = fs.readFileSync(path.resolve(process.cwd(), 'functions/api/[[path]].ts'), 'utf8');
    assert('D1 API sanitizes unhandled 500 errors', !d1Api.includes("error: err instanceof Error ? err.message : 'Unexpected server error.'"));
    assert('D1 API enforces isSafeImageUrlD1 & SAFE_HEX_COLOR_RE', d1Api.includes('isSafeImageUrlD1') && d1Api.includes('SAFE_HEX_COLOR_RE'));
    assert('D1 API uses crypto.getRandomValues for order numbers', d1Api.includes('generateSecureTwoDigits') && !d1Api.includes('Math.random()'));
    assert('D1 API enforces per-account lockout & dummy PBKDF2 hash', d1Api.includes('checkAccountLockoutD1') && d1Api.includes('DUMMY_PBKDF2_HASH'));
  } finally {
    // Byte-for-byte restoration of production DB & cleanup of test uploads
    fs.writeFileSync(DB_PATH, originalDbBuffer);
    const restoredSha = sha256(fs.readFileSync(DB_PATH));
    if (restoredSha !== originalSha) {
      throw new Error(`CRITICAL: DB restore SHA mismatch! expected=${originalSha} actual=${restoredSha}`);
    }
    for (const [dir, before] of [
      [MEDIA_DIR, mediaBefore],
      [PROOFS_DIR, proofsBefore],
    ]) {
      if (fs.existsSync(dir)) {
        for (const f of fs.readdirSync(dir)) {
          if (!before.has(f)) {
            fs.unlinkSync(path.join(dir, f));
          }
        }
      }
    }
    console.log(`\nRestored .data/bimmypo-db.json byte-for-byte (SHA-256 verified: ${restoredSha.slice(0, 16)}...)`);
  }

  const failed = results.filter((r) => !r.pass);
  console.log(`\n=== SUMMARY: ${results.length - failed.length}/${results.length} PASSED ===`);
  if (failed.length > 0) {
    process.exit(1);
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
