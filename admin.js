// واجهات لوحة التحكم — جميعها محمية بجلسة مسؤول
import { HttpError, json, getSettings, str, num, bool, normPhone, dateOrNull, idParam, readJson, nowIso, round2, randomHex, sha256Hex,
  hashPassword, verifyPassword, rateCheck, rateHit, clientIp, bytesToBase64, STATUSES, STATUS_LABELS, SETTING_KEYS, SETTING_IMAGE_KEYS,
  cairoDate, cairoDayStartUtc, addDays } from './lib.js';
import { PRODUCT_SELECT, productBinds, shapeProduct } from './pricing.js';

const SESSION_DAYS = 7;
const COOKIE = 'nsid';

function parseCookies(request) {
  const out = {};
  for (const part of (request.headers.get('cookie') || '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).trim()] = part.slice(i + 1).trim();
  }
  return out;
}
function cookieHeader(request, value, maxAge) {
  const secure = new URL(request.url).protocol === 'https:' ? '; Secure' : '';
  return `${COOKIE}=${value}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${secure}`;
}

async function currentAdmin(request, env) {
  const token = parseCookies(request)[COOKIE];
  if (!token || token.length < 32) return null;
  const th = await sha256Hex(token);
  return env.DB.prepare(`SELECT a.id, a.username, s.token_hash FROM sessions s JOIN admins a ON a.id=s.admin_id
    WHERE s.token_hash=? AND s.expires_at>?`).bind(th, nowIso()).first();
}

function csrfCheck(request) {
  if (request.method === 'GET' || request.method === 'HEAD') return;
  if (request.headers.get('x-requested-with') !== 'nasser-admin') throw new HttpError(403, 'طلب غير مسموح');
  const origin = request.headers.get('origin');
  if (origin && new URL(origin).host !== new URL(request.url).host) throw new HttpError(403, 'طلب غير مسموح');
}

// ينشئ حساب المسؤول الأول من Secrets عند أول تسجيل دخول
async function ensureFirstAdmin(env) {
  const c = await env.DB.prepare('SELECT COUNT(*) AS c FROM admins').first();
  if (c.c > 0) return;
  if (!env.ADMIN_PASSWORD || String(env.ADMIN_PASSWORD).length < 8) {
    throw new HttpError(500, 'لم يتم ضبط ADMIN_PASSWORD في Cloudflare Secrets (8 أحرف على الأقل).');
  }
  const username = (env.ADMIN_USERNAME || 'admin').trim().toLowerCase();
  await env.DB.prepare('INSERT OR IGNORE INTO admins(username,password_hash) VALUES(?,?)').bind(username, await hashPassword(String(env.ADMIN_PASSWORD))).run();
}

async function login(request, env) {
  const ip = clientIp(request);
  await rateCheck(env, 'login', ip, 8, 15);
  const b = await readJson(request);
  const username = str(b.username, { max: 60 }).toLowerCase();
  const password = typeof b.password === 'string' ? b.password : '';
  await ensureFirstAdmin(env);
  const admin = await env.DB.prepare('SELECT id,username,password_hash FROM admins WHERE username=?').bind(username).first();
  // نفّذ التحقق دائماً لتفادي كشف وجود المستخدم بالزمن
  const ok = await verifyPassword(password, admin ? admin.password_hash : 'pbkdf2$100000$AAAAAAAAAAAAAAAAAAAAAA==$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=');
  if (!admin || !ok) { await rateHit(env, 'login', ip); throw new HttpError(401, 'اسم المستخدم أو كلمة المرور غير صحيحة'); }
  const token = randomHex(32);
  const exp = new Date(Date.now() + SESSION_DAYS * 864e5).toISOString();
  await env.DB.batch([
    env.DB.prepare('DELETE FROM sessions WHERE expires_at<?').bind(nowIso()),
    env.DB.prepare('INSERT INTO sessions(token_hash,admin_id,expires_at) VALUES(?,?,?)').bind(await sha256Hex(token), admin.id, exp),
    env.DB.prepare("DELETE FROM attempts WHERE kind='login' AND key=?").bind(ip),
  ]);
  return json({ ok: true, username: admin.username }, 200, { 'set-cookie': cookieHeader(request, token, SESSION_DAYS * 86400) });
}

// ---------- الصور ----------
const MAX_IMG = 1300 * 1024;
function sniffMime(b) {
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return 'image/png';
  if (b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50) return 'image/webp';
  return null;
}
async function readImage(request, max) {
  const buf = new Uint8Array(await request.arrayBuffer());
  if (!buf.length) throw new HttpError(400, 'لم يتم إرسال صورة');
  if (buf.length > max) throw new HttpError(413, 'حجم الصورة كبير بعد الضغط. جرّب صورة أصغر.');
  const mime = sniffMime(buf);
  if (!mime) throw new HttpError(400, 'صيغة الصورة غير مدعومة (JPG أو PNG أو WebP فقط)');
  return { buf, mime };
}
async function imageIsUsed(env, id) {
  const q = async (sql, ...b) => (await env.DB.prepare(sql).bind(...b).first()) != null;
  if (await q('SELECT 1 FROM product_images WHERE image_id=? LIMIT 1', id)) return true;
  if (await q('SELECT 1 FROM categories WHERE image_id=? LIMIT 1', id)) return true;
  const s = await getSettings(env);
  if (SETTING_IMAGE_KEYS.some((k) => Number(s[k]) === id)) return true;
  try { if ((JSON.parse(s.banners || '[]') || []).map(Number).includes(id)) return true; } catch { /* ignore */ }
  return false;
}
async function cleanupImages(env, ids) {
  for (const id of new Set(ids.filter((x) => Number.isInteger(x) && x > 0))) {
    if (!(await imageIsUsed(env, id))) await env.DB.prepare('DELETE FROM images WHERE id=?').bind(id).run();
  }
}
async function checkImageIds(env, ids) {
  if (!ids.length) return;
  const r = await env.DB.prepare(`SELECT id FROM images WHERE id IN (${ids.map(() => '?').join(',')})`).bind(...ids).all();
  if (r.results.length !== new Set(ids).size) throw new HttpError(400, 'إحدى الصور غير موجودة، أعد رفعها');
}
const imgId = (v, label = 'الصورة') => { if (v === null || v === undefined || v === '' || v === 0) return null; return idParam(v); };

// ---------- المنتجات ----------
async function readProductBody(env, b) {
  const price = num(b.price, { min: 0.01, max: 1e8, label: 'سعر الجملة' });
  let old = num(b.old_price, { min: 0, max: 1e8, label: 'السعر قبل الخصم', required: false });
  let discount = 0;
  if (old && old > price) discount = Math.round((1 - price / old) * 100); else old = null;
  const category_id = b.category_id ? idParam(b.category_id) : null;
  if (category_id && !(await env.DB.prepare('SELECT 1 FROM categories WHERE id=?').bind(category_id).first())) throw new HttpError(400, 'القسم غير موجود');
  const images = Array.isArray(b.images) ? b.images.map(Number).filter((n) => Number.isInteger(n) && n > 0) : [];
  if (images.length > 10) throw new HttpError(400, 'الحد الأقصى 10 صور للمنتج');
  await checkImageIds(env, images);
  return {
    name: str(b.name, { required: true, max: 200, label: 'اسم المنتج' }),
    description: str(b.description, { max: 4000 }),
    category_id, price, old_price: old, discount_percent: discount,
    unit: str(b.unit, { max: 30 }) || 'قطعة',
    min_qty: num(b.min_qty ?? 1, { min: 1, max: 100000, int: true, label: 'أقل كمية' }),
    available: bool(b.available), stock_qty: num(b.stock_qty, { min: 0, max: 1e9, int: true, label: 'الكمية المتاحة', required: false }),
    featured: bool(b.featured), is_new: bool(b.is_new), active: bool(b.active), images: [...new Set(images)],
  };
}
async function saveProduct(env, id, d) {
  const ts = nowIso();
  let pid = id, oldImgs = [];
  if (id) {
    oldImgs = (await env.DB.prepare('SELECT image_id FROM product_images WHERE product_id=?').bind(id).all()).results.map((r) => r.image_id);
    const r = await env.DB.prepare(`UPDATE products SET name=?,description=?,category_id=?,price=?,old_price=?,discount_percent=?,unit=?,min_qty=?,available=?,stock_qty=?,featured=?,is_new=?,active=?,updated_at=? WHERE id=?`)
      .bind(d.name, d.description, d.category_id, d.price, d.old_price, d.discount_percent, d.unit, d.min_qty, d.available, d.stock_qty, d.featured, d.is_new, d.active, ts, id).run();
    if (!r.meta.changes) throw new HttpError(404, 'المنتج غير موجود');
  } else {
    const r = await env.DB.prepare(`INSERT INTO products(name,description,category_id,price,old_price,discount_percent,unit,min_qty,available,stock_qty,featured,is_new,active,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`)
      .bind(d.name, d.description, d.category_id, d.price, d.old_price, d.discount_percent, d.unit, d.min_qty, d.available, d.stock_qty, d.featured, d.is_new, d.active, ts, ts).run();
    pid = r.meta.last_row_id;
  }
  await env.DB.batch([
    env.DB.prepare('DELETE FROM product_images WHERE product_id=?').bind(pid),
    ...d.images.map((iid, i) => env.DB.prepare('INSERT INTO product_images(product_id,image_id,sort_order) VALUES(?,?,?)').bind(pid, iid, i)),
  ]);
  await cleanupImages(env, oldImgs.filter((x) => !d.images.includes(x)));
  return pid;
}

// ---------- الطلبات ----------
async function adjustStock(env, orderId, sign) {
  const items = (await env.DB.prepare('SELECT product_id,qty FROM order_items WHERE order_id=? AND product_id IS NOT NULL').bind(orderId).all()).results;
  const done = [];
  for (const it of items) {
    const sql = sign > 0
      ? 'UPDATE products SET stock_qty=stock_qty+? WHERE id=? AND stock_qty IS NOT NULL'
      : 'UPDATE products SET stock_qty=stock_qty-? WHERE id=? AND stock_qty IS NOT NULL AND stock_qty>=?';
    const r = await (sign > 0 ? env.DB.prepare(sql).bind(it.qty, it.product_id) : env.DB.prepare(sql).bind(it.qty, it.product_id, it.qty)).run();
    if (sign < 0 && r.meta.changes === 0) {
      const cur = await env.DB.prepare('SELECT stock_qty FROM products WHERE id=?').bind(it.product_id).first();
      if (cur && cur.stock_qty !== null) {
        for (const d of done) await env.DB.prepare('UPDATE products SET stock_qty=stock_qty+? WHERE id=?').bind(d.qty, d.product_id).run();
        throw new HttpError(409, 'لا توجد كمية كافية في المخزون لإعادة تفعيل هذا الطلب');
      }
    } else if (r.meta.changes) done.push(it);
  }
}

async function setStatus(env, id, status) {
  if (!STATUSES.includes(status)) throw new HttpError(400, 'حالة غير صالحة');
  const o = await env.DB.prepare('SELECT id,status FROM orders WHERE id=?').bind(id).first();
  if (!o) throw new HttpError(404, 'الطلب غير موجود');
  if (o.status === status) return;
  if (status === 'cancelled') await adjustStock(env, id, +1);
  else if (o.status === 'cancelled') await adjustStock(env, id, -1);
  const ts = nowIso();
  await env.DB.batch([
    env.DB.prepare('UPDATE orders SET status=?, updated_at=? WHERE id=?').bind(status, ts, id),
    env.DB.prepare('INSERT INTO order_events(order_id,status,created_at) VALUES(?,?,?)').bind(id, status, ts),
  ]);
}

// ---------- الإحصائيات ----------
async function stats(env) {
  const today = cairoDate();
  const todayStart = cairoDayStartUtc(today);
  const [a, t, cu, pr, ca] = await Promise.all([
    env.DB.prepare(`SELECT COUNT(*) AS total,
      COALESCE(SUM(CASE WHEN status='new' THEN 1 ELSE 0 END),0) AS new_count,
      COALESCE(SUM(CASE WHEN status='completed' THEN 1 ELSE 0 END),0) AS completed,
      COALESCE(SUM(CASE WHEN status='cancelled' THEN 1 ELSE 0 END),0) AS cancelled,
      COALESCE(SUM(CASE WHEN status!='cancelled' THEN total ELSE 0 END),0) AS sales,
      COALESCE(SUM(CASE WHEN status='completed' THEN total ELSE 0 END),0) AS completed_sales FROM orders`).first(),
    env.DB.prepare('SELECT COUNT(*) AS c, COALESCE(SUM(CASE WHEN status!=\'cancelled\' THEN total ELSE 0 END),0) AS s FROM orders WHERE created_at>=?').bind(todayStart).first(),
    env.DB.prepare('SELECT COUNT(*) AS c FROM customers').first(),
    env.DB.prepare('SELECT COUNT(*) AS c FROM products').first(),
    env.DB.prepare('SELECT COUNT(*) AS c FROM categories').first(),
  ]);
  // آخر 30 يوماً
  const days = [];
  for (let i = 29; i >= 0; i--) days.push(addDays(today, -i));
  const since = cairoDayStartUtc(days[0]);
  const rows = (await env.DB.prepare('SELECT created_at,total,status FROM orders WHERE created_at>=?').bind(since).all()).results;
  const map = new Map(days.map((d) => [d, { date: d, orders: 0, sales: 0 }]));
  for (const r of rows) {
    const e = map.get(cairoDate(new Date(r.created_at)));
    if (!e) continue;
    e.orders++;
    if (r.status !== 'cancelled') e.sales = round2(e.sales + r.total);
  }
  const low = (await env.DB.prepare('SELECT id,name,stock_qty,unit FROM products WHERE active=1 AND stock_qty IS NOT NULL AND stock_qty<=5 ORDER BY stock_qty LIMIT 6').all()).results;
  return {
    cards: { total_orders: a.total, today_orders: t.c, today_sales: round2(t.s), new_orders: a.new_count, completed_orders: a.completed, cancelled_orders: a.cancelled,
      total_sales: round2(a.sales), completed_sales: round2(a.completed_sales), customers: cu.c, products: pr.c, categories: ca.c },
    daily: [...map.values()], low_stock: low,
  };
}

const like = (s) => `%${s.replace(/[%_]/g, ' ')}%`;
const pageOf = (url, def = 20) => {
  const limit = Math.min(Math.max(parseInt(url.searchParams.get('limit')) || def, 1), 100);
  const page = Math.max(parseInt(url.searchParams.get('page')) || 1, 1);
  return { limit, page, offset: (page - 1) * limit };
};

export async function adminApi(request, env, url) {
  const p = url.pathname.replace('/api/admin', ''), m = request.method;
  csrfCheck(request);
  if (p === '/login' && m === 'POST') return login(request, env);
  const admin = await currentAdmin(request, env);
  if (p === '/me' && m === 'GET') return admin ? json({ username: admin.username }) : json({ error: 'غير مسجل' }, 401);
  if (!admin) throw new HttpError(401, 'يرجى تسجيل الدخول');

  if (p === '/logout' && m === 'POST') {
    await env.DB.prepare('DELETE FROM sessions WHERE token_hash=?').bind(admin.token_hash).run();
    return json({ ok: true }, 200, { 'set-cookie': cookieHeader(request, '', 0) });
  }
  if (p === '/password' && m === 'POST') {
    const b = await readJson(request);
    const row = await env.DB.prepare('SELECT password_hash FROM admins WHERE id=?').bind(admin.id).first();
    if (!(await verifyPassword(String(b.current || ''), row.password_hash))) throw new HttpError(400, 'كلمة المرور الحالية غير صحيحة');
    const np = String(b.next || '');
    if (np.length < 8 || np.length > 128) throw new HttpError(400, 'كلمة المرور الجديدة يجب ألا تقل عن 8 أحرف');
    await env.DB.batch([
      env.DB.prepare('UPDATE admins SET password_hash=? WHERE id=?').bind(await hashPassword(np), admin.id),
      env.DB.prepare('DELETE FROM sessions WHERE admin_id=? AND token_hash!=?').bind(admin.id, admin.token_hash),
    ]);
    return json({ ok: true });
  }

  if (p === '/stats' && m === 'GET') return json(await stats(env));

  // ----- رفع الصور -----
  if (p === '/images' && m === 'POST') {
    const { buf, mime } = await readImage(request, MAX_IMG);
    const r = await env.DB.prepare('INSERT INTO images(mime,size,data) VALUES(?,?,?)').bind(mime, buf.length, bytesToBase64(buf)).run();
    return json({ id: r.meta.last_row_id, url: `/img/${r.meta.last_row_id}` }, 201);
  }
  let mm;
  if ((mm = p.match(/^\/images\/(\d+)\/thumb$/)) && m === 'PUT') {
    const id = idParam(mm[1]);
    const { buf, mime } = await readImage(request, 300 * 1024);
    const r = await env.DB.prepare('UPDATE images SET thumb=?, thumb_mime=? WHERE id=?').bind(bytesToBase64(buf), mime, id).run();
    if (!r.meta.changes) throw new HttpError(404, 'الصورة غير موجودة');
    return json({ ok: true });
  }

  // ----- الطلبات -----
  if (p === '/orders' && m === 'GET') {
    const q = url.searchParams, where = [], binds = [];
    const text = (q.get('q') || '').trim().slice(0, 80);
    if (text) { where.push('(order_no LIKE ? OR customer_name LIKE ? OR phone LIKE ? OR org LIKE ?)'); binds.push(like(text), like(text), like(text), like(text)); }
    if (STATUSES.includes(q.get('status'))) { where.push('status=?'); binds.push(q.get('status')); }
    const from = dateOrNull(q.get('from') || null, 'تاريخ البداية'), to = dateOrNull(q.get('to') || null, 'تاريخ النهاية');
    if (from) { where.push('created_at>=?'); binds.push(cairoDayStartUtc(from)); }
    if (to) { where.push('created_at<?'); binds.push(cairoDayStartUtc(addDays(to, 1))); }
    const w = where.length ? 'WHERE ' + where.join(' AND ') : '';
    const { limit, page, offset } = pageOf(url);
    const [items, total] = await Promise.all([
      env.DB.prepare(`SELECT id,order_no,customer_name,phone,org,items_count,total,status,created_at FROM orders ${w} ORDER BY id DESC LIMIT ? OFFSET ?`).bind(...binds, limit, offset).all(),
      env.DB.prepare(`SELECT COUNT(*) AS c FROM orders ${w}`).bind(...binds).first(),
    ]);
    return json({ items: items.results, total: total.c, page, pages: Math.max(1, Math.ceil(total.c / limit)) });
  }
  if ((mm = p.match(/^\/orders\/(\d+)$/))) {
    const id = idParam(mm[1]);
    if (m === 'GET') {
      const o = await env.DB.prepare('SELECT * FROM orders WHERE id=?').bind(id).first();
      if (!o) throw new HttpError(404, 'الطلب غير موجود');
      const [items, events] = await Promise.all([
        env.DB.prepare('SELECT * FROM order_items WHERE order_id=? ORDER BY id').bind(id).all(),
        env.DB.prepare('SELECT status,created_at FROM order_events WHERE order_id=? ORDER BY id').bind(id).all(),
      ]);
      return json({ order: o, items: items.results, events: events.results });
    }
    if (m === 'DELETE') {
      const o = await env.DB.prepare('SELECT status FROM orders WHERE id=?').bind(id).first();
      if (!o) throw new HttpError(404, 'الطلب غير موجود');
      if (o.status !== 'cancelled') throw new HttpError(400, 'يمكن حذف الطلبات الملغاة فقط. ألغِ الطلب أولاً.');
      await env.DB.prepare('DELETE FROM orders WHERE id=?').bind(id).run();
      return json({ ok: true });
    }
  }
  if ((mm = p.match(/^\/orders\/(\d+)\/status$/)) && m === 'POST') {
    const b = await readJson(request);
    await setStatus(env, idParam(mm[1]), b.status);
    return json({ ok: true });
  }

  // ----- المنتجات -----
  if (p === '/products' && m === 'GET') {
    const q = url.searchParams, where = [], binds = [];
    const text = (q.get('q') || '').trim().slice(0, 80);
    if (text) { where.push('p.name LIKE ?'); binds.push(like(text)); }
    if (q.get('category')) { where.push('p.category_id=?'); binds.push(idParam(q.get('category'))); }
    if (q.get('state') === 'hidden') where.push('p.active=0');
    if (q.get('state') === 'low') where.push('p.stock_qty IS NOT NULL AND p.stock_qty<=5');
    const w = where.length ? 'WHERE ' + where.join(' AND ') : '';
    const { limit, page, offset } = pageOf(url);
    const [items, total] = await Promise.all([
      env.DB.prepare(`${PRODUCT_SELECT} ${w} ORDER BY p.id DESC LIMIT ? OFFSET ?`).bind(...productBinds(), ...binds, limit, offset).all(),
      env.DB.prepare(`SELECT COUNT(*) AS c FROM products p ${w}`).bind(...binds).first(),
    ]);
    return json({ items: items.results.map((r) => ({ ...shapeProduct(r), raw_price: r.price, old_price: r.old_price, active: !!r.active, available_flag: !!r.available })),
      total: total.c, page, pages: Math.max(1, Math.ceil(total.c / limit)) });
  }
  if (p === '/products' && m === 'POST') {
    const id = await saveProduct(env, null, await readProductBody(env, await readJson(request)));
    return json({ id }, 201);
  }
  if ((mm = p.match(/^\/products\/(\d+)$/))) {
    const id = idParam(mm[1]);
    if (m === 'GET') {
      const r = await env.DB.prepare('SELECT * FROM products WHERE id=?').bind(id).first();
      if (!r) throw new HttpError(404, 'المنتج غير موجود');
      const imgs = (await env.DB.prepare('SELECT image_id FROM product_images WHERE product_id=? ORDER BY sort_order,id').bind(id).all()).results.map((x) => x.image_id);
      return json({ product: { ...r, images: imgs } });
    }
    if (m === 'PUT') { await saveProduct(env, id, await readProductBody(env, await readJson(request))); return json({ ok: true }); }
    if (m === 'DELETE') {
      const imgs = (await env.DB.prepare('SELECT image_id FROM product_images WHERE product_id=?').bind(id).all()).results.map((x) => x.image_id);
      const r = await env.DB.prepare('DELETE FROM products WHERE id=?').bind(id).run();
      if (!r.meta.changes) throw new HttpError(404, 'المنتج غير موجود');
      await cleanupImages(env, imgs);
      return json({ ok: true });
    }
  }
  if ((mm = p.match(/^\/products\/(\d+)\/toggle$/)) && m === 'POST') {
    const b = await readJson(request);
    const field = { active: 'active', featured: 'featured', is_new: 'is_new', available: 'available' }[b.field];
    if (!field) throw new HttpError(400, 'حقل غير صالح');
    await env.DB.prepare(`UPDATE products SET ${field}=?, updated_at=? WHERE id=?`).bind(bool(b.value), nowIso(), idParam(mm[1])).run();
    return json({ ok: true });
  }

  // ----- الأقسام -----
  if (p === '/categories' && m === 'GET') {
    const r = await env.DB.prepare(`SELECT c.*, (SELECT COUNT(*) FROM products p WHERE p.category_id=c.id) AS products_count FROM categories c ORDER BY sort_order, id`).all();
    return json({ items: r.results });
  }
  const readCat = async (b) => {
    const image_id = imgId(b.image_id);
    if (image_id) await checkImageIds(env, [image_id]);
    return { name: str(b.name, { required: true, max: 100, label: 'اسم القسم' }), description: str(b.description, { max: 500 }), image_id,
      sort_order: num(b.sort_order ?? 0, { min: -9999, max: 9999, int: true, label: 'الترتيب' }), active: bool(b.active) };
  };
  if (p === '/categories' && m === 'POST') {
    const d = await readCat(await readJson(request));
    const mx = await env.DB.prepare('SELECT COALESCE(MAX(sort_order),0)+1 AS n FROM categories').first();
    const r = await env.DB.prepare('INSERT INTO categories(name,description,image_id,sort_order,active) VALUES(?,?,?,?,?)').bind(d.name, d.description, d.image_id, d.sort_order || mx.n, d.active).run();
    return json({ id: r.meta.last_row_id }, 201);
  }
  if ((mm = p.match(/^\/categories\/(\d+)$/))) {
    const id = idParam(mm[1]);
    if (m === 'PUT') {
      const d = await readCat(await readJson(request));
      const old = await env.DB.prepare('SELECT image_id FROM categories WHERE id=?').bind(id).first();
      if (!old) throw new HttpError(404, 'القسم غير موجود');
      await env.DB.prepare('UPDATE categories SET name=?,description=?,image_id=?,sort_order=?,active=? WHERE id=?').bind(d.name, d.description, d.image_id, d.sort_order, d.active, id).run();
      if (old.image_id && old.image_id !== d.image_id) await cleanupImages(env, [old.image_id]);
      return json({ ok: true });
    }
    if (m === 'DELETE') {
      const old = await env.DB.prepare('SELECT image_id FROM categories WHERE id=?').bind(id).first();
      if (!old) throw new HttpError(404, 'القسم غير موجود');
      await env.DB.prepare('DELETE FROM categories WHERE id=?').bind(id).run(); // المنتجات تبقى بدون قسم
      if (old.image_id) await cleanupImages(env, [old.image_id]);
      return json({ ok: true });
    }
  }
  if (p === '/categories/reorder' && m === 'POST') {
    const b = await readJson(request);
    const ids = Array.isArray(b.ids) ? b.ids.map(idParam) : [];
    await env.DB.batch(ids.map((id, i) => env.DB.prepare('UPDATE categories SET sort_order=? WHERE id=?').bind(i + 1, id)));
    return json({ ok: true });
  }

  // ----- العروض -----
  if (p === '/offers' && m === 'GET') {
    const today = cairoDate();
    const r = await env.DB.prepare(`SELECT o.*, p.name AS product_name, p.price AS product_price, p.unit FROM offers o JOIN products p ON p.id=o.product_id ORDER BY o.id DESC`).all();
    return json({ items: r.results.map((o) => ({ ...o, running: !!o.active && (!o.starts_at || o.starts_at <= today) && (!o.ends_at || o.ends_at >= today) })) });
  }
  const readOffer = async (b) => {
    const product_id = idParam(b.product_id);
    const prod = await env.DB.prepare('SELECT price FROM products WHERE id=?').bind(product_id).first();
    if (!prod) throw new HttpError(400, 'المنتج غير موجود');
    let offer_price = num(b.offer_price, { min: 0.01, max: 1e8, label: 'السعر بعد الخصم', required: false });
    const pct = num(b.discount_percent, { min: 1, max: 99, label: 'نسبة الخصم', required: false });
    if (offer_price == null && pct == null) throw new HttpError(400, 'حدد السعر بعد الخصم أو نسبة الخصم');
    if (offer_price == null) offer_price = round2(prod.price * (1 - pct / 100));
    if (offer_price >= prod.price) throw new HttpError(400, 'سعر العرض يجب أن يكون أقل من سعر الجملة الحالي');
    const starts_at = dateOrNull(b.starts_at, 'تاريخ البداية'), ends_at = dateOrNull(b.ends_at, 'تاريخ النهاية');
    if (starts_at && ends_at && ends_at < starts_at) throw new HttpError(400, 'تاريخ النهاية قبل تاريخ البداية');
    return { product_id, title: str(b.title, { max: 120 }), offer_price, discount_percent: Math.round((1 - offer_price / prod.price) * 100), starts_at, ends_at, active: bool(b.active) };
  };
  if (p === '/offers' && m === 'POST') {
    const d = await readOffer(await readJson(request));
    const r = await env.DB.prepare('INSERT INTO offers(product_id,title,offer_price,discount_percent,starts_at,ends_at,active) VALUES(?,?,?,?,?,?,?)').bind(d.product_id, d.title, d.offer_price, d.discount_percent, d.starts_at, d.ends_at, d.active).run();
    return json({ id: r.meta.last_row_id }, 201);
  }
  if ((mm = p.match(/^\/offers\/(\d+)$/))) {
    const id = idParam(mm[1]);
    if (m === 'PUT') {
      const d = await readOffer(await readJson(request));
      const r = await env.DB.prepare('UPDATE offers SET product_id=?,title=?,offer_price=?,discount_percent=?,starts_at=?,ends_at=?,active=? WHERE id=?').bind(d.product_id, d.title, d.offer_price, d.discount_percent, d.starts_at, d.ends_at, d.active, id).run();
      if (!r.meta.changes) throw new HttpError(404, 'العرض غير موجود');
      return json({ ok: true });
    }
    if (m === 'DELETE') { await env.DB.prepare('DELETE FROM offers WHERE id=?').bind(id).run(); return json({ ok: true }); }
  }
  if ((mm = p.match(/^\/offers\/(\d+)\/toggle$/)) && m === 'POST') {
    const b = await readJson(request);
    await env.DB.prepare('UPDATE offers SET active=? WHERE id=?').bind(bool(b.value), idParam(mm[1])).run();
    return json({ ok: true });
  }
  if (p === '/product-options' && m === 'GET') {
    const r = await env.DB.prepare('SELECT id,name,price,unit FROM products ORDER BY name COLLATE NOCASE LIMIT 2000').all();
    return json({ items: r.results });
  }

  // ----- العملاء -----
  if (p === '/customers' && m === 'GET') {
    const text = (url.searchParams.get('q') || '').trim().slice(0, 80);
    const { limit, page, offset } = pageOf(url);
    const w = text ? 'WHERE c.name LIKE ? OR c.phone LIKE ? OR c.org LIKE ?' : '';
    const b = text ? [like(text), like(text), like(text)] : [];
    const [items, total] = await Promise.all([
      env.DB.prepare(`SELECT c.*, (SELECT COUNT(*) FROM orders o WHERE o.customer_id=c.id) AS orders_count,
        (SELECT COALESCE(SUM(total),0) FROM orders o WHERE o.customer_id=c.id AND o.status!='cancelled') AS total_spent,
        (SELECT MAX(created_at) FROM orders o WHERE o.customer_id=c.id) AS last_order FROM customers c ${w} ORDER BY total_spent DESC, c.id DESC LIMIT ? OFFSET ?`).bind(...b, limit, offset).all(),
      env.DB.prepare(`SELECT COUNT(*) AS c FROM customers c ${w}`).bind(...b).first(),
    ]);
    return json({ items: items.results, total: total.c, page, pages: Math.max(1, Math.ceil(total.c / limit)) });
  }
  if ((mm = p.match(/^\/customers\/(\d+)$/)) && m === 'GET') {
    const id = idParam(mm[1]);
    const c = await env.DB.prepare('SELECT * FROM customers WHERE id=?').bind(id).first();
    if (!c) throw new HttpError(404, 'العميل غير موجود');
    const o = await env.DB.prepare('SELECT id,order_no,total,status,items_count,created_at FROM orders WHERE customer_id=? ORDER BY id DESC LIMIT 200').bind(id).all();
    return json({ customer: c, orders: o.results });
  }

  // ----- الإعدادات -----
  if (p === '/settings' && m === 'GET') return json({ settings: await getSettings(env) });
  if (p === '/settings' && m === 'PUT') {
    const b = await readJson(request);
    const before = await getSettings(env);
    const updates = [];
    for (const k of SETTING_KEYS) {
      if (!(k in b)) continue;
      let v = typeof b[k] === 'string' ? b[k].trim() : b[k] == null ? '' : String(b[k]);
      if (v.length > 6000) throw new HttpError(400, 'أحد الحقول طويل جداً');
      if (SETTING_IMAGE_KEYS.includes(k)) { if (v) { v = String(idParam(v)); await checkImageIds(env, [Number(v)]); } }
      else if (k === 'banners') {
        let arr; try { arr = JSON.parse(v || '[]'); } catch { throw new HttpError(400, 'بنرات غير صالحة'); }
        arr = (Array.isArray(arr) ? arr : []).map(Number).filter((n) => Number.isInteger(n) && n > 0).slice(0, 8);
        await checkImageIds(env, arr); v = JSON.stringify(arr);
      } else if (k === 'features') {
        let arr; try { arr = JSON.parse(v || '[]'); } catch { throw new HttpError(400, 'المميزات غير صالحة'); }
        arr = (Array.isArray(arr) ? arr : []).slice(0, 8).map((f) => ({ t: str(f?.t, { max: 80 }), d: str(f?.d, { max: 300 }) })).filter((f) => f.t);
        v = JSON.stringify(arr);
      } else if (['delivery_enabled', 'pickup_enabled', 'store_open'].includes(k)) v = bool(v) ? '1' : '0';
      else if (['delivery_fee', 'free_delivery_min', 'min_order_total'].includes(k)) v = String(num(v || 0, { min: 0, max: 1e7, label: 'قيمة الإعداد' }));
      else if (['hero_height_desktop', 'hero_height_mobile'].includes(k)) v = String(num(v, { min: 30, max: 100, int: true, label: 'ارتفاع الواجهة' }));
      else if (k === 'hero_overlay') v = String(num(v, { min: 0, max: 85, int: true, label: 'شدة التعتيم' }));
      else if (k === 'hero_fit') v = v === 'contain' ? 'contain' : 'cover';
      else if (k.startsWith('hero_pos_')) { if (!/^\d{1,3},\d{1,3}$/.test(v)) v = '50,50'; }
      else if (k === 'whatsapp' || k === 'phone') v = v.replace(/[^\d+\s-]/g, '').slice(0, 20);
      else if (['facebook', 'instagram', 'tiktok', 'youtube', 'x_twitter'].includes(k)) { if (v && !/^https?:\/\//i.test(v)) throw new HttpError(400, 'رابط التواصل الاجتماعي يجب أن يبدأ بـ https://'); }
      updates.push([k, v]);
    }
    if (updates.length) {
      await env.DB.batch(updates.map(([k, v]) => env.DB.prepare('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').bind(k, v)));
    }
    const oldIds = [];
    for (const [k] of updates) {
      if (SETTING_IMAGE_KEYS.includes(k) && before[k]) oldIds.push(Number(before[k]));
      if (k === 'banners') { try { oldIds.push(...JSON.parse(before.banners || '[]').map(Number)); } catch { /* ignore */ } }
    }
    await cleanupImages(env, oldIds);
    return json({ ok: true });
  }

  throw new HttpError(404, 'المسار غير موجود');
}
