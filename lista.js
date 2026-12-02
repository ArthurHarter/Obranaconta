// Lista de compras: soma os cálculos em unidade-base e só então converte em embalagens.
(() => {
  const box = document.getElementById('lista');
  if (!box) return;
  const nf = (x, d = 1) => x.toLocaleString('pt-BR', { maximumFractionDigits: d });
  const esc = (t) => String(t ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const runsBox = document.getElementById('calculos');

  const total = () => {
    const m = new Map();
    ONC.store.get().forEach(e => e.items.forEach(it => {
      const g = m.get(it.key) || { ...it, q: 0, src: new Set() };
      g.q += +it.q || 0; g.src.add(e.src); m.set(it.key, g);
    }));
    return [...m.values()];
  };
  const qty = (it) => {
    if (it.pack) { const n = Math.ceil(it.q / it.pack - 1e-9); return [`${n} ${it.packLabel[n === 1 ? 0 : 1]}`, `${nf(it.q, 0)} ${it.u}`]; }
    if (it.packM2) { const n = Math.ceil(it.q / it.packM2 - 1e-9); return [`${n} ${n === 1 ? 'caixa' : 'caixas'}`, `${nf(it.q, 2)} m² com perda`]; }
    if (it.step) return [`${nf(Math.ceil(it.q / it.step - 1e-9) * it.step, it.step < 1 ? 1 : 0)} ${it.u}`, ''];
    return [`${nf(Math.ceil(it.q - 1e-9), 0)} ${it.u}`, ''];
  };

  const draw = () => {
    const g = total(), runs = ONC.store.get();
    document.querySelectorAll('[data-needs-items]').forEach(b => { b.hidden = !g.length; });
    if (!g.length) {
      box.innerHTML = `<div class="empty"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M3 4h2l2.4 11.2a2 2 0 0 0 2 1.6h7.7a2 2 0 0 0 2-1.5L21 8H6"/><circle cx="10" cy="20" r="1"/><circle cx="17" cy="20" r="1"/></svg>
        <p>Sua lista está vazia.<br>Use uma calculadora e toque em <b>“Adicionar à lista”</b>.</p><a class="btn sm" href="calculadoras.html">Abrir calculadoras</a></div>`;
      if (runsBox) runsBox.innerHTML = '';
      return;
    }
    box.innerHTML = `<table class="shop"><thead><tr><th>Material</th><th class="qh">Comprar</th></tr></thead><tbody>${
      g.map(it => { const [a, b] = qty(it); return `<tr><td>${esc(it.n)}<br><small>${esc([...it.src].join(' · '))}</small></td><td class="q">${esc(a)}${b ? `<br><small>${esc(b)}</small>` : ''}</td></tr>`; }).join('')}</tbody></table>`;
    if (runsBox) {
      runsBox.innerHTML = runs.map(r => `<div class="run"><span><a href="${esc(r.url)}">${esc(r.src)}</a><br><small class="muted">${new Date(r.t).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })} · ${r.items.length} itens</small></span>
        <button class="link-btn" data-rm="${esc(r.id)}" aria-label="Remover ${esc(r.src)}">Remover</button></div>`).join('');
      runsBox.querySelectorAll('[data-rm]').forEach(b => b.addEventListener('click', () => { ONC.store.set(ONC.store.get().filter(r => r.id !== b.dataset.rm)); draw(); }));
    }
  };

  const text = () => '*Lista de materiais — Obra na Conta*\n\n' + total().map(it => `• ${it.n}: ${qty(it)[0]}`).join('\n') + '\n\nQuantidades com perdas incluídas. Favor confirmar disponibilidade e preço.';
  document.querySelector('[data-clear]')?.addEventListener('click', () => { if (confirm('Apagar toda a lista?')) { ONC.store.set([]); draw(); } });
  document.querySelector('[data-print]')?.addEventListener('click', () => print());
  document.querySelector('[data-wa]')?.addEventListener('click', () => open(`https://wa.me/?text=${encodeURIComponent(text())}`, '_blank', 'noopener'));
  document.querySelector('[data-copy]')?.addEventListener('click', async () => { try { await navigator.clipboard.writeText(text()); ONC.toast('Lista copiada ✓'); } catch { ONC.toast('Não foi possível copiar'); } });
  addEventListener('storage', draw);
  draw();
})();
