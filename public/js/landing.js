// Landing page interactions
document.getElementById('yr').textContent = new Date().getFullYear();

const nav = document.getElementById('nav');
addEventListener('scroll', () => nav.classList.toggle('scrolled', scrollY > 10), { passive: true });

// reveal on scroll
const io = new IntersectionObserver((entries) => entries.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { threshold: .12 });
document.querySelectorAll('.reveal').forEach(el => io.observe(el));

// ---- live jury mock ----
const JURY = [
  { e: '👨‍👩‍👧‍👦', n: 'The Okafor family', a: 'Growing family', v: 'BUY', q: 'That backyard and the school district? We\'d book a viewing tonight.' },
  { e: '🧓', n: 'Helen & George', a: 'Downsizers', v: 'PASS', q: 'Lovely house, but we\'re done with stairs. All bedrooms upstairs is a no.' },
  { e: '📈', n: 'Marcus Chen', a: 'Investor', v: 'MAYBE', q: 'Rent won\'t cover the mortgage at $649k. At $610k I\'d run the numbers.' },
  { e: '💻', n: 'Priya Raman', a: 'Remote worker', v: 'BUY', q: 'The bright living room sells it. I can already see my desk by that window.' },
  { e: '💑', n: 'Maya & Daniel', a: 'First-time buyers', v: 'MAYBE', q: 'The quartz island is gorgeous… but those old oak cabinets mean more spending.' },
  { e: '🔨', n: 'Luis Ortega', a: 'Flipper', v: 'PASS', q: 'Half-renovated. Not enough margin left for me to touch it.' },
  { e: '✈️', n: 'Victoria Hale', a: 'Relocating exec', v: 'BUY', q: 'Two-car garage, top schools, 4 beds. Exactly what my company relocation wants.' },
  { e: '🌱', n: 'Emma & Leo', a: 'Eco couple', v: 'MAYBE', q: 'No mention of insulation or energy costs. That\'s my first question.' },
  { e: '🐕', n: 'Sam & Jordan', a: 'Dog owners', v: 'BUY', q: 'Fenced yard with mature trees? Our dogs would lose their minds. Yes.' },
  { e: '👩‍💼', n: 'Aisha Khan', a: 'Professional', v: 'PASS', q: 'Too much house for one person, and the commute is longer than I want.' },
  { e: '🏡', n: 'The Haddad family', a: 'Multigenerational', v: 'MAYBE', q: 'We need a ground-floor bedroom for grandma. Could the den work?' },
  { e: '💎', n: 'Tom Gallagher', a: 'Upgrader', v: 'MAYBE', q: 'Photos of the third bedroom feel dark and cramped. Show me it\'s bigger.' },
];

const seats = document.getElementById('heroSeats');
const feed = document.getElementById('quoteFeed');
const counts = { BUY: 0, MAYBE: 0, PASS: 0 };
seats.innerHTML = JURY.map(() => '<div class="seat">·</div>').join('');

let i = 0;
function next() {
  if (i >= JURY.length) {
    setTimeout(() => { // restart loop
      i = 0; counts.BUY = counts.MAYBE = counts.PASS = 0;
      seats.querySelectorAll('.seat').forEach(s => { s.className = 'seat'; s.textContent = '·'; });
      feed.innerHTML = ''; updateCounts(); next();
    }, 3500);
    return;
  }
  const j = JURY[i];
  const seat = seats.children[i];
  seat.textContent = j.e; seat.className = `seat filled ${j.v}`;
  counts[j.v]++; updateCounts();
  const el = document.createElement('div');
  el.className = 'quote';
  el.innerHTML = `<div class="av">${j.e}</div><div><div class="who"><b style="color:var(--text)">${j.n}</b>${j.a}<span class="badge bg-${j.v}">${j.v}</span></div><div class="say">“${j.q}”</div></div>`;
  feed.prepend(el);
  while (feed.children.length > 4) feed.lastChild.remove();
  i++;
  setTimeout(next, 1700);
}
function updateCounts() {
  document.getElementById('hsBuy').textContent = counts.BUY;
  document.getElementById('hsMaybe').textContent = counts.MAYBE;
  document.getElementById('hsPass').textContent = counts.PASS;
}
setTimeout(next, 700);

// ---- ROI calculator ----
const $ = (id) => document.getElementById(id);
const usd = (n) => new Intl.NumberFormat('en', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(n);
function roi() {
  const price = +$('roiPrice').value, comm = +$('roiComm').value, deals = +$('roiDeals').value;
  $('roiPriceL').textContent = usd(price);
  $('roiCommL').textContent = comm + '%';
  $('roiDealsL').textContent = deals;
  const extra = price * comm / 100 * deals;
  $('roiOut').textContent = usd(extra);
  $('roiX').textContent = Math.round(extra / (39 * 12)) + '×';
}
['roiPrice', 'roiComm', 'roiDeals'].forEach(id => $(id).addEventListener('input', roi));
roi();
