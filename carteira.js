/* UseRAD · regras da carteira (usado pelo navegador e pelo servidor)
   - situação de cada cliente (ativo, atenção, inativo, base fria, lead)
   - dono de cada cliente (Yuri, Alan, Jessica)
   - prioridade de contato e plano de ligações do mês (calendário) */
(function (root) {
'use strict';
const MN = ['Jan','Fev','Mar','Abr','Mai','Jun','Jul','Ago','Set','Out','Nov','Dez'];
const VENDS = ['Yuri', 'Alan', 'Jessica'];
const CIC2F = {1:'mensal', 2:'bimestral', 3:'trimestral', 6:'semestral', 12:'anual'};
const sum = (a, f = x => x) => a.reduce((s, x) => s + (f(x) || 0), 0);
const norm = s => String(s || '').normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/ /g, ' ').toLowerCase().replace(/\s+/g, ' ').trim();
const mIdx = s => { const [a, y] = String(s).split('/'); return (2000 + +y) * 12 + MN.indexOf(a); };
const isoD = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const parseD = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const addDays = (s, n) => { const d = parseD(s); d.setDate(d.getDate() + n); return isoD(d); };

function cicloFrom(months) {
  if (months.length < 2) return 12;
  const g = (months[months.length - 1] - months[0]) / (months.length - 1);
  return g <= 1.5 ? 1 : g <= 2.5 ? 2 : g <= 4 ? 3 : g <= 7 ? 6 : 12;
}

/* base: array (pode ter buracos) indexado pelo id do documento; leads/uploads: [{id, ...}]; extra: {cid: {...}} */
function derivar({base, leads, uploads, extra, ref}) {
  const refI = mIdx(ref), cur = Math.max(refI, ...uploads.map(u => u.mi));
  const sales = new Map();
  uploads.forEach(u => (u.linhas || []).forEach(l => {
    const k = norm(l.n); let s = sales.get(k); if (!s) sales.set(k, s = {n:l.n, m:new Map(), p:{}});
    s.m.set(u.mi, (s.m.get(u.mi) || 0) + (+l.valor || 0)); (l.produtos || []).forEach(p => s.p[p] = (s.p[p] || 0) + 1);
  }));
  const best = new Map(); base.forEach((b, i) => { const k = norm(b.n); if (!best.has(k) || base[best.get(k)].r < b.r) best.set(k, i); });
  const used = new Set(), out = [];
  base.forEach((b, i) => {
    const k = norm(b.n), s = best.get(k) === i ? sales.get(k) : null; if (s) used.add(k);
    const hist = (b.h || []).map(([m, v]) => ({mi:mIdx(m), v}));
    const newM = s ? [...s.m].filter(([mi]) => mi > refI) : [];
    newM.forEach(([mi, v]) => hist.push({mi, v}));
    const r = b.r + sum(newM, x => x[1]), mc = b.mc + newM.length;
    /* meses sem comprar: valor da base no mês de referência (m); se comprou depois, conta da compra */
    const msRef = typeof b.m === 'number' ? b.m : refI - mIdx(b.uc);
    const last = newM.length ? Math.max(...newM.map(x => x[0])) : refI - msRef;
    const prods = s ? [...Object.keys(s.p), ...(b.p || [])].filter((p, j, a) => a.indexOf(p) === j).slice(0, 3) : (b.p || []);
    out.push({id:'b' + i, tipo:'base', n:b.n, r, mc, tk:Math.round(r / Math.max(1, mc)), ci:b.ci, f:b.f, ant:b.ant, p:prods, hist, last, firstUC:mIdx(b.uc), ucBase:mIdx(b.uc)});
  });
  leads.forEach(l => {
    const k = norm(l.n), s = sales.get(k); if (s) used.add(k);
    const months = s ? [...s.m.keys()].sort((a, b) => a - b) : [];
    const hist = s ? [...s.m].map(([mi, v]) => ({mi, v})) : [];
    const r = sum(hist, h => h.v), ci = cicloFrom(months);
    out.push({id:'L' + l.id, tipo:'lead', lid:l.id, n:l.n, r, mc:months.length, tk:Math.round(r / Math.max(1, months.length)), ci, f:CIC2F[ci], p:s ? Object.keys(s.p).slice(0, 3) : [], hist, last:months.length ? months[months.length - 1] : null, canal:l.canal, telL:l.telefone, obsL:l.obs, ts:l.ts});
  });
  sales.forEach((s, k) => {
    if (used.has(k)) return;
    const months = [...s.m.keys()].sort((a, b) => a - b), hist = [...s.m].map(([mi, v]) => ({mi, v})), r = sum(hist, h => h.v), ci = cicloFrom(months);
    out.push({id:'n' + k.replace(/[^a-z0-9]/g, '').slice(0, 60), tipo:'novo', n:s.n, r, mc:months.length, tk:Math.round(r / Math.max(1, months.length)), ci, f:CIC2F[ci], p:Object.keys(s.p).slice(0, 3), hist, last:months[months.length - 1]});
  });
  out.forEach(c => {
    c.hist.sort((a, b) => a.mi - b.mi);
    if (c.last == null) { c.st = 'lead'; c.ms = null; c.fria = false; }
    else { c.ms = cur - c.last; const a = c.ms - c.ci; c.st = a <= 0 ? 'ativo' : a === 1 ? 'atencao' : 'inativo'; c.fria = c.st === 'inativo' && c.ms >= 18 && c.tk < 500; }
    const ex = extra[c.id] || {};
    c.tel = ex.telefone || c.telL || ''; c.obs = ex.obs || '';
    c.donoAuto = c.st === 'lead' ? 'Jessica' : c.fria ? 'Alan' : (c.st === 'inativo' && c.r >= 1500) ? 'Alan' : 'Yuri';
    c.dono = VENDS.includes(ex.dono) ? ex.dono : c.donoAuto;
  });
  return {CL:out, DATAM:cur};
}

function prioridade(c) {
  if (c.dono === 'Yuri') {
    if (c.st === 'atencao') return [1, 'Passou do ciclo: contato obrigatório'];
    if (c.st === 'ativo' && c.ms >= c.ci) return [2, 'No ciclo: compra esperada este mês'];
    if (c.st === 'ativo' && c.ms === c.ci - 1) return [3, 'Próximo do ciclo: antecipar o pedido'];
    if (c.st === 'inativo') return [4, 'Inativo: reativar com novidade ou condição especial'];
    if (c.st === 'ativo') return [5, 'Relacionamento: pós-venda e novidades da coleção'];
    return null;
  }
  if (c.dono === 'Alan') {
    if (c.fria) return [3, 'Base fria: apresentar novidade e confirmar se o perfil é atacado ou varejo'];
    if (c.st === 'inativo') return c.r >= 5000 ? [1, 'Inativo de alto valor: oferta exclusiva ou condição diferenciada'] : [2, 'Inativo de médio valor: WhatsApp com novidade ou lookbook'];
    if (c.st === 'atencao') return [1, 'Passou do ciclo: contato obrigatório'];
    if (c.st === 'ativo' && c.ms >= c.ci) return [2, 'No ciclo: compra esperada este mês'];
    if (c.st === 'ativo') return [5, 'Relacionamento: pós-venda e novidades da coleção'];
    return null;
  }
  if (c.st === 'lead') return [1, 'Lead de canal novo: conduzir até a 1ª compra'];
  if (c.fria) return [2, 'Base fria: apresentar novidade e confirmar se o perfil é atacado ou varejo'];
  if (c.st === 'atencao') return [1, 'Passou do ciclo: contato obrigatório'];
  if (c.st === 'ativo' && c.ms >= c.ci) return [2, 'No ciclo: compra esperada este mês'];
  return [3, 'Acompanhar'];
}

/* ── recorrência: de quanto em quanto tempo cada cliente volta para o calendário ── */
function recorrencia(c) {
  if (c.st === 'lead') return 7;                    // lead: toda semana até comprar
  if (c.fria) return 60;                            // base fria: a cada 2 meses
  if (c.st === 'inativo') return 30;                // reativação: todo mês
  if (c.st === 'atencao') return 15;                // passou do ciclo: quinzenal
  return Math.max(20, Math.min(90, c.ci * 30));     // ativo: no ritmo do ciclo de compra
}

/* feriados nacionais (fixos + móveis de 2026–2028) */
const FERIADOS_FIXOS = ['01-01', '04-21', '05-01', '09-07', '10-12', '11-02', '11-15', '11-20', '12-25'];
const FERIADOS_MOVEIS = ['2026-02-16', '2026-02-17', '2026-04-03', '2026-06-04', '2027-02-08', '2027-02-09', '2027-03-26', '2027-05-27', '2028-02-28', '2028-02-29', '2028-04-14', '2028-06-15'];
const feriado = s => FERIADOS_FIXOS.includes(s.slice(5)) || FERIADOS_MOVEIS.includes(s);

/* dias de trabalho do mês: segunda a sábado, sem feriados e sem as folgas do vendedor */
function diasUteis(mes, folgas = [], desde = '') {
  const [y, m] = mes.split('-').map(Number), out = [];
  for (let d = new Date(y, m - 1, 1); d.getMonth() === m - 1; d.setDate(d.getDate() + 1)) {
    const s = isoD(d);
    if (d.getDay() === 0 || feriado(s) || folgas.includes(s) || (desde && s < desde)) continue;
    out.push(s);
  }
  return out;
}

/* plano de ligações do mês para um vendedor.
   ultimo: {cid: 'YYYY-MM-DD'} última ligação; ocupados: Set de clientes com tarefa aberta;
   carga: {dia: n} tarefas abertas já marcadas em cada dia */
function planejar({CL, vend, mes, porDia = 15, folgas = [], desde = '', ultimo = {}, ocupados = new Set(), carga = {}}) {
  const dias = diasUteis(mes, folgas, desde);
  if (!dias.length) return {itens:[], fora:[], dias};
  const fim = dias[dias.length - 1], meio = dias[Math.floor(dias.length / 2)];
  const cand = [];
  CL.filter(c => c.dono === vend && !ocupados.has(c.id)).forEach(c => {
    const p = prioridade(c); if (!p) return;
    const lc = ultimo[c.id], gap = recorrencia(c);
    let desdeC = lc ? addDays(lc, gap) : dias[0];
    if (p[0] === 3 && c.st === 'ativo' && desdeC < meio) desdeC = meio;   // próximo do ciclo: segunda quinzena
    if (desdeC > fim) return;                                              // falou há pouco: fica para o mês seguinte
    cand.push({c, p, desde:desdeC < dias[0] ? dias[0] : desdeC});
  });
  cand.sort((a, b) => a.p[0] - b.p[0] || (a.c.st === 'lead' ? (a.c.ts || 0) - (b.c.ts || 0) : b.c.r - a.c.r));
  /* espalha no mês: no máximo porDia por dia, e de forma equilibrada */
  const livre = dias.map(d => Math.max(0, porDia - (carga[d] || 0)));
  const alvo = Math.min(porDia, Math.ceil(cand.length / Math.max(1, dias.length)));
  const cap = livre.map(l => Math.min(l, alvo));
  const itens = [], fora = [];
  cand.forEach(x => {
    let k = dias.findIndex((d, i) => d >= x.desde && cap[i] > 0);       // dia equilibrado
    if (k < 0) k = dias.findIndex((d, i) => d >= x.desde && livre[i] > 0); // senão, qualquer dia com vaga até o limite
    if (k < 0) { fora.push(x); return; }
    cap[k] = Math.max(0, cap[k] - 1); livre[k]--;
    itens.push({cid:x.c.id, n:x.c.n, data:dias[k], nota:x.p[1], prio:x.p[0]});
  });
  return {itens, fora, dias};
}

const API = {MN, VENDS, CIC2F, sum, norm, mIdx, isoD, parseD, addDays, cicloFrom, derivar, prioridade, recorrencia, diasUteis, feriado, planejar};
root.Carteira = API;
if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof window !== 'undefined' ? window : globalThis);
