// HomeJury - shared verdict renderer (used by the app and the public seller report)
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function money(n, currency = 'USD') {
  try { return new Intl.NumberFormat('en', { style: 'currency', currency, maximumFractionDigits: 0 }).format(n || 0); }
  catch { return `${currency} ${Math.round(n || 0).toLocaleString('en')}`; }
}
export function compact(n, currency = 'USD') {
  try { return new Intl.NumberFormat('en', { style: 'currency', currency, notation: 'compact', maximumFractionDigits: 1 }).format(n || 0); }
  catch { return money(n, currency); }
}
export const scoreColor = (s) => s >= 70 ? 'var(--buy)' : s >= 50 ? 'var(--maybe)' : 'var(--pass)';
export const scoreClass = (s) => s >= 70 ? 'bg-BUY' : s >= 50 ? 'bg-MAYBE' : 'bg-PASS';

function gauge(score) {
  const r = 80, c = 2 * Math.PI * r, off = c * (1 - score / 100);
  return `<div class="gauge">
    <svg width="190" height="190" viewBox="0 0 190 190">
      <circle cx="95" cy="95" r="${r}" fill="none" stroke="var(--surface-2)" stroke-width="14"/>
      <circle class="gauge-arc" cx="95" cy="95" r="${r}" fill="none" stroke="${scoreColor(score)}" stroke-width="14" stroke-linecap="round"
        stroke-dasharray="${c}" stroke-dashoffset="${c}" data-off="${off}" style="transition: stroke-dashoffset 1.4s cubic-bezier(.2,.9,.3,1)"/>
    </svg>
    <div class="val"><div><b data-count="${score}">0</b><small>Market appeal</small></div></div>
  </div>`;
}

export function jurorCard(j, { currency, interactive, delay = 0 }) {
  return `<article class="juror ${j.vote}" style="animation-delay:${delay}ms">
    <span class="stamp vote-${j.vote}" style="animation-delay:${delay + 250}ms">${j.vote}</span>
    <div class="juror-head">
      <div class="av">${esc(j.emoji)}</div>
      <div><div class="nm">${esc(j.name)}</div><div class="ar">${esc(j.archetype)} · ${j.age}</div></div>
    </div>
    <blockquote>“${esc(j.first_impression)}”</blockquote>
    <div class="interest"><span>Interest</span><div class="track"><div class="fill" style="width:${j.interest}%"></div></div><b>${j.interest}</b></div>
    <div class="tags">
      ${j.loves.map(l => `<span class="chip good">♥ ${esc(l)}</span>`).join('')}
      ${j.dealbreakers.map(d => `<span class="chip bad">✕ ${esc(d)}</span>`).join('')}
    </div>
    <div class="juror-foot">
      <span>${j.offer ? `Would offer <b>${money(j.offer, currency)}</b>` : `<span class="vote-PASS">No offer</span>`}</span>
      ${interactive ? `<button class="btn btn-soft btn-sm" data-ask="${j.id}">Cross-examine →</button>` : `<span>Budget ${compact(j.budget_max, currency)}</span>`}
    </div>
  </article>`;
}

export function renderVerdict(trial, { interactive = false, showListing = true } = {}) {
  const v = trial.verdict, l = trial.listing, cur = l.currency, s = v.stats;
  const pct = (n) => (n / Math.max(1, v.jurors.length)) * 100;
  const priceDelta = v.suggested_price - l.price;
  const totalCostLow = v.objections.reduce((a, o) => a + o.fix_cost_low, 0);
  const totalUplift = v.objections.reduce((a, o) => a + o.value_impact, 0);
  const maxHook = Math.max(1, ...v.hooks.map(h => h.jurors_mentioned));
  const photoNote = (i) => v.photo_notes.find(p => p.photo === i + 1);

  return `<div class="verdict">
    <div class="card v-hero">
      ${gauge(v.appeal_score)}
      <div>
        <span class="eyebrow">⚖️ The verdict${trial.engine === 'simulator' ? ' · demo engine' : ''}</span>
        <div class="v-headline">${esc(v.verdict_headline)}</div>
        <div class="v-meta">
          ${showListing ? `<span class="chip">📍 ${esc(l.address)}</span>` : ''}
          <span class="chip">💰 ${money(l.price, cur)}</span>
          <span class="chip">🛏 ${l.beds} bd · 🛁 ${l.baths} ba${l.size ? ` · 📐 ${Number(l.size).toLocaleString('en')} ${l.sizeUnit}` : ''}</span>
          <span class="badge bg-${v.price_verdict}">${v.price_verdict.replace('_', ' ')}</span>
        </div>
        <div class="votebar"><div class="b" style="width:${pct(s.buy)}%"></div><div class="m" style="width:${pct(s.maybe)}%"></div><div class="p" style="width:${pct(s.pass)}%"></div></div>
        <div class="legend"><span><i style="background:var(--buy)"></i>${s.buy} would buy</span><span><i style="background:var(--maybe)"></i>${s.maybe} on the fence</span><span><i style="background:var(--pass)"></i>${s.pass} walked away</span></div>
      </div>
    </div>

    <div class="kpis">
      <div class="card kpi"><small>Would book a viewing</small><b>${s.tours} / ${v.jurors.length}</b><span>${Math.round(pct(s.tours))}% viewing rate</span></div>
      <div class="card kpi"><small>Offer range</small><b>${s.offers ? `${compact(s.offer_low, cur)} – ${compact(s.offer_high, cur)}` : '—'}</b><span>${s.offers} offers · median ${s.offers ? compact(s.offer_median, cur) : '—'}</span></div>
      <div class="card kpi"><small>Jury-backed list price</small><b>${money(v.suggested_price, cur)}</b><span class="${priceDelta < 0 ? 'vote-PASS' : 'vote-BUY'}">${priceDelta === 0 ? 'Hold the price' : `${priceDelta > 0 ? '+' : ''}${money(priceDelta, cur)} vs asking`}</span></div>
      <div class="card kpi"><small>Predicted days on market</small><b>${v.predicted_days_on_market} days</b><span>Ideal buyer: ${esc(v.ideal_buyer)}</span></div>
    </div>

    <div class="card">
      <div class="panel-title">
        <h3>👥 The jury <span class="muted" style="font-family:var(--sans);font-size:.9rem;font-weight:400">${v.jurors.length} simulated buyers toured this listing</span></h3>
        <div class="filter-pills">
          <button type="button" class="filter-pill on" data-jfilter="ALL">All (${v.jurors.length})</button>
          <button type="button" class="filter-pill" data-jfilter="BUY">BUY (${s.buy})</button>
          <button type="button" class="filter-pill" data-jfilter="MAYBE">MAYBE (${s.maybe})</button>
          <button type="button" class="filter-pill" data-jfilter="PASS">PASS (${s.pass})</button>
          <button type="button" class="filter-pill" data-jsort="offer">Sort: Highest offer ↓</button>
        </div>
      </div>
      <div class="jury" id="juryGrid">${v.jurors.map((j, i) => jurorCard(j, { currency: cur, interactive, delay: i * 90 })).join('')}</div>
    </div>

    <div class="card">
      <div class="panel-title"><h3>🛠 Fix-it ROI</h3><span class="chip good">Fix all for ~${money(totalCostLow, cur)}+ · est. uplift ${money(totalUplift, cur)}</span></div>
      <table class="fix">
        <thead><tr><th>Objection</th><th>Buyers</th><th>Cost to fix</th><th>Est. uplift</th><th>ROI</th></tr></thead>
        <tbody>${v.objections.map(o => {
          const mid = (o.fix_cost_low + o.fix_cost_high) / 2;
          const roi = mid > 0 ? `${(o.value_impact / mid).toFixed(1)}×` : 'Free win';
          return `<tr>
            <td><div class="issue">${esc(o.issue)} <span class="badge bg-${o.priority}">${o.priority}</span></div><div class="fixtxt">→ ${esc(o.fix)}</div></td>
            <td><div class="dots">${Array.from({ length: v.jurors.length }, (_, k) => `<i class="${k < o.jurors_affected ? 'on' : ''}"></i>`).join('')}</div><small class="muted">${o.jurors_affected} of ${v.jurors.length}</small></td>
            <td>${o.fix_cost_high ? `${compact(o.fix_cost_low, cur)}–${compact(o.fix_cost_high, cur)}` : 'Free'}</td>
            <td class="vote-BUY">+${compact(o.value_impact, cur)}</td>
            <td><span class="roi-x">${roi}</span></td>
          </tr>`;
        }).join('')}</tbody>
      </table>
    </div>

    <div class="two-col">
      <div class="card">
        <div class="panel-title"><h3>✨ What buyers loved</h3></div>
        <div class="hooks">${v.hooks.map(h => `<div class="hook"><span>${esc(h.feature)}</span><b>${h.jurors_mentioned}</b><div class="bar"><div style="width:${(h.jurors_mentioned / maxHook) * 100}%"></div></div></div>`).join('')}</div>
      </div>
      <div class="card">
        <div class="panel-title"><h3>🗣 Seller talking points</h3>${interactive ? `<button class="btn btn-soft btn-sm" data-copy="talking">Copy</button>` : ''}</div>
        <ul class="talking" id="talking">${v.seller_talking_points.map(t => `<li>${esc(t)}</li>`).join('')}</ul>
      </div>
    </div>

    ${trial.photos.length ? `<div class="card">
      <div class="panel-title"><h3>📸 Photo critique</h3><span class="muted">Order photos by score — buyers decide in the first three.</span></div>
      <div class="photos">${trial.photos.map((src, i) => { const n = photoNote(i); return `<div class="photo"><div class="img">${src ? `<img src="${esc(src)}" alt="Listing photo ${i + 1}" loading="lazy">` : ''}${n ? `<span class="score" style="color:${scoreColor(n.score * 10)}">${n.score}/10</span>` : ''}</div><p>${n ? esc(n.note) : 'No notes.'}</p></div>`; }).join('')}</div>
    </div>` : ''}

    <div class="card">
      <div class="panel-title"><h3>✍️ Jury-proof listing copy</h3>${interactive ? `<button class="btn btn-soft btn-sm" data-copy="rewrite">Copy</button>` : ''}</div>
      <div class="rewrite" id="rewrite"><h4>${esc(v.rewrite_headline)}</h4><p>${esc(v.rewrite_description)}</p></div>
    </div>

    <p class="disclaimer">HomeJury simulates buyer reactions with AI to help you market a property. It is not an appraisal, valuation or guarantee of sale price.</p>
  </div>`;
}

// animate gauge + counters + interactive jury filters once the verdict HTML is in the DOM
export function animateVerdict(root) {
  requestAnimationFrame(() => {
    root.querySelectorAll('.gauge-arc').forEach(a => { a.style.strokeDashoffset = a.dataset.off; });
    root.querySelectorAll('[data-count]').forEach(el => {
      const target = Number(el.dataset.count); const t0 = performance.now();
      const tick = (t) => { const p = Math.min(1, (t - t0) / 1300); el.textContent = Math.round(target * (1 - Math.pow(1 - p, 3))); if (p < 1) requestAnimationFrame(tick); };
      requestAnimationFrame(tick);
    });
  });
  const grid = root.querySelector('#juryGrid');
  if (!grid) return;
  const cards = [...grid.children];
  root.querySelectorAll('[data-jfilter]').forEach(btn => {
    btn.onclick = () => {
      root.querySelectorAll('[data-jfilter]').forEach(b => b.classList.remove('on'));
      btn.classList.add('on');
      const f = btn.dataset.jfilter;
      cards.forEach(c => { c.style.display = (f === 'ALL' || c.classList.contains(f)) ? '' : 'none'; });
    };
  });
  const sortBtn = root.querySelector('[data-jsort="offer"]');
  if (sortBtn) {
    let sorted = false;
    sortBtn.onclick = () => {
      sorted = !sorted;
      sortBtn.classList.toggle('on', sorted);
      const ordered = sorted
        ? [...cards].sort((a, b) => offerNum(b) - offerNum(a))
        : cards;
      ordered.forEach(c => grid.appendChild(c));
    };
  }
}
function offerNum(card) {
  const txt = card.querySelector('.juror-foot b')?.textContent || '0';
  return Number(txt.replace(/[^\d.]/g, '')) || 0;
}

export function toast(msg, isError = false) {
  let t = document.getElementById('toast');
  if (!t) { t = document.createElement('div'); t.id = 'toast'; t.setAttribute('role', 'status'); t.setAttribute('aria-live', 'polite'); document.body.appendChild(t); }
  t.textContent = msg; t.className = isError ? 'error show' : 'show';
  clearTimeout(t._h); t._h = setTimeout(() => t.className = t.className.replace('show', ''), 3600);
}

export async function api(path, opts = {}) {
  const res = await fetch(path, { headers: { 'Content-Type': 'application/json' }, credentials: 'same-origin', ...opts, body: opts.body ? JSON.stringify(opts.body) : undefined });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error || `Request failed (${res.status})`), { status: res.status });
  return data;
}
