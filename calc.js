// Obra na Conta — liga o formulário ao motor (engine.js) e desenha o resultado.
(() => {
  const form = document.querySelector('form[data-calc]');
  if (!form || !window.ONCEngine) return;
  const E = window.ONCEngine, nf = E.nf;
  const out = document.getElementById('out');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const q = (s) => out.querySelector(s);
  const esc = (t) => String(t ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // Lê o formulário: números como número, checkbox como booleano, o resto como texto
  const inputs = () => {
    const o = {};
    for (const el of form.elements) {
      if (!el.name || el.disabled) continue;
      if (el.type === 'radio') { if (el.checked) o[el.name] = el.value; continue; }
      o[el.name] = el.type === 'checkbox' ? el.checked : el.type === 'number' ? parseFloat(el.value) : el.value;
    }
    return o;
  };

  // ---------- desenhos ----------
  const svg = (w, h, body) => `<svg viewBox="0 0 ${w} ${h}" role="img" aria-hidden="true">${body}</svg>`;
  const VIZ = {
    stairs({ n, e, p }) {
      if (!(n > 0 && e > 0 && p > 0)) return '';
      const W = 420, H = 230, totW = p * (n - 1) || p, totH = e * n, k = Math.min((W - 90) / totW, (H - 60) / totH);
      const x0 = 50, y0 = H - 30; let d = `M${x0} ${y0}`, x = x0, y = y0;
      for (let s = 0; s < n; s++) { y -= e * k; d += ` V${y.toFixed(1)}`; if (s < n - 1) { x += p * k; d += ` H${x.toFixed(1)}`; } }
      d += ` H${(x + 30).toFixed(1)}`;
      const fill = `${d} V${y0} Z`;
      return svg(W, H, `<path class="s" d="${fill}"/>` +
        `<path class="d" d="M${x0 - 18} ${y0} V${y0 - totH * k}"/><text class="dt" x="${x0 - 22}" y="${y0 - totH * k / 2}" text-anchor="end">${nf(totH, 0)} cm</text>` +
        `<path class="d" d="M${x0} ${y0 + 16} H${x0 + totW * k}"/><text class="dt" x="${x0 + totW * k / 2}" y="${y0 + 28}" text-anchor="middle">${nf(totW / 100, 2)} m</text>` +
        `<text x="12" y="20">espelho ${nf(e, 1)} cm · piso ${nf(p, 1)} cm · ${n} degraus</text>`);
    },
    slope({ pct }) {
      const W = 420, H = 220, base = 300, h = Math.min(170, base * pct / 100), x0 = 60, y0 = H - 30;
      const ang = Math.atan(pct / 100) * 180 / Math.PI;
      return svg(W, H, `<path class="s" d="M${x0} ${y0} H${x0 + base} V${y0 - h} Z"/>` +
        `<path class="d" d="M${x0 + 34} ${y0} A34 34 0 0 0 ${x0 + 34 * Math.cos(ang * Math.PI / 180)} ${y0 - 34 * Math.sin(ang * Math.PI / 180)}"/>` +
        `<text class="dt" x="${x0 + 42}" y="${y0 - 8}">${nf(ang, 1)}°</text><text class="dt" x="${x0 + base + 8}" y="${y0 - h / 2}">${nf(pct, 1)}%</text>` +
        `<text x="${x0 + base / 2}" y="${y0 + 20}" text-anchor="middle">projeção horizontal</text>`);
    },
    shape(v) {
      const W = 420, H = 220, cx = W / 2, cy = H / 2;
      const fit = (w, h) => Math.min(300 / (w || 1), 160 / (h || 1));
      if (v.f === 'circ') { const r = 80; return svg(W, H, `<circle class="s" cx="${cx}" cy="${cy}" r="${r}"/><path class="d" d="M${cx - r} ${cy} H${cx + r}"/><text class="dt" x="${cx}" y="${cy - 8}" text-anchor="middle">d = ${nf(v.d, 2)} m</text>`); }
      if (v.f === 'tri') { const k = fit(v.b, v.h), w = v.b * k, h = v.h * k; return svg(W, H, `<path class="s" d="M${cx - w / 2} ${cy + h / 2} H${cx + w / 2} L${cx} ${cy - h / 2} Z"/><text class="dt" x="${cx}" y="${cy + h / 2 + 18}" text-anchor="middle">${nf(v.b, 2)} m</text><path class="d" d="M${cx} ${cy + h / 2} V${cy - h / 2}"/><text class="dt" x="${cx + 6}" y="${cy}">${nf(v.h, 2)} m</text>`); }
      if (v.f === 'trap') { const k = fit(Math.max(v.B, v.b), v.h), B = v.B * k, b = v.b * k, h = v.h * k; return svg(W, H, `<path class="s" d="M${cx - B / 2} ${cy + h / 2} H${cx + B / 2} L${cx + b / 2} ${cy - h / 2} H${cx - b / 2} Z"/><text class="dt" x="${cx}" y="${cy + h / 2 + 18}" text-anchor="middle">${nf(v.B, 2)} m</text><text class="dt" x="${cx}" y="${cy - h / 2 - 8}" text-anchor="middle">${nf(v.b, 2)} m</text>`); }
      const k = fit(v.a, v.b), w = v.a * k, h = v.b * k;
      return svg(W, H, `<rect class="s" x="${cx - w / 2}" y="${cy - h / 2}" width="${w}" height="${h}" rx="3"/><text class="dt" x="${cx}" y="${cy + h / 2 + 18}" text-anchor="middle">${nf(v.a, 2)} m</text><text class="dt" x="${cx + w / 2 + 8}" y="${cy + 4}">${nf(v.b, 2)} m</text>`);
    },
    wall({ w, h }) {
      if (!(w > 0 && h > 0)) return '';
      const W = 420, H = 200, k = Math.min(320 / w, 150 / h), ww = w * k, hh = h * k, x0 = (W - ww) / 2, y0 = (H - hh) / 2 - 6;
      let b = ''; const bw = 26, bh = 11;
      for (let r = 0, y = y0 + hh - bh; y >= y0 - 0.1; r++, y -= bh + 2) for (let x = x0 - (r % 2 ? bw / 2 : 0); x < x0 + ww; x += bw + 2) {
        const xa = Math.max(x, x0), xb = Math.min(x + bw, x0 + ww); if (xb - xa > 2) b += `<rect class="${(r + Math.round(x)) % 5 ? 'g' : 'g2'}" x="${xa.toFixed(1)}" y="${Math.max(y, y0).toFixed(1)}" width="${(xb - xa).toFixed(1)}" height="${(Math.min(bh, y + bh - y0)).toFixed(1)}" rx="1.5"/>`;
      }
      return svg(W, H, b + `<path class="d" d="M${x0} ${y0 + hh + 12} H${x0 + ww}"/><text class="dt" x="${x0 + ww / 2}" y="${y0 + hh + 26}" text-anchor="middle">${nf(w, 2)} m</text><text class="dt" x="${x0 + ww + 8}" y="${y0 + hh / 2}">${nf(h, 2)} m</text>`);
    },
  };

  // ---------- número que anima ----------
  let lastBig = 0;
  const countUp = (el, text) => {
    const target = parseFloat(String(text).replace(/\./g, '').replace(',', '.'));
    if (reduce || !Number.isFinite(target) || /R\$/.test(text)) { el.textContent = text; lastBig = target || 0; return; }
    const from = lastBig, t0 = performance.now(), dec = (String(text).split(',')[1] || '').length;
    lastBig = target;
    const step = (t) => { const k = Math.min(1, (t - t0) / 420), e = 1 - (1 - k) ** 3; el.textContent = nf(from + (target - from) * e, dec); if (k < 1) requestAnimationFrame(step); else el.textContent = text; };
    requestAnimationFrame(step);
  };

  const msg = form.querySelector('.form-msg');
  const mbar = document.querySelector('.mbar');
  let last = null;
  const render = () => {
    const valid = form.checkValidity();
    if (msg) msg.hidden = valid;
    if (!valid) return;
    const r = E.CALCS[form.dataset.calc](inputs());
    last = r;
    countUp(q('[data-big]'), r.big[0]);
    q('[data-unit]').textContent = r.big[1];
    q('[data-lines]').innerHTML = r.lines.map(([k, v, sm]) => `<li><span>${esc(k)}${sm ? `<small>${esc(sm)}</small>` : ''}</span><b>${esc(v)}</b></li>`).join('');
    q('[data-explain]').innerHTML = r.explain || '';
    const bars = q('[data-bars]');
    bars.innerHTML = (r.bars || []).map(([k, f]) => `<div class="bar"><span>${esc(k)}</span><i></i><span>${nf(f * 100)}%</span></div>`).join('');
    bars.querySelectorAll('i').forEach((i, n) => requestAnimationFrame(() => i.style.setProperty('--w', `${(r.bars[n][1] * 100).toFixed(1)}%`)));
    const viz = q('[data-viz]'), drawn = r.viz && VIZ[r.viz.type] ? VIZ[r.viz.type](r.viz) : '';
    viz.innerHTML = drawn; viz.hidden = !drawn;
    q('[data-steps]').innerHTML = (r.steps || []).map(s => `<li>${esc(s)}</li>`).join('');
    q('[data-memo]').hidden = !(r.steps || []).length;
    const note = q('[data-note]'); note.hidden = !r.note; note.textContent = r.note || '';
    q('[data-add]').hidden = !r.items.length;
    if (mbar) { mbar.querySelector('strong').textContent = r.big[0]; mbar.querySelector('span').textContent = r.big[1]; }
  };

  const toggles = () => form.querySelectorAll('[data-show]').forEach(g => {
    const [name, val] = g.dataset.show.split('=');
    const cur = form.querySelector(`[name="${name}"]:checked`)?.value ?? form.elements[name]?.value;
    const on = cur === val; g.hidden = !on;
    g.querySelectorAll('input,select').forEach(i => { i.disabled = !on; });
  });

  form.addEventListener('input', () => { toggles(); render(); });
  form.addEventListener('submit', (e) => { e.preventDefault(); render(); out.classList.remove('flash'); void out.offsetWidth; out.classList.add('flash'); if (innerWidth < 960) out.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth' }); });

  q('[data-add]').addEventListener('click', () => {
    if (!last?.items.length) return;
    const items = last.items.filter(i => i.q > 0).map(i => ({ ...i, q: +i.q.toFixed(4) }));
    const ok = ONC.store.add({ src: document.querySelector('h1').textContent.trim(), url: location.pathname, items });
    ONC.toast(ok ? 'Adicionado à lista de compras ✓' : 'Esse cálculo já está na sua lista');
  });
  q('[data-print]').addEventListener('click', () => print());
  q('[data-share]').addEventListener('click', () => {
    const txt = `*${document.querySelector('h1').textContent.trim()}*\n` +
      (last?.lines || []).map(([k, v]) => `• ${k}: ${v}`).join('\n') + `\n\nCalculado em ${location.href}`;
    open(`https://wa.me/?text=${encodeURIComponent(txt)}`, '_blank', 'noopener');
  });

  // barra fixa do celular some quando o painel de resultado está visível
  if (mbar && 'IntersectionObserver' in window) {
    new IntersectionObserver(([e]) => mbar.classList.toggle('off', e.isIntersecting), { threshold: 0.15 }).observe(out);
    mbar.querySelector('a').addEventListener('click', (e) => { e.preventDefault(); out.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth' }); });
  }

  toggles(); render();
})();
