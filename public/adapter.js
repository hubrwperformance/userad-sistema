/* Camada de dados do UseRAD: mesma interface usada pela tela (collection/doc/onSnapshot),
   falando com a API do próprio servidor e ouvindo mudanças em tempo real (SSE). */
'use strict';
window.API = async function (p, opt = {}) {
  const r = await fetch(p, {...opt, credentials: 'same-origin', headers: {'Content-Type': 'application/json', 'X-UserAD': '1', ...(opt.headers || {})}});
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw {code: r.status === 403 ? 'invalid_argument' : r.status === 401 ? 'revoked' : 'unavailable', status: r.status, message: j.erro || 'erro'};
  return j;
};
window.makeDB = function () {
  const W = {};
  let es = null;
  function stream() {
    if (es) return;
    es = new EventSource('/api/eventos');
    es.addEventListener('change', ev => { try { const {col} = JSON.parse(ev.data); if (W[col]) W[col].refetch(); } catch (e) {} });
    es.onopen = () => Object.values(W).forEach(s => s.refetch());   // reconectou: recarrega tudo
  }
  const snap = rows => ({docs: rows.map(r => ({id: r.id, exists: true, data: () => r.data, metadata: {fromCache: false}})), size: rows.length, empty: !rows.length, metadata: {fromCache: false, hasPendingWrites: false}, docChanges: () => []});
  function watch(col) {
    if (W[col]) return W[col];
    const s = W[col] = {ls: new Set(), rows: null, tm: null};
    s.refetch = now => { clearTimeout(s.tm); s.tm = setTimeout(async () => { try { s.rows = await API('/api/col/' + col); s.ls.forEach(f => f.next(s.rows)); } catch (e) { s.ls.forEach(f => f.err && f.err(e)); if (e.code === 'revoked') location.reload(); } }, now ? 0 : 150); };
    stream(); s.refetch(true); return s;
  }
  const body = d => JSON.stringify({data: d});
  function docRef(col, id) {
    const u = '/api/col/' + col + '/' + encodeURIComponent(id);
    return {
      id, path: col + '/' + id,
      async get() { try { const r = await API(u); return {id, exists: true, data: () => r.data}; } catch (e) { if (e.status === 404) return {id, exists: false, data: () => undefined}; throw e; } },
      async set(d) { await API(u, {method: 'PUT', body: body(d)}); watch(col).refetch(true); },
      async update(d) { await API(u, {method: 'PATCH', body: body(d)}); watch(col).refetch(true); },
      async delete() { await API(u, {method: 'DELETE'}); watch(col).refetch(true); },
      onSnapshot(next, err) { const s = watch(col), f = {next: rows => { const r = rows.find(x => x.id === id); next({id, exists: !!r, data: () => r && r.data, metadata: {fromCache: false}}); }, err}; s.ls.add(f); if (s.rows) f.next(s.rows); return () => s.ls.delete(f); },
    };
  }
  function collection(col) {
    return {
      path: col,
      doc: id => docRef(col, id),
      async add(d) { const r = await API('/api/col/' + col, {method: 'POST', body: body(d)}); watch(col).refetch(true); return {id: r.id}; },
      onSnapshot(next, err) { const s = watch(col), f = {next: rows => next(snap(rows)), err}; s.ls.add(f); if (s.rows) f.next(s.rows); return () => s.ls.delete(f); },
    };
  }
  return {collection, doc: p => { const [c, id] = p.split('/'); return docRef(c, id); }};
};
