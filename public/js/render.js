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
  return `<article class="juror ${j.vote}" data-offer="${j.offer || 0}" data-interest="${j.interest}" data-tour="${j.would_tour ? '1' : '0'}" style="animation-delay:${delay}ms">
    <div class="juror-head">
      <div class="juror-id">
        <div class="av">${esc(j.emoji)}</div>
        <div><div class="nm">${esc(j.name)}</div><div class="ar">${esc(j.archetype)} · ${j.age}</div></div>
      </div>
      <span class="badge bg-${j.vote}">${j.vote}</span>
    </div>
    <div class="juror-metrics">
      <div><small>Offer</small><b>${j.offer ? money(j.offer, currency) : 'No offer'}</b></div>
      <div><small>Match score</small><b style="color:${scoreColor(j.interest)}">${j.interest}%</b></div>
    </div>
    <blockquote>“${esc(j.first_impression)}”</blockquote>
    <div class="tags">
      ${j.loves.slice(0, 2).map(l => `<span class="chip good">✓ ${esc(l)}</span>`).join('')}
      ${j.dealbreakers.slice(0, 2).map(d => `<span class="chip bad">✕ ${esc(d)}</span>`).join('')}
    </div>
    <div class="juror-foot">
      <span>Budget ${compact(j.budget_max, currency)}</span>
      ${interactive ? `<button class="btn btn-soft btn-sm" data-ask="${j.id}">Interview →</button>` : `<span>${j.would_tour ? 'Would tour ✓' : 'Skip tour'}</span>`}
    </div>
  </article>`;
}

function jurorTable(jurors, { currency, interactive }) {
  return `<div class="jury-table-wrap"><table class="jury-table">
    <thead><tr><th>Buyer</th><th>Vote</th><th>Match</th><th>Offer</th><th>Top Concern</th><th></th></tr></thead>
    <tbody>${jurors.map(j => `<tr class="${j.vote}" data-offer="${j.offer || 0}" data-interest="${j.interest}" data-tour="${j.would_tour ? '1' : '0'}">
      <td><div style="display:flex;align-items:center;gap:.6rem"><span>${esc(j.emoji)}</span><div><b>${esc(j.name)}</b><div class="ar" style="font-size:.76rem;color:var(--muted)">${esc(j.archetype)}</div></div></div></td>
      <td><span class="badge bg-${j.vote}">${j.vote}</span></td>
      <td><b style="color:${scoreColor(j.interest)}">${j.interest}%</b></td>
      <td><b>${j.offer ? money(j.offer, currency) : '—'}</b></td>
      <td class="muted">${j.dealbreakers[0] ? esc(j.dealbreakers[0]) : '<span class="vote-BUY">None</span>'}</td>
      <td>${interactive ? `<button class="btn btn-soft btn-sm" data-ask="${j.id}">Interview →</button>` : ''}</td>
    </tr>`).join('')}</tbody>
  </table></div>`;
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
        <h3>👥 The 12-Buyer Jury <span class="muted" style="font-family:var(--sans);font-size:.9rem;font-weight:400">Filter, sort, or switch to table view</span></h3>
        <div class="filter-pills" role="group" aria-label="Filter and sort AI buyers">
          <button type="button" class="filter-pill on" aria-pressed="true" data-jfilter="ALL">All (${v.jurors.length})</button>
          <button type="button" class="filter-pill" aria-pressed="false" data-jfilter="BUY">BUY (${s.buy})</button>
          <button type="button" class="filter-pill" aria-pressed="false" data-jfilter="MAYBE">MAYBE (${s.maybe})</button>
          <button type="button" class="filter-pill" aria-pressed="false" data-jfilter="PASS">PASS (${s.pass})</button>
          <button type="button" class="filter-pill" aria-pressed="false" data-jfilter="TOUR">Would Tour (${s.tours})</button>
          <button type="button" class="filter-pill" aria-pressed="false" data-jsort="offer">Highest Offer ↓</button>
          <button type="button" class="filter-pill" aria-pressed="false" data-jsort="interest">Best Match ↓</button>
          <button type="button" class="filter-pill on" aria-pressed="true" data-jview="cards">Cards</button>
          <button type="button" class="filter-pill" aria-pressed="false" data-jview="table">Table</button>
          <button type="button" class="filter-pill" data-copy-jury="1">Copy Summary</button>
        </div>
      </div>
      <div class="jury" id="juryGrid">${v.jurors.map((j, i) => jurorCard(j, { currency: cur, interactive, delay: i * 50 })).join('')}</div>
      <div id="juryTable" style="display:none">${jurorTable(v.jurors, { currency: cur, interactive })}</div>
      <div id="juryEmpty" style="display:none;text-align:center;padding:2.2rem 1rem;border:1px dashed var(--line);border-radius:14px;background:var(--bg);margin-top:.5rem">
        <div style="font-weight:700;color:var(--ink);margin-bottom:.35rem">No buyers match this filter</div>
        <div class="muted" style="font-size:.9rem;margin-bottom:.9rem">Adjust your filter or reset to inspect all ${v.jurors.length} buyer profiles.</div>
        <button type="button" class="btn btn-soft btn-sm" data-jfilter-reset="1">Show all ${v.jurors.length} buyers</button>
      </div>
    </div>

    <div class="card" data-fix-card="1" data-fix-key="hj_fixes_${esc(String(trial.id || trial.shareId || 'demo'))}" data-currency="${esc(cur)}" data-default-summary="Fix all for ~${esc(money(totalCostLow, cur))}+ · est. uplift ${esc(money(totalUplift, cur))}">
      <div class="panel-title">
        <h3>🛠 Fix-it ROI</h3>
        <div style="display:flex;gap:.5rem;align-items:center;flex-wrap:wrap">
          <span class="chip good" id="fixProgressChip">Fix all for ~${money(totalCostLow, cur)}+ · est. uplift ${money(totalUplift, cur)}</span>
          <button type="button" class="btn btn-soft btn-sm" data-copy-fixes="1">Copy checklist</button>
        </div>
      </div>
      <table class="fix">
        <thead><tr><th>Objection</th><th>Buyers</th><th>Cost to fix</th><th>Est. uplift</th><th>ROI</th></tr></thead>
        <tbody>${v.objections.map((o, idx) => {
          const mid = (o.fix_cost_low + o.fix_cost_high) / 2;
          const roi = mid > 0 ? `${(o.value_impact / mid).toFixed(1)}×` : 'Free win';
          return `<tr data-fix-row="${idx}">
            <td>
              <label style="display:flex;align-items:flex-start;gap:.55rem;cursor:pointer">
                <input type="checkbox" data-fix-idx="${idx}" data-uplift="${Number(o.value_impact || 0)}" style="accent-color:#059669;width:16px;height:16px;margin-top:.2rem;flex-shrink:0">
                <div><div class="issue">${esc(o.issue)} <span class="badge bg-${o.priority}">${o.priority}</span></div><div class="fixtxt">→ ${esc(o.fix)}</div></div>
              </label>
            </td>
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
  const tableWrap = root.querySelector('#juryTable');
  if (!grid) return;
  const cards = [...grid.children];
  const rows = tableWrap ? [...tableWrap.querySelectorAll('tbody tr')] : [];

  const emptyEl = root.querySelector('#juryEmpty');
  const setPressed = (group, activeBtn) => group.forEach(b => b.setAttribute('aria-pressed', b === activeBtn ? 'true' : 'false'));
  const filterBtns = [...root.querySelectorAll('[data-jfilter]')];
  const sortBtns = [...root.querySelectorAll('[data-jsort]')];
  const viewBtns = [...root.querySelectorAll('[data-jview]')];

  const applyFilter = (f) => {
    const match = (el) => f === 'ALL' || (f === 'TOUR' ? el.dataset.tour === '1' : el.classList.contains(f));
    let visible = 0;
    cards.forEach(c => { const ok = match(c); c.style.display = ok ? '' : 'none'; if (ok) visible++; });
    rows.forEach(r => { r.style.display = match(r) ? '' : 'none'; });
    if (emptyEl) emptyEl.style.display = visible === 0 ? '' : 'none';
  };

  filterBtns.forEach(btn => {
    btn.onclick = () => {
      filterBtns.forEach(b => b.classList.remove('on'));
      btn.classList.add('on');
      setPressed(filterBtns, btn);
      applyFilter(btn.dataset.jfilter);
    };
  });

  const resetBtn = root.querySelector('[data-jfilter-reset]');
  if (resetBtn) {
    resetBtn.onclick = () => filterBtns.find(b => b.dataset.jfilter === 'ALL')?.click();
  }

  sortBtns.forEach(btn => {
    btn.onclick = () => {
      const key = btn.dataset.jsort;
      const wasOn = btn.classList.contains('on');
      sortBtns.forEach(b => b.classList.remove('on'));
      const tbody = tableWrap?.querySelector('tbody');
      if (wasOn) {
        setPressed(sortBtns, null);
        cards.forEach(c => grid.appendChild(c));
        if (tbody) rows.forEach(r => tbody.appendChild(r));
        return;
      }
      btn.classList.add('on');
      setPressed(sortBtns, btn);
      const cmp = (a, b) => Number(b.dataset[key] || 0) - Number(a.dataset[key] || 0);
      [...cards].sort(cmp).forEach(c => grid.appendChild(c));
      if (tbody) [...rows].sort(cmp).forEach(r => tbody.appendChild(r));
    };
  });

  viewBtns.forEach(btn => {
    btn.onclick = () => {
      viewBtns.forEach(b => b.classList.remove('on'));
      btn.classList.add('on');
      setPressed(viewBtns, btn);
      const isTable = btn.dataset.jview === 'table';
      grid.style.display = isTable ? 'none' : '';
      if (tableWrap) tableWrap.style.display = isTable ? '' : 'none';
    };
  });

  const copyJuryBtn = root.querySelector('[data-copy-jury]');
  if (copyJuryBtn) {
    copyJuryBtn.onclick = async () => {
      const lines = cards.map(c => {
        const nm = c.querySelector('.nm')?.textContent || '';
        const ar = c.querySelector('.ar')?.textContent || '';
        const vote = c.querySelector('.badge')?.textContent || '';
        const offer = c.querySelector('.juror-metrics b')?.textContent || '';
        return `• ${nm} (${ar}): ${vote} — ${offer}`;
      }).join('\n');
      try { await navigator.clipboard.writeText(lines); toast('12-buyer summary copied!'); }
      catch { toast('Could not copy summary', true); }
    };
  }

  const fixCard = root.querySelector('[data-fix-card]');
  if (fixCard) {
    const fixKey = fixCard.dataset.fixKey;
    const fixCur = fixCard.dataset.currency || 'USD';
    const defaultSummary = fixCard.dataset.defaultSummary || '';
    const chip = fixCard.querySelector('#fixProgressChip');
    const boxes = [...fixCard.querySelectorAll('input[data-fix-idx]')];
    let saved = [];
    try { saved = JSON.parse(localStorage.getItem(fixKey) || '[]'); } catch { saved = []; }
    if (!Array.isArray(saved)) saved = [];

    const syncFixUI = (persist = false) => {
      const checkedIndices = [];
      let unlockedUplift = 0;
      boxes.forEach(cb => {
        const idx = Number(cb.dataset.fixIdx);
        const row = cb.closest('tr');
        const issueEl = row?.querySelector('.issue');
        if (cb.checked) {
          checkedIndices.push(idx);
          unlockedUplift += Number(cb.dataset.uplift || 0);
        }
        if (row) row.style.opacity = cb.checked ? '.65' : '';
        if (issueEl) issueEl.style.textDecoration = cb.checked ? 'line-through' : '';
      });
      if (chip) {
        chip.textContent = checkedIndices.length
          ? `${checkedIndices.length}/${boxes.length} fixes done · +${money(unlockedUplift, fixCur)} uplift ready`
          : defaultSummary;
      }
      if (persist) {
        try { localStorage.setItem(fixKey, JSON.stringify(checkedIndices)); } catch {}
      }
    };

    boxes.forEach(cb => {
      cb.checked = saved.includes(Number(cb.dataset.fixIdx));
      cb.onchange = () => syncFixUI(true);
    });
    syncFixUI(false);

    const copyFixesBtn = fixCard.querySelector('[data-copy-fixes]');
    if (copyFixesBtn) {
      copyFixesBtn.onclick = async () => {
        const checklist = boxes.map(cb => {
          const row = cb.closest('tr');
          const rawIssue = row?.querySelector('.issue')?.textContent?.trim().replace(/\s+/g, ' ') || '';
          const fixTxt = row?.querySelector('.fixtxt')?.textContent?.trim() || '';
          const uplift = row?.querySelector('.vote-BUY')?.textContent?.trim() || '';
          return `${cb.checked ? '☑' : '☐'} ${rawIssue} ${fixTxt}${uplift ? ` (Est. uplift: ${uplift})` : ''}`;
        }).join('\n');
        try { await navigator.clipboard.writeText(checklist); toast('Fix-it checklist copied!'); }
        catch { toast('Could not copy checklist', true); }
      };
    }
  }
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
