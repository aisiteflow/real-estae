// HomeJury global navbar auth sync (runs on Home, Blog, and Privacy pages)
(async function syncNav() {
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  try {
    const res = await fetch('/api/me', { credentials: 'same-origin', cache: 'no-store' });
    if (!res.ok) return;
    const { user } = await res.json();
    const ctas = document.querySelectorAll('.nav-cta');
    if (user) {
      const first = String(user.name || 'Account').trim().split(/\s+/)[0];
      const badge = user.plan === 'agent' ? ' · PRO' : '';
      ctas.forEach(el => {
        el.innerHTML = `<a href="/app" class="chip" style="padding:.4rem .8rem;font-weight:600;color:var(--text);background:#FFFFFF">👤 ${esc(first)}${badge}</a><a href="/app" class="btn btn-gold btn-sm">Dashboard →</a>`;
      });
      document.querySelectorAll('a[href="/app?signup=1"], a[href="/app?login=1"]').forEach(a => {
        a.setAttribute('href', '/app');
        const txt = a.textContent.trim();
        if (/^(Log in|Sign up|Start free)$/i.test(txt)) a.textContent = 'Dashboard';
      });
    } else {
      ctas.forEach(el => {
        if (!el.querySelector('a[href*="/app?login=1"]')) {
          el.innerHTML = `<a href="/app?login=1" class="btn btn-ghost btn-sm">Log in</a><a href="/app?signup=1" class="btn btn-gold btn-sm">Sign up</a>`;
        }
      });
    }
  } catch { /* ignore offline/network errors */ }
})();
