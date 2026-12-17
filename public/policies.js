// Fills the grievance officer's contact on market-policies.html from the server's settings.
fetch('/api/market/meta').then((r) => r.json()).then((m) => {
  const g = m && m.grievance;
  const el = document.getElementById('gOfficer');
  if (!g || !el) return;
  el.textContent = '';
  const b = document.createElement('b'); b.textContent = g.name; el.appendChild(b);
  if (g.email) { el.append(' · '); const a = document.createElement('a'); a.href = 'mailto:' + g.email; a.textContent = g.email; el.appendChild(a); }
  if (g.phone) { el.append(' · '); const a = document.createElement('a'); a.href = 'tel:' + g.phone; a.textContent = g.phone; el.appendChild(a); }
  el.classList.remove('muted');
}).catch(() => {});
