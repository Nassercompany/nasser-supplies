// خادم اختبار محلي: يشغّل الـ Worker الحقيقي فوق SQLite (محاكاة D1) ويقدّم ملفات public — للاختبار فقط
import { DatabaseSync } from 'node:sqlite';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { join, extname } from 'node:path';
import worker from '../src/index.js';

const root = new URL('../public/', import.meta.url).pathname;
class Stmt { constructor(db, sql, p = []) { this.db = db; this.sql = sql; this.p = p; }
  bind(...p) { return new Stmt(this.db, this.sql, p); }
  async first() { return this.db.prepare(this.sql).get(...this.p) ?? null; }
  async all() { return { results: this.db.prepare(this.sql).all(...this.p), meta: {} }; }
  async run() { const r = this.db.prepare(this.sql).run(...this.p); return { meta: { changes: Number(r.changes), last_row_id: Number(r.lastInsertRowid) } }; } }
const sqlite = new DatabaseSync(':memory:'); sqlite.exec('PRAGMA foreign_keys=ON;');
sqlite.exec(readFileSync(new URL('../schema.sql', import.meta.url), 'utf8'));
const DB = { prepare: (s) => new Stmt(sqlite, s), async batch(st) { sqlite.exec('BEGIN'); try { const o = []; for (const s of st) o.push(await s.run()); sqlite.exec('COMMIT'); return o; } catch (e) { sqlite.exec('ROLLBACK'); throw e; } } };
globalThis.caches = { default: { match: async () => undefined, put: async () => {} } };
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.txt': 'text/plain' };
const ASSETS = { async fetch(req) {
  let p = new URL(req.url).pathname; let f = join(root, p);
  if (p.endsWith('/')) f = join(f, 'index.html'); else if (existsSync(f) && statSync(f).isDirectory()) return Response.redirect(new URL(p + '/', req.url), 301);
  if (!existsSync(f) || statSync(f).isDirectory()) f = join(root, 'index.html');
  return new Response(readFileSync(f), { headers: { 'content-type': types[extname(f)] || 'application/octet-stream' } });
} };
const env = { DB, ASSETS, ADMIN_USERNAME: 'admin', ADMIN_PASSWORD: 'Test-Pass-12345' };
createServer(async (req, res) => {
  const chunks = []; for await (const c of req) chunks.push(c);
  const body = chunks.length ? Buffer.concat(chunks) : undefined;
  const r = await worker.fetch(new Request('http://localhost:8799' + req.url, { method: req.method, headers: req.headers, body: ['GET', 'HEAD'].includes(req.method) ? undefined : body }), env);
  const h = {}; r.headers.forEach((v, k) => { h[k] = v; }); const sc = r.headers.getSetCookie?.(); if (sc?.length) h['set-cookie'] = sc;
  res.writeHead(r.status, h); res.end(Buffer.from(await r.arrayBuffer()));
}).listen(8799, () => console.log('listening 8799'));
