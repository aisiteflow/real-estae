// HomeJury app (dashboard)
import { api, esc, money, compact, toast, renderVerdict, animateVerdict, scoreClass } from './render.js';

const root = document.getElementById('root');
const params = new URLSearchParams(location.search);
const state = { config: null, user: null, trials: [], current: null, photos: [] };

const tpl = (id) => document.getElementById(id).content.cloneNode(true);

// ---------------------------------------------------------------------------
// boot
// ---------------------------------------------------------------------------
(async function boot() {
  try {
    const [config, me] = await Promise.all([api('/api/config'), api('/api/me')]);
    state.config = config; state.user = me.user;
    if (!state.user && !params.get('login') && !params.get('signup')) {
      const g = await api('/api/auth/guest', { method: 'POST' });
      state.user = g.user;
    }
  } catch (e) { root.innerHTML = `<div class="auth-wrap"><p>Could not reach the server: ${esc(e.message)}</p></div>`; return; }
  if (!state.user) return showAuth(params.get('signup') || params.get('plan') ? 'signup' : 'login');
  afterLogin();
})();

async function afterLogin() {
  const plan = params.get('plan');
  if (plan && ['agent', 'pro', 'brokerage'].includes(plan) && state.user.plan !== plan) {
    history.replaceState(null, '', '/app');
    return checkout(plan);
  }
  if (params.get('google_err')) { toast(params.get('google_err'), true); history.replaceState(null, '', '/app'); }
  if (params.get('google')) { toast('Signed in with Google — your trials are saved!'); history.replaceState(null, '', '/app'); }
  if (params.get('upgraded')) { toast(`🎉 You're on the ${state.user.planName} plan. Court is in session!`); history.replaceState(null, '', '/app'); }
  if (params.get('downgraded')) { toast('Subscription cancelled — you are back on Free.'); history.replaceState(null, '', '/app'); }
  showShell();
}

// ---------------------------------------------------------------------------
// auth
// ---------------------------------------------------------------------------
function showAuth(mode) {
  root.innerHTML = ''; root.appendChild(tpl('tpl-auth'));
  const gBox = document.getElementById('googleBox');
  if (gBox && state.config?.googleAuthEnabled) {
    gBox.innerHTML = `<a href="/api/auth/google" class="btn btn-soft" style="width:100%">Continue with Google</a><div class="dim center" style="font-size:.78rem;margin-top:.8rem">or use a username</div>`;
  }
  const form = document.getElementById('authForm');
  const setMode = (m) => {
    mode = m;
    document.querySelectorAll('.tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === m));
    document.querySelectorAll('.su').forEach(el => el.style.display = m === 'signup' ? '' : 'none');
    document.getElementById('authBtn').textContent = m === 'signup' ? 'Save & Create Account' : 'Log in';
    document.getElementById('authTitle').textContent = m === 'signup' ? 'Save your courtroom' : 'Welcome back';
    document.getElementById('authSub').textContent = m === 'signup' ? 'Pick a unique username & password, or use Google.' : 'Log in with your username and password.';
    form.password.autocomplete = m === 'signup' ? 'new-password' : 'current-password';
  };
  document.querySelectorAll('.tabs button').forEach(b => b.onclick = () => setMode(b.dataset.tab));
  setMode(mode);
  const guestBtn = document.getElementById('guestBtn');
  if (guestBtn) guestBtn.onclick = async () => {
    const g = await api('/api/auth/guest', { method: 'POST' });
    state.user = g.user;
    afterLogin();
  };
  form.onsubmit = async (e) => {
    e.preventDefault();
    const btn = document.getElementById('authBtn'); btn.disabled = true;
    try {
      const body = Object.fromEntries(new FormData(form));
      const { user } = await api(`/api/auth/${mode}`, { method: 'POST', body });
      state.user = user; afterLogin();
    } catch (err) { toast(err.message, true); btn.disabled = false; }
  };
}

// ---------------------------------------------------------------------------
// shell
// ---------------------------------------------------------------------------
async function showShell() {
  root.innerHTML = ''; root.appendChild(tpl('tpl-shell'));
  document.getElementById('newBtn').onclick = () => { location.hash = '#new'; };
  const isGuest = state.user.email?.endsWith('@guest.homejury');
  const logoutBtn = document.getElementById('logoutBtn');
  if (isGuest) {
    logoutBtn.textContent = state.config?.googleAuthEnabled ? 'G Save with Google' : '🔐 Save account';
    logoutBtn.onclick = () => {
      if (state.config?.googleAuthEnabled) location.href = '/api/auth/google';
      else showAuth('signup');
    };
  } else {
    logoutBtn.onclick = async () => { await api('/api/auth/logout', { method: 'POST' }); location.href = '/'; };
  }
  document.getElementById('profileBtn').onclick = showProfile;
  renderUser();
  await loadTrials();
  if (!state.routed) { addEventListener('hashchange', route); state.routed = true; }
  route();
}

function renderUser() {
  const u = state.user;
  document.getElementById('meName').textContent = u.name + (u.brokerage ? ` · ${u.brokerage}` : '');
  const unlimited = u.trialsLimit >= 9999;
  document.getElementById('usage').innerHTML = `
    <div style="display:flex;justify-content:space-between"><b>${esc(u.planName)} plan</b><span class="muted">${unlimited ? 'Unlimited' : `${u.trialsUsed}/${u.trialsLimit}`}</span></div>
    ${unlimited ? '<div class="muted" style="font-size:.8rem;margin-top:.3rem">Unlimited trials this month</div>' : `<div class="track"><div class="fill" style="width:${Math.min(100, u.trialsUsed / u.trialsLimit * 100)}%"></div></div><div class="muted" style="font-size:.8rem">${u.trialsLeft} trial${u.trialsLeft === 1 ? '' : 's'} left this month</div>`}
    <button class="btn ${u.plan === 'free' ? 'btn-gold' : 'btn-soft'} btn-sm" style="width:100%;margin-top:.8rem" id="upgradeBtn">${u.plan === 'free' ? '⚡ Upgrade' : 'Manage plan'}</button>`;
  document.getElementById('upgradeBtn').onclick = showPlans;
}

async function loadTrials() {
  const { trials } = await api('/api/trials');
  state.trials = trials;
  const list = document.getElementById('trialList');
  list.innerHTML = trials.length ? trials.map(t => `
    <div class="side-item" data-id="${t.id}">
      <span class="addr">${esc(t.address)}</span>
      <span class="score-pill ${scoreClass(t.appeal)}">${t.appeal}</span>
    </div>`).join('') : '<div class="dim" style="font-size:.85rem;padding:.4rem .75rem">No trials yet.</div>';
  list.querySelectorAll('[data-id]').forEach(el => el.onclick = () => { location.hash = `#trial/${el.dataset.id}`; });
  highlight();
}
function highlight() {
  const id = location.hash.startsWith('#trial/') ? location.hash.slice(7) : null;
  document.querySelectorAll('#trialList [data-id]').forEach(el => el.classList.toggle('active', el.dataset.id === id));
}

function route() {
  closeDrawer(); highlight();
  const h = location.hash;
  if (h.startsWith('#trial/')) return showTrial(h.slice(7));
  if (h === '#new' || !state.trials.length) return showNew();
  location.hash = `#trial/${state.trials[0].id}`;
}

// ---------------------------------------------------------------------------
// new trial
// ---------------------------------------------------------------------------
function showNew() {
  const main = document.getElementById('main');
  main.innerHTML = ''; main.appendChild(tpl('tpl-new'));
  state.photos = [];
  if (!state.config.aiEnabled) document.getElementById('engineBanner').innerHTML = `<div class="banner">🧪 <b>Demo engine active.</b> Verdicts are simulated from your listing's text. Add a <code>GEMINI_API_KEY</code> to the server's <code>.env</code> to have the AI jury actually look at your photos.</div>`;
  const u = state.user;
  document.getElementById('quotaNote').textContent = u.trialsLimit >= 9999 ? 'Unlimited trials on your plan.' : `${u.trialsLeft} of ${u.trialsLimit} trials left this month.`;

  const drop = document.getElementById('drop'), fileIn = document.getElementById('fileIn');
  drop.onclick = () => fileIn.click();
  fileIn.onchange = () => addFiles(fileIn.files);
  drop.ondragover = (e) => { e.preventDefault(); drop.classList.add('over'); };
  drop.ondragleave = () => drop.classList.remove('over');
  drop.ondrop = (e) => { e.preventDefault(); drop.classList.remove('over'); addFiles(e.dataTransfer.files); };

  document.getElementById('sampleBtn').onclick = () => prefill({
    address: '18 Kensington Gardens, Austin, TX',
    market: 'Austin, Texas, USA',
    propertyType: 'Detached house',
    price: 725000,
    currency: 'USD',
    yearBuilt: 2002,
    beds: 4,
    baths: 3,
    size: 2540,
    sizeUnit: 'sqft',
    monthlyFees: 75,
    comps: '3 comparable 4-bed homes sold nearby for $685k, $695k and $710k in the last 90 days',
    description: 'Bright open-concept 4 bed, 3 bath family home in a walkable neighborhood near top schools and parks. Recently renovated kitchen with quartz island, dedicated home office, two-car garage and a large shaded backyard deck. Upstairs guest bathroom is original condition and ready for cosmetic TLC.',
  }, 'Sample listing loaded — add photos or hit Summon the jury!');
  document.getElementById('trialForm').onsubmit = submitTrial;
}

async function addFiles(files) {
  for (const f of [...files]) {
    if (!f.type.startsWith('image/')) continue;
    if (state.photos.length >= 8) { toast('Up to 8 photos per trial'); break; }
    try { state.photos.push(await resize(f)); } catch { toast(`Couldn't read ${f.name}`, true); }
  }
  renderThumbs();
}
function renderThumbs() {
  const el = document.getElementById('thumbs');
  el.innerHTML = state.photos.map((p, i) => `<div class="thumb"><img src="${p}" alt=""><span>${i === 0 ? 'HERO' : i + 1}</span><button type="button" data-rm="${i}" aria-label="Remove">✕</button></div>`).join('');
  el.querySelectorAll('[data-rm]').forEach(b => b.onclick = () => { state.photos.splice(+b.dataset.rm, 1); renderThumbs(); });
}
function resize(file, max = 1280) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const s = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas'); c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(img.src);
      resolve(c.toDataURL('image/jpeg', 0.82));
    };
    img.onerror = reject;
    img.src = URL.createObjectURL(file);
  });
}

async function submitTrial(e) {
  e.preventDefault();
  if (state.user.trialsLeft <= 0) return showPlans(`You've used all your trials this month.`);
  const listing = Object.fromEntries(new FormData(e.target));
  const overlay = deliberation(listing);
  try {
    const { trial } = await api('/api/trials', { method: 'POST', body: { listing, photos: state.photos } });
    await overlay.finish(trial);
    const me = await api('/api/me'); state.user = me.user; renderUser();
    await loadTrials();
    state.current = { ...trial, crossExams: [] };
    location.hash = `#trial/${trial.id}`;
  } catch (err) {
    overlay.close();
    if (err.status === 402) showPlans(err.message); else toast(err.message, true);
  }
}

function deliberation(listing) {
  const el = document.createElement('div');
  el.className = 'deliberation';
  el.innerHTML = `<div class="delib-box">
    <div class="gavel">🔨</div>
    <h2 style="margin-top:1rem">The jury is deliberating</h2>
    <p class="muted">${esc(listing.address)} · ${esc(listing.market)}</p>
    <div class="seats">${Array.from({ length: 12 }, () => '<div class="seat">·</div>').join('')}</div>
    <div class="delib-status" id="delibStatus">Assembling 12 buyers for this market…</div>
  </div>`;
  document.body.appendChild(el);
  const seats = [...el.querySelectorAll('.seat')];
  const emojis = ['💑', '👨‍👩‍👧‍👦', '💻', '🧓', '📈', '🔨', '✈️', '👩‍💼', '🏡', '🌱', '💎', '🐕'];
  const lines = ['Seating a first-time buyer couple…', 'A young family is studying the floorplan…', 'The investor is running rental numbers…', 'Someone just zoomed in on the kitchen photo…', 'The downsizers are counting stairs…', 'A remote worker is looking for the office…', 'The relocating exec is checking schools…', 'Jurors are arguing about the asking price…', 'Tallying offers and dealbreakers…', 'Writing the verdict…'];
  let k = 0;
  const timer = setInterval(() => {
    if (k < 12) { seats[k].textContent = emojis[k]; seats[k].classList.add('thinking'); }
    el.querySelector('#delibStatus').textContent = lines[Math.min(lines.length - 1, Math.floor(k / 1.3))];
    k++;
  }, 650);
  return {
    close() { clearInterval(timer); el.remove(); },
    async finish(trial) {
      clearInterval(timer);
      el.querySelector('#delibStatus').textContent = 'All rise. The verdict is in.';
      trial.verdict.jurors.forEach((j, i) => setTimeout(() => { seats[i].textContent = j.emoji; seats[i].className = `seat filled ${j.vote}`; }, i * 80));
      await new Promise(r => setTimeout(r, 1500));
      el.remove();
    },
  };
}

// ---------------------------------------------------------------------------
// trial view
// ---------------------------------------------------------------------------
async function showTrial(id) {
  const main = document.getElementById('main');
  if (!state.current || state.current.id !== id) {
    main.innerHTML = '<div class="empty"><div class="gavel">🔨</div></div>';
    try { state.current = (await api(`/api/trials/${id}`)).trial; }
    catch (err) { main.innerHTML = `<div class="empty">${esc(err.message)}</div>`; return; }
  }
  const t = state.current;
  const shareUrl = `${location.origin}/r/${t.shareId}`;
  const prev = state.trials.find(x => x.id !== t.id && x.address.trim().toLowerCase() === t.address.trim().toLowerCase());
  const delta = prev ? t.verdict.appeal_score - prev.appeal : 0;
  const deltaPill = prev ? ` · <span class="chip ${delta >= 0 ? 'good' : 'bad'}">${delta >= 0 ? `+${delta}` : delta} pts vs earlier trial</span>` : '';
  main.innerHTML = `
    <div class="main-head">
      <div><span class="eyebrow">Trial · ${new Date(t.createdAt.replace(' ', 'T') + 'Z').toLocaleDateString()}</span>${deltaPill}<h1>${esc(t.address)}</h1><p class="muted">${esc(t.listing.market)} · ${esc(t.listing.propertyType)} · ${money(t.price, t.listing.currency)}</p></div>
      <div class="no-print" style="display:flex;gap:.5rem;flex-wrap:wrap">
        <button class="btn btn-gold btn-sm" id="shareBtn">🔗 Copy seller report link</button>
        <button class="btn btn-soft btn-sm" id="pitchBtn">✉️ Copy seller email</button>
        <button class="btn btn-soft btn-sm" id="pdfBtn">⬇ Save PDF</button>
        <a class="btn btn-soft btn-sm" href="/r/${t.shareId}" target="_blank" rel="noopener">Open report ↗</a>
        <button class="btn btn-soft btn-sm" id="rerunBtn" title="Edit the listing and run a new trial">↻ Re-run</button>
        <button class="btn btn-ghost btn-sm" id="delBtn" title="Delete trial">🗑</button>
      </div>
    </div>
    <div id="verdict">${renderVerdict(t, { interactive: true })}</div>`;
  animateVerdict(main);
  document.getElementById('pdfBtn').onclick = () => window.open(`/r/${t.shareId}`, '_blank', 'noopener');
  document.getElementById('shareBtn').onclick = () => copy(shareUrl, 'Seller report link copied — send it to your seller!');
  document.getElementById('pitchBtn').onclick = () => {
    const v = t.verdict;
    const topObj = v.objections[0];
    const email = `Subject: Buyer Jury Verdict for ${t.address}\n\nHi,\n\nI ran ${t.address} through a 12-buyer market simulation to see how local buyers react before we make our next move.\n\n• Appeal Score: ${v.appeal_score}/100 (${v.stats.tours} of ${v.jurors.length} buyers would book a viewing)\n• Price Verdict: ${v.price_verdict.replace('_', ' ')} (jury-backed list price: ${money(v.suggested_price, t.listing.currency)})\n${topObj ? `• Top Buyer Hesitation: ${topObj.issue} (${topObj.jurors_affected} buyers) — ${topObj.fix}\n` : ''}\nYou can view the full 12-buyer report here:\n${shareUrl}\n\nLet me know when you have 10 minutes to review the takeaways together.`;
    copy(email, 'Ready-to-send seller email copied!');
  };
  document.getElementById('delBtn').onclick = async () => {
    if (!confirm('Delete this trial permanently?')) return;
    await api(`/api/trials/${t.id}`, { method: 'DELETE' });
    state.current = null; await loadTrials(); location.hash = state.trials.length ? `#trial/${state.trials[0].id}` : '#new';
  };
  document.getElementById('rerunBtn').onclick = () => { location.hash = '#new'; setTimeout(() => prefill(t.listing), 50); };
  main.querySelectorAll('[data-ask]').forEach(b => b.onclick = () => openDrawer(+b.dataset.ask));
  main.querySelectorAll('[data-copy]').forEach(b => b.onclick = () => copy(document.getElementById(b.dataset.copy).innerText, 'Copied to clipboard'));
}

function prefill(l, msg = 'Listing loaded — make your changes, add photos and re-run the trial.') {
  const f = document.getElementById('trialForm'); if (!f) return;
  for (const [k, v] of Object.entries(l)) if (f.elements[k] && v !== null && v !== undefined && v !== 0) f.elements[k].value = v;
  toast(msg);
}

async function copy(text, msg) {
  try { await navigator.clipboard.writeText(text); toast(msg); }
  catch { prompt('Copy this:', text); }
}

// ---------------------------------------------------------------------------
// cross-examination drawer
// ---------------------------------------------------------------------------
function openDrawer(jurorId) {
  const t = state.current, j = t.verdict.jurors[jurorId];
  const d = document.getElementById('drawer');
  const msgs = (t.crossExams || []).filter(c => c.juror === jurorId);
  const suggestions = ['What would make you offer asking price?', 'What did you think of the photos?', 'What is your real maximum offer?', 'What would change your mind?'];
  d.innerHTML = `
    <div class="drawer-head">
      <div class="av" style="width:48px;height:48px;border-radius:14px;display:grid;place-items:center;font-size:1.6rem;background:var(--surface-2)">${esc(j.emoji)}</div>
      <div style="flex:1"><b>${esc(j.name)}</b><div class="muted" style="font-size:.82rem">${esc(j.archetype)} · ${j.age} · <span class="vote-${j.vote}">${j.vote}</span></div></div>
      <button class="icon-btn" id="closeDrawer" aria-label="Close">✕</button>
    </div>
    <div class="drawer-body" id="msgs">
      <div class="msg a"><i>“${esc(j.first_impression)}”</i><div class="dim" style="font-size:.75rem;margin-top:.4rem">${esc(j.household)} · budget up to ${money(j.budget_max, t.listing.currency)}</div></div>
      ${msgs.map(m => `<div class="msg q">${esc(m.question)}</div><div class="msg a">${esc(m.answer)}</div>`).join('')}
    </div>
    <div style="padding:0 1rem .6rem" class="suggest">${suggestions.map(s => `<button class="chip" data-s="${esc(s)}">${esc(s)}</button>`).join('')}</div>
    <form class="drawer-foot" id="askForm"><input class="input" name="q" placeholder="Ask ${esc(j.name.split(' ')[0])} anything…" autocomplete="off"><button class="btn btn-gold" id="askBtn">Ask</button></form>`;
  d.classList.add('open');
  const body = d.querySelector('#msgs'); body.scrollTop = body.scrollHeight;
  d.querySelector('#closeDrawer').onclick = closeDrawer;
  d.querySelectorAll('[data-s]').forEach(b => b.onclick = () => { d.querySelector('[name=q]').value = b.dataset.s; d.querySelector('#askForm').requestSubmit(); });
  d.querySelector('#askForm').onsubmit = async (e) => {
    e.preventDefault();
    const input = e.target.q; const question = input.value.trim(); if (!question) return;
    input.value = ''; const btn = d.querySelector('#askBtn'); btn.disabled = true;
    body.insertAdjacentHTML('beforeend', `<div class="msg q">${esc(question)}</div><div class="msg a" id="typing"><span class="dim">${esc(j.name.split(' ')[0])} is thinking…</span></div>`);
    body.scrollTop = body.scrollHeight;
    try {
      const { answer } = await api(`/api/trials/${t.id}/ask`, { method: 'POST', body: { juror: jurorId, question } });
      document.getElementById('typing').outerHTML = `<div class="msg a">${esc(answer)}</div>`;
      (t.crossExams ||= []).push({ juror: jurorId, question, answer });
    } catch (err) {
      document.getElementById('typing').remove();
      if (err.status === 402) showPlans(err.message); else toast(err.message, true);
    }
    btn.disabled = false; body.scrollTop = body.scrollHeight;
  };
}
function closeDrawer() { document.getElementById('drawer')?.classList.remove('open'); }
addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  const modals = document.querySelectorAll('.modal-bg');
  if (modals.length) modals[modals.length - 1].remove();
  else closeDrawer();
});

// ---------------------------------------------------------------------------
// plans / billing / profile
// ---------------------------------------------------------------------------
function modal(html) {
  const bg = document.createElement('div'); bg.className = 'modal-bg';
  bg.innerHTML = `<div class="card modal">${html}<button class="icon-btn close" aria-label="Close">✕</button></div>`;
  bg.onclick = (e) => { if (e.target === bg || e.target.closest('.close')) bg.remove(); };
  document.body.appendChild(bg);
  return bg;
}

function showPlans(reason) {
  const u = state.user;
  const features = { free: ['2 trials / month', '3 cross-exam questions', 'HomeJury-branded reports'], agent: ['20 trials / month', '50 cross-exam questions', 'Photo critique', 'Seller report links'] };
  const m = modal(`
    <span class="eyebrow">Plans</span>
    <h2 style="margin:.6rem 0 .4rem">${reason ? esc(reason) : 'Upgrade your courtroom'}</h2>
    <p class="muted" style="margin-bottom:1.6rem">${state.config.billingLive ? 'Secure checkout by Lemon Squeezy. Cancel anytime.' : '🧪 Demo billing: upgrades apply instantly without payment. Add Lemon Squeezy keys to go live.'}</p>
    <div class="pricing" style="grid-template-columns:repeat(auto-fit,minmax(240px,1fr))">${state.config.plans.map(p => `
      <div class="card plan ${p.id === 'agent' ? 'hot' : ''}">
        ${p.id === 'agent' ? '<span class="tag">WEEK 1 LAUNCH</span>' : ''}
        <h3>${p.name}</h3><div class="price">$${p.price}<small>/mo</small></div>
        <ul>${(features[p.id] || []).map(f => `<li>${f}</li>`).join('')}</ul>
        ${u.plan === p.id ? '<button class="btn btn-soft" disabled>Current plan</button>'
          : p.id === 'free' ? `<button class="btn btn-ghost" data-portal>Downgrade</button>`
          : `<button class="btn ${p.id === 'agent' ? 'btn-gold' : 'btn-ghost'}" data-plan="${p.id}">Choose ${p.name} — $${p.price}/mo</button>`}
      </div>`).join('')}</div>`);
  m.querySelectorAll('[data-plan]').forEach(b => b.onclick = () => checkout(b.dataset.plan, b));
  m.querySelectorAll('[data-portal]').forEach(b => b.onclick = async () => {
    try { const { url } = await api('/api/billing/portal', { method: 'POST' }); location.href = url; } catch (err) { toast(err.message, true); }
  });
}

async function checkout(plan, btn) {
  if (btn) btn.disabled = true;
  try { const { url } = await api('/api/billing/checkout', { method: 'POST', body: { plan } }); location.href = url; }
  catch (err) { toast(err.message, true); if (btn) btn.disabled = false; else showShell(); }
}

function showProfile() {
  const u = state.user;
  const m = modal(`
    <h2 style="margin-bottom:.4rem">Your profile</h2>
    <p class="muted" style="margin-bottom:1.4rem">Your name and brokerage appear on every seller report you share.</p>
    <form class="row" id="profForm" style="max-width:480px">
      <div class="field"><label>Name</label><input class="input" name="name" value="${esc(u.name)}"></div>
      <div class="field"><label>Brokerage</label><input class="input" name="brokerage" value="${esc(u.brokerage)}"></div>
      <div class="field"><label>Email</label><input class="input" value="${esc(u.email)}" disabled></div>
      <button class="btn btn-gold">Save</button>
    </form>`);
  m.querySelector('.modal').style.width = 'min(560px,100%)';
  m.querySelector('#profForm').onsubmit = async (e) => {
    e.preventDefault();
    try { const { user } = await api('/api/me', { method: 'POST', body: Object.fromEntries(new FormData(e.target)) }); state.user = user; renderUser(); m.remove(); toast('Profile saved'); }
    catch (err) { toast(err.message, true); }
  };
}
