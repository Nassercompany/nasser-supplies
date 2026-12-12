// اختبار شامل للـ API باستخدام SQLite محلي يحاكي D1 (يتطلب Node 22+)
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import worker from '../src/index.js';

class Stmt {
  constructor(db, sql, params = []) { this.db = db; this.sql = sql; this.params = params; }
  bind(...p) { return new Stmt(this.db, this.sql, p); }
  _run() { const s = this.db.prepare(this.sql); return s; }
  async first() { return this._run().get(...this.params) ?? null; }
  async all() { return { results: this._run().all(...this.params), meta: {} }; }
  async run() { const r = this._run().run(...this.params); return { meta: { changes: Number(r.changes), last_row_id: Number(r.lastInsertRowid) } }; }
}
const sqlite = new DatabaseSync(':memory:');
sqlite.exec('PRAGMA foreign_keys=ON;');
sqlite.exec(readFileSync(new URL('../schema.sql', import.meta.url), 'utf8'));
const DB = {
  prepare: (sql) => new Stmt(sqlite, sql),
  async batch(stmts) { sqlite.exec('BEGIN'); try { const out = []; for (const s of stmts) out.push(await s.run()); sqlite.exec('COMMIT'); return out; } catch (e) { sqlite.exec('ROLLBACK'); throw e; } },
};
globalThis.caches = { default: { match: async () => undefined, put: async () => {} } };
const env = { DB, ADMIN_USERNAME: 'admin', ADMIN_PASSWORD: 'Str0ng-Pass-123', ASSETS: { fetch: async () => new Response('<html></html>') } };

let cookie = '';
async function call(method, path, body, { admin = true, raw, headers = {} } = {}) {
  const h = { ...headers };
  if (admin) { h['x-requested-with'] = 'nasser-admin'; if (cookie) h.cookie = cookie; }
  let b;
  if (raw) b = raw; else if (body !== undefined) { b = JSON.stringify(body); h['content-type'] = 'application/json'; }
  const res = await worker.fetch(new Request('http://localhost' + path, { method, headers: h, body: b }), env);
  const set = res.headers.get('set-cookie');
  if (set) cookie = set.split(';')[0];
  let data = null; const ct = res.headers.get('content-type') || '';
  if (ct.includes('json')) data = await res.json();
  return { status: res.status, data, res };
}
const ok = (name) => console.log('✓', name);

// 1) الحماية
let r = await call('GET', '/api/admin/stats'); assert.equal(r.status, 401); ok('الإحصائيات مرفوضة بدون تسجيل');
r = await call('POST', '/api/admin/login', { username: 'admin', password: 'wrong' }); assert.equal(r.status, 401); ok('كلمة مرور خاطئة مرفوضة');
r = await call('POST', '/api/admin/login', { username: 'admin', password: 'Str0ng-Pass-123' }, { admin: false }); assert.equal(r.status, 403); ok('CSRF: رفض بدون ترويسة');
r = await call('POST', '/api/admin/login', { username: 'admin', password: 'Str0ng-Pass-123' }); assert.equal(r.status, 200); assert.ok(cookie.startsWith('nsid=')); ok('تسجيل الدخول');
const hash = sqlite.prepare('SELECT password_hash FROM admins').get().password_hash; assert.ok(hash.startsWith('pbkdf2$100000$')); ok('كلمة المرور مخزنة بـ PBKDF2');
r = await call('GET', '/api/admin/me'); assert.equal(r.data.username, 'admin');

// 2) الصور
const png = Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=='), (c) => c.charCodeAt(0));
r = await call('POST', '/api/admin/images', undefined, { raw: new Uint8Array([1, 2, 3, 4]) }); assert.equal(r.status, 400); ok('رفض ملف ليس صورة');
r = await call('POST', '/api/admin/images', undefined, { raw: png }); assert.equal(r.status, 201); const img1 = r.data.id;
r = await call('POST', '/api/admin/images', undefined, { raw: png }); const img2 = r.data.id;
r = await call('PUT', `/api/admin/images/${img1}/thumb`, undefined, { raw: png }); assert.equal(r.status, 200);
r = await call('GET', `/img/${img1}`, undefined, { admin: false }); assert.equal(r.res.headers.get('content-type'), 'image/png'); assert.equal((await r.res.arrayBuffer()).byteLength, png.length); ok('رفع الصور وعرضها');

// 3) الأقسام والمنتجات
r = await call('POST', '/api/admin/categories', { name: 'زيوت', active: true, image_id: img2 }); assert.equal(r.status, 201); const cat = r.data.id;
r = await call('POST', '/api/admin/products', { name: '' , price: 5}); assert.equal(r.status, 400);
r = await call('POST', '/api/admin/products', { name: 'زيت عباد الشمس 18 لتر', category_id: cat, price: 800, old_price: 1000, unit: 'جركن', min_qty: 2, available: true, stock_qty: 10, featured: true, is_new: true, active: true, images: [img1] });
assert.equal(r.status, 201); const p1 = r.data.id;
r = await call('POST', '/api/admin/products', { name: 'أرز مصري', category_id: cat, price: 30, unit: 'كيلو', min_qty: 1, available: true, active: true });
const p2 = r.data.id;
r = await call('POST', '/api/admin/products', { name: 'مخفي', price: 5, active: false, available: true }); const p3 = r.data.id;
r = await call('GET', `/api/admin/products/${p1}`); assert.equal(r.data.product.discount_percent, 20); ok('إضافة المنتجات + حساب الخصم');
r = await call('PUT', `/api/admin/products/${p2}`, { name: 'أرز مصري فاخر', category_id: cat, price: 32, unit: 'كيلو', min_qty: 5, available: true, active: true }); assert.equal(r.status, 200);
r = await call('GET', '/api/products', undefined, { admin: false }); assert.equal(r.data.total, 2); assert.ok(!r.data.items.find((x) => x.id === p3)); ok('المنتجات المخفية لا تظهر للعامة');
r = await call('GET', '/api/products?q=أرز&min=10&max=100', undefined, { admin: false }); assert.equal(r.data.total, 1); ok('البحث والفلترة بالسعر');
r = await call('GET', '/api/products?offers=1', undefined, { admin: false }); assert.equal(r.data.total, 1);

// 4) العروض
const today = new Date().toISOString().slice(0, 10);
r = await call('POST', '/api/admin/offers', { product_id: p2, offer_price: 40 }); assert.equal(r.status, 400); ok('رفض عرض سعره أعلى من السعر');
r = await call('POST', '/api/admin/offers', { product_id: p2, discount_percent: 25, starts_at: '2020-01-01', ends_at: '2099-01-01', active: true }); assert.equal(r.status, 201); const off = r.data.id;
r = await call('GET', `/api/products/${p2}`, undefined, { admin: false }); assert.equal(r.data.product.price, 24); assert.equal(r.data.product.discount, 25); assert.ok(r.data.product.on_offer);
r = await call('POST', `/api/admin/offers/${off}/toggle`, { value: false }); r = await call('GET', `/api/products/${p2}`, undefined, { admin: false }); assert.equal(r.data.product.price, 32); ok('العروض وإيقافها');
await call('POST', `/api/admin/offers/${off}/toggle`, { value: true });
r = await call('GET', '/api/home', undefined, { admin: false }); assert.equal(r.data.offers.length, 2); assert.equal(r.data.featured.length, 1); assert.equal(r.data.categories.length, 1); ok('الصفحة الرئيسية');

// 5) الطلبات
const order = (over = {}) => ({ idempotency_key: 'key-' + Math.random().toString(36).slice(2), method: 'delivery',
  customer: { name: 'مطعم الأمل', phone: '٠١٠١٢٣٤٥٦٧٨', org: 'مطعم الأمل', address: 'المنصورة - شارع الجمهورية', notes: '' },
  items: [{ product_id: p1, qty: 3 }, { product_id: p2, qty: 10 }], ...over });
r = await call('POST', '/api/orders', order({ items: [{ product_id: p1, qty: 1 }] }), { admin: false }); assert.equal(r.status, 409); ok('رفض أقل من الحد الأدنى');
r = await call('POST', '/api/orders', order({ items: [{ product_id: p1, qty: 11 }] }), { admin: false }); assert.equal(r.status, 409); ok('رفض أكبر من المخزون');
r = await call('POST', '/api/orders', order({ items: [{ product_id: p3, qty: 1 }] }), { admin: false }); assert.equal(r.status, 409); ok('رفض منتج مخفي');
const body = order(); r = await call('POST', '/api/orders', { ...body, items: [{ product_id: p1, qty: 3, price: 1 }, { product_id: p2, qty: 10, price: 1 }] }, { admin: false });
assert.equal(r.status, 201); assert.equal(r.data.total, 800 * 3 + 24 * 10); const no = r.data.order_no; ok('إنشاء الطلب بأسعار السيرفر (تجاهل أسعار العميل)');
r = await call('POST', '/api/orders', { ...body }, { admin: false }); assert.equal(r.data.duplicate, true); assert.equal(r.data.order_no, no); ok('منع تكرار الطلب');
assert.equal(sqlite.prepare('SELECT stock_qty FROM products WHERE id=?').get(p1).stock_qty, 7); ok('خصم المخزون');
r = await call('POST', '/api/orders/track', { order_no: no, phone: '01012345678' }, { admin: false }); assert.equal(r.status, 200); assert.equal(r.data.items.length, 2);
r = await call('POST', '/api/orders/track', { order_no: no, phone: '01099999999' }, { admin: false }); assert.equal(r.status, 404); ok('تتبع الطلب بالرقم والهاتف');
r = await call('GET', '/api/admin/orders?q=الأمل&status=new'); assert.equal(r.data.total, 1); const oid = r.data.items[0].id;
r = await call('POST', `/api/admin/orders/${oid}/status`, { status: 'preparing' }); assert.equal(r.status, 200);
r = await call('POST', `/api/orders/track`, { order_no: no, phone: '01012345678' }, { admin: false }); assert.equal(r.data.order.status, 'preparing'); assert.equal(r.data.events.length, 2);
r = await call('DELETE', `/api/admin/orders/${oid}`); assert.equal(r.status, 400);
r = await call('POST', `/api/admin/orders/${oid}/status`, { status: 'cancelled' });
assert.equal(sqlite.prepare('SELECT stock_qty FROM products WHERE id=?').get(p1).stock_qty, 10); ok('تحديث الحالات + إرجاع المخزون عند الإلغاء');
r = await call('POST', `/api/admin/orders/${oid}/status`, { status: 'completed' }); assert.equal(sqlite.prepare('SELECT stock_qty FROM products WHERE id=?').get(p1).stock_qty, 7);
r = await call('GET', `/api/admin/orders/${oid}`); assert.equal(r.data.items.length, 2);

// 6) الإحصائيات والعملاء
r = await call('GET', '/api/admin/stats'); const c = r.data.cards;
assert.equal(c.total_orders, 1); assert.equal(c.today_orders, 1); assert.equal(c.completed_orders, 1); assert.equal(c.total_sales, 2640); assert.equal(c.customers, 1); assert.equal(c.products, 3); assert.equal(c.categories, 1);
assert.equal(r.data.daily.length, 30); assert.equal(r.data.daily[29].orders, 1); ok('الإحصائيات');
r = await call('GET', '/api/admin/customers'); assert.equal(r.data.items[0].total_spent, 2640); const cid = r.data.items[0].id;
r = await call('GET', `/api/admin/customers/${cid}`); assert.equal(r.data.orders.length, 1); ok('العملاء');

// 7) الإعدادات والصور
r = await call('PUT', '/api/admin/settings', { company_name: 'شركة ناصر', phone: '01012345678', hero_image_desktop: String(img1), hero_fit: 'contain', facebook: 'javascript:alert(1)' }); assert.equal(r.status, 400); ok('رفض روابط ضارة');
r = await call('PUT', '/api/admin/settings', { company_name: 'شركة ناصر', phone: '01012345678', hero_image_desktop: String(img1), hero_fit: 'contain', min_order_total: '1000', banners: JSON.stringify([img2]) }); assert.equal(r.status, 200);
r = await call('GET', '/api/settings', undefined, { admin: false }); assert.equal(r.data.settings.company_name, 'شركة ناصر'); assert.equal(r.data.settings.hero_fit, 'contain');
r = await call('POST', '/api/orders', order({ items: [{ product_id: p2, qty: 5 }] }), { admin: false }); assert.equal(r.status, 400); ok('الحد الأدنى لإجمالي الطلب من الإعدادات');
r = await call('PUT', '/api/admin/settings', { hero_image_desktop: '' }); assert.equal(sqlite.prepare('SELECT COUNT(*) c FROM images WHERE id=?').get(img1).c, 1, 'الصورة ما زالت مستخدمة في منتج');
r = await call('DELETE', `/api/admin/products/${p1}`); assert.equal(sqlite.prepare('SELECT COUNT(*) c FROM images WHERE id=?').get(img1).c, 0); ok('تنظيف الصور غير المستخدمة');
r = await call('DELETE', `/api/admin/categories/${cat}`); assert.equal(r.status, 200); assert.equal(sqlite.prepare('SELECT category_id FROM products WHERE id=?').get(p2).category_id, null);

// 8) كلمة المرور والخروج
r = await call('POST', '/api/admin/password', { current: 'x', next: 'NewPassw0rd!' }); assert.equal(r.status, 400);
r = await call('POST', '/api/admin/password', { current: 'Str0ng-Pass-123', next: 'NewPassw0rd!' }); assert.equal(r.status, 200);
r = await call('POST', '/api/admin/logout'); assert.equal(r.status, 200); cookie = '';
r = await call('GET', '/api/admin/stats'); assert.equal(r.status, 401);
r = await call('POST', '/api/admin/login', { username: 'admin', password: 'NewPassw0rd!' }); assert.equal(r.status, 200); ok('تغيير كلمة المرور وتسجيل الخروج');
r = await call('GET', '/', undefined, { admin: false }); assert.equal(r.res.headers.get('x-frame-options'), 'DENY');
console.log('\nجميع الاختبارات نجحت');
