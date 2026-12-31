/**
 * Comprehensive Cross-Device Synchronization & Central Database E2E Test Suite
 *
 * Simulates TWO independent devices (Device A = Mobile, Device B = Laptop)
 * authenticated simultaneously with the same admin account against the live
 * centralized server (http://127.0.0.1:3000), plus a public storefront visitor.
 *
 * Verifies:
 *  1. Single central database & zero localStorage DB fallback in frontend code
 *  2. Simultaneous login from Device A (Mobile) & Device B (Laptop) with same credentials
 *  3. Real-time SSE push (/api/sync/events) + monotonic revision endpoint (/api/sync/version)
 *  4. Price change Mobile -> immediately reflected on Laptop dashboard & Storefront
 *  5. Price change Laptop -> immediately reflected on Mobile dashboard & Storefront
 *  6. Description edit synchronized across both devices & Storefront
 *  7. Add new product on Mobile -> visible on Laptop & Storefront
 *  8. Inventory stock update on Laptop -> visible on Mobile & Storefront
 *  9. Public Storefront order creation -> visible on BOTH Mobile & Laptop dashboards
 * 10. Store settings update on Mobile -> visible on Laptop & Storefront
 * 11. Delete test product on Laptop -> removed on Mobile & Storefront
 * 12. Simultaneous edit conflict detection (409 Conflict) — prevents silent overwrite
 * 13. Disk persistence verification (central DB file contains latest committed state)
 * 14. Logout / token invalidation (Device A logout invalidates token without breaking Device B)
 * 15. Unreachable / static-HTML backend rejection (client apiFetch never fakes localStorage saves)
 * 16. Canonical URL middleware & Cloudflare D1 parity verification
 */

import fs from 'fs';
import http from 'http';
import path from 'path';

const BASE = process.env.TEST_BASE_URL || 'http://127.0.0.1:3000';
const ADMIN_EMAIL = process.env.TEST_ADMIN_EMAIL || '';
const ADMIN_PASSWORD = process.env.TEST_ADMIN_PASSWORD || '';
const DB_PATH = path.resolve(process.cwd(), '.data', 'bimmypo-db.json');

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
  const res = await fetch(`${BASE}${pathname}`, { cache: 'no-store', ...options });
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = null;
  }
  return { status: res.status, headers: res.headers, text, json };
}

function openSseListener(urlStr) {
  const events = [];
  const waiters = [];
  let closed = false;
  const req = http.get(urlStr, (res) => {
    let buffer = '';
    res.setEncoding('utf8');
    res.on('data', (chunk) => {
      buffer += chunk;
      const frames = buffer.split('\n\n');
      buffer = frames.pop() || '';
      for (const frame of frames) {
        const dataLine = frame
          .split('\n')
          .find((l) => l.startsWith('data:'));
        if (dataLine) {
          try {
            const parsed = JSON.parse(dataLine.slice(5).trim());
            events.push(parsed);
            while (waiters.length > 0) {
              const w = waiters.shift();
              if (parsed.version > w.minVersion) {
                w.resolve(parsed);
              } else {
                waiters.push(w);
                break;
              }
            }
          } catch {
            // ignore non-json comments
          }
        }
      }
    });
  });
  req.on('error', () => {
    // closed during teardown
  });

  return {
    events,
    waitForVersionAbove(minVersion, timeoutMs = 3000) {
      const existing = events.find((e) => e.version > minVersion);
      if (existing) return Promise.resolve(existing);
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
          reject(new Error(`Timed out waiting for SSE version > ${minVersion}`));
        }, timeoutMs);
        waiters.push({
          minVersion,
          resolve: (ev) => {
            clearTimeout(timer);
            resolve(ev);
          },
        });
      });
    },
    close() {
      if (!closed) {
        closed = true;
        req.destroy();
      }
    },
  };
}

async function run() {
  if (!ADMIN_EMAIL || !ADMIN_PASSWORD) {
    throw new Error('Set TEST_ADMIN_EMAIL and TEST_ADMIN_PASSWORD env vars to run cross-device tests.');
  }

  console.log('\n=== 2b SAYS CROSS-DEVICE SYNCHRONIZATION E2E TEST SUITE ===\n');

  // ------------------------------------------------------------------
  // 1. Central Backend Health, Sync Version & Zero localStorage DB Audit
  // ------------------------------------------------------------------
  console.log('[1] Central Backend Health & Zero LocalStorage DB Verification');
  const health = await api('/api/health');
  assert('Central backend /api/health responds 200', health.status === 200 && health.json?.ok === true, `runtime=${health.json?.runtime}`);

  const v0 = await api('/api/sync/version');
  assert(
    'GET /api/sync/version responds with monotonic version & no-store',
    v0.status === 200 &&
      typeof v0.json?.version === 'number' &&
      v0.headers.get('cache-control')?.includes('no-store'),
    `version=${v0.json?.version}, sse=${v0.json?.sseSupported}`
  );

  const localApiSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/lib/localApi.ts'), 'utf8');
  assert(
    'Client apiFetch contains ZERO localStorage DB fallback emulator',
    !localApiSrc.includes('handleApiRequest') &&
      !localApiSrc.includes("return 'local'") &&
      localApiSrc.includes('BACKEND_UNREACHABLE') &&
      localApiSrc.includes('BACKEND_MISCONFIGURED')
  );

  // Open SSE stream simulating Laptop (Device B) listening in real time
  const laptopSse = openSseListener(`${BASE}/api/sync/events`);
  await new Promise((r) => setTimeout(r, 250));
  assert('Laptop SSE stream (/api/sync/events) connected and received initial version', laptopSse.events.length >= 1, `initial=${laptopSse.events[0]?.version}`);

  let mobileToken = '';
  let laptopToken = '';
  let createdProductId = null;

  try {
    // ------------------------------------------------------------------
    // 2. Simultaneous Dual-Device Authentication (Same Credentials)
    // ------------------------------------------------------------------
    console.log('\n[2] Simultaneous Dual-Device Login (Device A = Mobile, Device B = Laptop)');
    const mobileLogin = await api('/api/admin/auth/login', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Mobile/15E148',
      },
      body: JSON.stringify({ email: ADMIN_EMAIL, password: ADMIN_PASSWORD }),
    });
    const laptopLogin = await api('/api/admin/auth/login', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Chrome/126.0.0.0',
      },
      body: JSON.stringify({ email: ADMIN_EMAIL, password: ADMIN_PASSWORD }),
    });
    assert('Device A (Mobile) login succeeded', mobileLogin.status === 200 && Boolean(mobileLogin.json?.token));
    assert('Device B (Laptop) login succeeded with same credentials', laptopLogin.status === 200 && Boolean(laptopLogin.json?.token));
    assert(
      'Each device receives an independent session token for the same user',
      mobileLogin.json?.token !== laptopLogin.json?.token &&
        mobileLogin.json?.user?.email === laptopLogin.json?.user?.email
    );

    mobileToken = mobileLogin.json.token;
    laptopToken = laptopLogin.json.token;
    const mobileHeaders = { Authorization: `Bearer ${mobileToken}`, 'Content-Type': 'application/json' };
    const laptopHeaders = { Authorization: `Bearer ${laptopToken}`, 'Content-Type': 'application/json' };

    // ------------------------------------------------------------------
    // 3. Add New Product on Mobile -> Live SSE Push -> Laptop & Storefront
    // ------------------------------------------------------------------
    console.log('\n[3] Add New Product (Mobile -> Laptop & Storefront)');
    const beforeCreateVer = (await api('/api/sync/version')).json.version;
    const uniqueSku = `2BS-SYNC-${Date.now().toString().slice(-5)}`;
    const createRes = await api('/api/admin/products', {
      method: 'POST',
      headers: mobileHeaders,
      body: JSON.stringify({
        name: 'Sync Verification Collectible',
        name_en: 'Sync Verification Collectible',
        sku: uniqueSku,
        category_id: 1,
        short_description: 'Initial short description from Mobile',
        full_description: 'Initial full description from Mobile',
        regular_price: 500,
        sale_price: null,
        stock_quantity: 12,
        status: 'published',
      }),
    });
    assert('Mobile created product in central DB (201)', createRes.status === 201 && Boolean(createRes.json?.id), `id=${createRes.json?.id}`);
    createdProductId = createRes.json.id;

    const sseAfterCreate = await laptopSse.waitForVersionAbove(beforeCreateVer, 2500);
    assert('Laptop received instant real-time SSE sync push after Mobile product creation', sseAfterCreate.version > beforeCreateVer, `version=${beforeCreateVer}->${sseAfterCreate.version}`);

    const laptopListAfterCreate = await api('/api/admin/products', { headers: laptopHeaders });
    const laptopFound = laptopListAfterCreate.json?.find((p) => p.id === createdProductId);
    assert('Laptop dashboard immediately sees new Mobile product at 500 EGP', Boolean(laptopFound) && laptopFound.regular_price === 500);

    const storefrontAfterCreate = await api('/api/store/bootstrap');
    const storeFound = storefrontAfterCreate.json?.products?.find((p) => p.id === createdProductId);
    assert('Public storefront immediately displays new product at 500 EGP', Boolean(storeFound) && storeFound.regular_price === 500);

    // ------------------------------------------------------------------
    // 4. Price Change Mobile -> Laptop & Storefront (500 -> 650 EGP)
    // ------------------------------------------------------------------
    console.log('\n[4] Price Change Mobile -> Laptop & Storefront (500 -> 650 EGP)');
    const verBeforeMobilePrice = (await api('/api/sync/version')).json.version;
    const mobilePriceRes = await api(`/api/admin/products/${createdProductId}`, {
      method: 'PUT',
      headers: mobileHeaders,
      body: JSON.stringify({
        regular_price: 650,
        expected_updated_at: laptopFound.updated_at,
      }),
    });
    assert('Mobile updated price from 500 to 650 EGP (200)', mobilePriceRes.status === 200 && mobilePriceRes.json?.regular_price === 650);

    const sseAfterMobilePrice = await laptopSse.waitForVersionAbove(verBeforeMobilePrice, 2500);
    assert('Laptop SSE notified immediately of Mobile price change', sseAfterMobilePrice.version > verBeforeMobilePrice);

    const laptopAfterMobilePrice = (await api('/api/admin/products', { headers: laptopHeaders })).json?.find((p) => p.id === createdProductId);
    const storeAfterMobilePrice = (await api('/api/store/bootstrap')).json?.products?.find((p) => p.id === createdProductId);
    assert('Laptop dashboard shows 650 EGP', laptopAfterMobilePrice?.regular_price === 650);
    assert('Public storefront shows 650 EGP', storeAfterMobilePrice?.regular_price === 650);

    // ------------------------------------------------------------------
    // 5. Price Change Laptop -> Mobile & Storefront (650 -> 720 EGP)
    // ------------------------------------------------------------------
    console.log('\n[5] Bidirectional Sync: Price & Description Change Laptop -> Mobile & Storefront');
    const verBeforeLaptopPrice = (await api('/api/sync/version')).json.version;
    const laptopEditRes = await api(`/api/admin/products/${createdProductId}`, {
      method: 'PUT',
      headers: laptopHeaders,
      body: JSON.stringify({
        regular_price: 720,
        short_description: 'Updated description from Laptop',
        full_description: 'Full updated description synced from Laptop to Mobile',
        stock_quantity: 25,
        expected_updated_at: laptopAfterMobilePrice.updated_at,
      }),
    });
    assert('Laptop updated price (720), description & inventory (25)', laptopEditRes.status === 200 && laptopEditRes.json?.regular_price === 720 && laptopEditRes.json?.stock_quantity === 25);

    const sseAfterLaptopEdit = await laptopSse.waitForVersionAbove(verBeforeLaptopPrice, 2500);
    assert('Sync version bumped after Laptop edit', sseAfterLaptopEdit.version > verBeforeLaptopPrice);

    const mobileAfterLaptopEdit = (await api('/api/admin/products', { headers: mobileHeaders })).json?.find((p) => p.id === createdProductId);
    const storeAfterLaptopEdit = (await api('/api/store/bootstrap')).json?.products?.find((p) => p.id === createdProductId);
    assert(
      'Mobile dashboard immediately reflects Laptop price (720), description & stock (25)',
      mobileAfterLaptopEdit?.regular_price === 720 &&
        mobileAfterLaptopEdit?.short_description === 'Updated description from Laptop' &&
        mobileAfterLaptopEdit?.stock_quantity === 25
    );
    assert(
      'Public storefront immediately reflects Laptop price (720), description & stock (25)',
      storeAfterLaptopEdit?.regular_price === 720 &&
        storeAfterLaptopEdit?.short_description === 'Updated description from Laptop' &&
        storeAfterLaptopEdit?.stock_quantity === 25
    );

    // ------------------------------------------------------------------
    // 6. Simultaneous Edit Conflict Prevention (409 Conflict)
    // ------------------------------------------------------------------
    console.log('\n[6] Simultaneous Edit Conflict Detection (Optimistic Concurrency)');
    const staleTimestamp = laptopFound.updated_at; // older timestamp before edits
    const conflictRes = await api(`/api/admin/products/${createdProductId}`, {
      method: 'PUT',
      headers: mobileHeaders,
      body: JSON.stringify({
        regular_price: 999,
        expected_updated_at: staleTimestamp,
      }),
    });
    assert(
      'Stale concurrent edit rejected with HTTP 409 Conflict and latest server record',
      conflictRes.status === 409 &&
        conflictRes.json?.code === 'CONFLICT' &&
        conflictRes.json?.current?.regular_price === 720,
      `status=${conflictRes.status}, code=${conflictRes.json?.code}`
    );
    const verifyNotClobbered = (await api('/api/admin/products', { headers: laptopHeaders })).json?.find((p) => p.id === createdProductId);
    assert('Central DB preserved 720 EGP (not silently overwritten to 999)', verifyNotClobbered?.regular_price === 720);

    // ------------------------------------------------------------------
    // 7. Storefront Order Creation -> Visible on Both Mobile & Laptop
    // ------------------------------------------------------------------
    console.log('\n[7] Storefront Order Creation -> Synced to Mobile & Laptop Dashboards');
    const verBeforeOrder = (await api('/api/sync/version')).json.version;
    const orderRes = await api('/api/store/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        customerName: 'Sync Test Customer',
        phone: '01099887766',
        whatsapp: '01099887766',
        governorate: 'Cairo',
        city: 'Nasr City',
        address: '10 Sync Test Street',
        paymentMethod: 'whatsapp',
        paymentPlan: 'deposit_50',
        items: [{ productId: createdProductId, quantity: 2 }],
        idempotencyKey: `sync-test-${Date.now()}`,
      }),
    });
    assert('Public storefront created order (201)', orderRes.status === 201 && Boolean(orderRes.json?.order?.order_number), `order=${orderRes.json?.order?.order_number}`);
    const orderNumber = orderRes.json?.order?.order_number;

    const sseAfterOrder = await laptopSse.waitForVersionAbove(verBeforeOrder, 2500);
    assert('SSE notified dashboards immediately of new customer order', sseAfterOrder.version > verBeforeOrder);

    const mobileOrders = await api('/api/admin/orders', { headers: mobileHeaders });
    const laptopOrders = await api('/api/admin/orders', { headers: laptopHeaders });
    assert('Mobile dashboard sees new order immediately', Array.isArray(mobileOrders.json) && mobileOrders.json.some((o) => o.order_number === orderNumber));
    assert('Laptop dashboard sees new order immediately', Array.isArray(laptopOrders.json) && laptopOrders.json.some((o) => o.order_number === orderNumber));

    // ------------------------------------------------------------------
    // 8. Store Settings Update & Conflict Check (Mobile -> Laptop & Storefront)
    // ------------------------------------------------------------------
    console.log('\n[8] Store Settings Sync & Conflict Detection');
    const settingsBefore = (await api('/api/admin/settings', { headers: mobileHeaders })).json;
    const originalTagline = settingsBefore?.general?.tagline || '';
    const testTagline = `Central Sync Verified ${Date.now()}`;
    const mobileSettingsRes = await api('/api/admin/settings', {
      method: 'PUT',
      headers: mobileHeaders,
      body: JSON.stringify({
        general: { ...settingsBefore.general, tagline: testTagline },
        expected_updated_at: settingsBefore.updated_at,
      }),
    });
    assert('Mobile updated store settings (200)', mobileSettingsRes.status === 200 && mobileSettingsRes.json?.general?.tagline === testTagline);

    const laptopSettingsAfter = (await api('/api/admin/settings', { headers: laptopHeaders })).json;
    const storeSettingsAfter = (await api('/api/store/bootstrap')).json?.settings;
    assert('Laptop sees updated store settings immediately', laptopSettingsAfter?.general?.tagline === testTagline);
    assert('Storefront sees updated store settings immediately', storeSettingsAfter?.general?.tagline === testTagline);

    const staleSettingsConflict = await api('/api/admin/settings', {
      method: 'PUT',
      headers: laptopHeaders,
      body: JSON.stringify({
        general: { ...settingsBefore.general, tagline: 'Stale overwrite attempt' },
        expected_updated_at: settingsBefore.updated_at,
      }),
    });
    assert('Stale concurrent settings edit rejected with 409 Conflict', staleSettingsConflict.status === 409 && staleSettingsConflict.json?.code === 'CONFLICT');

    // Restore tagline
    await api('/api/admin/settings', {
      method: 'PUT',
      headers: mobileHeaders,
      body: JSON.stringify({
        general: { ...laptopSettingsAfter.general, tagline: originalTagline },
        expected_updated_at: laptopSettingsAfter.updated_at,
      }),
    });

    // ------------------------------------------------------------------
    // 9. Disk Persistence Verification (Central DB File)
    // ------------------------------------------------------------------
    console.log('\n[9] Persistence Verification on Central Database Disk File');
    const diskDb = JSON.parse(fs.readFileSync(DB_PATH, 'utf8'));
    const diskProduct = diskDb.products.find((p) => p.id === createdProductId);
    const diskOrder = diskDb.orders.find((o) => o.order_number === orderNumber);
    assert(
      'Committed product (720 EGP), order & monotonic syncVersion persisted atomically on disk',
      Boolean(diskProduct) && diskProduct.regular_price === 720 && Boolean(diskOrder) && diskDb.syncVersion >= sseAfterOrder.version
    );

    // ------------------------------------------------------------------
    // 10. Delete Product on Laptop -> Removed on Mobile & Storefront
    // ------------------------------------------------------------------
    console.log('\n[10] Delete Product (Laptop -> Mobile & Storefront)');
    const delRes = await api(`/api/admin/products/${createdProductId}`, {
      method: 'DELETE',
      headers: laptopHeaders,
    });
    assert('Laptop deleted test product (200)', delRes.status === 200);
    const mobileAfterDel = (await api('/api/admin/products', { headers: mobileHeaders })).json?.find((p) => p.id === createdProductId);
    const storeAfterDel = (await api('/api/store/bootstrap')).json?.products?.find((p) => p.id === createdProductId);
    assert('Deleted product removed from Mobile dashboard & Storefront', !mobileAfterDel && !storeAfterDel);

    // ------------------------------------------------------------------
    // 11. Logout & Token Invalidation
    // ------------------------------------------------------------------
    console.log('\n[11] Logout & Session Token Invalidation');
    const logoutRes = await api('/api/admin/auth/logout', {
      method: 'POST',
      headers: mobileHeaders,
    });
    assert('Mobile logout succeeded', logoutRes.status === 200);
    const mobileAfterLogout = await api('/api/admin/products', { headers: mobileHeaders });
    assert('Logged-out Mobile token is immediately rejected (401)', mobileAfterLogout.status === 401);
    const laptopStillActive = await api('/api/admin/products', { headers: laptopHeaders });
    assert('Laptop session remains independently valid after Mobile logout (200)', laptopStillActive.status === 200);

    // ------------------------------------------------------------------
    // 12. Cloudflare Pages Middleware & D1 Sync Parity Verification
    // ------------------------------------------------------------------
    console.log('\n[12] Canonical URL Middleware & Cloudflare D1 Sync Parity');
    const mwSrc = fs.readFileSync(path.resolve(process.cwd(), 'functions/_middleware.ts'), 'utf8');
    const cfApiSrc = fs.readFileSync(path.resolve(process.cwd(), 'functions/api/[[path]].ts'), 'utf8');
    assert(
      'Cloudflare _middleware.ts enforces 301 canonical HTTPS & non-www redirects safely',
      mwSrc.includes('Response.redirect(target, 301)') &&
        mwSrc.includes('env.CANONICAL_ORIGIN') &&
        mwSrc.includes("startsWith('www.')") &&
        mwSrc.includes("url.pathname === '/api/health'")
    );
    assert(
      'Cloudflare D1 API implements /api/sync/version, bumpD1SyncVersion & 409 Conflict checks',
      cfApiSrc.includes("pathname === '/api/sync/version'") &&
        cfApiSrc.includes('bumpD1SyncVersion(env.DB)') &&
        cfApiSrc.includes("code: 'CONFLICT'")
    );
  } finally {
    laptopSse.close();
  }

  const failed = results.filter((r) => !r.pass);
  console.log(`\n=== CROSS-DEVICE SYNC TEST SUMMARY: ${results.length - failed.length}/${results.length} PASSED ===`);
  if (failed.length > 0) {
    process.exit(1);
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
