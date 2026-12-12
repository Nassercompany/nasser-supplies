// واجهات المتجر العامة
import { HttpError, json, getSettings, str, num, normPhone, readJson, nowIso, randomHex, round2, rateCheck, rateHit, clientIp,
  base64ToBytes, STATUS_LABELS, idParam } from './lib.js';
import { PRODUCT_SELECT, PUBLIC_WHERE, productBinds, shapeProduct, priceItems, deliveryFor } from './pricing.js';

const cacheShort = { 'cache-control': 'public, max-age=15' };

async function listProducts(env, { where = '', binds = [], order = 'p.id DESC', limit = 12, offset = 0 }) {
  const sql = `${PRODUCT_SELECT} WHERE ${PUBLIC_WHERE} ${where ? 'AND ' + where : ''} ORDER BY ${order} LIMIT ? OFFSET ?`;
  const { results } = await env.DB.prepare(sql).bind(...productBinds(), ...binds, limit, offset).all();
  return results.map(shapeProduct);
}

function publicSettings(s) { return s; } // لا توجد أسرار في جدول الإعدادات؛ كلها بيانات عامة للمتجر

export async function serveImage(request, env, id, thumb) {
  const cache = caches.default;
  const cacheKey = new Request(new URL(request.url).origin + `/img/${id}${thumb ? '/t' : ''}`);
  const hit = await cache.match(cacheKey);
  if (hit) return hit;
  const row = await env.DB.prepare('SELECT mime, data, thumb, thumb_mime FROM images WHERE id=?').bind(id).first();
  if (!row) return new Response('Not found', { status: 404 });
  const useThumb = thumb && row.thumb;
  const res = new Response(base64ToBytes(useThumb ? row.thumb : row.data), {
    headers: {
      'content-type': useThumb ? row.thumb_mime || row.mime : row.mime,
      'cache-control': 'public, max-age=31536000, immutable',
      'x-content-type-options': 'nosniff',
    },
  });
  await cache.put(cacheKey, res.clone());
  return res;
}

export async function publicApi(request, env, url) {
  const p = url.pathname, m = request.method;

  if (p === '/api/home' && m === 'GET') {
    const [settings, cats, offers, featured, latest, count] = await Promise.all([
      getSettings(env),
      env.DB.prepare(`SELECT c.id,c.name,c.description,c.image_id,
          (SELECT COUNT(*) FROM products p WHERE p.category_id=c.id AND p.active=1) AS products_count
          FROM categories c WHERE c.active=1 ORDER BY c.sort_order, c.id`).all(),
      listProducts(env, { where: '(offer_price IS NOT NULL OR (p.old_price IS NOT NULL AND p.old_price>p.price))', order: 'p.id DESC', limit: 12 }),
      listProducts(env, { where: 'p.featured=1', limit: 12 }),
      listProducts(env, { limit: 12 }),
      env.DB.prepare('SELECT COUNT(*) AS c FROM products WHERE active=1').first(),
    ]);
    return json({ settings: publicSettings(settings), categories: cats.results, offers, featured, latest, products_total: count.c }, 200, cacheShort);
  }

  if (p === '/api/settings' && m === 'GET') return json({ settings: publicSettings(await getSettings(env)) }, 200, cacheShort);

  if (p === '/api/products' && m === 'GET') {
    const q = url.searchParams, where = [], binds = [];
    const text = (q.get('q') || '').trim().slice(0, 80);
    if (text) { where.push('(p.name LIKE ? OR p.description LIKE ?)'); binds.push(`%${text}%`, `%${text}%`); }
    if (q.get('category')) { where.push('p.category_id=?'); binds.push(idParam(q.get('category'))); }
    if (q.get('min')) { where.push('COALESCE(offer_price,p.price)>=?'); binds.push(num(q.get('min'), { min: 0, label: 'السعر' })); }
    if (q.get('max')) { where.push('COALESCE(offer_price,p.price)<=?'); binds.push(num(q.get('max'), { min: 0, label: 'السعر' })); }
    if (q.get('offers') === '1') where.push('(offer_price IS NOT NULL OR (p.old_price IS NOT NULL AND p.old_price>p.price))');
    if (q.get('featured') === '1') where.push('p.featured=1');
    if (q.get('new') === '1') where.push('p.is_new=1');
    const orders = { newest: 'p.id DESC', price_asc: 'COALESCE(offer_price,p.price) ASC', price_desc: 'COALESCE(offer_price,p.price) DESC', name: 'p.name COLLATE NOCASE ASC' };
    const order = orders[q.get('sort')] || orders.newest;
    const limit = Math.min(Math.max(parseInt(q.get('limit')) || 24, 1), 48);
    const page = Math.max(parseInt(q.get('page')) || 1, 1);
    const w = where.join(' AND ');
    const [items, total] = await Promise.all([
      listProducts(env, { where: w, binds, order, limit, offset: (page - 1) * limit }),
      env.DB.prepare(`SELECT COUNT(*) AS c FROM (${PRODUCT_SELECT} WHERE ${PUBLIC_WHERE} ${w ? 'AND ' + w : ''})`).bind(...productBinds(), ...binds).first(),
    ]);
    return json({ items, total: total.c, page, pages: Math.max(1, Math.ceil(total.c / limit)) }, 200, cacheShort);
  }

  let mm;
  if ((mm = p.match(/^\/api\/products\/(\d+)$/)) && m === 'GET') {
    const id = idParam(mm[1]);
    const r = await env.DB.prepare(`${PRODUCT_SELECT} WHERE p.id=? AND ${PUBLIC_WHERE}`).bind(...productBinds(), id).first();
    if (!r) throw new HttpError(404, 'المنتج غير موجود');
    const imgs = await env.DB.prepare('SELECT image_id FROM product_images WHERE product_id=? ORDER BY sort_order,id').bind(id).all();
    const related = r.category_id ? await listProducts(env, { where: 'p.category_id=? AND p.id!=?', binds: [r.category_id, id], limit: 4 }) : [];
    return json({ product: { ...shapeProduct(r), images: imgs.results.map((x) => x.image_id) }, related }, 200, cacheShort);
  }

  if (p === '/api/quote' && m === 'POST') {
    const b = await readJson(request);
    const settings = await getSettings(env);
    const { lines, subtotal, ok } = await priceItems(env, b.items, false);
    const method = b.method === 'pickup' ? 'pickup' : 'delivery';
    const delivery_fee = deliveryFor(settings, method, subtotal);
    return json({ lines, subtotal, delivery_fee, total: round2(subtotal + delivery_fee), ok });
  }

  if (p === '/api/orders' && m === 'POST') return createOrder(request, env);
  if (p === '/api/orders/track' && m === 'POST') return trackOrder(request, env);

  throw new HttpError(404, 'المسار غير موجود');
}

async function createOrder(request, env) {
  const ip = clientIp(request);
  await rateCheck(env, 'order', ip, 10, 10);
  const b = await readJson(request);
  const settings = await getSettings(env);
  if (settings.store_open !== '1') throw new HttpError(403, 'استقبال الطلبات متوقف مؤقتاً. يرجى التواصل معنا هاتفياً.');

  const idem = str(b.idempotency_key, { min: 8, max: 80, label: 'مفتاح الطلب' });
  const existing = await env.DB.prepare('SELECT order_no,total,status FROM orders WHERE idem_key=?').bind(idem).first();
  if (existing) return json({ order_no: existing.order_no, total: existing.total, status: existing.status, duplicate: true });

  const c = b.customer || {};
  const name = str(c.name, { min: 2, max: 120, label: 'اسم العميل' });
  const phone = normPhone(c.phone);
  const org = str(c.org, { max: 150 });
  const notes = str(c.notes, { max: 1000 });
  const method = b.method === 'pickup' ? 'pickup' : 'delivery';
  if (method === 'delivery' && settings.delivery_enabled !== '1') throw new HttpError(400, 'التوصيل غير متاح حالياً، اختر الاستلام من الشركة');
  if (method === 'pickup' && settings.pickup_enabled !== '1') throw new HttpError(400, 'الاستلام من الشركة غير متاح حالياً');
  const address = str(c.address, { max: 500, min: method === 'delivery' ? 5 : 0, label: 'العنوان' });

  const { lines, subtotal } = await priceItems(env, b.items, true);
  const minTotal = Number(settings.min_order_total) || 0;
  if (subtotal < minTotal) throw new HttpError(400, `الحد الأدنى لإجمالي الطلب ${minTotal} ${settings.currency}`);
  const delivery_fee = deliveryFor(settings, method, subtotal);
  const total = round2(subtotal + delivery_fee);

  // خصم المخزون بشرط كفاية الكمية، مع التراجع عند الفشل
  const taken = [];
  try {
    for (const l of lines) {
      const r = await env.DB.prepare('UPDATE products SET stock_qty=stock_qty-? WHERE id=? AND stock_qty IS NOT NULL AND stock_qty>=?').bind(l.qty, l.product_id, l.qty).run();
      if (r.meta.changes > 0) taken.push(l);
      else {
        const cur = await env.DB.prepare('SELECT stock_qty FROM products WHERE id=?').bind(l.product_id).first();
        if (cur && cur.stock_qty !== null) throw new HttpError(409, `${l.name}: الكمية المتاحة غير كافية`);
      }
    }
    const ts = nowIso();
    await env.DB.prepare(`INSERT INTO customers(name,phone,org,address,created_at,updated_at) VALUES(?,?,?,?,?,?)
      ON CONFLICT(phone) DO UPDATE SET name=excluded.name, org=CASE WHEN excluded.org!='' THEN excluded.org ELSE customers.org END,
      address=CASE WHEN excluded.address!='' THEN excluded.address ELSE customers.address END, updated_at=excluded.updated_at`)
      .bind(name, phone, org, address, ts, ts).run();
    const cust = await env.DB.prepare('SELECT id FROM customers WHERE phone=?').bind(phone).first();

    let orderId = null, orderNo = '';
    for (let i = 0; i < 6 && !orderId; i++) {
      const d = new Date();
      const rnd = String(crypto.getRandomValues(new Uint32Array(1))[0] % 100000).padStart(5, '0');
      orderNo = `NS-${String(d.getUTCFullYear()).slice(2)}${String(d.getUTCMonth() + 1).padStart(2, '0')}${String(d.getUTCDate()).padStart(2, '0')}-${rnd}`;
      try {
        const r = await env.DB.prepare(`INSERT INTO orders(order_no,idem_key,customer_id,customer_name,phone,org,address,notes,method,subtotal,delivery_fee,total,items_count,status,created_at,updated_at)
          VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,'new',?,?)`)
          .bind(orderNo, idem, cust.id, name, phone, org, address, notes, method, subtotal, delivery_fee, total, lines.length, ts, ts).run();
        orderId = r.meta.last_row_id;
      } catch (e) {
        if (String(e.message).includes('idem_key')) {
          const dup = await env.DB.prepare('SELECT order_no,total,status FROM orders WHERE idem_key=?').bind(idem).first();
          // طلب مكرر متزامن: نعيد الطلب الأصلي ونُرجع المخزون المخصوم هنا
          for (const l of taken) await env.DB.prepare('UPDATE products SET stock_qty=stock_qty+? WHERE id=? AND stock_qty IS NOT NULL').bind(l.qty, l.product_id).run();
          return json({ order_no: dup.order_no, total: dup.total, status: dup.status, duplicate: true });
        }
        if (!String(e.message).includes('order_no')) throw e;
      }
    }
    if (!orderId) throw new HttpError(500, 'تعذر إنشاء رقم الطلب، حاول مرة أخرى');
    await env.DB.batch([
      ...lines.map((l) => env.DB.prepare('INSERT INTO order_items(order_id,product_id,name,unit,price,qty,line_total) VALUES(?,?,?,?,?,?,?)')
        .bind(orderId, l.product_id, l.name, l.unit, l.price, l.qty, l.line_total)),
      env.DB.prepare('INSERT INTO order_events(order_id,status,created_at) VALUES(?,?,?)').bind(orderId, 'new', ts),
    ]);
    await rateHit(env, 'order', ip);
    return json({ order_no: orderNo, total, status: 'new' }, 201);
  } catch (e) {
    for (const l of taken) await env.DB.prepare('UPDATE products SET stock_qty=stock_qty+? WHERE id=? AND stock_qty IS NOT NULL').bind(l.qty, l.product_id).run();
    throw e;
  }
}

async function trackOrder(request, env) {
  const ip = clientIp(request);
  await rateCheck(env, 'track', ip, 15, 10);
  const b = await readJson(request);
  const no = str(b.order_no, { min: 3, max: 40, label: 'رقم الطلب' }).toUpperCase();
  const phone = normPhone(b.phone);
  const o = await env.DB.prepare('SELECT id,order_no,customer_name,method,subtotal,delivery_fee,total,status,created_at FROM orders WHERE order_no=? AND phone=?').bind(no, phone).first();
  if (!o) { await rateHit(env, 'track', ip); throw new HttpError(404, 'لم يتم العثور على طلب بهذه البيانات. تأكد من رقم الطلب ورقم الهاتف.'); }
  const [items, events] = await Promise.all([
    env.DB.prepare('SELECT name,unit,price,qty,line_total FROM order_items WHERE order_id=? ORDER BY id').bind(o.id).all(),
    env.DB.prepare('SELECT status,created_at FROM order_events WHERE order_id=? ORDER BY id').bind(o.id).all(),
  ]);
  delete o.id;
  return json({ order: { ...o, status_label: STATUS_LABELS[o.status] }, items: items.results, events: events.results });
}
