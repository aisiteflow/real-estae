// Public seller-facing report: /r/:shareId
import { api, esc, money, renderVerdict, animateVerdict } from './render.js';

const el = document.getElementById('report');
const shareId = location.pathname.split('/').pop();

try {
  const { trial, agent, whiteLabel } = await api(`/api/public/trials/${encodeURIComponent(shareId)}`);
  const l = trial.listing;
  document.title = `Buyer Jury Verdict — ${l.address}`;
  const hero = trial.photos.find(Boolean);
  el.innerHTML = `
    <header class="report-head">
      <div>
        <span class="eyebrow" style="color:#B7791F">Buyer Jury Verdict</span>
        <h1 style="font-size:clamp(2rem,4vw,3rem);margin:.4rem 0">${esc(l.address)}</h1>
        <p class="muted">${esc(l.market)} · ${esc(l.propertyType)} · Asking ${money(l.price, l.currency)} · Prepared ${new Date(trial.createdAt.replace(' ', 'T') + 'Z').toLocaleDateString(undefined, { dateStyle: 'long' })}</p>
      </div>
      <div style="text-align:right">
        <div class="muted" style="font-size:.78rem;letter-spacing:.1em;text-transform:uppercase">Prepared by</div>
        <div style="font-family:var(--serif);font-size:1.3rem;font-weight:600">${esc(agent.name)}</div>
        <div class="muted">${esc(agent.brokerage || '')}</div>
        ${agent.email ? `<a class="btn btn-ghost btn-sm no-print" style="margin-top:.6rem" href="mailto:${esc(agent.email)}?subject=${encodeURIComponent('About the buyer jury for ' + l.address)}">Contact agent</a>` : ''}
        <button class="btn btn-ghost btn-sm no-print" style="margin-top:.6rem" onclick="print()">⬇ Save PDF</button>
      </div>
    </header>
    ${hero ? `<img class="report-hero-photo" src="${esc(hero)}" alt="">` : ''}
    ${renderVerdict(trial, { interactive: false, showListing: false })}
    ${whiteLabel ? '' : `<div class="powered">
      <div class="logo" style="justify-content:center;margin-bottom:.6rem"><img src="/favicon.svg" alt="">HomeJury</div>
      <p>This verdict was produced by 12 AI buyers in about 60 seconds.</p>
      <a href="/?ref=report" class="btn btn-gold" style="margin-top:1rem">Get a verdict on your own listing — free</a>
    </div>`}`;
  animateVerdict(el);
} catch (err) {
  el.innerHTML = `<div class="empty"><h2>Report not found</h2><p class="muted" style="margin-top:.6rem">${esc(err.message)}</p><a class="btn btn-gold" style="margin-top:1.4rem" href="/">Go to HomeJury</a></div>`;
}
