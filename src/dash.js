/* ═══════════ DASHBOARD DA EQUIPE (ADMIN) ═══════════
   Faturamento, previsibilidade, relatório de vendas, atividade da equipe e produtos.
   Tudo calculado da base + relatórios importados + ligações registradas. */
const DS = {tab:'geral', v:'', rm:null, pm:null};
let CHJS = null; const CHS = {};
function loadChart() {
  if (window.Chart) return Promise.resolve();
  if (CHJS) return CHJS;
  return CHJS = new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'https://cdnjs.cloudflare.com/ajax/libs/Chart.js/4.4.1/chart.umd.min.js'; s.onload = ok; s.onerror = () => { CHJS = null; no(new Error('gráficos não carregaram')); }; document.head.appendChild(s); });
}
function chart(id, cfg) {
  const el = document.getElementById(id); if (!el || !window.Chart) return;
  if (CHS[id]) CHS[id].destroy();
  Chart.defaults.font.family = 'Inter, system-ui, sans-serif'; Chart.defaults.font.size = 11.5; Chart.defaults.color = '#6b6b6b';
  const o = cfg.options || {}; cfg.options = {responsive:true, maintainAspectRatio:false, animation:false, ...o, plugins:{legend:{display:false}, ...(o.plugins || {})}};
  CHS[id] = new Chart(el, cfg);
}
const hexA = (h, a) => { const n = parseInt(h.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; };
const tipMoney = {callbacks:{label:c => `${c.dataset.label}: ${brl(c.raw)}`}};
const yMoney = {beginAtZero:true, grid:{color:'#f0f0f0'}, ticks:{callback:v => v >= 1000 ? 'R$ ' + Math.round(v / 1000) + 'k' : 'R$ ' + v}};
const xPlain = {grid:{display:false}};
const legendHTML = items => `<div class="legend">${items.map(([l, c, g]) => `<span><i class="${g ? 'ghost' : ''}" style="background:${c}"></i>${esc(l)}</span>`).join('')}</div>`;
const mLong = mi => MESES[mi % 12][0].toUpperCase() + MESES[mi % 12].slice(1) + ' de ' + Math.floor(mi / 12);
const pct = (a, b) => b ? Math.round(a / b * 100) : 0;
const deltaTxt = (a, b) => !b ? '' : `<span class="${a >= b ? 'up' : 'dn'}">${a >= b ? '▲' : '▼'} ${Math.abs(Math.round((a / b - 1) * 100))}%</span>`;

/* categoria de compra de um cliente num mês, pela distância da última compra (g) e pelo ciclo (ci) */
function catCompra(g, ci) { const a = g - ci; return a < 0 ? 'antes' : a === 0 ? 'ciclo' : a === 1 ? 'atencao' : g <= 12 ? 'inativo' : 'frio'; }
const CATL = {antes:'Antes do ciclo', ciclo:'No ciclo', atencao:'Passou 1 mês do ciclo', inativo:'Inativo até 12 meses', frio:'Parado há mais de 12 meses'};
/* taxas reais de compra: nos últimos 6 meses com dados, quantos de cada categoria compraram */
function taxas() {
  const k = `${DATAM}|${CL.length}|${UPLOADS.length}`; if (taxas.k === k) return taxas.v;
  const t = {}; Object.keys(CATL).forEach(c => t[c] = {n:0, b:0, v:0, tk:0});
  for (let m = DATAM - 5; m <= DATAM; m++) CL.forEach(c => {
    const prev = c.hist.filter(h => h.mi < m); if (!prev.length) return;
    const L = Math.max(...prev.map(h => h.mi)), cat = catCompra(m - L, c.ci || 12), x = t[cat], h = c.hist.find(h => h.mi === m);
    x.n++; x.tk += c.tk; if (h) { x.b++; x.v += h.v; }
  });
  Object.values(t).forEach(x => { x.rate = x.n ? x.b / x.n : 0; x.fv = x.b ? x.v / x.b : 0; });
  return taxas.k = k, taxas.v = t;
}
/* previsão: para cada cliente, probabilidade de comprar em cada um dos próximos meses (cadeia sobre a última compra) */
function previsao(nM = 6, ate = DATAM) {
  const T = taxas(), meses = Array.from({length:nM}, (_, i) => ate + 1 + i), out = meses.map(() => ({valor:0, clientes:0, v:{Yuri:0, Alan:0, Jessica:0}, cv:{Yuri:0, Alan:0, Jessica:0}, lista:[]}));
  CL.forEach(c => {
    const prev = c.hist.filter(h => h.mi <= ate); if (!prev.length) return;
    let dist = new Map([[Math.max(...prev.map(h => h.mi)), 1]]);
    const ratio = c.tk / Math.max(1, sum(Object.values(T), x => x.tk) / Math.max(1, sum(Object.values(T), x => x.n)));
    meses.forEach((m, i) => {
      let p = 0; const nd = new Map();
      dist.forEach((q, L) => { const r = T[catCompra(m - L, c.ci || 12)].rate; p += q * r; nd.set(L, (nd.get(L) || 0) + q * (1 - r)); });
      nd.set(m, p); dist = nd;
      const val = p * c.tk, o = out[i];
      o.valor += val; o.clientes += p; o.v[c.dono] += val; o.cv[c.dono] += p;
      if (p >= .05) o.lista.push({c, p, val});
    });
  });
  out.forEach(o => o.lista.sort((a, b) => b.val - a.val));
  return {meses, out};
}
const vendM = (mi, v) => sum(CL.filter(c => !v || c.dono === v), c => sum(c.hist.filter(h => h.mi === mi), h => h.v));
const compM = (mi, v) => CL.filter(c => (!v || c.dono === v) && c.hist.some(h => h.mi === mi));

V.dash = () => {
  const tabs = [['geral', 'Visão geral'], ['prev', 'Previsibilidade'], ['rel', 'Relatório de vendas'], ['ativ', 'Atividade da equipe'], ['prod', 'Produtos']];
  if (!CL.length) return head('Dashboard da equipe', 'Faturamento, previsão e atividade') + '<div class="empty">A base de clientes ainda não foi carregada.</div>';
  return head('Dashboard da equipe', `Vendas até ${mLong(DATAM).toLowerCase()} · ligações e calendário em tempo real`, `<span class="pill">Dados até ${mLab(DATAM)}</span>`)
    + `<div class="bar">${vendSel('ds-v', DS.v, true)}</div>`
    + `<div class="tabs" id="ds-tabs">${tabs.map(([k, l]) => `<button type="button" class="tab ${DS.tab === k ? 'on' : ''}" data-v="${k}">${l}</button>`).join('')}</div>`
    + `<div id="ds-body">${DV[DS.tab]()}</div>`;
};
B.dash = () => {
  if (!$('#ds-tabs')) return;
  bindSeg('ds-v', v => { DS.v = v; render(); });
  $('#ds-tabs').onclick = e => { const b = e.target.closest('.tab'); if (b) { DS.tab = b.dataset.v; render(); } };
  $$('[data-rm]').forEach(r => r.onclick = () => { DS.rm = +r.dataset.rm; DS.tab = 'rel'; render(); });
  $$('[data-pm]').forEach(r => r.onclick = () => { DS.pm = +r.dataset.pm; render(); });
  $$('[data-dvv]').forEach(r => r.onclick = () => { DS.v = r.dataset.dvv; render(); });
  loadChart().then(() => (DC[DS.tab] || (() => {}))()).catch(() => $$('.ch').forEach(c => c.innerHTML = '<div class="empty">Não foi possível carregar os gráficos. Verifique a internet.</div>'));
};
const DV = {}, DC = {};

/* ── visão geral ── */
DV.geral = () => {
  const v = DS.v, H = Array.from({length:12}, (_, i) => DATAM - 11 + i), real = H.map(m => vendM(m, v));
  const last = real[11], prevM = real[10], tot12 = sum(real), {meses, out} = previsao(6);
  const pv = o => v ? o.v[v] : o.valor, p6 = sum(out, pv), last6 = sum(real.slice(-6));
  const cs = CL.filter(c => !v || c.dono === v), cnt = st => cs.filter(c => c.st === st).length;
  const cm = CURM(), mt = METAS[mLab(cm)] || {}, temImp = UPLOADS.some(u => u.mi === cm), vm = vendasMes(cm);
  const mesIni = isoD(new Date(Math.floor(cm / 12), cm % 12, 1)), cMes = CONTATOS.filter(x => x.data >= mesIni);
  const vendInf = w => sum(cMes.filter(x => x.vend === w && x.resultado === 'vendeu'), x => +x.valor);
  const at = cs.filter(c => c.st === 'atencao'), best = real.indexOf(Math.max(...real));
  const vs = v ? [v] : VENDS;
  return `<div class="kpis">
      ${kpi('Faturamento ' + mLab(DATAM), brl(last), `${deltaTxt(last, prevM)} contra ${mLab(DATAM - 1)}`, '#e02c28', 'cal')}
      ${kpi('Últimos 12 meses', brlK(tot12), `média de ${brlK(tot12 / 12)} por mês`, '#161616', 'money')}
      ${kpi('Carteira', cs.length + ' clientes', `<span class="tag ativo">${cnt('ativo')} ativos</span> <span class="tag atencao">${cnt('atencao')} atenção</span>`, '#1a7f4e', 'users')}
      ${kpi('Previsão ' + mLab(meses[0]), brl(pv(out[0])), `${Math.round(v ? out[0].cv[v] : out[0].clientes)} compradores esperados`, '#b26a0f', 'target')}
      ${kpi('Previsão 6 meses', brlK(p6), `${deltaTxt(p6, last6)} contra os últimos 6`, '#2f5bd3', 'trend')}
    </div>
    ${sec('Metas de ' + MESES[cm % 12], temImp ? 'vendido pelos relatórios importados' : 'vendas informadas nas ligações até importar o relatório do mês')}
    <div class="tw"><div class="tscroll"><table><thead><tr><th>Vendedor</th><th class="r">Vendido</th><th style="min-width:200px">Progresso</th><th class="r">Mínima</th><th class="r">Estrela</th><th class="r">Desafio</th><th class="r">Falta p/ mínima</th></tr></thead><tbody>
    ${vs.map(w => { const m = mt[w] || {}, val = temImp ? vm[w] : vendInf(w), mx = Math.max(m.des || 0, val) || 1;
      return `<tr><td><strong style="display:flex;align-items:center;gap:8px"><span class="dot" style="background:${VCOR[w]}"></span>${esc(VNOME[w])}</strong></td><td class="r"><b>${brl(val)}</b></td>
        <td>${m.min ? `<div class="prog"><i style="width:${Math.min(100, val / mx * 100)}%;background:${VCOR[w]}"></i>${['min', 'est', 'des'].filter(k => m[k]).map(k => `<s style="left:${m[k] / mx * 100}%"></s>`).join('')}</div><span class="kpi-s">${pct(val, m.min)}% da mínima</span>` : '<span class="m">sem meta</span>'}</td>
        <td class="r">${m.min ? brlK(m.min) : '—'}</td><td class="r">${m.est ? brlK(m.est) : '—'}</td><td class="r">${m.des ? brlK(m.des) : '—'}</td><td class="r">${m.min ? (val >= m.min ? '<span class="up">batida</span>' : brl(m.min - val)) : '—'}</td></tr>`; }).join('')}
    ${!v ? (() => { const tv = sum(VENDS, w => temImp ? vm[w] : vendInf(w)), tm = sum(VENDS, w => (mt[w] || {}).min); return `<tr class="tot"><td>Time</td><td class="r">${brl(tv)}</td><td>${tm ? pct(tv, tm) + '% da mínima' : ''}</td><td class="r">${brlK(tm)}</td><td class="r">${brlK(sum(VENDS, w => (mt[w] || {}).est))}</td><td class="r">${brlK(sum(VENDS, w => (mt[w] || {}).des))}</td><td class="r">${tm ? (tv >= tm ? '<span class="up">batida</span>' : brl(tm - tv)) : '—'}</td></tr>`; })() : ''}
    </tbody></table></div></div>
    ${sec('Faturamento', 'realizado e previsto, pela carteira atual de cada vendedor')}
    <div class="card"><div class="card-h"><div><div class="card-t">Histórico e previsão</div><div class="card-s">Barras cheias: realizado. Barras claras: previsão pela taxa real de compra de cada situação.</div></div>${legendHTML(vs.map(w => [VNOME[w], VCOR[w]]).concat([['Previsão', '#9a9a9a', 1]]))}</div><div class="ch lg"><canvas id="c-geral"></canvas></div></div>
    <div class="grid2" style="margin-top:14px">
      <div class="card"><div class="card-h"><div><div class="card-t">Situação da carteira</div><div class="card-s">${cs.length} clientes</div></div></div><div class="ch sm"><canvas id="c-st"></canvas></div></div>
      <div class="card"><div class="card-h"><div><div class="card-t">Compradores por mês</div><div class="card-s">Clientes diferentes que compraram</div></div></div><div class="ch sm"><canvas id="c-comp"></canvas></div></div>
    </div>
    ${v ? '' : sec('Vendedores') + `<div class="tw"><div class="tscroll"><table><thead><tr><th>Vendedor</th><th class="r">Clientes</th><th>Situação da carteira</th>${[2, 1, 0].map(k => `<th class="r">${mLab(DATAM - k)}</th>`).join('')}<th class="r">Previsão 6 meses</th><th class="r">Ligações no mês</th><th class="r">Conversão</th></tr></thead><tbody>
      ${VENDS.map(w => { const c2 = CL.filter(c => c.dono === w), lig = cMes.filter(x => x.vend === w), n = c2.length || 1, a = c2.filter(c => c.st === 'ativo').length, t = c2.filter(c => c.st === 'atencao').length;
        return `<tr class="click" data-dvv="${w}"><td><strong style="display:flex;align-items:center;gap:8px"><span class="dot" style="background:${VCOR[w]}"></span>${esc(VNOME[w])}</strong></td><td class="r">${c2.length}</td>
          <td style="min-width:180px"><div style="display:flex;height:8px;border-radius:4px;overflow:hidden;background:#f0f0f0"><i style="width:${a / n * 100}%;background:#1a7f4e"></i><i style="width:${t / n * 100}%;background:#e09a25"></i><i style="width:${(n - a - t) / n * 100}%;background:#e6b3b0"></i></div><div style="font-size:11px;color:var(--mut2);margin-top:4px">${a} ativos · ${t} atenção · ${c2.length - a - t} inativos</div></td>
          ${[2, 1, 0].map(k => `<td class="r">${brl(vendM(DATAM - k, w))}</td>`).join('')}<td class="r">${brl(sum(out, o => o.v[w]))}</td><td class="r">${lig.length}</td><td class="r">${lig.length ? pct(lig.filter(x => x.resultado === 'vendeu').length, lig.length) + '%' : '—'}</td></tr>`; }).join('')}
      </tbody></table></div></div>`}
    ${sec('Leitura')}
    <div class="note"><h3>O que os números indicam</h3>
      <p>A previsão soma <b>${brl(p6)}</b> de ${mLab(meses[0])} a ${mLab(meses[5])}, ${p6 >= last6 ? 'acima' : 'abaixo'} dos <b>${brl(last6)}</b> dos últimos 6 meses. ${mLab(meses[0])} começa com <b>${brl(pv(out[0]))}</b> esperados de cerca de ${Math.round(v ? out[0].cv[v] : out[0].clientes)} compradores.</p>
      ${!v ? `<p>${VENDS.map(w => `${VNOME[w]} responde por <b>${pct(sum(out, o => o.v[w]), p6)}%</b> da previsão`).join(', ')}. Alan e Jessica dependem de reativação e de clientes novos, que a previsão só conta pela taxa histórica: cada reativação acima disso é ganho direto sobre o número.</p>` : ''}
      <p>${at.length ? `<b>${at.length} clientes estão em atenção</b> (passaram 1 mês do ciclo), somando ${brl(sum(at, c => c.r))} de histórico. É a faixa que mais escapa se não houver ligação nesta semana.` : 'Nenhum cliente em atenção agora.'}</p>
      <div class="hl"><div><small>Melhor mês realizado</small><b>${mLab(H[best])}</b><span>${brl(real[best])}</span></div><div><small>Mês previsto mais forte</small><b>${mLab(meses[out.map(pv).indexOf(Math.max(...out.map(pv)))])}</b><span>${brl(Math.max(...out.map(pv)))}</span></div><div><small>Ticket médio da carteira</small><b>${brl(sum(cs, c => c.tk) / Math.max(1, cs.length))}</b><span>por pedido</span></div></div>
    </div>`;
};
DC.geral = () => {
  const v = DS.v, vs = v ? [v] : VENDS, H = Array.from({length:12}, (_, i) => DATAM - 11 + i), {meses, out} = previsao(6), L = [...H, ...meses].map(mLab);
  chart('c-geral', {type:'bar', data:{labels:L, datasets:[
    ...vs.map(w => ({label:VNOME[w], data:[...H.map(m => vendM(m, w)), ...meses.map(() => null)], backgroundColor:VCOR[w], stack:'s'})),
    ...vs.map(w => ({label:VNOME[w] + ' (previsão)', data:[...H.map(() => null), ...out.map(o => Math.round(o.v[w]))], backgroundColor:hexA(VCOR[w], .3), stack:'s'})),
  ]}, options:{interaction:{mode:'index', intersect:false}, plugins:{tooltip:{...tipMoney, filter:c => c.raw > 0, callbacks:{...tipMoney.callbacks, footer:it => 'Total: ' + brl(sum(it, c => c.raw))}}}, scales:{x:{...xPlain, stacked:true}, y:{...yMoney, stacked:true}}}});
  const cs = CL.filter(c => !v || c.dono === v), fr = cs.filter(c => c.fria).length;
  chart('c-st', {type:'doughnut', data:{labels:['Ativo', 'Atenção', 'Inativo', 'Base fria', 'Lead'], datasets:[{data:[cs.filter(c => c.st === 'ativo').length, cs.filter(c => c.st === 'atencao').length, cs.filter(c => c.st === 'inativo' && !c.fria).length, fr, cs.filter(c => c.st === 'lead').length], backgroundColor:['#1a7f4e', '#e09a25', '#d9534f', '#e6b3b0', '#7a4fd6'], borderWidth:0}]}, options:{cutout:'64%', plugins:{legend:{display:true, position:'right', labels:{boxWidth:10, boxHeight:10}}}}});
  chart('c-comp', {type:'bar', data:{labels:H.map(mLab), datasets:vs.map(w => ({label:VNOME[w], data:H.map(m => compM(m, w).length), backgroundColor:VCOR[w]}))}, options:{interaction:{mode:'index', intersect:false}, scales:{x:{...xPlain, stacked:true}, y:{stacked:true, beginAtZero:true, grid:{color:'#f0f0f0'}}}}});
};

/* ── previsibilidade ── */
DV.prev = () => {
  const v = DS.v, {meses, out} = previsao(6), T = taxas(), pv = o => v ? o.v[v] : o.valor, pc = o => v ? o.cv[v] : o.clientes;
  const bt = previsao(1, DATAM - 1), btv = v ? bt.out[0].v[v] : bt.out[0].valor, real = vendM(DATAM, v);
  const pm = DS.pm != null && DS.pm < 6 ? DS.pm : 0, o = out[pm], lista = o.lista.filter(x => !v || x.c.dono === v).slice(0, 60);
  return `<div class="kpis">${meses.slice(0, 3).map((m, i) => kpi('Previsão ' + mLab(m), brl(pv(out[i])), `${Math.round(pc(out[i]))} compradores esperados`, ['#2f5bd3', '#1a7f4e', '#b26a0f'][i], 'trend')).join('')}
      ${kpi('Teste em ' + mLab(DATAM), brl(btv), `previsto com os dados até ${mLab(DATAM - 1)} · veio ${brl(real)} (${pct(real, btv)}%)`, '#161616', 'check')}</div>
    ${sec('Próximos 6 meses', 'clique em um mês para ver os clientes mais prováveis')}
    <div class="tw"><div class="tscroll"><table><thead><tr><th>Mês</th><th class="r">Previsto</th><th class="r">Compradores</th>${v ? '' : VENDS.map(w => `<th class="r">${esc(VNOME[w])}</th>`).join('')}</tr></thead><tbody>
      ${out.map((x, i) => `<tr class="click ${i === pm ? 'sel' : ''}" data-pm="${i}"><td><strong>${mLong(meses[i])}</strong></td><td class="r">${brl(pv(x))}</td><td class="r">${Math.round(pc(x))}</td>${v ? '' : VENDS.map(w => `<td class="r">${brl(x.v[w])}</td>`).join('')}</tr>`).join('')}
      <tr class="tot"><td>Total</td><td class="r">${brl(sum(out, pv))}</td><td></td>${v ? '' : VENDS.map(w => `<td class="r">${brl(sum(out, x => x.v[w]))}</td>`).join('')}</tr></tbody></table></div></div>
    <div class="grid2" style="margin-top:14px">
      <div class="card"><div class="card-h"><div><div class="card-t">Previsão por mês</div><div class="card-s">valor esperado</div></div></div><div class="ch sm"><canvas id="c-p6"></canvas></div></div>
      <div class="card"><div class="card-h"><div><div class="card-t">Taxa real de compra</div><div class="card-s">nos últimos 6 meses, por situação do cliente</div></div></div>
        <table style="margin-top:6px"><tbody>${Object.entries(CATL).map(([k, l]) => `<tr><td>${l}</td><td class="r"><b>${Math.round(T[k].rate * 100)}%</b></td><td class="r m">${T[k].b} de ${T[k].n}</td></tr>`).join('')}</tbody></table>
        <p class="kpi-s" style="margin-top:8px">É a chance de compra em um mês. A previsão aplica essas taxas a cada cliente, mês a mês, e multiplica pelo ticket dele.</p></div>
    </div>
    ${sec(`Clientes mais prováveis em ${mLong(meses[pm]).toLowerCase()}`, 'ordem de valor esperado · clique para abrir a ficha')}
    ${lista.length ? `<div class="tw"><div class="tscroll"><table><thead><tr><th>#</th><th>Cliente</th><th>Vendedor</th><th>Situação</th><th class="r">Chance</th><th class="r">Ticket</th><th class="r">Valor esperado</th></tr></thead><tbody>
      ${lista.map((x, i) => `<tr class="click" data-open="${esc(x.c.id)}"><td class="m">${i + 1}</td><td><span class="cname">${esc(x.c.n)}</span></td><td>${vTag(x.c.dono)}</td><td>${stTag(x.c)}</td><td class="r"><b>${Math.round(x.p * 100)}%</b></td><td class="r">${brl(x.c.tk)}</td><td class="r">${brl(x.val)}</td></tr>`).join('')}</tbody></table></div></div>` : '<div class="empty">Nenhum cliente com chance relevante neste mês.</div>'}`;
};
DC.prev = () => {
  const v = DS.v, vs = v ? [v] : VENDS, {meses, out} = previsao(6);
  chart('c-p6', {type:'bar', data:{labels:meses.map(mLab), datasets:vs.map(w => ({label:VNOME[w], data:out.map(o => Math.round(o.v[w])), backgroundColor:VCOR[w]}))}, options:{interaction:{mode:'index', intersect:false}, plugins:{tooltip:tipMoney}, scales:{x:{...xPlain, stacked:true}, y:{...yMoney, stacked:true}}}});
};

/* ── relatório de vendas ── */
DV.rel = () => {
  const v = DS.v, ms = [...new Set(CL.flatMap(c => c.hist.map(h => h.mi)))].filter(m => m <= DATAM).sort((a, b) => a - b).slice(-18);
  const rows = ms.map(m => { const cs = compM(m, v), t = sum(cs, c => sum(c.hist.filter(h => h.mi === m), h => h.v)); return {m, cs, t, n:cs.length, novos:cs.filter(c => Math.min(...c.hist.map(h => h.mi)) === m).length}; });
  const mx = Math.max(...rows.map(r => r.t)) || 1, sel = rows.find(r => r.m === DS.rm);
  let prev = 0;
  return `<div class="tw"><div class="tscroll"><table><thead><tr><th>Mês</th><th class="r">Total</th><th class="r">Compradores</th><th class="r">Primeira compra</th><th class="r">Ticket médio</th>${v ? '' : VENDS.map(w => `<th class="r">${esc(VNOME[w])}</th>`).join('')}<th class="r">Variação</th></tr></thead><tbody>
    ${rows.map(r => { const dl = prev ? deltaTxt(r.t, prev) : '<span class="m">—</span>'; prev = r.t;
      return `<tr class="click ${sel && sel.m === r.m ? 'sel' : ''}" data-rm="${r.m}"><td><strong>${mLab(r.m)}</strong></td><td class="r" style="min-width:130px">${brl(r.t)}<div class="minibar"><i style="width:${r.t / mx * 100}%"></i></div></td><td class="r">${r.n}</td><td class="r">${r.novos}</td><td class="r">${brl(r.t / Math.max(1, r.n))}</td>
        ${v ? '' : VENDS.map(w => `<td class="r">${brl(vendM(r.m, w))}</td>`).join('')}<td class="r">${dl}</td></tr>`; }).join('')}
    <tr class="tot"><td>Total</td><td class="r">${brl(sum(rows, r => r.t))}</td><td class="r">${sum(rows, r => r.n)}</td><td class="r">${sum(rows, r => r.novos)}</td><td class="r">${brl(sum(rows, r => r.t) / Math.max(1, sum(rows, r => r.n)))}</td>${v ? '' : VENDS.map(w => `<td class="r">${brl(sum(rows, r => vendM(r.m, w)))}</td>`).join('')}<td></td></tr></tbody></table></div></div>
    <p class="kpi-s" style="margin-top:8px">Valores pela carteira atual de cada vendedor. Clique em um mês para ver quem comprou.</p>
    ${sel ? sec(`Quem comprou em ${mLong(sel.m).toLowerCase()}`, `${sel.n} clientes · ${brl(sel.t)}`) + `<div class="tw"><div class="tscroll"><table><thead><tr><th>#</th><th>Cliente</th><th>Vendedor</th><th class="r">Valor no mês</th><th class="r">Ticket histórico</th><th>Ciclo</th><th>Situação hoje</th></tr></thead><tbody>
      ${sel.cs.map(c => ({c, val:sum(c.hist.filter(h => h.mi === sel.m), h => h.v)})).sort((a, b) => b.val - a.val).map((x, i) => `<tr class="click" data-open="${esc(x.c.id)}"><td class="m">${i + 1}</td><td><span class="cname">${esc(x.c.n)}</span></td><td>${vTag(x.c.dono)}</td><td class="r">${brl(x.val)}</td><td class="r">${brl(x.c.tk)}</td><td class="m">${FREQL[x.c.f] || '—'}</td><td>${stTag(x.c)}</td></tr>`).join('')}</tbody></table></div></div>` : ''}`;
};

/* ── atividade da equipe (ligações e calendário do mês) ── */
DV.ativ = () => {
  const v = DS.v, vs = v ? [v] : VENDS, hoje = TODAY(), mes = hoje.slice(0, 7);
  const cM = CONTATOS.filter(x => x.data.startsWith(mes) && (!v || x.vend === v)), tM = TAREFAS.filter(t => t.data.startsWith(mes) && (!v || t.vend === v));
  const ate = tM.filter(t => t.data <= hoje), feitas = ate.filter(t => t.status !== 'aberta').length, atras = TAREFAS.filter(t => t.status === 'aberta' && t.data < hoje && (!v || t.vend === v)).length;
  const orc = cM.filter(x => x.resultado === 'orcamento'), ven = cM.filter(x => x.resultado === 'vendeu');
  return `<div class="kpis">
      ${kpi('Ligações no mês', cM.length, `${cM.filter(x => x.data === hoje).length} hoje`, '#2f5bd3', 'phone')}
      ${kpi('Calendário cumprido', pct(feitas, ate.length) + '%', `${feitas} de ${ate.length} ligações previstas até hoje`, '#1a7f4e', 'check')}
      ${kpi('Atrasadas', atras, 'ligações do calendário sem registro', '#c4312b', 'alert')}
      ${kpi('Orçamentos', orc.length, brl(sum(orc, x => +x.valor)) + ' em orçamentos', '#b26a0f', 'target')}
      ${kpi('Vendas nas ligações', ven.length, `${brl(sum(ven, x => +x.valor))} · conversão ${cM.length ? pct(ven.length, cM.length) : 0}%`, '#e02c28', 'money')}
    </div>
    ${sec('Por vendedor', mesLab(mes).toLowerCase())}
    <div class="tw"><div class="tscroll"><table><thead><tr><th>Vendedor</th><th class="r">No calendário</th><th class="r">Previstas até hoje</th><th class="r">Feitas</th><th class="r">Atrasadas</th><th class="r">Ligações</th>${Object.values(RES).map(r => `<th class="r">${r.l}</th>`).join('')}</tr></thead><tbody>
      ${vs.map(w => { const t = TAREFAS.filter(x => x.vend === w && x.data.startsWith(mes)), a = t.filter(x => x.data <= hoje), c = CONTATOS.filter(x => x.vend === w && x.data.startsWith(mes)), lt = TAREFAS.filter(x => x.vend === w && x.status === 'aberta' && x.data < hoje).length;
        return `<tr><td><strong style="display:flex;align-items:center;gap:8px"><span class="dot" style="background:${VCOR[w]}"></span>${esc(VNOME[w])}</strong></td><td class="r">${t.length}</td><td class="r">${a.length}</td><td class="r">${a.filter(x => x.status !== 'aberta').length}</td><td class="r" style="${lt ? 'color:var(--bad);font-weight:700' : ''}">${lt}</td><td class="r"><b>${c.length}</b></td>${Object.keys(RES).map(k => `<td class="r">${c.filter(x => x.resultado === k).length || '<span class="m">—</span>'}</td>`).join('')}</tr>`; }).join('')}
    </tbody></table></div></div>
    <div class="grid2" style="margin-top:14px">
      <div class="card"><div class="card-h"><div><div class="card-t">Ligações por dia</div><div class="card-s">registradas no sistema</div></div>${legendHTML(vs.map(w => [VNOME[w], VCOR[w]]))}</div><div class="ch sm"><canvas id="c-dia"></canvas></div></div>
      <div class="card"><div class="card-h"><div><div class="card-t">Resultado das ligações</div><div class="card-s">no mês</div></div></div><div class="ch sm"><canvas id="c-res"></canvas></div></div>
    </div>
    ${!cM.length ? '<p class="kpi-s" style="margin-top:12px">Assim que os vendedores começarem a registrar as ligações, esta aba mostra o ritmo de cada um.</p>' : ''}`;
};
DC.ativ = () => {
  const v = DS.v, vs = v ? [v] : VENDS, hoje = TODAY(), mes = hoje.slice(0, 7), [y, m] = mes.split('-').map(Number), nd = new Date(y, m, 0).getDate();
  const ds = Array.from({length:nd}, (_, i) => `${mes}-${String(i + 1).padStart(2, '0')}`);
  chart('c-dia', {type:'bar', data:{labels:ds.map(d => d.slice(8)), datasets:vs.map(w => ({label:VNOME[w], data:ds.map(d => CONTATOS.filter(x => x.vend === w && x.data === d).length), backgroundColor:VCOR[w]}))}, options:{interaction:{mode:'index', intersect:false}, scales:{x:{...xPlain, stacked:true}, y:{stacked:true, beginAtZero:true, grid:{color:'#f0f0f0'}, ticks:{precision:0}}}}});
  const cols = {vendeu:'#1a7f4e', orcamento:'#2f5bd3', interessado:'#7a4fd6', sem_interesse:'#9a9a9a', nao_atendeu:'#e09a25', numero_errado:'#c4312b'};
  chart('c-res', {type:'bar', data:{labels:vs.map(w => VNOME[w]), datasets:Object.keys(RES).map(k => ({label:RES[k].l, data:vs.map(w => CONTATOS.filter(x => x.vend === w && x.data.startsWith(mes) && x.resultado === k).length), backgroundColor:cols[k]}))}, options:{indexAxis:'y', interaction:{mode:'index', intersect:false}, plugins:{legend:{display:true, position:'bottom', labels:{boxWidth:10, boxHeight:10}}}, scales:{x:{stacked:true, beginAtZero:true, ticks:{precision:0}, grid:{color:'#f0f0f0'}}, y:{...xPlain, stacked:true}}}});
};

/* ── produtos (os mais comprados por cliente da carteira) ── */
DV.prod = () => {
  const v = DS.v, P = {};
  CL.filter(c => !v || c.dono === v).forEach(c => (c.p || []).forEach(p => { const k = String(p).replace(/\s+/g, ' ').trim(), x = P[k] = P[k] || {n:0, r:0, at:0, vs:{}}; x.n++; x.r += c.r / Math.max(1, c.p.length); if (c.st === 'ativo') x.at++; x.vs[c.dono] = (x.vs[c.dono] || 0) + 1; }));
  const L = Object.entries(P).sort((a, b) => b[1].n - a[1].n).slice(0, 40), mx = L.length ? L[0][1].n : 1;
  return `<p class="kpi-s" style="margin-bottom:12px">Produtos que aparecem entre os mais comprados de cada cliente. Serve para saber o que oferecer em cada ligação e o que puxar na reativação.</p>
    ${L.length ? `<div class="tw"><div class="tscroll"><table><thead><tr><th>#</th><th>Produto</th><th class="r">Clientes</th><th class="r">Desses, ativos</th><th class="r">Receita ligada</th>${v ? '' : VENDS.map(w => `<th class="r">${esc(VNOME[w])}</th>`).join('')}</tr></thead><tbody>
      ${L.map(([p, x], i) => `<tr><td class="m">${i + 1}</td><td style="min-width:260px">${esc(p)}<div class="minibar"><i style="width:${x.n / mx * 100}%"></i></div></td><td class="r"><b>${x.n}</b></td><td class="r">${x.at}</td><td class="r">${brl(x.r)}</td>${v ? '' : VENDS.map(w => `<td class="r">${x.vs[w] || '<span class="m">—</span>'}</td>`).join('')}</tr>`).join('')}</tbody></table></div></div>` : '<div class="empty">Sem produtos na base.</div>'}`;
};
