// Obra na Conta — utilidades globais e interações da home (sem dependências)
(() => {
  const root = document.documentElement;
  root.classList.add('js');
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---------- Lista de compras (v2: um registro por cálculo, quantidades em unidade-base) ----------
  const KEY = 'onc:lista2';
  const read = () => { try { return JSON.parse(localStorage.getItem(KEY)) || []; } catch { return []; } };
  const store = {
    get: read,
    set(v) { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch {} badge(); },
    add(entry) {
      const l = read();
      const same = l.find(e => e.src === entry.src && JSON.stringify(e.items) === JSON.stringify(entry.items));
      if (same) return false;
      l.push({ ...entry, id: Date.now().toString(36), t: Date.now() });
      store.set(l); return true;
    },
  };
  const badge = () => $$('[data-badge]').forEach(b => { const n = read().length; b.textContent = n || ''; });
  const toast = (msg) => {
    let t = document.querySelector('.toast');
    if (!t) { t = document.createElement('div'); t.className = 'toast'; t.setAttribute('role', 'status'); document.body.append(t); }
    t.textContent = msg; t.classList.add('on');
    clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('on'), 2600);
  };
  window.ONC = { store, toast };
  badge(); addEventListener('storage', badge);

  // ---------- Tema ----------
  $$('[data-theme-toggle]').forEach(b => b.addEventListener('click', () => {
    const next = root.dataset.theme === 'light' ? 'dark' : 'light';
    root.dataset.theme = next;
    try { localStorage.setItem('onc:tema', next); } catch {}
    b.setAttribute('aria-pressed', next === 'light');
  }));

  // ---------- Revelar ao rolar (fallback) ----------
  if (!CSS.supports('animation-timeline: view()') && 'IntersectionObserver' in window) {
    const io = new IntersectionObserver(es => es.forEach(e => e.target.classList.toggle('in', e.isIntersecting)), { rootMargin: '0px 0px -8% 0px' });
    $$('.reveal').forEach(el => io.observe(el));
  }
  $$('.menu a').forEach(a => a.addEventListener('click', () => { a.closest('details').open = false; }));

  // ---------- Luz que segue o cursor nos cards ----------
  $$('.card').forEach(c => c.addEventListener('pointermove', e => {
    const r = c.getBoundingClientRect(); c.style.setProperty('--mx', `${((e.clientX - r.left) / r.width * 100).toFixed(1)}%`);
  }));

  // ---------- Números que contam ----------
  const stats = $$('[data-count]');
  if (stats.length && 'IntersectionObserver' in window) {
    const io = new IntersectionObserver(es => es.forEach(e => {
      if (!e.isIntersecting) return; io.unobserve(e.target);
      const el = e.target, to = +el.dataset.count, t0 = performance.now();
      if (reduce) { el.textContent = to; return; }
      const step = (t) => { const k = Math.min(1, (t - t0) / 1100); el.textContent = Math.round(to * (1 - (1 - k) ** 3)); if (k < 1) requestAnimationFrame(step); };
      requestAnimationFrame(step);
    }), { threshold: .6 });
    stats.forEach(s => io.observe(s));
  }

  // ---------- Abas (etapas da obra e mini-calculadora) ----------
  $$('[role=tablist]').forEach(list => {
    const tabs = $$('[role=tab]', list);
    const select = (tab) => {
      tabs.forEach(t => { const on = t === tab; t.setAttribute('aria-selected', on); t.tabIndex = on ? 0 : -1; if (!list.hasAttribute('data-static')) document.getElementById(t.getAttribute('aria-controls')).hidden = !on; });
      list.dispatchEvent(new CustomEvent('tab', { detail: tab }));
    };
    tabs.forEach((t, i) => {
      t.addEventListener('click', () => select(t));
      t.addEventListener('keydown', e => {
        const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
        if (d) { e.preventDefault(); const n = tabs[(i + d + tabs.length) % tabs.length]; n.focus(); select(n); }
      });
    });
  });

  // ---------- Busca e filtro de calculadoras ----------
  const grid = document.querySelector('[data-filter-grid]');
  if (grid) {
    const cards = $$('.card', grid), q = document.querySelector('[data-filter-q]'), chips = $$('[data-filter-cat]');
    const none = grid.querySelector('.none');
    let cat = 'todas';
    const norm = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
    const apply = () => {
      const term = norm(q?.value || ''); let shown = 0;
      cards.forEach(c => { const ok = (cat === 'todas' || c.dataset.cat === cat) && norm(c.textContent).includes(term); c.hidden = !ok; shown += ok; });
      if (none) none.hidden = shown > 0;
    };
    q?.addEventListener('input', apply);
    chips.forEach(ch => ch.addEventListener('click', () => { cat = ch.dataset.filterCat; chips.forEach(c => c.setAttribute('aria-pressed', c === ch)); apply(); }));
  }

  // ---------- Mini-calculadora do herói (usa o mesmo motor das calculadoras) ----------
  const quick = document.querySelector('[data-quick]');
  if (quick && window.ONCEngine) {
    const E = window.ONCEngine.CALCS, nf = window.ONCEngine.nf;
    const out = quick.querySelector('[data-q-out]'), sub = quick.querySelector('[data-q-sub]'), link = quick.querySelector('[data-q-link]');
    const val = (n) => parseFloat(quick.querySelector(`[name=${n}]`)?.value) || 0;
    const modes = {
      tijolos: () => { const r = E.tijolos({ tipo: 'c6', comp: val('qa'), alt: val('qb'), portas: 0, janelas: 0, traco: '1:2:8', perda: 10, junta: 1, aPorta: 1.68, aJanela: 1.2 }); return [r.big[0], 'tijolos de 6 furos (+10%)', 'calculadoras-tijolos.html']; },
      concreto: () => { const r = E.concreto({ forma: 'ret', comp: val('qa'), larg: val('qb'), h: 0.1, qtd: 1, fck: '25', perda: 10 }); return [r.big[0], `sacos de cimento · laje de 10 cm, 25 MPa`, 'calculadoras-concreto.html']; },
      m2: () => { const a = val('qa') * val('qb'); return [nf(a, 2), 'metros quadrados', 'calculadoras-metro-quadrado.html']; },
    };
    let mode = 'tijolos';
    const run = () => { const [v, s, h] = modes[mode](); out.textContent = v; sub.textContent = s; link.href = h; };
    quick.querySelector('[role=tablist]').addEventListener('tab', e => { mode = e.detail.dataset.mode; quick.querySelector('[data-q-la]').textContent = mode === 'concreto' ? 'Comprimento da laje' : 'Comprimento'; quick.querySelector('[data-q-lb]').textContent = mode === 'tijolos' ? 'Altura da parede' : 'Largura'; run(); });
    quick.addEventListener('input', run);
    run();
  }
})();
