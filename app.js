'use strict';
{
/* ═══════════ BASE ═══════════ */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const brl = v => 'R$ ' + Math.round(v || 0).toLocaleString('pt-BR');
const brl2 = v => 'R$' + (v || 0).toLocaleString('pt-BR', {minimumFractionDigits:2, maximumFractionDigits:2});
const brlK = v => { v = v || 0; if (v >= 1e6) return 'R$ ' + (v / 1e6).toLocaleString('pt-BR', {maximumFractionDigits:2}) + ' mi'; if (v >= 1e4) return 'R$ ' + (v / 1e3).toLocaleString('pt-BR', {maximumFractionDigits:1}) + ' mil'; return brl(v); };
const sum = (a, f = x => x) => a.reduce((s, x) => s + (f(x) || 0), 0);
const norm = s => String(s || '').normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/ /g, ' ').toLowerCase().replace(/\s+/g, ' ').trim();
const MN = ['Jan','Fev','Mar','Abr','Mai','Jun','Jul','Ago','Set','Out','Nov','Dez'];
const MESES = ['janeiro','fevereiro','março','abril','maio','junho','julho','agosto','setembro','outubro','novembro','dezembro'];
const DOW = ['domingo','segunda','terça','quarta','quinta','sexta','sábado'];
const mIdx = s => { const [a, y] = String(s).split('/'); return (2000 + +y) * 12 + MN.indexOf(a); };
const mLab = i => MN[i % 12] + '/' + String(Math.floor(i / 12) % 100).padStart(2, '0');
const isoD = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const parseD = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const dm = s => { const d = parseD(s); return String(d.getDate()).padStart(2, '0') + '/' + String(d.getMonth() + 1).padStart(2, '0'); };
const TODAY = () => isoD(new Date());
const CURM = () => { const d = new Date(); return d.getFullYear() * 12 + d.getMonth(); };
const addBiz = (n) => { const d = new Date(); let k = 0; while (k < n) { d.setDate(d.getDate() + 1); if (d.getDay() !== 0) k++; } return isoD(d); };
const parseBRL = t => { t = String(t || '').replace(/[R$\s]/g, ''); if (/,\d{1,2}$/.test(t)) t = t.replace(/\./g, '').replace(',', '.'); else if (/^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, ''); else t = t.replace(/,/g, ''); return Math.max(0, parseFloat(t) || 0); };
const msTxt = ms => ms == null ? 'sem compra' : ms <= 0 ? 'comprou este mês' : ms === 1 ? '1 mês parado' : ms + ' meses parado';
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(t._t); t._t = setTimeout(() => t.classList.remove('show'), 3200); }

/*__ICONS__*/

/* ═══════════ USUÁRIOS ═══════════ */
const PAPEL = {Yuri:'Vendedor principal', Alan:'Vendedor líder · reativação', Jessica:'Canais de entrada'};
const VENDS = ['Yuri', 'Alan', 'Jessica'];
const VNOME = {Yuri:'Yuri', Alan:'Alan Braga', Jessica:'Jessica', Jonas:'Jonas'};
const VCOR = {Yuri:'#2f5bd3', Alan:'#2b2b2b', Jessica:'#7a4fd6', Jonas:'#e02c28'};
const vTag = v => `<span class="tag" style="background:${VCOR[v] || '#999'}1a;color:${VCOR[v] || '#555'}">${esc(VNOME[v] || v)}</span>`;
const META_DIA = 15;
const RES = {
  vendeu:{l:'Vendeu', valor:true}, orcamento:{l:'Orçamento enviado', valor:true}, interessado:{l:'Interessado, retornar'},
  sem_interesse:{l:'Sem interesse agora'}, nao_atendeu:{l:'Não atendeu'}, numero_errado:{l:'Número errado / sem contato'},
};
const CANAIS = ['Tráfego pago', 'Grupo VIP', 'Instagram', 'WhatsApp', 'Marketplace', 'Indicação', 'Outro'];
const FREQL = {mensal:'Mensal', bimestral:'Bimestral', trimestral:'Trimestral', semestral:'Semestral', anual:'Anual'};
const CIC2F = {1:'mensal', 2:'bimestral', 3:'trimestral', 6:'semestral', 12:'anual'};
const STL = {ativo:'Ativo', atencao:'Atenção', inativo:'Inativo', lead:'Lead'};
const stTag = c => c.fria ? '<span class="tag inativo"><span class="dot d-inativo"></span>Base fria</span>' : c.st === 'lead' ? '<span class="tag" style="background:#f2edfc;color:#7a4fd6">Lead</span>' : `<span class="tag ${c.st}"><span class="dot d-${c.st}"></span>${STL[c.st]}</span>`;

/* ═══════════ ESTADO ═══════════ */
let ME = null;            // {email, nome, vend, papel} vindo da tabela equipe
let BASE = [], REF = 'Out/26';
let LEADS = [], UPLOADS = [], CONTATOS = [], TAREFAS = [], EXTRA = {}, METAS = {}, CFG = {};
let CL = [], BYID = {};   // clientes derivados
let DATAM = 0;            // último mês com vendas carregadas
let DB = null, CANW = true, DBSTATE = 'loading';
const isAdmin = () => !!ME && ME.papel === 'admin';
const myV = () => ME ? (ME.vend || 'Jonas') : null;
const isLider = () => !!ME && !!ME.lider;

/* ═══════════ DERIVAÇÃO ═══════════ */
function derive() {
  const r = Carteira.derivar({base:BASE, leads:LEADS, uploads:UPLOADS, extra:EXTRA, ref:REF});
  CL = r.CL; DATAM = r.DATAM; BYID = Object.fromEntries(CL.map(c => [c.id, c]));
}
/* a quem a venda do mês é creditada: dono do cliente no início daquele mês */
function creditar(c, mi) {
  const ex = EXTRA[c.id]; if (ex && VENDS.includes(ex.dono)) return ex.dono;
  const prev = c.hist.filter(h => h.mi < mi).map(h => h.mi);
  if (!prev.length) return 'Jessica';
  const ms = mi - Math.max(...prev), a = ms - c.ci;
  if (a >= 2 && ms >= 18 && c.tk < 500) return 'Jessica';
  if (a >= 2 && c.r >= 1500) return 'Alan';
  return 'Yuri';
}
function vendasMes(mi) {
  const o = {Yuri:0, Alan:0, Jessica:0};
  CL.forEach(c => c.hist.forEach(h => { if (h.mi === mi) o[creditar(c, mi)] += h.v; }));
  return o;
}

/* ═══════════ AGENDA ═══════════ */
function lastContact() { const m = {}; CONTATOS.forEach(x => { if (!m[x.cid] || m[x.cid] < x.data) m[x.cid] = x.data; }); return m; }
const prioridade = Carteira.prioridade;
function agenda(v) {
  const hoje = TODAY(), lc = lastContact();
  const done = CONTATOS.filter(x => x.vend === v && x.data === hoje).sort((a, b) => b.ts - a.ts);
  const tasks = TAREFAS.filter(t => t.vend === v && t.status === 'aberta');
  const due = tasks.filter(t => t.data <= hoje).sort((a, b) => a.data.localeCompare(b.data) || a.ts - b.ts);
  const busy = new Set([...tasks.map(t => t.cid)]);
  const lim = new Date(); lim.setDate(lim.getDate() - 15); const limS = isoD(lim);
  /* com calendário do mês gerado, a agenda é o calendário; sem ele, a carteira sugere ligações */
  const temPlano = TAREFAS.some(t => t.vend === v && t.tipo === 'plano' && t.mes === hoje.slice(0, 7));
  const n = temPlano ? 0 : Math.max(0, META_DIA - done.length - due.length);
  const sug = CL.filter(c => c.dono === v && !busy.has(c.id) && !(lc[c.id] && lc[c.id] >= limS))
    .map(c => ({c, p:prioridade(c)})).filter(x => x.p)
    .sort((a, b) => a.p[0] - b.p[0] || (a.c.st === 'lead' ? (a.c.ts || 0) - (b.c.ts || 0) : b.c.r - a.c.r)).slice(0, n);
  return {done, due, sug};
}

/* ═══════════ SHELL / NAV ═══════════ */
const NAV_ADMIN = [
  {g:'Gestão'}, {id:'dash', l:'Dashboard da equipe', i:'bars'}, {id:'painel', l:'Painel da equipe', i:'grid'}, {id:'hoje', l:'Agenda dos vendedores', i:'phone'}, {id:'calendario', l:'Calendário do mês', i:'cal'}, {id:'clientes', l:'Clientes', i:'users'},
  {id:'tarefas', l:'Tarefas', i:'cal'}, {id:'historico', l:'Ligações registradas', i:'repeat'},
  {g:'Dados'}, {id:'importar', l:'Importar vendas', i:'upload'}, {id:'metas', l:'Metas', i:'target'}, {id:'equipe', l:'Equipe e acessos', i:'user'},
  {g:'Time'}, {id:'politica', l:'Política comercial', i:'book'},
];
const NAV_V = [
  {g:'Meu dia'}, {id:'hoje', l:'Agenda de hoje', i:'phone'}, {id:'calendario', l:'Calendário do mês', i:'cal'}, {id:'tarefas', l:'Minhas tarefas', i:'check'},
  {g:'Carteira'}, {id:'clientes', l:'Meus clientes', i:'users'}, {id:'historico', l:'Minhas ligações', i:'repeat'},
  {g:'Time'}, {id:'politica', l:'Política comercial', i:'book'},
];
let CUR = 'hoje', VSEL = 'Yuri';
function buildNav() {
  const N = isAdmin() ? NAV_ADMIN : NAV_V, v = myV();
  $('#nav').innerHTML = N.map(p => p.g ? `<div class="nav-g">${p.g}</div>` : `<button type="button" class="nav-i" data-p="${p.id}">${ic(p.i)}<span>${esc(p.l)}</span><span class="cnt" data-cnt="${p.id}"></span></button>`).join('');
  if (isLider()) { const e = $('[data-p="tarefas"] span'); if (e) e.textContent = 'Tarefas do time'; }
  $('#me').innerHTML = `<span class="av" style="background:${VCOR[ME.vend] || '#e02c28'}">${esc((ME.nome || '?')[0])}</span><div><b>${esc(ME.nome)}</b><span>${esc(isAdmin() ? (ME.vend ? 'Gestor · também vende (' + VNOME[ME.vend] + ')' : 'Gestor · todos os vendedores') : PAPEL[ME.vend] || '')}</span></div>`;
  updCounts();
}
function updCounts() {
  if (!ME) return;
  const v = myV(), hoje = TODAY();
  const at = TAREFAS.filter(t => t.status === 'aberta' && t.data <= hoje && (isAdmin() || t.vend === v)).length;
  const el = $('[data-cnt="tarefas"]'); if (el) el.textContent = at || '';
  if (!isAdmin()) { const a = agenda(v), e2 = $('[data-cnt="hoje"]'); if (e2) e2.textContent = (a.due.length + a.sug.length) || ''; }
}
$('#nav').addEventListener('click', e => { const b = e.target.closest('.nav-i'); if (b) go(b.dataset.p); });
function go(id) {
  const N = isAdmin() ? NAV_ADMIN : NAV_V;
  if (!N.some(p => p.id === id)) id = N.find(p => p.id).id;
  CUR = id; document.body.classList.remove('nav-open');
  $$('.nav-i').forEach(b => b.classList.toggle('on', b.dataset.p === id));
  render(); window.scrollTo(0, 0);
}
function render() {
  if (!ME) return;
  const y = window.scrollY;
  const v = $('#view'); v.innerHTML = banner() + (V[CUR] ? V[CUR]() : '');
  if (B[CUR]) B[CUR](v);
  updCounts();
  return y;
}
let PENDING = false;
const typingIn = el => { const a = document.activeElement; return a && el.contains(a) && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && a.type !== 'file'; };
function rerender() {
  if (typingIn($('#view'))) { PENDING = true; } else { PENDING = false; const y = window.scrollY; render(); window.scrollTo(0, y); }
  if ($('#drawer').classList.contains('open') && DW && !typingIn($('#drawer'))) openDrawer(DW, true);
}
document.addEventListener('focusout', () => setTimeout(() => { if (PENDING && !typingIn($('#view'))) rerender(); }, 60));
function banner() {
  if (DBSTATE === 'loading') return '<div class="banner info">Conectando à base de dados…</div>';
  if (DBSTATE === 'off') return '<div class="banner warn">Sem conexão com a base de dados. Verifique a internet e recarregue a página.</div>';
  if (DBSTATE === 'slow') return '<div class="banner warn">A base de dados ainda não respondeu. Os dados podem estar desatualizados.</div>';
  if (!BASE.length) return isAdmin() ? '<div class="banner warn">A base de clientes ainda não foi carregada. Vá em Importar vendas e envie o arquivo clientes.json.</div>' : '<div class="banner warn">A base de clientes ainda não foi carregada pelo gestor.</div>';
  return '';
}
const head = (t, s, extra = '') => `<header class="ph"><div><h1>${t}</h1><p>${s}</p></div><div class="ph-meta">${extra}</div></header>`;
const sec = (t, s = '') => `<div class="sec">${t}${s ? ` <small>${s}</small>` : ''}</div>`;
const kpi = (l, v, s, c, i) => `<div class="kpi" style="--c:${c}"><div class="kpi-h"><div class="kpi-ic">${ic(i)}</div><div class="kpi-l">${l}</div></div><div class="kpi-v">${v}</div>${s ? `<div class="kpi-s">${s}</div>` : ''}</div>`;
const vendSel = (id, cur, all) => `<div class="seg" id="${id}">${(all ? [['', 'Todos']] : []).concat(VENDS.map(v => [v, VNOME[v]])).map(([v, l]) => `<button type="button" data-v="${v}" class="${v === cur ? 'on' : ''}">${v ? `<span class="dot" style="background:${VCOR[v]}"></span>` : ''}${l}</button>`).join('')}</div>`;
function bindSeg(id, fn) { const el = document.getElementById(id); if (el) el.onclick = e => { const b = e.target.closest('button[data-v]'); if (b) fn(b.dataset.v); }; }
const V = {}, B = {};

/* ═══════════ CARTÃO DE CLIENTE / CONTATO ═══════════ */
function itemCli(c, why, kind, extra = '') {
  return `<div class="item ${kind}"><div class="it-top"><div class="it-main"><div class="it-n" data-open="${c.id}">${esc(c.n)}</div>
    <div class="tags" style="margin-top:6px">${stTag(c)}${c.st !== 'lead' ? `<span class="tag">${FREQL[c.f] || ''}</span><span class="tag mut">${msTxt(c.ms)}</span><span class="tag mut">ticket ${brl(c.tk)}</span>` : `<span class="tag mut">${esc(c.canal || 'canal não informado')}</span>`}${c.tel ? `<span class="tag mut">${esc(c.tel)}</span>` : ''}</div></div>
    <div class="it-val"><b>${c.st === 'lead' ? '—' : brl(c.r)}</b><small>${c.st === 'lead' ? 'lead' : 'histórico'}</small></div></div>
    ${why ? `<div class="it-why">${why}</div>` : ''}${extra}
    <div class="it-act"><button class="btn sm pri" type="button" data-call="${c.id}" ${CANW && DB ? '' : 'disabled'}>${ic('phone')}Registrar ligação</button><button class="btn sm" type="button" data-open="${c.id}">Abrir ficha</button></div></div>`;
}
function contatoHTML(x, showCli = true) {
  const c = BYID[x.cid];
  return `<div class="item ${x.resultado === 'vendeu' ? 'g' : x.resultado === 'nao_atendeu' || x.resultado === 'numero_errado' ? 'w' : 'b'} done">
    <div class="it-top"><div class="it-main">${showCli ? `<div class="it-n" data-open="${esc(x.cid)}">${esc(c ? c.n : x.n)}</div>` : ''}
    <div class="tags" style="margin-top:${showCli ? 6 : 0}px"><span class="res ${x.resultado}">${RES[x.resultado]?.l || esc(x.resultado)}</span>${x.valor ? `<span class="tag">${brl(x.valor)}</span>` : ''}${vTag(x.vend)}<span class="tag mut">${dm(x.data)}${x.hora ? ' · ' + esc(x.hora) : ''}</span></div></div></div>
    ${x.feedback ? `<div class="fb">${esc(x.feedback)}</div>` : ''}</div>`;
}
function tarefaHTML(t) {
  const c = BYID[t.cid], late = t.data < TODAY();
  /* tarefa de outro vendedor vista pelo líder: só consulta */
  if (!isAdmin() && t.vend !== myV()) return `<div class="item ${late ? 'u' : 'b'}"><div class="it-top"><div class="it-main"><div class="it-n" style="cursor:default">${esc(t.n || (c && c.n) || 'Cliente')}</div>
    <div class="tags" style="margin-top:6px"><span class="tag ${late ? 'inativo' : ''}">${late ? 'Atrasada · ' : ''}${dm(t.data)}</span>${vTag(t.vend)}</div></div></div>
    <div class="it-why"><b>Tarefa:</b> ${esc(t.nota || 'Ligar para o cliente')}</div></div>`;
  return `<div class="item ${late ? 'u' : 'b'}"><div class="it-top"><div class="it-main"><div class="it-n" data-open="${esc(t.cid)}">${esc(c ? c.n : t.n)}</div>
    <div class="tags" style="margin-top:6px"><span class="tag ${late ? 'inativo' : ''}">${late ? 'Atrasada · ' : ''}${dm(t.data)}</span>${vTag(t.vend)}${c ? stTag(c) : ''}${c && c.tel ? `<span class="tag mut">${esc(c.tel)}</span>` : ''}</div></div>
    <div class="it-val"><b>${c && c.st !== 'lead' ? brl(c.r) : '—'}</b><small>histórico</small></div></div>
    <div class="it-why"><b>Tarefa:</b> ${esc(t.nota || 'Ligar para o cliente')}</div>
    <div class="it-act"><button class="btn sm pri" type="button" data-call="${esc(t.cid)}" data-task="${t.id}" ${CANW && DB ? '' : 'disabled'}>${ic('phone')}Registrar ligação</button><button class="btn sm" type="button" data-resched="${t.id}" ${CANW && DB ? '' : 'disabled'}>Remarcar</button><button class="btn sm" type="button" data-open="${esc(t.cid)}">Abrir ficha</button></div></div>`;
}

/* ═══════════ HOJE ═══════════ */
V.hoje = () => {
  const v = isAdmin() ? VSEL : myV(), a = agenda(v), d = new Date(), hoje = TODAY();
  const late = a.due.filter(t => t.data < hoje).length;
  const rep = relatorio(v, hoje);
  return head(`${DOW[d.getDay()][0].toUpperCase() + DOW[d.getDay()].slice(1)}, ${d.getDate()} de ${MESES[d.getMonth()]}`, isAdmin() ? 'Agenda do dia de cada vendedor' : `Sua agenda de ligações · meta de ${META_DIA} por dia`, isAdmin() ? '' : `<span class="pill" style="background:${VCOR[v]}">${esc(VNOME[v])}</span>`)
  + (isAdmin() ? `<div class="bar">${vendSel('h-v', v)}</div>` : '')
  + `<div class="kpis" style="margin-bottom:22px">
    ${kpi('Ligações feitas hoje', `${a.done.length} de ${Math.max(META_DIA, a.done.length + a.due.length)}`, a.done.length >= META_DIA ? 'meta do dia batida' : `faltam ${Math.max(0, META_DIA - a.done.length)} para a meta`, '#1a7f4e', 'check')}
    ${kpi('Agendadas para hoje', a.due.length, late ? `${late} atrasadas de dias anteriores` : 'tarefas criadas em ligações', '#c4312b', 'cal')}
    ${kpi('Sugeridas pela carteira', a.sug.length, 'completam a meta do dia', VCOR[v], 'users')}
    ${kpi('Vendas registradas hoje', brl(rep.cart + rep.lead), `${rep.opor} oportunidades · ${rep.orc} orçamentos`, '#2f5bd3', 'money')}</div>`
  + `<div class="grp">Agendadas <span class="tag inativo">${a.due.length}</span></div>`
  + (a.due.length ? `<div class="tlist">${a.due.map(tarefaHTML).join('')}</div>` : '<div class="empty">Nenhuma tarefa agendada para hoje.</div>')
  + `<div class="grp">Sugeridas pela carteira <span class="tag">${a.sug.length}</span><small style="color:var(--mut2);font-weight:500">em ordem de prioridade</small></div>`
  + (a.sug.length ? `<div class="tlist">${a.sug.map(x => itemCli(x.c, x.p[1], x.p[0] === 1 ? 'u' : x.p[0] === 2 ? 'w' : 'g')).join('')}</div>` : `<div class="empty">${a.done.length >= META_DIA ? '<b>Meta do dia batida.</b> ' : ''}Sem mais sugestões para hoje.</div>`)
  + `<div class="grp">Feitas hoje <span class="tag ativo">${a.done.length}</span></div>`
  + (a.done.length ? `<div class="feed">${a.done.map(x => contatoHTML(x)).join('')}</div>` : '<div class="empty">Nenhuma ligação registrada hoje.</div>')
  + sec('Relatório do dia', 'preenchido com as ligações registradas')
  + `<div class="card"><pre class="rep-pre" id="rep-txt">${esc(rep.txt)}</pre><button class="btn pri sm" type="button" id="rep-copy" style="margin-top:10px">Copiar relatório</button></div>`;
};
B.hoje = () => {
  bindSeg('h-v', v => { VSEL = v; render(); });
  const b = $('#rep-copy'); if (b) b.onclick = async () => { try { await navigator.clipboard.writeText($('#rep-txt').textContent); toast('Relatório copiado'); } catch (e) { const r = document.createRange(); r.selectNodeContents($('#rep-txt')); const s = getSelection(); s.removeAllRanges(); s.addRange(r); toast('Texto selecionado: use Ctrl+C'); } };
};
function relatorio(v, dia) {
  const xs = CONTATOS.filter(x => x.vend === v && x.data === dia);
  let cart = 0, lead = 0;
  xs.filter(x => x.resultado === 'vendeu').forEach(x => { const c = BYID[x.cid]; if (c && (c.st === 'lead' || x.lead)) lead += +x.valor || 0; else cart += +x.valor || 0; });
  const opor = xs.filter(x => ['vendeu', 'orcamento', 'interessado'].includes(x.resultado)).length, orc = xs.filter(x => x.resultado === 'orcamento').length;
  const txt = `📋 RESUMO DO DIA - USE RAD\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n${dm(dia)}/${dia.slice(0, 4)}\n\n💰 VENDAS\n├ Carteira: ${brl2(cart)}\n├ Leads Novos: ${brl2(lead)}\n💵 FATURAMENTO TOTAL: ${brl2(cart + lead)}\n\n💰 RELATÓRIO DO FUNIL\n├ OPORTUNIDADES REAL: ${opor}\n├ ORÇAMENTOS ENVIADOS: ${orc}`;
  return {cart, lead, opor, orc, txt};
}

/* ═══════════ CLIENTES ═══════════ */
const KS = {q:'', st:'', vend:'', page:0};
V.clientes = () => {
  const base = isAdmin() ? CL : CL.filter(c => c.dono === myV());
  const cnt = st => base.filter(c => st === 'fria' ? c.fria : c.st === st && !c.fria).length;
  const canLead = isAdmin() || myV() === 'Jessica';
  return head(isAdmin() ? 'Clientes' : 'Meus clientes', (isAdmin() ? `${CL.length} clientes · dono definido pela regra da carteira ou por transferência` : `${base.length} clientes na sua carteira`) + (DATAM ? ` · situação com vendas até ${mLab(DATAM)}` : ''), canLead ? `<button class="btn red" type="button" id="new-lead" ${CANW && DB ? '' : 'disabled'}>${ic('user')}Novo lead</button>` : '')
  + `<div class="stf" id="stf">${[['', 'Todos', base.length], ['ativo', 'Ativos', cnt('ativo')], ['atencao', 'Atenção', cnt('atencao')], ['inativo', 'Inativos', cnt('inativo')], ['fria', 'Base fria', cnt('fria')], ['lead', 'Leads', cnt('lead')]].filter(x => x[0] === '' || x[2]).map(([v, l, n]) => `<button type="button" data-v="${v}" class="${KS.st === v ? 'on' : ''}"><span class="dot d-${v === 'fria' ? 'inativo' : v === 'lead' ? 'all' : v || 'all'}"></span>${l} <b>${n}</b></button>`).join('')}</div>
  <div class="bar">${isAdmin() ? vendSel('c-v', KS.vend, true) : ''}<div class="search">${ic('search')}<input class="fld" id="c-q" type="search" placeholder="Buscar cliente" value="${esc(KS.q)}"></div><span class="sp"></span><span class="count" id="c-cnt"></span></div><div id="c-tab"></div>`;
};
B.clientes = () => {
  $('#stf').onclick = e => { const b = e.target.closest('button'); if (!b) return; KS.st = b.dataset.v; KS.page = 0; render(); };
  bindSeg('c-v', v => { KS.vend = v; KS.page = 0; render(); });
  const q = $('#c-q'); q.oninput = () => { KS.q = q.value; KS.page = 0; drawCli(); };
  const nl = $('#new-lead'); if (nl) nl.onclick = openLead;
  drawCli();
};
function drawCli() {
  const q = norm(KS.q);
  let it = (isAdmin() ? CL : CL.filter(c => c.dono === myV())).filter(c => (!KS.vend || c.dono === KS.vend) && (!KS.st || (KS.st === 'fria' ? c.fria : c.st === KS.st && !c.fria)) && (!q || norm(c.n).includes(q)));
  it.sort((a, b) => (a.st === 'lead') - (b.st === 'lead') || b.r - a.r);
  const PS = 30, pages = Math.max(1, Math.ceil(it.length / PS)); KS.page = Math.min(KS.page, pages - 1);
  const lc = lastContact();
  $('#c-cnt').innerHTML = `<b>${it.length}</b> clientes · ${brlK(sum(it, c => c.r))}`;
  $('#c-tab').innerHTML = it.length ? `<div class="tw"><div class="tscroll"><table><thead><tr><th>Cliente</th><th>Status</th><th class="hide-s">Ciclo</th><th class="r">Histórico</th><th class="r hide-s">Ticket</th><th class="r hide-s">Última compra</th><th class="hide-s">Último contato</th>${isAdmin() ? '<th>Dono</th>' : ''}</tr></thead>
    <tbody>${it.slice(KS.page * PS, KS.page * PS + PS).map(c => `<tr class="click" data-open="${c.id}"><td><span class="cname">${esc(c.n)}</span></td><td>${stTag(c)}</td><td class="m hide-s">${c.st === 'lead' ? esc(c.canal || '') : FREQL[c.f] || ''}</td><td class="r">${c.st === 'lead' ? '—' : brl(c.r)}</td><td class="r hide-s">${c.st === 'lead' ? '—' : brl(c.tk)}</td><td class="r m hide-s">${c.last != null ? mLab(c.last) : '—'}</td><td class="m hide-s">${lc[c.id] ? dm(lc[c.id]) : '—'}</td>${isAdmin() ? `<td>${vTag(c.dono)}</td>` : ''}</tr>`).join('')}</tbody></table></div>
    <div class="pag"><span>${KS.page * PS + 1} a ${Math.min(KS.page * PS + PS, it.length)} de ${it.length}</span><div><button class="btn sm" type="button" data-pg="-1" ${KS.page ? '' : 'disabled'}>Anterior</button><button class="btn sm" type="button" data-pg="1" ${KS.page < pages - 1 ? '' : 'disabled'}>Próxima</button></div></div></div>` : '<div class="empty">Nenhum cliente com esses filtros.</div>';
  $$('[data-pg]').forEach(b => b.onclick = () => { KS.page += +b.dataset.pg; drawCli(); });
}


/* ═══════════ CALENDÁRIO DO MÊS ═══════════ */
const CAL = {mes:'', v:'Yuri', dia:''};
const mesLab = m => { const [y, mm] = m.split('-').map(Number); return MESES[mm - 1][0].toUpperCase() + MESES[mm - 1].slice(1) + ' de ' + y; };
const mesAdd = (m, k) => { const [y, mm] = m.split('-').map(Number), d = new Date(y, mm - 1 + k, 1); return isoD(d).slice(0, 7); };
const dmIn = s => { const out = []; String(s || '').split(/[\s,;]+/).forEach(x => { const m = x.match(/^(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?$/); if (!m) return; const y = m[3] ? (m[3].length === 2 ? 2000 + +m[3] : +m[3]) : +CAL.gmes.slice(0, 4); out.push(`${y}-${String(m[2]).padStart(2, '0')}-${String(m[1]).padStart(2, '0')}`); }); return out; };
function diaInfo(v, d) {
  const ts = TAREFAS.filter(t => t.vend === v && t.data === d), hoje = TODAY();
  const ab = ts.filter(t => t.status === 'aberta'), ft = ts.filter(t => t.status !== 'aberta');
  return {ts, ab, ft, lig:CONTATOS.filter(x => x.vend === v && x.data === d).length, late:d < hoje ? ab.length : 0};
}
V.calendario = () => {
  const hoje = TODAY(); if (!CAL.mes) CAL.mes = hoje.slice(0, 7); if (!CAL.dia) CAL.dia = hoje;
  const v = isAdmin() ? CAL.v : myV(), mes = CAL.mes, [y, mm] = mes.split('-').map(Number);
  const doMes = TAREFAS.filter(t => t.vend === v && t.data.startsWith(mes));
  const atras = TAREFAS.filter(t => t.vend === v && t.status === 'aberta' && t.data < hoje);
  const feitas = doMes.filter(t => t.status !== 'aberta').length, abertasF = doMes.filter(t => t.status === 'aberta' && t.data >= hoje).length;
  const ligM = CONTATOS.filter(x => x.vend === v && x.data.startsWith(mes)).length;
  const pl = CFG['plano_' + mes];
  /* grade: semanas de segunda a domingo */
  const first = new Date(y, mm - 1, 1), off = (first.getDay() + 6) % 7, nd = new Date(y, mm, 0).getDate();
  let cells = '';
  for (let i = 0; i < off; i++) cells += '<div class="cd out"></div>';
  for (let k = 1; k <= nd; k++) {
    const d = `${mes}-${String(k).padStart(2, '0')}`, dow = new Date(y, mm - 1, k).getDay(), x = diaInfo(v, d);
    const fol = (pl?.folgas?.[v] || []).includes(d), off2 = dow === 0 || Carteira.feriado(d) || fol;
    cells += `<button type="button" class="cd${off2 ? ' off' : ''}${d === hoje ? ' hj' : ''}${d === CAL.dia ? ' sel' : ''}" data-dia="${d}"><span class="cd-n">${k}</span>`
      + (x.ts.length ? `<span class="cd-t">${x.ts.length} lig.</span>` : off2 ? `<span class="cd-o">${dow === 0 ? '' : fol ? 'folga' : 'feriado'}</span>` : '')
      + (x.ft.length ? `<span class="cd-s ok">${x.ft.length} feitas</span>` : '')
      + (x.late ? `<span class="cd-s bad">${x.late} atrasadas</span>` : x.ab.length && d >= hoje ? `<span class="cd-s">${x.ab.length} a fazer</span>` : '')
      + `</button>`;
  }
  const sel = CAL.dia && CAL.dia.startsWith(mes) ? CAL.dia : '', xi = sel ? diaInfo(v, sel) : null;
  const dSel = sel ? parseD(sel) : null;
  const ger = isAdmin() ? (() => { const gm = CAL.gmes || (hoje.slice(8) >= '25' ? mesAdd(hoje.slice(0, 7), 1) : hoje.slice(0, 7)); CAL.gmes = gm; const gp = CFG['plano_' + gm];
    return `<details class="card gen" ${gp ? '' : 'open'}><summary><b>Gerar calendário</b><span>${gp ? `${mesLab(gm)} gerado em ${dm(isoD(new Date(gp.gerado)))} · ${VENDS.map(w => `${VNOME[w]} ${gp.resumo?.[w]?.planejadas ?? 0}`).join(' · ')}` : 'distribui as ligações da carteira nos dias do mês'}</span></summary>
      <div class="gen-g"><div><label class="fl" for="g-mes">Mês</label><select class="fld w100" id="g-mes">${[0, 1, 2].map(k => mesAdd(hoje.slice(0, 7), k)).map(m => `<option value="${m}" ${m === gm ? 'selected' : ''}>${mesLab(m)}</option>`).join('')}</select></div>
      <div><label class="fl" for="g-pd">Ligações por dia</label><input class="fld w100" id="g-pd" type="number" min="1" max="40" value="${gp?.porDia || META_DIA}"></div></div>
      <div class="fl" style="margin-top:12px">Folgas de cada vendedor (dias do mês, ex.: 09/12, 24/12)</div>
      <div class="gen-g3">${VENDS.map(w => `<div><label class="fl" for="g-f-${w}" style="font-weight:500;color:var(--mut)">${esc(VNOME[w])}</label><input class="fld w100" id="g-f-${w}" placeholder="nenhuma" value="${esc((gp?.folgas?.[w] || []).map(dm).join(', '))}"></div>`).join('')}</div>
      <p class="gen-p">Trabalho de segunda a sábado, sem domingos e feriados nacionais. Entram no mês os clientes que estão no tempo de recontato: lead toda semana, passou do ciclo a cada 15 dias, ativo no ritmo do ciclo de compra, inativo todo mês e base fria a cada 2 meses. Prioridades primeiro, espalhadas pelos dias. Gerar de novo refaz só os dias de hoje em diante; ligações feitas e retornos marcados ficam.</p>
      <div class="err" id="g-err"></div><button class="btn pri" type="button" id="g-ok" ${CANW && DB && BASE.length ? '' : 'disabled'}>${gp ? 'Gerar de novo' : 'Gerar calendário'}</button></details>`; })() : '';
  return head('Calendário do mês', isAdmin() ? 'Ligações que cada vendedor tem que fazer em cada dia' : 'Suas ligações do mês · registre cada uma; o que passar do dia fica atrasado', isAdmin() ? '' : `<span class="pill" style="background:${VCOR[v]}">${esc(VNOME[v])}</span>`)
    + ger
    + `<div class="bar">${isAdmin() ? vendSel('cal-v', v) : ''}<span class="sp"></span><div class="mnav"><button class="btn sm" type="button" data-mes="-1" aria-label="Mês anterior">‹</button><b>${mesLab(mes)}</b><button class="btn sm" type="button" data-mes="1" aria-label="Próximo mês">›</button></div></div>`
    + `<div class="kpis" style="margin-bottom:18px">${kpi('Ligações no calendário', doMes.length, pl ? `plano de ${VNOME[v]} para ${mesLab(mes).toLowerCase()}` : 'calendário deste mês ainda não gerado', VCOR[v], 'cal')}${kpi('Feitas', feitas, `${ligM} ligações registradas no mês`, '#1a7f4e', 'check')}${kpi('Atrasadas', atras.length, 'dias que passaram sem registrar', '#c4312b', 'alert')}${kpi('A fazer', abertasF, 'de hoje até o fim do mês', '#2f5bd3', 'phone')}</div>`
    + `<div class="cal"><div class="cw">Seg</div><div class="cw">Ter</div><div class="cw">Qua</div><div class="cw">Qui</div><div class="cw">Sex</div><div class="cw">Sáb</div><div class="cw">Dom</div>${cells}</div>`
    + (xi ? `<div class="grp" id="cal-dia">${DOW[dSel.getDay()][0].toUpperCase() + DOW[dSel.getDay()].slice(1)}, ${dm(sel)} <span class="tag">${xi.ts.length} no calendário</span>${xi.late ? `<span class="tag inativo">${xi.late} atrasadas</span>` : ''}</div>`
      + (xi.ab.length ? `<div class="tlist">${xi.ab.sort((a, b) => (a.prio || 9) - (b.prio || 9)).map(tarefaHTML).join('')}</div>` : '')
      + (xi.ft.length ? `<div class="grp" style="margin-top:14px">Feitas <span class="tag ativo">${xi.ft.length}</span></div><div class="feed">${xi.ft.map(t => { const x = CONTATOS.find(k => k.id === t.contato); return x ? contatoHTML(x) : `<div class="item g done"><div class="it-n" data-open="${esc(t.cid)}">${esc(BYID[t.cid]?.n || t.n)}</div></div>`; }).join('')}</div>` : '')
      + (!xi.ts.length ? '<div class="empty">Nenhuma ligação no calendário neste dia.</div>' : '') : '');
};
B.calendario = () => {
  bindSeg('cal-v', w => { CAL.v = w; render(); });
  $$('[data-mes]').forEach(b => b.onclick = () => { CAL.mes = mesAdd(CAL.mes, +b.dataset.mes); CAL.dia = CAL.mes === TODAY().slice(0, 7) ? TODAY() : CAL.mes + '-01'; render(); });
  $$('[data-dia]').forEach(b => b.onclick = () => { CAL.dia = b.dataset.dia; rerender(); const el = $('#cal-dia'); if (el) el.scrollIntoView({behavior:'smooth', block:'start'}); });
  const gm = $('#g-mes'); if (gm) gm.onchange = () => { CAL.gmes = gm.value; render(); };
  const ok = $('#g-ok'); if (ok) ok.onclick = async () => {
    const mes = $('#g-mes').value, porDia = +$('#g-pd').value || META_DIA, folgas = {};
    VENDS.forEach(w => folgas[w] = dmIn($('#g-f-' + w).value).filter(d => d.startsWith(mes)));
    ok.disabled = true; ok.textContent = 'Gerando…'; $('#g-err').textContent = '';
    try { const r = await API('/api/plano', {method:'POST', body:JSON.stringify({mes, porDia, folgas})}); CAL.mes = mes; CAL.dia = mes === TODAY().slice(0, 7) ? TODAY() : mes + '-01'; toast(`Calendário de ${mesLab(mes).toLowerCase()} gerado: ` + VENDS.map(w => `${VNOME[w]} ${r.resumo[w].planejadas}`).join(', ')); }
    catch (e) { $('#g-err').textContent = cap(e.message || 'Não foi possível gerar.'); ok.disabled = false; ok.textContent = 'Gerar calendário'; }
  };
};

/* ═══════════ TAREFAS ═══════════ */
let TV = '';
V.tarefas = () => {
  const todos = isAdmin() || isLider(), hoje = TODAY(), all = TAREFAS.filter(t => t.status === 'aberta' && (todos ? (!TV || t.vend === TV) : t.vend === myV())).sort((a, b) => a.data.localeCompare(b.data));
  const late = all.filter(t => t.data < hoje), td = all.filter(t => t.data === hoje), nx = all.filter(t => t.data > hoje);
  const blk = (t, tag, xs, emp) => `<div class="grp">${t} <span class="tag ${tag}">${xs.length}</span></div>` + (xs.length ? `<div class="tlist">${xs.map(tarefaHTML).join('')}</div>` : `<div class="empty">${emp}</div>`);
  return head(isAdmin() ? 'Tarefas' : isLider() ? 'Tarefas do time' : 'Minhas tarefas', isLider() ? 'Você vê as tarefas de todos os vendedores; registra e remarca só as suas' : 'Ligações agendadas a partir dos feedbacks') + (todos ? `<div class="bar">${vendSel('t-v', TV, true)}</div>` : '')
    + blk('Atrasadas', 'inativo', late, 'Nenhuma tarefa atrasada.') + blk('Hoje', 'atencao', td, 'Nada agendado para hoje.') + blk('Próximas', '', nx, 'Nenhuma tarefa futura.');
};
B.tarefas = () => bindSeg('t-v', v => { TV = v; render(); });

/* ═══════════ HISTÓRICO ═══════════ */
const HS = {v:'', r:'', lim:40};
V.historico = () => {
  const xs = CONTATOS.filter(x => (isAdmin() ? (!HS.v || x.vend === HS.v) : x.vend === myV()) && (!HS.r || x.resultado === HS.r)).sort((a, b) => b.ts - a.ts);
  return head(isAdmin() ? 'Ligações registradas' : 'Minhas ligações', `${xs.length} ligações com feedback`)
    + `<div class="bar">${isAdmin() ? vendSel('hs-v', HS.v, true) : ''}<select class="fld" id="hs-r"><option value="">Todos os resultados</option>${Object.entries(RES).map(([k, r]) => `<option value="${k}" ${HS.r === k ? 'selected' : ''}>${r.l}</option>`).join('')}</select></div>`
    + (xs.length ? `<div class="feed">${xs.slice(0, HS.lim).map(x => contatoHTML(x)).join('')}</div>${xs.length > HS.lim ? '<button class="more" type="button" id="hs-more" style="width:100%;margin-top:10px">Mostrar mais</button>' : ''}` : '<div class="empty">Nenhuma ligação registrada ainda.</div>');
};
B.historico = () => { bindSeg('hs-v', v => { HS.v = v; HS.lim = 40; render(); }); $('#hs-r').onchange = e => { HS.r = e.target.value; HS.lim = 40; render(); }; const m = $('#hs-more'); if (m) m.onclick = () => { HS.lim += 40; rerender(); }; };

/* ═══════════ PAINEL (ADMIN) ═══════════ */
V.painel = () => {
  const hoje = TODAY(), cm = CURM(), mesIni = isoD(new Date(Math.floor(cm / 12), cm % 12, 1));
  const vm = vendasMes(cm), metas = METAS[mLab(cm)] || {};
  const cMes = CONTATOS.filter(x => x.data >= mesIni), cHoje = CONTATOS.filter(x => x.data === hoje);
  const late = TAREFAS.filter(t => t.status === 'aberta' && t.data < hoje);
  const temImp = UPLOADS.some(u => u.mi === cm);
  const card = v => {
    const cs = CL.filter(c => c.dono === v), m = metas[v] || {}, ven = vm[v], reg = sum(cMes.filter(x => x.vend === v && x.resultado === 'vendeu'), x => +x.valor);
    const base = temImp ? ven : reg, mmax = Math.max(m.des || 0, m.est || 0, m.min || 0, base) || 1;
    const rs = {}; cMes.filter(x => x.vend === v).forEach(x => rs[x.resultado] = (rs[x.resultado] || 0) + 1);
    return `<div class="vcard" style="--vc:${VCOR[v]}"><h3><span class="dot" style="background:${VCOR[v]}"></span>${esc(VNOME[v])}</h3>
      <div class="mini"><div><small>Hoje</small><b>${cHoje.filter(x => x.vend === v).length}</b></div><div><small>No mês</small><b>${cMes.filter(x => x.vend === v).length}</b></div><div><small>Atrasadas</small><b style="color:${late.filter(t => t.vend === v).length ? 'var(--bad)' : 'inherit'}">${late.filter(t => t.vend === v).length}</b></div></div>
      <div class="row"><span>${temImp ? 'Vendido no mês (relatórios)' : 'Vendas informadas nas ligações'}</span><b>${brl(base)}</b></div>
      ${m.min ? `<div class="prog"><i style="width:${Math.min(100, base / mmax * 100)}%"></i>${['min', 'est', 'des'].filter(k => m[k]).map(k => `<s style="left:${m[k] / mmax * 100}%" title="${k}"></s>`).join('')}</div><div class="kpi-s" style="margin:0 0 6px">Metas: ${brlK(m.min)} · ${m.est ? brlK(m.est) : '—'} · ${m.des ? brlK(m.des) : '—'}</div>` : '<div class="kpi-s" style="margin:4px 0 6px">Meta do mês não definida</div>'}
      ${temImp ? `<div class="row"><span>Informado nas ligações</span><b>${brl(reg)}</b></div>` : ''}
      <div class="row"><span>Carteira</span><b>${cs.length} clientes</b></div>
      <div class="row"><span>Ativos · atenção · inativos</span><b>${cs.filter(c => c.st === 'ativo').length} · ${cs.filter(c => c.st === 'atencao').length} · ${cs.filter(c => c.st === 'inativo').length}</b></div>
      <div class="tags" style="margin-top:10px">${Object.entries(rs).map(([k, n]) => `<span class="res ${k}">${RES[k]?.l || k}: ${n}</span>`).join('') || '<span class="tag mut">Sem ligações no mês</span>'}</div></div>`;
  };
  return head('Painel da equipe', `${MESES[cm % 12][0].toUpperCase() + MESES[cm % 12].slice(1)} de ${Math.floor(cm / 12)} · atualiza sozinho a cada ligação registrada`)
    + `<div class="kpis">${kpi('Ligações hoje', cHoje.length, `meta do time: ${META_DIA * 3}`, '#1a7f4e', 'phone')}${kpi('Ligações no mês', cMes.length, `${cMes.filter(x => x.resultado === 'vendeu').length} vendas · ${cMes.filter(x => x.resultado === 'orcamento').length} orçamentos`, '#2f5bd3', 'repeat')}${kpi('Vendido no mês', brl(temImp ? sum(VENDS, v => vm[v]) : sum(cMes.filter(x => x.resultado === 'vendeu'), x => +x.valor)), temImp ? 'pelos relatórios importados' : 'informado nas ligações; importe o relatório para o valor oficial', '#161616', 'money')}${kpi('Tarefas atrasadas', late.length, 'ligações agendadas que passaram da data', '#c4312b', 'alert')}</div>`
    + sec('Vendedores') + `<div class="vcol">${VENDS.map(card).join('')}</div>`
    + sec('Últimas ligações', 'com o feedback de cada uma') + (CONTATOS.length ? `<div class="feed">${CONTATOS.slice().sort((a, b) => b.ts - a.ts).slice(0, 15).map(x => contatoHTML(x)).join('')}</div>` : '<div class="empty">Ainda não há ligações registradas. Elas aparecem aqui assim que os vendedores começarem a usar a agenda.</div>');
};

/*__DASH__*/

/* ═══════════ IMPORTAR (ADMIN) ═══════════ */
let IMP = null;
V.importar = () => {
  const cm = CURM(), opts = [cm - 2, cm - 1, cm, cm + 1].filter(m => m > mIdx(REF));
  const ups = UPLOADS.slice().sort((a, b) => b.mi - a.mi || b.ts - a.ts);
  return head('Importar vendas', 'Relatório de vendas do Olist (.xls). O sistema atualiza status, carteira de cada vendedor e metas sozinho.')
    + `<div class="card"><div class="kv"><label for="imp-m">Mês das vendas</label><select class="fld" id="imp-m">${opts.map(m => `<option value="${m}" ${m === cm ? 'selected' : ''}>${mLab(m)}</option>`).join('')}</select></div>
      <div class="upl"><b>Escolha um ou mais relatórios</b><div class="kpi-s">Mesmo formato dos relatórios de outubro: cliente na primeira coluna e itens com valor abaixo</div><input type="file" id="imp-f" accept=".xls,.xlsx,.csv" multiple ${CANW && DB ? '' : 'disabled'}></div>
      <div id="imp-prev" style="margin-top:14px"></div></div>`
    + sec('Base de clientes', BASE.length ? `${BASE.length} clientes · vendas até ${REF}` : 'ainda não carregada')
    + `<div class="card"><div class="kpi-s" style="margin:0 0 10px">${BASE.length ? 'Substituir a base apaga a base atual e carrega a nova. Ligações, tarefas e observações continuam.' : 'Envie o arquivo clientes.json com a carteira histórica. É feito uma vez.'}</div><input type="file" id="base-f" accept=".json"><div id="base-msg" class="kpi-s" style="margin-top:8px"></div></div>`
    + sec('Relatórios importados', `${ups.length} arquivos`)
    + (ups.length ? `<div class="tw"><div class="tscroll"><table><thead><tr><th>Mês</th><th>Arquivo</th><th class="r">Clientes</th><th class="r">Total</th><th class="hide-s">Importado em</th><th></th></tr></thead><tbody>${ups.map(u => `<tr><td><strong>${mLab(u.mi)}</strong></td><td>${esc(u.arquivo)}</td><td class="r">${(u.linhas || []).length}</td><td class="r">${brl(u.total)}</td><td class="m hide-s">${new Date(u.ts).toLocaleDateString('pt-BR')}</td><td class="r"><button class="btn sm" type="button" data-delup="${u.id}" ${CANW && DB ? '' : 'disabled'}>Remover</button></td></tr>`).join('')}</tbody></table></div></div>` : '<div class="empty">Nenhum relatório importado ainda. As vendas até Out/26 já estão na base.</div>');
};
B.importar = () => {
  $('#imp-f').onchange = async e => {
    const files = [...e.target.files]; if (!files.length) return;
    $('#imp-prev').innerHTML = '<div class="banner info">Lendo os arquivos…</div>';
    try {
      await loadXLSX();
      const mi = +$('#imp-m').value, res = [];
      for (const f of files) res.push(await parseOlist(f, mi));
      IMP = res; drawImpPrev();
    } catch (err) { $('#imp-prev').innerHTML = `<div class="banner warn">Não consegui ler o arquivo: ${esc(err.message || err)}</div>`; }
  };
  $('#base-f').onchange = async e => {
    const f = e.target.files[0]; if (!f) return; const msg = $('#base-msg');
    try { const d = JSON.parse(await f.text()); if (!Array.isArray(d.clientes) || !d.ref) throw new Error('arquivo não é a base de clientes'); msg.textContent = 'Enviando ' + d.clientes.length + ' clientes…'; const r = await API('/api/base', {method:'POST', body:JSON.stringify(d)}); toast(r.total + ' clientes carregados'); }
    catch (err) { msg.textContent = 'Não foi possível carregar: ' + (err.message || err); }
  };
  $$('[data-delup]').forEach(b => b.onclick = async () => { if (!confirmBtn(b, 'Confirmar remoção')) return; try { await DB.collection('uploads').doc(b.dataset.delup).delete(); toast('Relatório removido'); } catch (e) { dbErr(e); } });
};
function confirmBtn(b, txt) { if (b.dataset.ok) return true; b.dataset.ok = 1; b.textContent = txt; b.classList.add('red'); setTimeout(() => { if (b.isConnected) { delete b.dataset.ok; b.textContent = 'Remover'; b.classList.remove('red'); } }, 4000); return false; }
function loadXLSX() {
  if (window.XLSX) return Promise.resolve();
  return new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js'; s.onload = ok; s.onerror = () => no(new Error('biblioteca de planilha não carregou')); document.head.appendChild(s); });
}
async function parseOlist(file, mi) {
  const wb = XLSX.read(await file.arrayBuffer(), {type:'array'});
  const rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], {header:1, raw:true, defval:''});
  const map = new Map(); let cur = null;
  for (let i = 1; i < rows.length; i++) {
    const r = rows[i]; const a = String(r[0] ?? '').trim();
    if (a) { const aa = a.replace(/\u00a0/g, ' '), k = aa.lastIndexOf(' - '); cur = (k > 0 ? aa.slice(0, k) : aa).trim(); if (!map.has(cur)) map.set(cur, {n:cur, valor:0, pecas:0, prod:{}}); continue; }
    if (!cur) continue;
    const v = typeof r[4] === 'number' ? r[4] : parseBRL(r[4]), q = typeof r[3] === 'number' ? r[3] : parseFloat(r[3]) || 0;
    const x = map.get(cur); x.valor += v || 0; x.pecas += q;
    const p = String(r[1] ?? '').replace(/ /g, ' ').trim(); if (p) x.prod[p] = (x.prod[p] || 0) + (v || 0);
  }
  const linhas = [...map.values()].filter(x => x.valor > 0).map(x => ({n:x.n, valor:Math.round(x.valor * 100) / 100, pecas:x.pecas, produtos:Object.entries(x.prod).sort((a, b) => b[1] - a[1]).slice(0, 3).map(p => p[0])}));
  if (!linhas.length) throw new Error(`${file.name} não tem vendas no formato esperado`);
  return {arquivo:file.name, mi, linhas, total:Math.round(sum(linhas, l => l.valor) * 100) / 100};
}
function drawImpPrev() {
  const known = new Set(CL.map(c => norm(c.n)));
  const dup = IMP.filter(u => UPLOADS.some(x => x.arquivo === u.arquivo && x.mi === u.mi));
  $('#imp-prev').innerHTML = IMP.map(u => { const novos = u.linhas.filter(l => !known.has(norm(l.n)));
      return `<div class="row"><span><b style="color:var(--ink)">${esc(u.arquivo)}</b> · ${mLab(u.mi)} · ${u.linhas.length} clientes${novos.length ? ` · ${novos.length} novos (${esc(novos.slice(0, 3).map(l => l.n).join(', '))}${novos.length > 3 ? '…' : ''})` : ''}</span><b>${brl(u.total)}</b></div>`; }).join('')
    + (dup.length ? `<div class="banner warn" style="margin-top:10px">${dup.map(u => esc(u.arquivo)).join(', ')} já foi importado para ${mLab(dup[0].mi)}. Importar de novo soma as vendas em dobro.</div>` : '')
    + `<div style="display:flex;gap:8px;justify-content:flex-end;margin-top:12px"><button class="btn" type="button" id="imp-no">Cancelar</button><button class="btn pri" type="button" id="imp-ok">Importar ${brl(sum(IMP, u => u.total))}</button></div>`;
  $('#imp-no').onclick = () => { IMP = null; $('#imp-prev').innerHTML = ''; $('#imp-f').value = ''; };
  $('#imp-ok').onclick = async () => {
    const b = $('#imp-ok'); b.disabled = true;
    try { for (const u of IMP) await DB.collection('uploads').add({...u, ts:Date.now(), por:'Jonas'}); toast(`${IMP.length} relatório(s) importado(s)`); IMP = null; }
    catch (e) { dbErr(e); b.disabled = false; }
  };
}

/* ═══════════ METAS (ADMIN) ═══════════ */
V.metas = () => {
  const cm = CURM(), ms = [cm, cm + 1];
  return head('Metas', 'Metas mensais por vendedor: mínima, estrela e desafio')
    + ms.map(m => { const mt = METAS[mLab(m)] || {}; return `<div class="card" style="margin-bottom:14px"><div class="card-h"><div><div class="card-t">${MESES[m % 12][0].toUpperCase() + MESES[m % 12].slice(1)} de ${Math.floor(m / 12)}</div><div class="card-s">Total do time: ${brl(sum(VENDS, v => (mt[v] || {}).min))} · ${brl(sum(VENDS, v => (mt[v] || {}).est))} · ${brl(sum(VENDS, v => (mt[v] || {}).des))}</div></div></div>
      <div class="tw" style="box-shadow:none;border:1px solid var(--line)"><div class="tscroll"><table><thead><tr><th>Vendedor</th><th>Mínima</th><th>Estrela</th><th>Desafio</th></tr></thead><tbody>
      ${VENDS.map(v => `<tr><td><strong>${esc(VNOME[v])}</strong></td>${['min', 'est', 'des'].map(k => `<td><input class="fld" style="width:120px" inputmode="decimal" data-meta="${mLab(m)}|${v}|${k}" value="${(mt[v] || {})[k] ? Math.round(mt[v][k]).toLocaleString('pt-BR') : ''}" placeholder="R$ 0"></td>`).join('')}</tr>`).join('')}</tbody></table></div></div>
      <div style="display:flex;justify-content:flex-end;margin-top:10px"><button class="btn pri" type="button" data-savemeta="${mLab(m)}" ${CANW && DB ? '' : 'disabled'}>Salvar metas</button></div></div>`; }).join('')
    + '<p class="kpi-s">Sugestão da simulação, com metas de R$ 90, 100 e 120 mil: Yuri 59%, Alan Braga 26%, Jessica 15%.</p>';
};
B.metas = () => $$('[data-savemeta]').forEach(b => b.onclick = async () => {
  const mes = b.dataset.savemeta, o = {...METAS}; o[mes] = {};
  $$(`[data-meta^="${mes}|"]`).forEach(i => { const [, v, k] = i.dataset.meta.split('|'); o[mes][v] = o[mes][v] || {}; o[mes][v][k] = parseBRL(i.value); });
  b.disabled = true; try { await DB.doc('config/metas').set(o); toast('Metas salvas'); } catch (e) { dbErr(e); } b.disabled = false;
});

/* ═══════════ POLÍTICA ═══════════ */
V.politica = () => head('Política comercial', 'Ciclo de vendas, prioridades, reunião, qualificação, perfis e relatório diário') + $('#tpl-politica').innerHTML;

/* ═══════════ FICHA (DRAWER) ═══════════ */
let DW = null;
function openDrawer(id, keep) {
  const c = BYID[id]; if (!c) return; DW = id;
  const xs = CONTATOS.filter(x => x.cid === id).sort((a, b) => b.ts - a.ts), ts = TAREFAS.filter(t => t.cid === id && t.status === 'aberta').sort((a, b) => a.data.localeCompare(b.data));
  const can = CANW && !!DB;
  $('#dw-name').textContent = c.n;
  $('#dw-tags').innerHTML = `${vTag(c.dono)}${stTag(c)}${c.st !== 'lead' ? `<span class="tag">${FREQL[c.f] || ''}</span>` : ''}${c.ant ? `<span class="tag mut">carteira antiga: ${esc(c.ant)}</span>` : ''}${c.canal ? `<span class="tag mut">${esc(c.canal)}</span>` : ''}`;
  const hv = c.hist.slice(-12), mx = Math.max(1, ...hv.map(h => h.v));
  $('#dw-body').innerHTML = `
    <div class="dw-acts"><button class="btn pri" type="button" data-call="${c.id}" ${can ? '' : 'disabled'}>${ic('phone')}Registrar ligação</button><button class="btn" type="button" data-sched="${c.id}" ${can ? '' : 'disabled'}>${ic('cal')}Agendar ligação</button></div>
    ${c.st !== 'lead' ? `<div class="dkp"><div><small>Histórico</small><b>${brl(c.r)}</b></div><div><small>Ticket médio</small><b>${brl(c.tk)}</b></div><div><small>Última compra</small><b>${c.last != null ? mLab(c.last) : '—'}</b></div></div>` : ''}
    <div class="dsec"><h4>Contato e observações</h4>
      <div class="kv"><label for="dw-tel">Telefone</label><input class="fld" id="dw-tel" value="${esc(c.tel)}" placeholder="(85) 9 0000-0000" ${can ? '' : 'disabled'}></div>
      <textarea class="fld w100" id="dw-obs" placeholder="Observações sobre o cliente: perfil, preferências, combinados" ${can ? '' : 'disabled'}>${esc(c.obs)}</textarea>
      ${isAdmin() ? `<div class="kv" style="margin-top:10px"><label for="dw-dono">Dono</label><select class="fld" id="dw-dono" ${can ? '' : 'disabled'}><option value="">Automático (${esc(VNOME[c.donoAuto])})</option>${VENDS.map(v => `<option value="${v}" ${(EXTRA[c.id] || {}).dono === v ? 'selected' : ''}>${esc(VNOME[v])} (fixo)</option>`).join('')}</select></div>` : ''}
      <div style="display:flex;justify-content:flex-end;margin-top:8px"><button class="btn sm pri" type="button" id="dw-save" ${can ? '' : 'disabled'}>Salvar</button></div></div>
    <div class="dsec"><h4>Tarefas abertas</h4>${ts.length ? `<div class="tlist">${ts.map(t => `<div class="it-why" style="margin:0"><b>${dm(t.data)}</b> · ${esc(VNOME[t.vend])} · ${esc(t.nota || 'Ligar')}</div>`).join('')}</div>` : '<div class="kpi-s">Nenhuma tarefa agendada.</div>'}</div>
    <div class="dsec"><h4>Ligações (${xs.length})</h4>${xs.length ? `<div class="feed">${xs.map(x => contatoHTML(x, false)).join('')}</div>` : '<div class="kpi-s">Nenhuma ligação registrada.</div>'}</div>
    ${hv.length ? `<div class="dsec"><h4>Compras por mês</h4>${hv.slice().reverse().map(h => `<div class="row"><span>${mLab(h.mi)}</span><b>${brl(h.v)}</b></div>`).join('')}</div>` : ''}
    ${c.p && c.p.length ? `<div class="dsec"><h4>Produtos mais comprados</h4><div class="plist">${c.p.map((p, k) => `<div><i>${k + 1}</i><span>${esc(p)}</span></div>`).join('')}</div></div>` : ''}`;
  $('#dw-save').onclick = saveExtra;
  if (!keep) { $('#drawer').classList.add('open'); $('#ov').classList.add('open'); }
}
function closeDrawer() { $('#drawer').classList.remove('open'); $('#ov').classList.remove('open'); DW = null; }
$('#ov').onclick = closeDrawer;
async function saveExtra() {
  const c = BYID[DW]; if (!c) return;
  const o = {...(EXTRA[c.id] || {}), telefone:$('#dw-tel').value.trim(), obs:$('#dw-obs').value.trim(), n:c.n, atualizado:Date.now(), por:myV()};
  if (isAdmin()) { const d = $('#dw-dono').value; if (d) o.dono = d; else delete o.dono; }
  const b = $('#dw-save'); b.disabled = true;
  try { await DB.collection('clientes_extra').doc(c.id).set(o); toast('Salvo'); } catch (e) { dbErr(e); }
  b.disabled = false;
}

/* ═══════════ MODAL: LIGAÇÃO / AGENDAR ═══════════ */
let MC = null;
function openCall(cid, taskId, onlySched) {
  const c = BYID[cid]; if (!c) return; MC = {cid, taskId, onlySched};
  $('#mc-title').textContent = (onlySched ? 'Agendar ligação · ' : 'Registrar ligação · ') + c.n;
  $('#mc-sub').textContent = onlySched ? 'Cria uma tarefa na agenda do vendedor' : 'Como foi a ligação, o resultado e o próximo passo';
  $('#mc-body').innerHTML = (onlySched ? '' : `
    <div class="fl">Resultado</div><div class="rgrid">${Object.entries(RES).map(([k, r]) => `<label><input type="radio" name="mc-r" value="${k}">${r.l}</label>`).join('')}</div>
    <div class="fgrp" id="mc-vw" hidden><label class="fl" for="mc-v">Valor (R$)</label><input class="fld" id="mc-v" inputmode="decimal" placeholder="0,00" style="width:180px"></div>
    <div class="fgrp"><label class="fl" for="mc-fb">Feedback da ligação</label><textarea class="fld w100" id="mc-fb" placeholder="O que o cliente disse, objeções, produtos de interesse, combinados"></textarea></div>
    <label class="chk"><input type="checkbox" id="mc-nx">Agendar nova ligação</label>`)
    + `<div class="nx" id="mc-nxw" ${onlySched ? '' : 'hidden'}><div><label class="fl" for="mc-d">Data</label><input class="fld w100" type="date" id="mc-d" value="${addBiz(onlySched ? 1 : 3)}" min="${TODAY()}"></div><div><label class="fl" for="mc-n">O que fazer</label><input class="fld w100" id="mc-n" placeholder="Ex.: retornar com o orçamento, confirmar pedido"></div></div>
    ${isAdmin() ? `<div class="kv" style="margin-top:12px"><label for="mc-vend">Vendedor</label><select class="fld" id="mc-vend">${VENDS.map(v => `<option value="${v}" ${v === c.dono ? 'selected' : ''}>${esc(VNOME[v])}</option>`).join('')}</select></div>` : ''}
    <div class="err" id="mc-err"></div>`;
  $$('input[name=mc-r]').forEach(r => r.onchange = () => {
    const k = $('input[name=mc-r]:checked').value; $('#mc-err').textContent = ''; $('#mc-vw').hidden = !RES[k].valor;
    const nx = $('#mc-nx'); if (['interessado', 'orcamento', 'nao_atendeu'].includes(k) && !nx.dataset.touched) { nx.checked = true; $('#mc-nxw').hidden = false; if (!$('#mc-n').value) $('#mc-n').value = k === 'orcamento' ? 'Retornar sobre o orçamento enviado' : k === 'nao_atendeu' ? 'Tentar de novo' : 'Retornar conforme combinado'; }
  });
  const nx = $('#mc-nx'); if (nx) nx.onchange = () => { nx.dataset.touched = 1; $('#mc-nxw').hidden = !nx.checked; };
  $('#mc-ok').textContent = onlySched ? 'Agendar' : 'Salvar ligação';
  $('#m-call').classList.add('open');
}
$('#mc-ok').onclick = async () => {
  const c = BYID[MC.cid], err = $('#mc-err'); err.textContent = '';
  const vend = isAdmin() ? $('#mc-vend').value : myV(), hoje = TODAY();
  const sched = MC.onlySched || $('#mc-nx').checked;
  let contato = null;
  if (!MC.onlySched) {
    const r = $('input[name=mc-r]:checked'); if (!r) { err.textContent = 'Escolha o resultado da ligação.'; return; }
    const fb = $('#mc-fb').value.trim(); if (fb.length < 3) { err.textContent = 'Escreva o feedback da ligação.'; return; }
    const valor = RES[r.value].valor ? parseBRL($('#mc-v').value) : 0;
    if (r.value === 'vendeu' && !valor) { err.textContent = 'Informe o valor da venda.'; return; }
    const d = new Date();
    contato = {cid:c.id, n:c.n, vend, data:hoje, hora:String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'), ts:Date.now(), resultado:r.value, valor, feedback:fb, lead:c.st === 'lead', por:myV()};
  }
  let tarefa = null;
  if (sched) {
    const dt = $('#mc-d').value; if (!dt || dt < hoje) { err.textContent = 'Escolha uma data de hoje em diante para a próxima ligação.'; return; }
    tarefa = {cid:c.id, n:c.n, vend, data:dt, nota:$('#mc-n').value.trim(), status:'aberta', ts:Date.now(), por:myV()};
  }
  const b = $('#mc-ok'); b.disabled = true;
  try {
    let ref = null;
    if (contato) ref = await DB.collection('contatos').add(contato);
    /* ligação feita fora da tarefa: dá baixa na ligação do calendário desse cliente (atrasada ou de hoje) */
    let tid = MC.taskId;
    if (!tid && contato) { const t = TAREFAS.filter(x => x.cid === c.id && x.vend === vend && x.status === 'aberta' && x.data <= hoje).sort((a, b) => a.data.localeCompare(b.data))[0]; if (t) tid = t.id; }
    if (tid) await DB.collection('tarefas').doc(tid).update({status:'feita', feita_em:hoje, contato:ref ? ref.id : null});
    if (tarefa) { if (ref) tarefa.origem = ref.id; await DB.collection('tarefas').add(tarefa); }
    $('#m-call').classList.remove('open');
    toast(contato ? (tarefa ? `Ligação salva e retorno agendado para ${dm(tarefa.data)}` : 'Ligação salva') : `Ligação agendada para ${dm(tarefa.data)}`);
  } catch (e) { dbErr(e); }
  b.disabled = false;
};
let RS = null;
function openResched(id) { const t = TAREFAS.find(x => x.id === id); if (!t) return; RS = id; $('#rs-d').value = t.data < TODAY() ? addBiz(1) : t.data; $('#rs-d').min = TODAY(); $('#rs-n').value = t.nota || ''; $('#m-rs').classList.add('open'); }
$('#rs-ok').onclick = async () => { const d = $('#rs-d').value; if (!d) return; try { await DB.collection('tarefas').doc(RS).update({data:d, nota:$('#rs-n').value.trim()}); $('#m-rs').classList.remove('open'); toast('Tarefa remarcada para ' + dm(d)); } catch (e) { dbErr(e); } };

/* ═══════════ NOVO LEAD ═══════════ */
function openLead() { ['nl-n', 'nl-t', 'nl-o'].forEach(i => $('#' + i).value = ''); $('#nl-err').textContent = ''; $('#m-lead').classList.add('open'); setTimeout(() => $('#nl-n').focus(), 50); }
$('#nl-ok').onclick = async () => {
  const n = $('#nl-n').value.trim(); if (n.length < 3) { $('#nl-err').textContent = 'Informe o nome do lead.'; return; }
  if (CL.some(c => norm(c.n) === norm(n))) { $('#nl-err').textContent = 'Já existe um cliente com esse nome. Procure na lista de clientes.'; return; }
  try { await DB.collection('leads').add({n, telefone:$('#nl-t').value.trim(), canal:$('#nl-c').value, obs:$('#nl-o').value.trim(), ts:Date.now(), por:myV()}); $('#m-lead').classList.remove('open'); toast('Lead cadastrado na carteira da Jessica'); } catch (e) { dbErr(e); }
};
$('#nl-c').innerHTML = CANAIS.map(c => `<option>${c}</option>`).join('');

/* ═══════════ EVENTOS GLOBAIS ═══════════ */
document.addEventListener('click', e => {
  const t = e.target;
  const cl = t.closest('[data-close]'); if (cl) { const k = cl.dataset.close; if (k === 'drawer') closeDrawer(); else $('#' + k).classList.remove('open'); return; }
  if (t.classList.contains('modal')) { t.classList.remove('open'); return; }
  const call = t.closest('[data-call]'); if (call) { openCall(call.dataset.call, call.dataset.task || null, false); return; }
  const sc = t.closest('[data-sched]'); if (sc) { openCall(sc.dataset.sched, null, true); return; }
  const rs = t.closest('[data-resched]'); if (rs) { openResched(rs.dataset.resched); return; }
  const op = t.closest('[data-open]'); if (op) { openDrawer(op.dataset.open); return; }
});
document.addEventListener('keydown', e => { if (e.key === 'Escape') { const m = $$('.modal.open'); if (m.length) m.forEach(x => x.classList.remove('open')); else closeDrawer(); } });
$$('[data-close]').forEach(b => { if (!b.innerHTML.trim()) b.innerHTML = ic('x'); });
$('#burger').innerHTML = ic('menu');
$('#burger').onclick = () => document.body.classList.add('nav-open');
$('#scrim').onclick = () => document.body.classList.remove('nav-open');
function dbErr(e) {
  const c = e && e.code;
  if (c === 'invalid_argument') { toast('Sem permissão para salvar isso com o seu usuário.'); return; }
  toast(c === 'quota_exceeded' ? 'A base de dados está cheia. Avise o Jonas.' : c === 'unavailable' ? 'Base indisponível no momento. Tente de novo em instantes.' : 'Não foi possível salvar. Tente de novo.');
}

/* ═══════════ EQUIPE (ADMIN) ═══════════ */
let EQ = null, EQMSG = '';
V.equipe = () => {
  const lst = EQ || [];
  return head('Equipe e acessos', 'Quem entra no sistema, com qual carteira')
    + (EQMSG ? `<div class="banner ok" style="font-weight:500">${EQMSG}</div>` : '')
    + `<div class="card" style="margin-bottom:18px"><div class="card-t" style="margin-bottom:12px">Adicionar pessoa</div>
      <div class="rep-form" style="grid-template-columns:1.2fr 1.4fr 1fr auto;align-items:end">
        <label>Nome<input class="fld" id="eq-n" placeholder="Nome"></label>
        <label>E-mail<input class="fld" id="eq-e" type="email" placeholder="email@empresa.com"></label>
        <label>Acesso<select class="fld" id="eq-v">${VENDS.map(v => `<option value="${v}">Vendedor · carteira ${esc(VNOME[v])}</option>`).join('')}<option value="admin">Gestor (vê tudo)</option></select></label>
        <button class="btn pri" type="button" id="eq-add">Adicionar</button></div>
      <div class="err" id="eq-err"></div><div class="kpi-s">O sistema gera uma senha temporária. Passe para a pessoa; ela troca em "Senha", no menu.</div></div>`
    + (EQ ? `<div class="tw"><div class="tscroll"><table><thead><tr><th>Nome</th><th>E-mail</th><th>Acesso</th><th>Situação</th><th></th></tr></thead><tbody>
      ${lst.map(u => `<tr><td><strong>${esc(u.nome)}</strong></td><td>${esc(u.email)}</td><td>${u.papel === 'admin' ? '<span class="tag">Gestor</span>' : ''} ${u.vend ? vTag(u.vend) : ''}</td><td>${u.ativo ? '<span class="tag ativo">Ativo</span>' : '<span class="tag inativo">Desativado</span>'}</td>
        <td class="r" style="white-space:nowrap"><button class="btn sm" type="button" data-eqpw="${esc(u.email)}">Nova senha</button> ${u.email !== ME.email ? `<button class="btn sm" type="button" data-eqat="${esc(u.email)}" data-v="${u.ativo ? 0 : 1}">${u.ativo ? 'Desativar' : 'Reativar'}</button> ${u.vend ? `<button class="btn sm" type="button" data-eqpa="${esc(u.email)}" data-v="${u.papel === 'admin' ? 'vendedor' : 'admin'}">${u.papel === 'admin' ? 'Tirar acesso de gestor' : 'Dar acesso de gestor'}</button> ` : ''}<button class="btn sm" type="button" data-eqdel="${esc(u.email)}">Excluir</button>` : ''}</td></tr>`).join('')}</tbody></table></div></div>` : '<div class="empty">Carregando…</div>');
};
async function loadEq() { try { EQ = await API('/api/usuarios'); } catch (e) { EQ = []; } if (CUR === 'equipe') render(); }
B.equipe = () => {
  if (!EQ) loadEq();
  $('#eq-add').onclick = async () => {
    const v = $('#eq-v').value, body = {nome:$('#eq-n').value.trim(), email:$('#eq-e').value.trim(), papel:v === 'admin' ? 'admin' : 'vendedor', vend:v === 'admin' ? null : v};
    try { const r = await API('/api/usuarios', {method:'POST', body:JSON.stringify(body)}); EQMSG = `Acesso criado para <b>${esc(body.email)}</b>. Senha temporária: <b style="font-family:monospace;font-size:15px">${esc(r.senhaTemporaria)}</b> (mostrada só agora; anote e passe para a pessoa).`; EQ = null; loadEq(); render(); }
    catch (e) { $('#eq-err').textContent = cap(e.message); }
  };
  $$('[data-eqpw]').forEach(b => b.onclick = async () => { if (!b.dataset.ok) { b.dataset.ok = 1; b.textContent = 'Confirmar'; b.classList.add('red'); return; } try { const r = await API('/api/usuarios/' + encodeURIComponent(b.dataset.eqpw) + '/senha', {method:'POST'}); EQMSG = `Nova senha temporária de <b>${esc(b.dataset.eqpw)}</b>: <b style="font-family:monospace;font-size:15px">${esc(r.senhaTemporaria)}</b>. A senha antiga deixou de funcionar.`; render(); } catch (e) { toast(cap(e.message)); } });
  $$('[data-eqdel]').forEach(b => b.onclick = async () => { if (!b.dataset.ok) { b.dataset.ok = 1; b.textContent = 'Confirmar exclusão'; b.classList.add('red'); return; } try { await API('/api/usuarios/' + encodeURIComponent(b.dataset.eqdel), {method:'DELETE'}); EQ = null; EQMSG = `Acesso de <b>${esc(b.dataset.eqdel)}</b> excluído. As ligações registradas continuam no histórico.`; loadEq(); } catch (e) { toast(cap(e.message)); } });
  $$('[data-eqpa]').forEach(b => b.onclick = async () => { try { await API('/api/usuarios/' + encodeURIComponent(b.dataset.eqpa) + '/papel', {method:'POST', body:JSON.stringify({papel:b.dataset.v})}); EQ = null; EQMSG = `Acesso de <b>${esc(b.dataset.eqpa)}</b> alterado. A pessoa precisa entrar de novo no sistema.`; loadEq(); } catch (e) { toast(cap(e.message)); } });
  $$('[data-eqat]').forEach(b => b.onclick = async () => { try { await API('/api/usuarios/' + encodeURIComponent(b.dataset.eqat) + '/ativo', {method:'POST', body:JSON.stringify({ativo:b.dataset.v === '1'})}); EQ = null; EQMSG = ''; loadEq(); } catch (e) { toast(cap(e.message)); } });
};
const cap = s => { s = String(s || 'Erro'); return s[0].toUpperCase() + s.slice(1) + (/[.!?]$/.test(s) ? '' : '.'); };

/* ═══════════ LOGIN ═══════════ */
let SETUP = false;
function enter(u) {
  ME = u; if (u.vend && VENDS.includes(u.vend)) { VSEL = u.vend; CAL.v = u.vend; }   /* gestor que também vende abre na própria carteira */
  $('#login').classList.add('hide'); $('#login-err').textContent = ''; $('#pwd').value = '';
  buildNav(); go(isAdmin() ? 'dash' : 'hoje');
  if (!DB) connect();
}
function showLogin() {
  $('#lg-nome-w').hidden = !SETUP;
  $('#login-h').textContent = SETUP ? 'Configurar o UseRAD' : 'UseRAD';
  $('#login-p').textContent = SETUP ? 'Primeiro acesso: crie o login do gestor. Isso é feito uma única vez.' : 'Sistema comercial · agenda, ligações e carteira';
  $('#login-btn').textContent = SETUP ? 'Criar acesso do gestor' : 'Entrar';
  (SETUP ? $('#lg-nome') : $('#lg-e')).focus();
}
async function boot() {
  try { const e = await API('/api/estado'); if (e.usuario) return enter(e.usuario); SETUP = e.precisaConfigurar; showLogin(); }
  catch (x) { $('#login-err').textContent = 'Servidor indisponível. Recarregue a página em instantes.'; }
}
async function tryLogin() {
  const email = $('#lg-e').value.trim(), senha = $('#pwd').value, nome = $('#lg-nome').value.trim(), btn = $('#login-btn');
  if (!email || !senha || (SETUP && !nome)) { $('#login-err').textContent = SETUP ? 'Preencha nome, e-mail e senha.' : 'Preencha e-mail e senha.'; return; }
  btn.disabled = true;
  try { const r = await API(SETUP ? '/api/configurar' : '/api/entrar', {method:'POST', body:JSON.stringify({nome, email, senha})}); SETUP = false; enter(r.usuario); }
  catch (e) { $('#login-err').textContent = cap(e.message); $('#pwd').value = ''; $('#pwd').focus(); const bx = $('.login-box'); bx.classList.remove('shake'); void bx.offsetWidth; bx.classList.add('shake'); }
  btn.disabled = false;
}
$('#login-btn').onclick = tryLogin;
$('#pwd').addEventListener('keydown', e => { if (e.key === 'Enter') tryLogin(); });
$('#lg-e').addEventListener('keydown', e => { if (e.key === 'Enter') $('#pwd').focus(); });
$('#logout').onclick = async () => { try { await API('/api/sair', {method:'POST'}); } catch (e) {} location.reload(); };
$('#chpw').onclick = () => { ['pw0', 'pw1', 'pw2'].forEach(i => $('#' + i).value = ''); $('#pw-err').textContent = ''; $('#m-pw').classList.add('open'); };
$('#pw-ok').onclick = async () => {
  const a = $('#pw1').value, b = $('#pw2').value;
  if (a.length < 8) { $('#pw-err').textContent = 'A nova senha precisa ter pelo menos 8 caracteres.'; return; }
  if (a !== b) { $('#pw-err').textContent = 'As duas senhas novas não são iguais.'; return; }
  try { await API('/api/senha', {method:'POST', body:JSON.stringify({atual:$('#pw0').value, nova:a})}); $('#m-pw').classList.remove('open'); toast('Senha alterada'); }
  catch (e) { $('#pw-err').textContent = cap(e.message); }
};

/* ═══════════ DADOS ═══════════ */
function refresh() { derive(); if (ME) rerender(); }
function connect() {
  DB = window.makeDB();
  const pend = new Set(['clientes_base', 'leads', 'uploads', 'contatos', 'tarefas', 'clientes_extra', 'config']);
  const tm = setTimeout(() => { if (DBSTATE === 'loading') { DBSTATE = 'slow'; if (ME) rerender(); } }, 10000);
  const ready = k => { pend.delete(k); if (!pend.size && DBSTATE !== 'ok') { DBSTATE = 'ok'; clearTimeout(tm); } };
  const sub = (name, set) => DB.collection(name).onSnapshot(s => { set(s.docs.map(d => ({id:d.id, ...d.data()}))); ready(name); refresh(); }, () => { ready(name); });
  DB.collection('clientes_base').onSnapshot(s => { BASE = []; s.docs.forEach(d => BASE[+d.id] = d.data()); ready('clientes_base'); refresh(); }, () => ready('clientes_base'));
  sub('leads', x => LEADS = x); sub('uploads', x => UPLOADS = x); sub('contatos', x => CONTATOS = x); sub('tarefas', x => TAREFAS = x);
  sub('clientes_extra', x => EXTRA = Object.fromEntries(x.map(d => [d.id, d])));
  DB.collection('config').onSnapshot(s => { const g = id => { const d = s.docs.find(x => x.id === id); return d ? d.data() : null; }; CFG = Object.fromEntries(s.docs.map(d => [d.id, d.data()])); METAS = g('metas') || {}; const b = g('base'); if (b && b.ref) REF = b.ref; ready('config'); refresh(); }, () => ready('config'));
}
boot();
}
