'use strict';
/* UseRAD Comercial — servidor (Node 22, sem dependências externas)
   Banco: SQLite (node:sqlite) em /data/userad.db
   Login: e-mail + senha (scrypt), sessão em cookie HttpOnly */
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const {DatabaseSync} = require('node:sqlite');
const Carteira = require('./carteira.js');

const PORT = +process.env.PORT || 3000;
const DATA_DIR = process.env.DATA_DIR || '/data';
const PUB = path.join(__dirname, 'public');
const SECURE = process.env.COOKIE_SECURE !== '0';
const SESSION_DAYS = 30;
const VENDS = ['Yuri', 'Alan', 'Jessica'];
const COLS = new Set(['leads', 'uploads', 'contatos', 'tarefas', 'clientes_extra', 'config', 'clientes_base']);

fs.mkdirSync(DATA_DIR, {recursive: true});
const db = new DatabaseSync(path.join(DATA_DIR, 'userad.db'));
db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA busy_timeout = 5000;
  CREATE TABLE IF NOT EXISTS usuarios (email TEXT PRIMARY KEY, nome TEXT NOT NULL, vend TEXT, papel TEXT NOT NULL CHECK (papel IN ('admin','vendedor')), salt TEXT NOT NULL, hash TEXT NOT NULL, ativo INTEGER NOT NULL DEFAULT 1, criado INTEGER NOT NULL);
  CREATE TABLE IF NOT EXISTS sessoes (token TEXT PRIMARY KEY, email TEXT NOT NULL, expira INTEGER NOT NULL);
  CREATE TABLE IF NOT EXISTS docs (col TEXT NOT NULL, id TEXT NOT NULL, data TEXT NOT NULL, atualizado INTEGER NOT NULL, por TEXT, PRIMARY KEY (col, id));
`);

/* ── util ── */
const now = () => Date.now();
const newId = () => crypto.randomBytes(10).toString('base64url');
function hashPw(pw, salt) { return crypto.scryptSync(pw, salt, 64, {N: 16384, r: 8, p: 1}).toString('hex'); }
function checkPw(pw, salt, hash) { const h = Buffer.from(hashPw(pw, salt), 'hex'), k = Buffer.from(hash, 'hex'); return h.length === k.length && crypto.timingSafeEqual(h, k); }
function send(res, code, obj, headers = {}) { const b = JSON.stringify(obj); res.writeHead(code, {'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers}); res.end(b); }
const bad = (res, code, msg) => send(res, code, {erro: msg});
function readBody(req, limit = 4 * 1024 * 1024) {
  return new Promise((ok, no) => {
    let n = 0; const ch = [];
    req.on('data', c => { n += c.length; if (n > limit) { no(Object.assign(new Error('muito grande'), {code: 413})); req.destroy(); } else ch.push(c); });
    req.on('end', () => { if (!n) return ok({}); try { ok(JSON.parse(Buffer.concat(ch).toString('utf8'))); } catch (e) { no(Object.assign(new Error('JSON inválido'), {code: 400})); } });
    req.on('error', no);
  });
}
function cookies(req) { const o = {}; (req.headers.cookie || '').split(';').forEach(p => { const i = p.indexOf('='); if (i > 0) o[p.slice(0, i).trim()] = decodeURIComponent(p.slice(i + 1).trim()); }); return o; }
const sessCookie = (tok, maxAge) => `userad_s=${tok}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${SECURE ? '; Secure' : ''}`;
/* vendedor líder: vê as tarefas de todo o time (só leitura nas dos outros) */
const LIDERES = new Set(['Alan']);
const pubUser = u => u && {email: u.email, nome: u.nome, vend: u.vend, papel: u.papel, ativo: !!u.ativo, lider: u.papel !== 'admin' && LIDERES.has(u.vend)};
function userFrom(req) {
  const t = cookies(req).userad_s; if (!t) return null;
  const s = db.prepare('SELECT email, expira FROM sessoes WHERE token = ?').get(t);
  if (!s || s.expira < now()) return null;
  const u = db.prepare('SELECT * FROM usuarios WHERE email = ?').get(s.email);
  return u && u.ativo ? u : null;
}
const countUsers = () => db.prepare('SELECT COUNT(*) AS n FROM usuarios').get().n;

/* tentativas de login: 8 erros em 15 min bloqueiam por 15 min (por e-mail e por IP) */
const FAILS = new Map();
function limited(key) { const f = FAILS.get(key); return f && f.n >= 8 && now() - f.t < 15 * 60e3; }
function fail(key) { const f = FAILS.get(key); if (!f || now() - f.t > 15 * 60e3) FAILS.set(key, {n: 1, t: now()}); else f.n++; }

/* ── tempo real (SSE) ── */
const CLIENTS = new Set();
function broadcast(col) { const msg = `event: change\ndata: ${JSON.stringify({col})}\n\n`; CLIENTS.forEach(r => { try { r.write(msg); } catch (e) {} }); }
setInterval(() => CLIENTS.forEach(r => { try { r.write(': ping\n\n'); } catch (e) {} }), 25e3).unref();

/* ── carteira calculada no servidor: define o que cada vendedor pode ver ── */
let CART = null;
const CART_COLS = new Set(['clientes_base', 'leads', 'uploads', 'clientes_extra', 'config']);
const allDocs = col => db.prepare('SELECT id, data FROM docs WHERE col = ?').all(col).map(r => ({id: r.id, data: JSON.parse(r.data)}));
function carteira() {
  if (CART) return CART;
  const base = []; allDocs('clientes_base').forEach(r => base[+r.id] = r.data);
  const cfg = getDoc('config', 'base') || {};
  const extra = Object.fromEntries(allDocs('clientes_extra').map(r => [r.id, r.data]));
  const {CL} = Carteira.derivar({base, leads: allDocs('leads').map(r => ({id: r.id, ...r.data})), uploads: allDocs('uploads').map(r => ({id: r.id, ...r.data})), extra, ref: cfg.ref || 'Out/26'});
  const dono = new Map(CL.map(c => [c.id, c.dono]));
  const nomes = {}; VENDS.forEach(v => nomes[v] = new Set(CL.filter(c => c.dono === v).map(c => Carteira.norm(c.n))));
  return CART = {CL, dono, nomes};
}
const docId = (col, id) => col === 'clientes_base' ? 'b' + id : col === 'leads' ? 'L' + id : id;
/* o que um vendedor recebe de cada coleção (o gestor recebe tudo) */
function visivel(u, col, row) {
  if (u.papel === 'admin') return row;
  const v = u.vend;
  if (col === 'tarefas' && LIDERES.has(v)) return row;
  if (col === 'contatos' || col === 'tarefas') return row.data.vend === v ? row : null;
  if (col === 'clientes_base' || col === 'leads' || col === 'clientes_extra') return carteira().dono.get(docId(col, row.id)) === v ? row : null;
  if (col === 'uploads') { const ns = carteira().nomes[v]; return {id: row.id, data: {...row.data, linhas: (row.data.linhas || []).filter(l => ns.has(Carteira.norm(l.n)))}}; }
  return row;   // config
}

/* ── regras de escrita ── */
function canWrite(u, col, op, cur, data) {
  const admin = u.papel === 'admin';
  if (['uploads', 'config', 'clientes_base'].includes(col)) return admin;
  if (op === 'delete') return admin;
  if (col === 'contatos') return op === 'add' && (admin || data.vend === u.vend);
  if (col === 'tarefas') {
    if (op === 'add') return admin || data.vend === u.vend;
    return admin || (cur && cur.vend === u.vend);
  }
  if (col === 'leads' || col === 'clientes_extra') return true;
  return false;
}
function getDoc(col, id) { const r = db.prepare('SELECT data FROM docs WHERE col = ? AND id = ?').get(col, id); return r ? JSON.parse(r.data) : null; }
function putDoc(col, id, data, por) { if (CART_COLS.has(col)) CART = null; db.prepare('INSERT INTO docs (col, id, data, atualizado, por) VALUES (?, ?, ?, ?, ?) ON CONFLICT(col, id) DO UPDATE SET data = excluded.data, atualizado = excluded.atualizado, por = excluded.por').run(col, id, JSON.stringify(data), now(), por); }

/* ── API ── */
async function api(req, res, url) {
  const p = url.pathname, m = req.method;
  if (m !== 'GET' && req.headers['x-userad'] !== '1') return bad(res, 403, 'requisição recusada');

  if (p === '/api/estado' && m === 'GET') { const u = userFrom(req); return send(res, 200, {usuario: pubUser(u), precisaConfigurar: countUsers() === 0}); }

  if (p === '/api/configurar' && m === 'POST') {
    if (countUsers() > 0) return bad(res, 403, 'o sistema já foi configurado');
    const b = await readBody(req), email = String(b.email || '').trim().toLowerCase(), nome = String(b.nome || '').trim(), pw = String(b.senha || '');
    if (!/^\S+@\S+\.\S+$/.test(email) || !nome || pw.length < 8) return bad(res, 400, 'preencha nome, e-mail válido e senha com 8 caracteres ou mais');
    const salt = crypto.randomBytes(16).toString('hex');
    db.prepare('INSERT INTO usuarios (email, nome, vend, papel, salt, hash, criado) VALUES (?, ?, NULL, \'admin\', ?, ?, ?)').run(email, nome, salt, hashPw(pw, salt), now());
    return login(res, email);
  }

  if (p === '/api/entrar' && m === 'POST') {
    const b = await readBody(req), email = String(b.email || '').trim().toLowerCase(), ip = req.headers['x-forwarded-for'] || req.socket.remoteAddress;
    if (limited('e:' + email) || limited('i:' + ip)) return bad(res, 429, 'muitas tentativas; espere 15 minutos');
    const u = db.prepare('SELECT * FROM usuarios WHERE email = ?').get(email);
    if (!u || !u.ativo || !checkPw(String(b.senha || ''), u.salt, u.hash)) { fail('e:' + email); fail('i:' + ip); return bad(res, 401, 'e-mail ou senha incorretos'); }
    FAILS.delete('e:' + email);
    return login(res, email);
  }

  const u = userFrom(req);
  if (!u) return bad(res, 401, 'faça login');

  if (p === '/api/sair' && m === 'POST') { const t = cookies(req).userad_s; db.prepare('DELETE FROM sessoes WHERE token = ?').run(t); return send(res, 200, {ok: true}, {'Set-Cookie': sessCookie('', 0)}); }

  if (p === '/api/senha' && m === 'POST') {
    const b = await readBody(req), nova = String(b.nova || '');
    if (!checkPw(String(b.atual || ''), u.salt, u.hash)) return bad(res, 400, 'a senha atual não confere');
    if (nova.length < 8) return bad(res, 400, 'a nova senha precisa ter 8 caracteres ou mais');
    const salt = crypto.randomBytes(16).toString('hex');
    db.prepare('UPDATE usuarios SET salt = ?, hash = ? WHERE email = ?').run(salt, hashPw(nova, salt), u.email);
    db.prepare('DELETE FROM sessoes WHERE email = ? AND token <> ?').run(u.email, cookies(req).userad_s);
    return send(res, 200, {ok: true});
  }

  if (p === '/api/eventos' && m === 'GET') {
    res.writeHead(200, {'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', 'Connection': 'keep-alive', 'X-Accel-Buffering': 'no'});
    res.write('retry: 3000\n\n'); CLIENTS.add(res); req.on('close', () => CLIENTS.delete(res)); return;
  }

  /* equipe (admin) */
  if (p === '/api/usuarios') {
    if (u.papel !== 'admin') return bad(res, 403, 'só o gestor');
    if (m === 'GET') return send(res, 200, db.prepare('SELECT * FROM usuarios ORDER BY papel, nome').all().map(pubUser));
    if (m === 'POST') {
      const b = await readBody(req), email = String(b.email || '').trim().toLowerCase(), nome = String(b.nome || '').trim(), papel = b.papel === 'admin' ? 'admin' : 'vendedor', vend = papel === 'admin' ? null : b.vend;
      if (!/^\S+@\S+\.\S+$/.test(email) || !nome) return bad(res, 400, 'informe nome e e-mail válido');
      if (papel === 'vendedor' && !VENDS.includes(vend)) return bad(res, 400, 'escolha a carteira do vendedor');
      if (db.prepare('SELECT 1 FROM usuarios WHERE email = ?').get(email)) return bad(res, 400, 'já existe um usuário com esse e-mail');
      const temp = tempPw(), salt = crypto.randomBytes(16).toString('hex');
      db.prepare('INSERT INTO usuarios (email, nome, vend, papel, salt, hash, criado) VALUES (?, ?, ?, ?, ?, ?, ?)').run(email, nome, vend, papel, salt, hashPw(temp, salt), now());
      return send(res, 200, {ok: true, senhaTemporaria: temp});
    }
  }
  let mu;
  /* excluir usuário: apaga o login e as sessões; ligações e tarefas feitas por ele continuam no histórico */
  if ((mu = p.match(/^\/api\/usuarios\/([^/]+)$/)) && m === 'DELETE') {
    if (u.papel !== 'admin') return bad(res, 403, 'só o gestor');
    const email = decodeURIComponent(mu[1]).toLowerCase();
    if (email === u.email) return bad(res, 400, 'você não pode excluir o próprio acesso');
    if (!db.prepare('SELECT 1 FROM usuarios WHERE email = ?').get(email)) return bad(res, 404, 'usuário não encontrado');
    db.prepare('DELETE FROM sessoes WHERE email = ?').run(email); db.prepare('DELETE FROM usuarios WHERE email = ?').run(email);
    return send(res, 200, {ok: true});
  }
  /* dar ou tirar acesso de gestor; quem é vendedor continua com a própria carteira */
  if ((mu = p.match(/^\/api\/usuarios\/([^/]+)\/papel$/)) && m === 'POST') {
    if (u.papel !== 'admin') return bad(res, 403, 'só o gestor');
    const email = decodeURIComponent(mu[1]).toLowerCase(), alvo = db.prepare('SELECT * FROM usuarios WHERE email = ?').get(email), b = await readBody(req);
    if (!alvo) return bad(res, 404, 'usuário não encontrado');
    if (email === u.email) return bad(res, 400, 'você não pode mudar o próprio acesso');
    const papel = b.papel === 'admin' ? 'admin' : 'vendedor';
    if (papel === 'vendedor' && !VENDS.includes(alvo.vend)) return bad(res, 400, 'esse usuário não tem carteira de vendedor');
    db.prepare('UPDATE usuarios SET papel = ? WHERE email = ?').run(papel, email); db.prepare('DELETE FROM sessoes WHERE email = ?').run(email);
    return send(res, 200, {ok: true});
  }
  if ((mu = p.match(/^\/api\/usuarios\/([^/]+)\/(senha|ativo)$/)) && m === 'POST') {
    if (u.papel !== 'admin') return bad(res, 403, 'só o gestor');
    const email = decodeURIComponent(mu[1]).toLowerCase(), alvo = db.prepare('SELECT * FROM usuarios WHERE email = ?').get(email);
    if (!alvo) return bad(res, 404, 'usuário não encontrado');
    if (mu[2] === 'senha') { const temp = tempPw(), salt = crypto.randomBytes(16).toString('hex'); db.prepare('UPDATE usuarios SET salt = ?, hash = ? WHERE email = ?').run(salt, hashPw(temp, salt), email); db.prepare('DELETE FROM sessoes WHERE email = ?').run(email); return send(res, 200, {ok: true, senhaTemporaria: temp}); }
    const b = await readBody(req); if (email === u.email) return bad(res, 400, 'você não pode desativar o próprio acesso');
    db.prepare('UPDATE usuarios SET ativo = ? WHERE email = ?').run(b.ativo ? 1 : 0, email); if (!b.ativo) db.prepare('DELETE FROM sessoes WHERE email = ?').run(email);
    return send(res, 200, {ok: true});
  }

  /* base de clientes (admin) */
  if (p === '/api/base' && m === 'POST') {
    if (u.papel !== 'admin') return bad(res, 403, 'só o gestor');
    const b = await readBody(req, 16 * 1024 * 1024);
    if (!Array.isArray(b.clientes) || !b.clientes.length || !b.ref) return bad(res, 400, 'arquivo de base inválido');
    db.exec('BEGIN');
    try { CART = null; db.prepare('DELETE FROM docs WHERE col = ?').run('clientes_base'); const st = db.prepare('INSERT INTO docs (col, id, data, atualizado, por) VALUES (?, ?, ?, ?, ?)'); b.clientes.forEach((c, i) => st.run('clientes_base', String(i), JSON.stringify(c), now(), u.email)); putDoc('config', 'base', {ref: String(b.ref)}, u.email); db.exec('COMMIT'); }
    catch (e) { db.exec('ROLLBACK'); throw e; }
    broadcast('clientes_base'); broadcast('config');
    return send(res, 200, {ok: true, total: b.clientes.length});
  }

  /* calendário do mês: gera as ligações planejadas de cada vendedor (só o gestor) */
  if (p === '/api/plano' && m === 'POST') {
    if (u.papel !== 'admin') return bad(res, 403, 'só o gestor');
    const b = await readBody(req), mes = String(b.mes || ''), porDia = Math.min(40, Math.max(1, +b.porDia || 15));
    if (!/^\d{4}-\d{2}$/.test(mes)) return bad(res, 400, 'mês inválido');
    const vends = (Array.isArray(b.vends) ? b.vends : VENDS).filter(v => VENDS.includes(v));
    const hoje = Carteira.isoD(new Date()), folgas = b.folgas && typeof b.folgas === 'object' ? b.folgas : {};
    const {CL} = carteira(), ultimo = {};
    allDocs('contatos').forEach(r => { const c = r.data; if (!ultimo[c.cid] || ultimo[c.cid] < c.data) ultimo[c.cid] = c.data; });
    const resumo = {};
    db.exec('BEGIN');
    try {
      const tarefas = allDocs('tarefas');
      /* refaz só o que ainda não aconteceu: tarefas do plano em aberto, de hoje em diante */
      tarefas.filter(r => r.data.tipo === 'plano' && r.data.mes === mes && r.data.status === 'aberta' && r.data.data >= hoje && vends.includes(r.data.vend))
        .forEach(r => db.prepare('DELETE FROM docs WHERE col = ? AND id = ?').run('tarefas', r.id));
      const abertas = allDocs('tarefas').filter(r => r.data.status === 'aberta');
      const feitas = new Set(allDocs('tarefas').filter(r => r.data.tipo === 'plano' && r.data.mes === mes && r.data.status !== 'aberta').map(r => r.data.cid));
      for (const v of vends) {
        const minhas = abertas.filter(r => r.data.vend === v), carga = {};
        minhas.forEach(r => carga[r.data.data] = (carga[r.data.data] || 0) + 1);
        const ocupados = new Set([...minhas.map(r => r.data.cid), ...feitas]);
        const fl = (Array.isArray(folgas[v]) ? folgas[v] : []).filter(d => /^\d{4}-\d{2}-\d{2}$/.test(d));
        const pl = Carteira.planejar({CL, vend: v, mes, porDia, folgas: fl, desde: hoje, ultimo, ocupados, carga});
        const ts = now();
        pl.itens.forEach((it, i) => putDoc('tarefas', newId(), {cid: it.cid, n: it.n, vend: v, data: it.data, nota: it.nota, prio: it.prio, status: 'aberta', tipo: 'plano', mes, ts: ts + i, por: 'calendário'}, u.email));
        resumo[v] = {planejadas: pl.itens.length, ficaram_para_depois: pl.fora.length, dias: pl.dias.length, folgas: fl};
      }
      const ant = getDoc('config', 'plano_' + mes) || {};   /* gerar só para alguns vendedores mantém o resumo dos outros */
      putDoc('config', 'plano_' + mes, {mes, porDia, folgas: {...(ant.folgas || {}), ...folgas}, resumo: {...(ant.resumo || {}), ...resumo}, gerado: now(), por: u.nome}, u.email);
      db.exec('COMMIT');
    } catch (e) { db.exec('ROLLBACK'); throw e; }
    broadcast('tarefas'); broadcast('config');
    return send(res, 200, {ok: true, resumo});
  }

  /* coleções */
  const mc = p.match(/^\/api\/col\/([a-z_]+)(?:\/([A-Za-z0-9_\-.:@+~]{1,200}))?$/);
  if (mc && COLS.has(mc[1])) {
    const col = mc[1], id = mc[2];
    if (m === 'GET' && !id) return send(res, 200, db.prepare('SELECT id, data FROM docs WHERE col = ? ORDER BY id').all(col).map(r => visivel(u, col, {id: r.id, data: JSON.parse(r.data)})).filter(Boolean));
    if (m === 'GET') { const d = getDoc(col, id), r = d && visivel(u, col, {id, data: d}); return r ? send(res, 200, r) : bad(res, 404, 'não encontrado'); }
    if (m === 'POST' && !id) {
      const b = await readBody(req), data = b.data;
      if (!data || typeof data !== 'object' || Array.isArray(data)) return bad(res, 400, 'dados inválidos');
      if (!canWrite(u, col, 'add', null, data)) return bad(res, 403, 'sem permissão');
      const nid = newId(); putDoc(col, nid, data, u.email); broadcast(col); return send(res, 200, {id: nid});
    }
    if (id && (m === 'PUT' || m === 'PATCH')) {
      const b = await readBody(req), cur = getDoc(col, id);
      if (!b.data || typeof b.data !== 'object' || Array.isArray(b.data)) return bad(res, 400, 'dados inválidos');
      if (m === 'PATCH' && !cur) return bad(res, 404, 'não encontrado');
      let data = m === 'PATCH' ? {...cur, ...b.data} : b.data;
      if (!canWrite(u, col, cur ? 'update' : 'add', cur, data)) return bad(res, 403, 'sem permissão');
      if (col === 'clientes_extra' && u.papel !== 'admin') { data = {...data}; if (cur && cur.dono) data.dono = cur.dono; else delete data.dono; }
      if (col === 'tarefas' && u.papel !== 'admin' && cur) data.vend = cur.vend;
      putDoc(col, id, data, u.email); broadcast(col); return send(res, 200, {ok: true});
    }
    if (id && m === 'DELETE') {
      if (!canWrite(u, col, 'delete', getDoc(col, id), null)) return bad(res, 403, 'sem permissão');
      db.prepare('DELETE FROM docs WHERE col = ? AND id = ?').run(col, id); if (CART_COLS.has(col)) CART = null; broadcast(col); return send(res, 200, {ok: true});
    }
  }
  return bad(res, 404, 'rota não encontrada');
}
function login(res, email) {
  const tok = crypto.randomBytes(32).toString('base64url');
  db.prepare('INSERT INTO sessoes (token, email, expira) VALUES (?, ?, ?)').run(tok, email, now() + SESSION_DAYS * 864e5);
  db.prepare('DELETE FROM sessoes WHERE expira < ?').run(now());
  const u = db.prepare('SELECT * FROM usuarios WHERE email = ?').get(email);
  return send(res, 200, {usuario: pubUser(u)}, {'Set-Cookie': sessCookie(tok, SESSION_DAYS * 86400)});
}
function tempPw() { const a = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789'; let s = ''; const b = crypto.randomBytes(12); for (const x of b) s += a[x % a.length]; return s; }

/* ── arquivos estáticos ── */
const TYPES = {'.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.json': 'application/json', '.svg': 'image/svg+xml', '.ico': 'image/x-icon'};
function serveStatic(req, res, url) {
  let f = path.normalize(decodeURIComponent(url.pathname)).replace(/^(\.\.[/\\])+/, '');
  if (f === '/' || f === '') f = '/index.html';
  const full = path.join(PUB, f);
  if (!full.startsWith(PUB)) { res.writeHead(403); return res.end(); }
  fs.readFile(full, (err, buf) => {
    if (err) { res.writeHead(404, {'Content-Type': 'text/plain'}); return res.end('não encontrado'); }
    res.writeHead(200, {'Content-Type': TYPES[path.extname(full)] || 'application/octet-stream', 'Cache-Control': f === '/index.html' ? 'no-cache' : 'public, max-age=3600'});
    res.end(buf);
  });
}
const SEC = {'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'same-origin', 'Content-Security-Policy': "default-src 'self'; script-src 'self' 'unsafe-inline' https://cdnjs.cloudflare.com; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'"};
http.createServer(async (req, res) => {
  Object.entries(SEC).forEach(([k, v]) => res.setHeader(k, v));
  const url = new URL(req.url, 'http://x');
  try { if (url.pathname.startsWith('/api/')) await api(req, res, url); else serveStatic(req, res, url); }
  catch (e) { if (!res.headersSent) bad(res, e.code === 413 ? 413 : e.code === 400 ? 400 : 500, e.code ? e.message : 'erro interno'); console.error(e); }
}).listen(PORT, () => console.log('UseRAD na porta', PORT));
