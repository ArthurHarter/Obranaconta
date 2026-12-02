/* Obra na Conta — motor de cálculo (funções puras, sem DOM).
   Cada calculadora recebe um objeto de entradas e devolve:
   { big:[valor,unidade], lines:[[rótulo,valor,detalhe]], steps:[memória de cálculo], explain, note, bars, items, viz }
   items vão para a lista de compras em unidade-base (kg, m³, un) e são agrupados por `key`.
   Índices e premissas: /metodologia/. Conferência com SINAPI: tests/engine.test.mjs. */
(function (root) {
  'use strict';
  const nf = (x, d = 0) => (Number.isFinite(x) ? x : 0).toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d });
  const up = (x, step = 0.1) => Math.ceil(x / step - 1e-9) * step;
  const pos = (x) => { const n = typeof x === 'string' ? parseFloat(x.replace(',', '.')) : +x; return Number.isFinite(n) && n > 0 ? n : 0; };
  const plu = (n, one, many) => `${nf(n)} ${n === 1 ? one : many}`;
  const brl = (x) => (Number.isFinite(x) ? x : 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 });

  // Embalagens (lista de compras)
  const PACK = {
    cimento: { key: 'cimento', n: 'Cimento CP II', u: 'kg', pack: 50, packLabel: ['saco 50 kg', 'sacos 50 kg'] },
    cal: { key: 'cal', n: 'Cal hidratada CH-III', u: 'kg', pack: 20, packLabel: ['saco 20 kg', 'sacos 20 kg'] },
    areia: { key: 'areia', n: 'Areia média', u: 'm³', step: 0.1 },
    brita: { key: 'brita', n: 'Brita 1', u: 'm³', step: 0.1 },
    ac: { key: 'ac', n: 'Argamassa colante', u: 'kg', pack: 20, packLabel: ['saco 20 kg', 'sacos 20 kg'] },
    rejunte: { key: 'rejunte', n: 'Rejunte', u: 'kg', step: 0.5 },
    tinta: { key: 'tinta', n: 'Tinta acrílica/látex', u: 'L', step: 0.1 },
  };
  const item = (base, q, extra = {}) => ({ ...base, q, ...extra });

  // Argamassa por traço em volume (cimento : cal : areia). A = m³ de areia por m³ de argamassa.
  // Massas unitárias: cimento 1,2 t/m³, cal hidratada 0,6 t/m³.
  const mortar = (V, cal, areia, A = 1.16) => ({ cimento: V * A / areia * 1200, cal: V * A * cal / areia * 600, areia: V * A });
  const TRACOS = { '1:2:8': [2, 8], '1:1:6': [1, 6], '1:4': [0, 4], '1:3': [0, 3], '1:5': [0, 5] };

  // Concreto: traços em massa (base SINAPI) e a/c dentro da NBR 6118
  const FCK = {
    magro: ['Concreto magro (lastro)', 4.5, 4.5, 0.75],
    15: ['fck 15 MPa (não estrutural)', 3.4, 3.5, 0.65],
    20: ['fck 20 MPa', 2.7, 3.0, 0.60],
    25: ['fck 25 MPa', 2.3, 2.7, 0.56],
    30: ['fck 30 MPa', 2.1, 2.5, 0.50],
  };
  // Volume absoluto: massas específicas cimento 3,10; areia 2,62; brita 2,70; 1,5% de ar
  const cimentoPorM3 = (a, b, ac) => 1000 * (1 - 0.015) / (1 / 3.10 + a / 2.62 + b / 2.70 + ac);

  const BLOCOS = {
    c6: ['Tijolo cerâmico 6 furos 9×14×19 cm', 0.19, 0.14, 0.09],
    c8: ['Tijolo cerâmico 8 furos 9×19×19 cm', 0.19, 0.19, 0.09],
    b14: ['Bloco cerâmico 14×19×29 cm', 0.29, 0.19, 0.14],
    bc9: ['Bloco de concreto 9×19×39 cm', 0.39, 0.19, 0.09],
    bc14: ['Bloco de concreto 14×19×39 cm', 0.39, 0.19, 0.14],
    mac: ['Tijolo maciço 5×10×20 cm (parede de 10 cm)', 0.20, 0.05, 0.10],
  };
  const TELHAS = { colonial: ['Telha colonial', 25], portuguesa: ['Telha portuguesa', 17], romana: ['Telha romana', 16], francesa: ['Telha francesa', 16], americana: ['Telha americana', 12] };
  // Massa linear nominal — ABNT NBR 7480
  const ACO = { '5.0': 0.154, '6.3': 0.245, '8.0': 0.395, '10.0': 0.617, '12.5': 0.963, '16.0': 1.578, '20.0': 2.466, '25.0': 3.853 };

  const CALCS = {
    tijolos(i) {
      const tipo = BLOCOS[i.tipo] ? i.tipo : 'c6', traco = TRACOS[i.traco] ? i.traco : '1:2:8';
      const [nome, c, h, e] = BLOCOS[tipo];
      const j = pos(i.junta) / 100, p = pos(i.perda) / 100;
      const bruta = pos(i.comp) * pos(i.alt), vaos = pos(i.portas) * pos(i.aPorta) + pos(i.janelas) * pos(i.aJanela);
      const area = pos(bruta - vaos);
      const porM2 = 1 / ((c + j) * (h + j));
      const qtd = Math.ceil(area * porM2 * (1 + p) - 1e-9);
      const vm2 = e * (1 - porM2 * c * h);
      const Vm = area * vm2 * (1 + p);
      const [cal, ar] = TRACOS[traco];
      const m = mortar(Vm, cal, ar);
      return {
        big: [nf(qtd), qtd === 1 ? 'peça' : 'peças'],
        lines: [
          ['Área líquida de parede', `${nf(area, 2)} m²`, vaos ? `${nf(bruta, 2)} m² − ${nf(vaos, 2)} m² de vãos` : ''],
          ['Peças por m² (com junta)', nf(porM2, 1)],
          ['Argamassa de assentamento', `${nf(Vm, 3)} m³`, `${nf(vm2 * 1000, 1)} L/m² · traço ${traco}`],
          ['Cimento', plu(Math.ceil(m.cimento / 50), 'saco', 'sacos'), `${nf(m.cimento)} kg`],
          ...(cal ? [['Cal hidratada', plu(Math.ceil(m.cal / 20), 'saco', 'sacos'), `${nf(m.cal)} kg`]] : []),
          ['Areia média', `${nf(up(m.areia), 1)} m³`],
        ],
        steps: [
          `Área = ${nf(i.comp, 2)} × ${nf(i.alt, 2)} − ${nf(vaos, 2)} = ${nf(area, 2)} m²`,
          `Peças/m² = 1 ÷ [(${nf(c, 2)} + ${nf(j, 3)}) × (${nf(h, 2)} + ${nf(j, 3)})] = ${nf(porM2, 2)}`,
          `Peças = ${nf(area, 2)} × ${nf(porM2, 2)} × ${nf(1 + p, 2)} = ${nf(qtd)}`,
          `Argamassa/m² = ${nf(e, 2)} × (1 − ${nf(porM2, 2)} × ${nf(c * h, 4)}) = ${nf(vm2, 4)} m³`,
        ],
        explain: `${nome}: <b>${nf(porM2, 1)} peças/m²</b> com junta de ${nf(j * 100, 1)} cm, mais <b>${nf(p * 100)}%</b> de perda.`,
        items: [
          { key: 'bloco:' + tipo, n: nome, u: 'un', q: qtd },
          item(PACK.cimento, m.cimento), ...(cal ? [item(PACK.cal, m.cal)] : []), item(PACK.areia, m.areia),
        ],
        viz: { type: 'wall', w: pos(i.comp), h: pos(i.alt) },
      };
    },

    concreto(i) {
      const [nome, a, b, ac] = FCK[i.fck] || FCK[25];
      const q = Math.max(1, Math.round(pos(i.qtd) || 1));
      const unit = i.forma === 'cil' ? Math.PI * (pos(i.diam) / 2) ** 2 * pos(i.h) : pos(i.comp) * pos(i.larg) * pos(i.h);
      const vol = unit * q, V = vol * (1 + pos(i.perda) / 100);
      const C = cimentoPorM3(a, b, ac), kg = C * V;
      const areia = a * kg / 1450 * 1.25, brita = b * kg / 1400, agua = ac * kg;
      const sacos = Math.ceil(kg / 50 - 1e-9);
      const lA = a * 50 / 1450 * 1.25 * 1000 / 18, lB = b * 50 / 1400 * 1000 / 18, tot = 1 + a + b;
      return {
        big: [nf(sacos), sacos === 1 ? 'saco de cimento' : 'sacos de cimento'],
        lines: [
          ['Volume de concreto', `${nf(vol, 3)} m³`, `com perdas: ${nf(V, 3)} m³`],
          ['Cimento', plu(sacos, 'saco', 'sacos'), `${nf(kg)} kg · ${nf(C)} kg/m³`],
          ['Areia média (úmida)', `${nf(up(areia), 1)} m³`],
          ['Brita 1', `${nf(up(brita), 1)} m³`],
          ['Água', `${nf(agua)} L`, `a/c = ${nf(ac, 2)}`],
        ],
        steps: [
          i.forma === 'cil' ? `Volume = π × (${nf(i.diam, 2)}/2)² × ${nf(i.h, 2)} × ${q} = ${nf(vol, 3)} m³` : `Volume = ${nf(i.comp, 2)} × ${nf(i.larg, 2)} × ${nf(i.h, 2)} × ${q} = ${nf(vol, 3)} m³`,
          `Cimento/m³ = 985 ÷ (1/3,10 + ${nf(a, 1)}/2,62 + ${nf(b, 1)}/2,70 + ${nf(ac, 2)}) = ${nf(C)} kg`,
          `Cimento = ${nf(C)} × ${nf(V, 3)} = ${nf(kg)} kg → ${sacos} sacos`,
        ],
        bars: [['Cimento', 1 / tot], ['Areia', a / tot], ['Brita', b / tot]],
        explain: `<b>Por saco na betoneira:</b> ≈ ${nf(lA, 1)} latas de areia + ${nf(lB, 1)} latas de brita + ${nf(ac * 50)} L de água (lata de 18 L). Traço 1 : ${nf(a, 1)} : ${nf(b, 1)} em massa — ${nome}.`,
        note: (i.fck === 'magro' || i.fck === '15') ? 'Este traço não serve para peças estruturais. Concreto armado exige no mínimo C20 (NBR 6118) — e C25 em área urbana.' : 'Estrutura deve seguir o projeto. Acima de ~3 m³, cotar concreto usinado costuma compensar.',
        items: [item(PACK.cimento, kg), item(PACK.areia, areia), item(PACK.brita, brita)],
      };
    },

    piso(i) {
      const area = pos(i.comp) * pos(i.larg) + pos(i.extra);
      const p = pos(i.perda) / 100, A = area * (1 + p);
      const pc = pos(i.pc), pl = pos(i.pl), pecaM2 = pc * pl / 10000;
      const pecas = pecaM2 ? Math.ceil(A / pecaM2 - 1e-9) : 0;
      const caixas = pos(i.cx) ? Math.ceil(A / i.cx - 1e-9) : 0;
      const lado = Math.max(pc, pl);
      const acKg = lado <= 30 ? 4 : lado <= 45 ? 5 : lado <= 60 ? 6.5 : 8;
      const acTot = area * acKg * 1.05;
      const tipo = lado > 60 ? 'AC-III' : i.local === 'ext' ? 'AC-II' : 'AC-I';
      const C = pc * 10, L = pl * 10;
      const rejM2 = C && L ? ((C + L) / (C * L)) * pos(i.junta) * pos(i.esp) * 1.6 : 0;
      const rej = rejM2 * area * 1.1;
      return {
        big: [nf(caixas), caixas === 1 ? 'caixa' : 'caixas'],
        lines: [
          ['Área a revestir', `${nf(area, 2)} m²`, `com ${nf(p * 100)}% de perda: ${nf(A, 2)} m²`],
          ['Peças', `${nf(pecas)} un`, `${nf(pc, 1)} × ${nf(pl, 1)} cm`],
          [`Argamassa colante ${tipo}`, plu(Math.ceil(acTot / 20 - 1e-9), 'saco 20 kg', 'sacos 20 kg'), `≈ ${nf(acKg, 1)} kg/m²`],
          ['Rejunte', `${nf(up(rej, 0.5), 1)} kg`, `${nf(rejM2, 3)} kg/m² · junta ${nf(i.junta, 1)} mm`],
        ],
        steps: [
          `Caixas = ${nf(area, 2)} × ${nf(1 + p, 2)} ÷ ${nf(i.cx, 2)} = ${nf(A / (i.cx || 1), 2)} → ${caixas}`,
          `Rejunte/m² = (${C} + ${L}) ÷ (${C} × ${L}) × ${nf(i.junta, 1)} × ${nf(i.esp, 1)} × 1,6 = ${nf(rejM2, 3)} kg`,
        ],
        explain: `Compre tudo do <b>mesmo lote</b> e guarde 2–3 peças para manutenção. Acima de 45 cm, a <b>dupla colagem</b> já está no consumo.`,
        items: [
          { key: `piso:${pc}x${pl}`, n: `Piso/revestimento ${nf(pc, 1)}×${nf(pl, 1)} cm`, u: 'm²', q: A, packM2: pos(i.cx) },
          item(PACK.ac, acTot, { key: 'ac:' + tipo, n: `Argamassa colante ${tipo}` }), item(PACK.rejunte, rej),
        ],
      };
    },

    tinta(i) {
      const C = pos(i.comp), L = pos(i.larg), H = pos(i.pd);
      const vaos = pos(i.portas) * 1.68 + pos(i.janelas) * pos(i.aJanela);
      const paredes = pos(2 * (C + L) * H - vaos), teto = i.teto ? C * L : 0, area = paredes + teto;
      const dem = pos(+i.demaos) || 2, rendL = pos(i.rend) / 18;
      const litros = rendL ? area * dem / rendL * 1.05 : 0;
      return {
        big: [nf(litros, 1), 'litros'],
        lines: [
          ['Paredes (sem vãos)', `${nf(paredes, 2)} m²`],
          ...(teto ? [['Teto', `${nf(teto, 2)} m²`]] : []),
          ['Área × demãos', `${nf(area * dem, 1)} m²`],
          ['Embalagens sugeridas', CALCS._latas(litros)],
        ],
        steps: [
          `Paredes = 2 × (${nf(C, 2)} + ${nf(L, 2)}) × ${nf(H, 2)} − ${nf(vaos, 2)} = ${nf(paredes, 2)} m²`,
          `Litros = ${nf(area, 2)} × ${dem} ÷ ${nf(rendL, 2)} × 1,05 = ${nf(litros, 1)} L`,
        ],
        explain: `Rendimento: <b>${nf(i.rend)} m² por demão</b> na lata de 18 L (${nf(rendL, 1)} m²/L). Use o número impresso na sua lata.`,
        note: 'Parede nova pede selador antes da tinta; troca para cor muito diferente pode exigir mais uma demão.',
        items: [item(PACK.tinta, litros)],
      };
    },
    _latas(litros) {
      if (!(litros > 0)) return '—';
      let r = litros, l18 = Math.floor(r / 18 + 1e-9); r -= l18 * 18;
      let g = Math.floor(r / 3.6 + 1e-9); r -= g * 3.6;
      let q = 0;
      if (r > 1e-6) { if (r > 2.7) g++; else q = Math.ceil(r / 0.9 - 1e-9); }
      if (g >= 4) { l18++; g = 0; q = 0; }
      return [l18 && `${l18} ${l18 > 1 ? 'latas' : 'lata'} 18 L`, g && `${g} ${g > 1 ? 'galões' : 'galão'} 3,6 L`, q && `${q} ${q > 1 ? 'quartos' : 'quarto'} 0,9 L`].filter(Boolean).join(' + ');
    },

    contrapiso(i) {
      const area = pos(i.comp) * pos(i.larg) + pos(i.extra);
      const V = area * pos(i.esp) / 100 * (1 + pos(i.perda) / 100);
      const traco = ['1:3', '1:4', '1:5'].includes(i.traco) ? i.traco : '1:4', a = TRACOS[traco][1];
      const m = mortar(V, 0, a, 1.20);
      const sc = Math.ceil(m.cimento / 50 - 1e-9);
      return {
        big: [nf(sc), sc === 1 ? 'saco de cimento' : 'sacos de cimento'],
        lines: [['Área', `${nf(area, 2)} m²`], ['Volume', `${nf(V, 3)} m³`, `${nf(i.esp, 1)} cm de espessura média`], ['Cimento', plu(sc, 'saco', 'sacos'), `${nf(m.cimento)} kg`], ['Areia média', `${nf(up(m.areia), 1)} m³`]],
        steps: [`Volume = ${nf(area, 2)} × ${nf(i.esp / 100, 3)} × ${nf(1 + i.perda / 100, 2)} = ${nf(V, 3)} m³`, `Cimento = ${nf(V, 3)} × 1,20 ÷ ${a} × 1.200 = ${nf(m.cimento)} kg`],
        explain: `Traço <b>${traco}</b> (cimento:areia) em consistência de farofa. Espessura usual: 3 a 5 cm.`,
        items: [item(PACK.cimento, m.cimento), item(PACK.areia, m.areia)],
      };
    },

    reboco(i) {
      const area = pos(pos(i.comp) * pos(i.alt) + pos(i.extra) - pos(i.aberturas));
      const p = 1 + pos(i.perda) / 100, V = area * pos(i.esp) / 100 * p;
      const traco = ['1:2:8', '1:1:6', '1:4'].includes(i.traco) ? i.traco : '1:2:8';
      const [cal, ar] = TRACOS[traco];
      const m = mortar(V, cal, ar);
      const ch = i.chapisco ? mortar(area * 0.005 * p, 0, 3) : { cimento: 0, areia: 0 };
      const cim = m.cimento + ch.cimento, areia = m.areia + ch.areia;
      return {
        big: [nf(Math.ceil(cim / 50 - 1e-9)), Math.ceil(cim / 50 - 1e-9) === 1 ? 'saco de cimento' : 'sacos de cimento'],
        lines: [
          ['Área de parede', `${nf(area, 2)} m²`],
          ['Argamassa', `${nf(V, 3)} m³`, `${nf(i.esp, 1)} cm · traço ${traco}`],
          ...(i.chapisco ? [['Chapisco 1:3 (5 mm)', `${nf(ch.cimento)} kg de cimento`]] : []),
          ['Cimento total', plu(Math.ceil(cim / 50 - 1e-9), 'saco', 'sacos'), `${nf(cim)} kg`],
          ...(cal ? [['Cal hidratada', plu(Math.ceil(m.cal / 20 - 1e-9), 'saco 20 kg', 'sacos 20 kg'), `${nf(m.cal)} kg`]] : []),
          ['Areia média', `${nf(up(areia), 1)} m³`],
        ],
        steps: [`Argamassa = ${nf(area, 2)} × ${nf(i.esp / 100, 3)} × ${nf(p, 2)} = ${nf(V, 3)} m³`],
        explain: `Reboco perde muito material (cai da parede e sobra na masseira): usamos <b>${nf(i.perda)}%</b>. Meça o prumo em vários pontos.`,
        items: [item(PACK.cimento, cim), ...(cal ? [item(PACK.cal, m.cal)] : []), item(PACK.areia, areia)],
      };
    },

    telhado(i) {
      const tipo = i.tipo === 'custom' || TELHAS[i.tipo] ? i.tipo : 'colonial';
      const [nome, porM2] = tipo === 'custom' ? ['Telha', pos(i.porM2)] : TELHAS[tipo];
      const b = pos(i.beiral) / 100, Cb = pos(i.comp) + 2 * b, Lb = pos(i.larg) + 2 * b;
      const planta = Cb * Lb, fator = Math.sqrt(1 + (pos(i.incl) / 100) ** 2), area = planta * fator;
      const telhas = Math.ceil(area * porM2 * (1 + pos(i.perda) / 100) - 1e-9);
      const cumM = i.aguas === '2' ? Cb : 0, cum = Math.ceil(cumM * 3 - 1e-9);
      const ang = Math.atan(pos(i.incl) / 100) * 180 / Math.PI;
      return {
        big: [nf(telhas), 'telhas'],
        lines: [
          ['Área em planta (com beiral)', `${nf(planta, 2)} m²`, `${nf(Cb, 2)} × ${nf(Lb, 2)} m`],
          ['Área inclinada', `${nf(area, 2)} m²`, `fator ${nf(fator, 3)} · ${nf(i.incl)}% ≈ ${nf(ang, 1)}°`],
          [`${nome} (${nf(porM2, 1)} un/m²)`, `${nf(telhas)} un`],
          ...(cum ? [['Cumeeiras (≈ 3 por metro)', `${cum} un`, `${nf(cumM, 2)} m de cumeeira`]] : []),
        ],
        steps: [`Fator = √(1 + ${nf(i.incl / 100, 2)}²) = ${nf(fator, 4)}`, `Telhas = ${nf(planta, 2)} × ${nf(fator, 4)} × ${nf(porM2, 1)} × ${nf(1 + i.perda / 100, 2)} = ${nf(telhas)}`],
        explain: `Com <b>${nf(i.incl)}%</b>, cada m² de planta vira <b>${nf(fator, 3)} m²</b> de telhado. Inclinação mínima: veja a ficha do fabricante.`,
        items: [{ key: 'telha:' + tipo, n: nome, u: 'un', q: telhas }, ...(cum ? [{ key: 'cumeeira', n: 'Cumeeira', u: 'un', q: cum }] : [])],
        viz: { type: 'slope', pct: pos(i.incl) },
      };
    },

    custo(i) {
      const base = pos(i.area) * pos(i.cub), extra = base * pos(i.extras) / 100, reserva = (base + extra) * pos(i.reserva) / 100;
      const total = base + extra + reserva;
      return {
        big: [brl(total), ''],
        lines: [
          ['Custo pelo CUB', brl(base), `${nf(i.area)} m² × ${brl(i.cub)}/m²`],
          ['Itens fora do CUB', brl(extra), `${nf(i.extras)}% — fundações, projetos, taxas…`],
          ['Reserva para imprevistos', brl(reserva), `${nf(i.reserva)}%`],
          ['Custo final por m²', pos(i.area) ? brl(total / i.area) : '—'],
        ],
        steps: [`Total = ${nf(i.area)} × ${brl(i.cub)} × (1 + ${nf(i.extras)}%) × (1 + ${nf(i.reserva)}%) = ${brl(total)}`],
        bars: total ? [['CUB', base / total], ['Fora do CUB', extra / total], ['Reserva', reserva / total]] : [],
        explain: 'O CUB (NBR 12721) <b>não inclui</b> terreno, fundações, projetos, licenças, impostos e obras complementares.',
        note: 'Estimativa para planejamento. Para fechar preço, peça orçamento detalhado com base no projeto.',
        items: [],
      };
    },

    m2(i) {
      const f = i.forma;
      const area = f === 'tri' ? pos(i.b) * pos(i.h) / 2 : f === 'circ' ? Math.PI * (pos(i.d) / 2) ** 2 : f === 'trap' ? (pos(i.B) + pos(i.b)) / 2 * pos(i.h) : pos(i.a) * pos(i.b);
      const n = Math.max(1, Math.round(pos(i.qtd) || 1)), tot = pos(area * n - pos(i.desc));
      const per = f === 'ret' ? 2 * (pos(i.a) + pos(i.b)) : f === 'circ' ? Math.PI * pos(i.d) : 0;
      const fml = { ret: `${nf(i.a, 2)} × ${nf(i.b, 2)}`, tri: `${nf(i.b, 2)} × ${nf(i.h, 2)} ÷ 2`, circ: `π × (${nf(i.d, 2)} ÷ 2)²`, trap: `(${nf(i.B, 2)} + ${nf(i.b, 2)}) ÷ 2 × ${nf(i.h, 2)}` }[f] || '';
      return {
        big: [nf(tot, 2), 'm²'],
        lines: [['Área de cada figura', `${nf(area, 2)} m²`], ...(n > 1 ? [['Quantidade', `${n}×`]] : []), ...(pos(i.desc) ? [['Descontado', `${nf(i.desc, 2)} m²`]] : []), ...(per ? [['Perímetro', `${nf(per, 2)} m`, 'útil para rodapé']] : []), ['Em cm²', `${nf(tot * 10000)} cm²`]],
        steps: [`Área = ${fml} = ${nf(area, 3)} m²`, ...(n > 1 || pos(i.desc) ? [`Total = ${nf(area, 3)} × ${n} − ${nf(pos(i.desc), 2)} = ${nf(tot, 3)} m²`] : [])],
        explain: 'Cômodo em “L”? Divida em dois retângulos, calcule cada um e some.',
        items: [],
        viz: { type: 'shape', f, a: pos(i.a), b: pos(i.b), h: pos(i.h), B: pos(i.B), d: pos(i.d) },
      };
    },

    m3(i) {
      const v = i.forma === 'cil' ? Math.PI * (pos(i.d) / 2) ** 2 * pos(i.h) : pos(i.c) * pos(i.l) * pos(i.h);
      const n = Math.max(1, Math.round(pos(i.qtd) || 1)), tot = v * n;
      return {
        big: [nf(tot, 3), 'm³'],
        lines: [['Volume de cada peça', `${nf(v, 3)} m³`], ['Em litros', `${nf(tot * 1000)} L`], ['Latas de 18 L', nf(Math.ceil(tot * 1000 / 18 - 1e-9))], ['Carrinhos de mão (≈ 60 L)', nf(Math.ceil(tot * 1000 / 60 - 1e-9))]],
        steps: [i.forma === 'cil' ? `V = π × (${nf(i.d, 2)} ÷ 2)² × ${nf(i.h, 2)} = ${nf(v, 4)} m³` : `V = ${nf(i.c, 2)} × ${nf(i.l, 2)} × ${nf(i.h, 2)} = ${nf(v, 4)} m³`, `1 m³ = 1.000 litros`],
        explain: 'Para terra escavada, o volume solto aumenta (empolamento de 10% a 40%, conforme o solo). Considere isso ao contratar caçamba.',
        items: [],
      };
    },

    escada(i) {
      const H = pos(i.altura), alvo = pos(i.espelho) || 17.5, bl = pos(i.blondel) || 64;
      const n = Math.max(1, Math.round(H / alvo));
      const e = H / n, p = bl - 2 * e;
      const pisos = n - 1, comp = p * pisos, ang = Math.atan(e / p) * 180 / Math.PI;
      const okB = 2 * e + p >= 63 && 2 * e + p <= 65, okE = e >= 16 && e <= 18, okP = p >= 28 && p <= 32;
      const disp = pos(i.disp);
      const chk = (ok) => (ok ? '✓' : '⚠');
      return {
        big: [nf(n), n === 1 ? 'degrau' : 'degraus (espelhos)'],
        lines: [
          ['Espelho (altura do degrau)', `${nf(e, 1)} cm`, `${chk(okE)} NBR 9050: 16 a 18 cm em rota acessível`],
          ['Piso (pisada)', `${nf(p, 1)} cm`, `${chk(okP)} NBR 9050: 28 a 32 cm`],
          ['Fórmula de Blondel', `${nf(2 * e + p, 1)} cm`, `${chk(okB)} 2e + p entre 63 e 65 cm`],
          ['Comprimento horizontal', `${nf(comp / 100, 2)} m`, `${pisos} pisos${disp ? (comp / 100 > disp ? ' · ⚠ maior que o espaço disponível' : ' · cabe no espaço disponível') : ''}`],
          ['Inclinação', `${nf(ang, 1)}°`],
        ],
        steps: [`Degraus = ${nf(H, 1)} ÷ ${nf(alvo, 1)} ≈ ${n}`, `Espelho = ${nf(H, 1)} ÷ ${n} = ${nf(e, 2)} cm`, `Piso = ${nf(bl, 0)} − 2 × ${nf(e, 2)} = ${nf(p, 2)} cm`, `Comprimento = ${nf(p, 2)} × ${pisos} = ${nf(comp, 1)} cm`],
        explain: `O último degrau é o próprio piso de cima: por isso são <b>${n} espelhos</b> e <b>${pisos} pisos</b>.`,
        note: disp && comp / 100 > disp ? 'Não coube: considere escada em L ou U com patamar, ou um espelho um pouco maior.' : '',
        items: [],
        viz: { type: 'stairs', n, e, p },
      };
    },

    inclinacao(i) {
      const base = pos(i.base);
      let pct, alt;
      if (i.modo === 'pct') { pct = pos(i.pct); alt = base * pct / 100; } else { alt = pos(i.alt); pct = base ? alt / base * 100 : 0; }
      const ang = Math.atan(pct / 100) * 180 / Math.PI, agua = Math.hypot(base, alt);
      return {
        big: [nf(pct, 1), '%'],
        lines: [['Ângulo', `${nf(ang, 1)}°`], ['Altura (desnível)', `${nf(alt, 2)} m`], ['Projeção horizontal', `${nf(base, 2)} m`], ['Comprimento da água', `${nf(agua, 2)} m`, 'medida real da tesoura/caibro']],
        steps: [`Inclinação = ${nf(alt, 2)} ÷ ${nf(base, 2)} × 100 = ${nf(pct, 1)}%`, `Ângulo = arctg(${nf(pct / 100, 3)}) = ${nf(ang, 1)}°`, `Água = √(${nf(base, 2)}² + ${nf(alt, 2)}²) = ${nf(agua, 2)} m`],
        explain: '30% significa subir 30 cm a cada 1 m na horizontal. 100% = 45°.',
        note: 'A inclinação mínima depende do modelo da telha — confira a ficha técnica do fabricante.',
        items: [],
        viz: { type: 'slope', pct },
      };
    },

    drywall(i) {
      const L = pos(i.comp), H = pos(i.alt), faces = String(i.faces) === '1' ? 1 : 2, esp = String(i.esp) === '0.4' ? 0.4 : 0.6;
      const placa = ['1.20x1.80', '1.20x2.40'].includes(i.placa) ? i.placa : '1.20x1.80';
      const area = pos(L * H - pos(i.vaos));
      const [pw, ph] = placa.split('x').map(Number);
      const placas = Math.ceil(area * faces / (pw * ph) * (1 + pos(i.perda) / 100) - 1e-9);
      const nMont = Math.ceil(L / esp - 1e-9) + 1, barrasMont = nMont * Math.ceil(H / 3 - 1e-9);
      const barrasGuia = Math.ceil(2 * L / 3 - 1e-9);
      const parPlaca = Math.ceil(faces * nMont * (H / 0.25 + 1));
      const parMetal = nMont * 4;
      return {
        big: [nf(placas), placas === 1 ? 'placa' : 'placas'],
        lines: [
          ['Área da parede', `${nf(area, 2)} m²`, `${faces} ${faces > 1 ? 'faces' : 'face'}`],
          [`Placas ${nf(pw, 2)} × ${nf(ph, 2)} m`, `${nf(placas)} un`],
          ['Montantes (barras de 3 m)', `${nf(barrasMont)} un`, `${nMont} montantes a cada ${nf(esp * 100)} cm`],
          ['Guias (barras de 3 m)', `${nf(barrasGuia)} un`, 'piso + teto'],
          ['Parafusos placa-perfil', `≈ ${nf(parPlaca)} un`, 'a cada 25 cm'],
          ['Parafusos metal-metal', `≈ ${nf(parMetal)} un`],
        ],
        steps: [`Placas = ${nf(area, 2)} × ${faces} ÷ ${nf(pw * ph, 2)} × ${nf(1 + i.perda / 100, 2)} = ${placas}`, `Montantes = ${nf(L, 2)} ÷ ${nf(esp, 2)} + 1 = ${nMont}`],
        explain: 'Estimativa para parede simples (uma placa por face). Sistemas com isolamento, duas placas ou áreas molhadas seguem o manual do fabricante.',
        note: 'Massa e fita para juntas variam por sistema: siga o consumo indicado pelo fabricante das placas.',
        items: [{ key: `placa:${placa}`, n: `Placa de gesso ${nf(pw, 2)}×${nf(ph, 2)} m`, u: 'un', q: placas }, { key: 'montante', n: 'Montante 3 m', u: 'un', q: barrasMont }, { key: 'guia', n: 'Guia 3 m', u: 'un', q: barrasGuia }],
      };
    },

    aco(i) {
      const bitola = ACO[i.bitola] ? i.bitola : '8.0', kgm = ACO[bitola];
      const metros = pos(i.comp) * Math.max(1, Math.round(pos(i.qtd) || 1));
      const comPerda = metros * (1 + pos(i.perda) / 100);
      const kg = comPerda * kgm, barras = Math.ceil(comPerda / 12 - 1e-9);
      const bit = bitola.replace('.', ',');
      return {
        big: [nf(kg, 1), 'kg'],
        lines: [['Comprimento total', `${nf(metros, 2)} m`, `com perdas: ${nf(comPerda, 2)} m`], [`Massa linear (Ø ${bit} mm)`, `${nf(kgm, 3)} kg/m`, 'NBR 7480'], ['Barras de 12 m', `${nf(barras)} un`]],
        steps: [`Massa = ${nf(comPerda, 2)} m × ${nf(kgm, 3)} kg/m = ${nf(kg, 2)} kg`, `Barras = ${nf(comPerda, 2)} ÷ 12 = ${nf(comPerda / 12, 2)} → ${barras}`],
        explain: 'Quantidade e bitola vêm do projeto estrutural. Use para conferir o pedido e o peso na nota.',
        items: [{ key: `aco:${bitola}`, n: `Vergalhão Ø ${bit} mm (barra 12 m)`, u: 'un', q: barras }],
      };
    },
  };

  const API = { CALCS, PACK, BLOCOS, TELHAS, ACO, FCK, cimentoPorM3, mortar, nf, up };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.ONCEngine = API;
})(typeof window !== 'undefined' ? window : globalThis);
