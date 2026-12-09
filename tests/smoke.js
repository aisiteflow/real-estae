// HomeJury end-to-end smoke test (zero external dependencies)
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const PORT = 3456;
const BASE = `http://127.0.0.1:${PORT}`;
const TMP_DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'homejury-test-'));

// Valid 1x1 transparent PNG data URL
const TINY_PNG =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';

async function waitForServer(proc) {
  for (let i = 0; i < 60; i++) {
    if (proc.exitCode !== null) throw new Error(`Server exited early with code ${proc.exitCode}`);
    try {
      const r = await fetch(`${BASE}/api/config`);
      if (r.ok) return;
    } catch { /* wait */ }
    await new Promise(r => setTimeout(r, 150));
  }
  throw new Error('Server did not become ready in time');
}

async function req(p, { method = 'GET', body, cookie } = {}) {
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (cookie) headers.Cookie = cookie;
  const res = await fetch(`${BASE}${p}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const ct = res.headers.get('content-type') || '';
  const data = ct.includes('application/json') ? await res.json() : await res.text();
  return { status: res.status, headers: res.headers, data };
}

function extractCookie(res) {
  const raw = res.headers.get('set-cookie');
  if (!raw) return '';
  return raw.split(';')[0];
}

const env = { ...process.env, PORT: String(PORT), APP_URL: BASE, DATA_DIR: TMP_DATA, SKIP_DOTENV: '1', FORCE_DEMO_BILLING: '1', LEMONSQUEEZY_WEBHOOK_SECRET: 'test-ls-secret' };
delete env.GEMINI_API_KEY;
delete env.GOOGLE_API_KEY;
delete env.STRIPE_SECRET_KEY;

const proc = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', 'server.js'], {
  env,
  stdio: ['ignore', 'pipe', 'pipe'],
});

let stderr = '';
proc.stderr.on('data', d => { stderr += d.toString(); });

try {
  await waitForServer(proc);
  console.log('1. Checking HTML pages & HEAD...');
  for (const route of ['/', '/app', '/r/demo', '/blog', '/privacy', '/blog/why-homes-sit-on-market-ai-buyer-jury', '/blog/how-to-justify-price-reduction-to-seller']) {
    const r = await req(route);
    assert.equal(r.status, 200, `GET ${route} should be 200`);
    assert.ok(r.data.includes('HomeJury'), `GET ${route} should render HomeJury`);
    if (['/', '/blog', '/privacy'].includes(route)) {
      assert.ok(r.data.includes('/js/nav.js'), `${route} should include /js/nav.js`);
    }
  }
  const navJs = await req('/js/nav.js');
  assert.equal(navJs.status, 200, 'GET /js/nav.js should be 200');
  const robots = await req('/robots.txt');
  assert.equal(robots.status, 200, 'GET /robots.txt should be 200');
  const sitemap = await req('/sitemap.xml');
  assert.equal(sitemap.status, 200, 'GET /sitemap.xml should be 200');
  const head = await fetch(`${BASE}/`, { method: 'HEAD' });
  assert.equal(head.status, 200, 'HEAD / should be 200');

  console.log('2. Checking /api/config, Cache-Control: no-store & demo report...');
  const cfg = await req('/api/config');
  assert.equal(cfg.status, 200);
  assert.equal(cfg.headers.get('cache-control'), 'no-store');
  assert.equal(cfg.data.demoBilling, true);
  assert.equal(cfg.data.plans.length, 2);

  const demo = await req('/api/public/trials/demo');
  assert.equal(demo.status, 200);
  assert.equal(demo.data.trial.verdict.jurors.length, 12);
  assert.equal(demo.data.trial.photos.length, 5, 'Demo should include all 5 SVG illustrations');
  for (const photoPath of demo.data.trial.photos) {
    const imgRes = await fetch(`${BASE}${photoPath}`);
    assert.equal(imgRes.status, 200, `Demo photo ${photoPath} should serve 200`);
  }

  console.log('3. Checking auth requirement (401 unauthenticated, 404 guest removed), username signup/login & email auth...');
  const unauthTrials = await req('/api/trials');
  assert.equal(unauthTrials.status, 401, 'Unauthenticated /api/trials should require login (401)');
  const guestRemoved = await req('/api/auth/guest', { method: 'POST' });
  assert.equal(guestRemoved.status, 404, 'Guest endpoint should be removed (404)');

  const uname = `agent_${Date.now()}`;
  const uSignup = await req('/api/auth/signup', {
    method: 'POST',
    body: { firstName: 'Ali', lastName: 'Khan', username: uname, password: 'password123' },
  });
  assert.equal(uSignup.status, 200);
  assert.equal(uSignup.data.user.username, uname);
  assert.equal(uSignup.data.user.contactEmail, '', 'Internal @user.homejury email should not expose as contactEmail');
  const uCookie = extractCookie(uSignup);

  const dupUser = await req('/api/auth/signup', {
    method: 'POST',
    body: { firstName: 'Ali', lastName: 'Khan', username: uname, password: 'password123' },
  });
  assert.equal(dupUser.status, 409, 'Duplicate username should be rejected');

  const uLogin = await req('/api/auth/login', {
    method: 'POST',
    body: { username: uname, password: 'password123' },
  });
  assert.equal(uLogin.status, 200);

  // Verify username trial hides internal @user.homejury email until contactEmail is saved
  const uTrial = await req('/api/trials', {
    method: 'POST',
    cookie: uCookie,
    body: { listing: { address: '77 Maple Ave', market: 'London, UK', propertyType: 'Flat', price: 450000, currency: 'GBP', beds: 2, baths: 1, description: 'Bright flat.' }, photos: [] },
  });
  assert.equal(uTrial.status, 200);
  const uPubBefore = await req(`/api/public/trials/${uTrial.data.trial.shareId}`);
  assert.equal(uPubBefore.data.agent.email, '', 'Public report must not leak @user.homejury');

  const uProf = await req('/api/me', {
    method: 'POST',
    cookie: uCookie,
    body: { name: 'Ali Khan', brokerage: 'Khan Homes', contactEmail: 'ali@khanhomes.com' },
  });
  assert.equal(uProf.status, 200);
  assert.equal(uProf.data.user.contactEmail, 'ali@khanhomes.com');
  assert.ok(extractCookie(uProf).startsWith('hj_session='), 'POST /api/me should refresh signed session cookie');
  const uPubAfter = await req(`/api/public/trials/${uTrial.data.trial.shareId}`);
  assert.equal(uPubAfter.data.agent.email, 'ali@khanhomes.com');

  const email = `agent_${Date.now()}@example.com`;
  const signup = await req('/api/auth/signup', {
    method: 'POST',
    body: { email, name: 'Jane Parker', brokerage: 'Parker Realty', password: 'password123' },
  });
  assert.equal(signup.status, 200);
  let cookie = extractCookie(signup);
  assert.ok(cookie.startsWith('hj_session='), 'Should set hj_session cookie');
  assert.equal(signup.data.user.plan, 'free');

  const me1 = await req('/api/me', { cookie });
  assert.equal(me1.status, 200);
  assert.equal(me1.headers.get('cache-control'), 'no-store');
  assert.equal(me1.data.user.email, email);

  const logout = await req('/api/auth/logout', { method: 'POST', cookie });
  assert.equal(logout.status, 200);

  const meAfterLogout = await req('/api/me', { cookie });
  assert.equal(meAfterLogout.data.user, null, 'Session should be invalidated on logout');

  const badLogin = await req('/api/auth/login', {
    method: 'POST',
    body: { email, password: 'wrongpassword' },
  });
  assert.equal(badLogin.status, 401);

  const goodLogin = await req('/api/auth/login', {
    method: 'POST',
    body: { email, password: 'password123' },
  });
  assert.equal(goodLogin.status, 200);
  cookie = extractCookie(goodLogin);
  assert.ok(cookie.startsWith('hj_session='));

  console.log('4. Checking profile update...');
  const prof = await req('/api/me', {
    method: 'POST',
    cookie,
    body: { name: 'Jane Parker', brokerage: 'Apex Global Realty' },
  });
  assert.equal(prof.status, 200);
  assert.equal(prof.data.user.brokerage, 'Apex Global Realty');

  console.log('5. Creating Trial #1 with uploaded photo...');
  const sampleListing = {
    address: '101 Oakridge Lane',
    market: 'Austin, Texas, USA',
    propertyType: 'Detached house',
    price: 580000,
    currency: 'USD',
    beds: 4,
    baths: 2.5,
    size: 2300,
    sizeUnit: 'sqft',
    yearBuilt: 1998,
    monthlyFees: 50,
    comps: '3 comparable homes sold for $560k, $570k and $590k',
    description: 'Bright open-plan kitchen with quartz island, home office, two-car garage and large private backyard deck. Some dated carpet upstairs.',
  };
  const t1Res = await req('/api/trials', {
    method: 'POST',
    cookie,
    body: { listing: sampleListing, photos: [TINY_PNG] },
  });
  assert.equal(t1Res.status, 200);
  const t1 = t1Res.data.trial;
  assert.equal(t1.verdict.jurors.length, 12);
  assert.ok(t1.verdict.appeal_score >= 0 && t1.verdict.appeal_score <= 100);
  assert.ok(t1.verdict.objections.length >= 1);
  assert.ok(t1.verdict.hooks.length >= 1);
  assert.equal(t1.verdict.photo_notes.length, 1);
  assert.ok(t1.verdict.rewrite_headline.length > 0);
  assert.ok(t1.verdict.seller_talking_points.length >= 1);
  assert.equal(t1.photos.length, 1);

  const upImg = await fetch(`${BASE}${t1.photos[0]}`);
  assert.equal(upImg.status, 200);
  assert.ok((upImg.headers.get('content-type') || '').includes('image/png'));

  // Simulate Vercel /tmp disk loss and verify SQLite photos_data fallback still serves 200!
  fs.rmSync(path.join(TMP_DATA, 'uploads', t1.id), { recursive: true, force: true });
  const upImgFallback = await fetch(`${BASE}${t1.photos[0]}`);
  assert.equal(upImgFallback.status, 200, 'Photo should still serve from SQLite photos_data after disk loss');
  assert.ok((upImgFallback.headers.get('content-type') || '').includes('image/png'));

  // Check client vault restore endpoint (/api/trials/restore)
  const restoredId = crypto.randomUUID();
  const restoredShare = crypto.randomBytes(6).toString('base64url');
  const restoreRes = await req('/api/trials/restore', {
    method: 'POST',
    cookie,
    body: {
      trials: [{
        id: restoredId, shareId: restoredShare, address: '99 Restored Way', price: 500000,
        listing: sampleListing, verdict: t1.verdict, engine: 'simulator', photoCount: 1, photosData: [TINY_PNG],
      }],
    },
  });
  assert.equal(restoreRes.status, 200);
  assert.equal(restoreRes.data.restored, 1);
  const restoredDetail = await req(`/api/trials/${restoredId}`, { cookie });
  assert.equal(restoredDetail.status, 200);
  const restoredPub = await req(`/api/public/trials/${restoredShare}`);
  assert.equal(restoredPub.status, 200);
  const delRestored = await req(`/api/trials/${restoredId}`, { method: 'DELETE', cookie });
  assert.equal(delRestored.status, 200);

  console.log('6. Checking trial listing, detail, and public share report...');
  const listRes = await req('/api/trials', { cookie });
  assert.equal(listRes.status, 200);
  assert.ok(listRes.data.trials.some(x => x.id === t1.id));

  const detailRes = await req(`/api/trials/${t1.id}`, { cookie });
  assert.equal(detailRes.status, 200);
  assert.equal(detailRes.data.trial.id, t1.id);

  const pubRes = await req(`/api/public/trials/${t1.shareId}`);
  assert.equal(pubRes.status, 200);
  assert.equal(pubRes.data.agent.brokerage, 'Apex Global Realty');

  console.log('7. Checking cross-examination + free cross-exam limit (3 max)...');
  for (let qIdx = 1; qIdx <= 3; qIdx++) {
    const ask = await req(`/api/trials/${t1.id}/ask`, {
      method: 'POST',
      cookie,
      body: { juror: 0, question: `Question ${qIdx}: what would change your mind?` },
    });
    assert.equal(ask.status, 200);
    assert.ok(ask.data.answer.length > 5);
  }
  const ask4 = await req(`/api/trials/${t1.id}/ask`, {
    method: 'POST',
    cookie,
    body: { juror: 0, question: 'One more question?' },
  });
  assert.equal(ask4.status, 402, 'Free plan should limit cross-exam to 3 questions');

  const detailAfterAsk = await req(`/api/trials/${t1.id}`, { cookie });
  assert.equal(detailAfterAsk.data.trial.crossExams.length, 3);

  console.log('8. Checking Free plan monthly trial quota (2 max) + demo billing upgrade...');
  const t2Res = await req('/api/trials', {
    method: 'POST',
    cookie,
    body: { listing: { ...sampleListing, address: '102 Oakridge Lane' }, photos: [] },
  });
  assert.equal(t2Res.status, 200);

  const t3Blocked = await req('/api/trials', {
    method: 'POST',
    cookie,
    body: { listing: { ...sampleListing, address: '103 Oakridge Lane' }, photos: [] },
  });
  assert.equal(t3Blocked.status, 402, 'Free plan should block 3rd trial with 402');

  const upgrade = await req('/api/billing/checkout', {
    method: 'POST',
    cookie,
    body: { plan: 'agent' },
  });
  assert.equal(upgrade.status, 200);
  assert.equal(upgrade.data.demo, true);

  const t3Allowed = await req('/api/trials', {
    method: 'POST',
    cookie,
    body: { listing: { ...sampleListing, address: '103 Oakridge Lane' }, photos: [] },
  });
  assert.equal(t3Allowed.status, 200, 'Agent plan should allow 3rd trial');

  console.log('9. Checking Lemon Squeezy webhook signature + subscription lifecycle...');
  const userId = me1.data.user.id;
  const cancelPayload = JSON.stringify({
    meta: { event_name: 'subscription_cancelled', custom_data: { user_id: String(userId), plan: 'agent' } },
    data: { attributes: { status: 'cancelled', customer_id: 999 } },
  });
  const badSigRes = await fetch(`${BASE}/api/lemonsqueezy/webhook`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Signature': 'bad' },
    body: cancelPayload,
  });
  assert.equal(badSigRes.status, 400, 'Invalid webhook signature should return 400');

  const cancelSig = crypto.createHmac('sha256', 'test-ls-secret').update(cancelPayload).digest('hex');
  const cancelRes = await fetch(`${BASE}/api/lemonsqueezy/webhook`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Signature': cancelSig },
    body: cancelPayload,
  });
  assert.equal(cancelRes.status, 200);
  const afterCancel = await req('/api/me', { cookie });
  assert.equal(afterCancel.data.user.plan, 'free');

  const activatePayload = JSON.stringify({
    meta: { event_name: 'subscription_created', custom_data: { user_id: String(userId), plan: 'agent' } },
    data: { attributes: { status: 'active', customer_id: 999 } },
  });
  const activateSig = crypto.createHmac('sha256', 'test-ls-secret').update(activatePayload).digest('hex');
  const activateRes = await fetch(`${BASE}/api/lemonsqueezy/webhook`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Signature': activateSig },
    body: activatePayload,
  });
  assert.equal(activateRes.status, 200);
  const afterActivate = await req('/api/me', { cookie });
  assert.equal(afterActivate.data.user.plan, 'agent');

  console.log('10. Checking trial deletion...');
  const del = await req(`/api/trials/${t1.id}`, { method: 'DELETE', cookie });
  assert.equal(del.status, 200);
  const afterDel = await req(`/api/trials/${t1.id}`, { cookie });
  assert.equal(afterDel.status, 404);

  console.log('\nAll HomeJury smoke tests passed!\n');
} catch (err) {
  console.error('Smoke test failed:', err);
  if (stderr) console.error('Server stderr:\n', stderr);
  process.exitCode = 1;
} finally {
  proc.kill();
  await new Promise(r => setTimeout(r, 200));
  fs.rmSync(TMP_DATA, { recursive: true, force: true });
}
