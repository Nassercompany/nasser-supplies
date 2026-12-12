// أدوات مشتركة: ردود JSON، تحقق من المدخلات، تشفير، جلسات
export class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
export const json = (data, status = 200, headers = {}) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers },
  });

export const SETTING_KEYS = [
  'company_name','brand_name','tagline','about','hero_title','hero_subtitle','hero_fit','hero_pos_desktop','hero_pos_mobile',
  'hero_height_desktop','hero_height_mobile','hero_overlay','offers_title','categories_title','featured_title','new_title',
  'supply_title','supply_restaurants','supply_hotels','features_title','features','phone','whatsapp','email','address',
  'work_hours','facebook','instagram','tiktok','youtube','x_twitter','logo_image','hero_image_desktop','hero_image_mobile',
  'banners','delivery_info','delivery_enabled','pickup_enabled','delivery_fee','free_delivery_min','min_order_total',
  'currency','store_open','footer_note',
];
export const SETTING_IMAGE_KEYS = ['logo_image', 'hero_image_desktop', 'hero_image_mobile'];

export const STATUSES = ['new', 'review', 'preparing', 'delivering', 'completed', 'cancelled'];
export const STATUS_LABELS = {
  new: 'جديد', review: 'قيد المراجعة', preparing: 'قيد التجهيز',
  delivering: 'جاري التوصيل', completed: 'مكتمل', cancelled: 'ملغي',
};

export const nowIso = () => new Date().toISOString();
export const round2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;

const cairoFmt = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit' });
export const cairoDate = (d = new Date()) => cairoFmt.format(d);
// بداية يوم (بتوقيت القاهرة) بصيغة UTC ISO
export function cairoDayStartUtc(dateStr) {
  const base = Date.parse(dateStr + 'T00:00:00Z');
  for (const off of [2, 3]) {
    const c = base - off * 3600e3;
    if (cairoDate(new Date(c)) === dateStr && cairoDate(new Date(c - 1)) !== dateStr) return new Date(c).toISOString();
  }
  return new Date(base - 2 * 3600e3).toISOString();
}
export const addDays = (dateStr, n) => new Date(Date.parse(dateStr + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);

// ---------- التحقق من المدخلات ----------
export function str(v, { max = 500, min = 0, label = 'الحقل', required = false } = {}) {
  const s = typeof v === 'string' ? v.trim() : v == null ? '' : String(v).trim();
  if ((required || min) && s.length < Math.max(min, 1)) throw new HttpError(400, `${label} مطلوب`);
  if (s.length > max) throw new HttpError(400, `${label} أطول من الحد المسموح (${max} حرف)`);
  return s;
}
export function num(v, { min = -Infinity, max = Infinity, int = false, label = 'القيمة', required = true } = {}) {
  if (v === null || v === undefined || v === '') {
    if (required) throw new HttpError(400, `${label} مطلوب`);
    return null;
  }
  const n = Number(toLatinDigits(String(v)));
  if (!Number.isFinite(n)) throw new HttpError(400, `${label} غير صالح`);
  if (int && !Number.isInteger(n)) throw new HttpError(400, `${label} يجب أن يكون رقماً صحيحاً`);
  if (n < min || n > max) throw new HttpError(400, `${label} خارج النطاق المسموح`);
  return n;
}
export const bool = (v) => (v === true || v === 1 || v === '1' || v === 'true' ? 1 : 0);
export function toLatinDigits(s) {
  return s.replace(/[٠-٩]/g, (d) => d.charCodeAt(0) - 0x660).replace(/[۰-۹]/g, (d) => d.charCodeAt(0) - 0x6f0);
}
export function normPhone(v, label = 'رقم الهاتف') {
  let p = toLatinDigits(String(v ?? '')).replace(/[^\d]/g, '');
  if (p.startsWith('0020')) p = '0' + p.slice(4);
  else if (p.startsWith('20') && p.length === 12) p = '0' + p.slice(2);
  if (p.length < 8 || p.length > 15) throw new HttpError(400, `${label} غير صالح`);
  return p;
}
export function dateOrNull(v, label) {
  if (v === null || v === undefined || v === '') return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v) || Number.isNaN(Date.parse(v))) throw new HttpError(400, `${label} غير صالح`);
  return v;
}
export const idParam = (v) => { const n = Number(v); if (!Number.isInteger(n) || n < 1) throw new HttpError(400, 'معرّف غير صالح'); return n; };
export async function readJson(request) {
  const len = Number(request.headers.get('content-length') || 0);
  if (len > 256 * 1024) throw new HttpError(413, 'حجم الطلب كبير جداً');
  try { return await request.json(); } catch { throw new HttpError(400, 'بيانات غير صالحة'); }
}

// ---------- ترميز وتشفير ----------
const enc = new TextEncoder();
export function bytesToBase64(bytes) {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}
export function base64ToBytes(b64) {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
const toHex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
export const randomHex = (n = 32) => toHex(crypto.getRandomValues(new Uint8Array(n)));
export const sha256Hex = async (s) => toHex(await crypto.subtle.digest('SHA-256', enc.encode(s)));

const ITER = 100000; // الحد الأقصى المدعوم في Workers
async function pbkdf2(password, salt, iter) {
  const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: iter }, key, 256));
}
export async function hashPassword(password) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const h = await pbkdf2(password, salt, ITER);
  return `pbkdf2$${ITER}$${bytesToBase64(salt)}$${bytesToBase64(h)}`;
}
export async function verifyPassword(password, stored) {
  const [alg, iter, salt, hash] = String(stored).split('$');
  if (alg !== 'pbkdf2') return false;
  const got = await pbkdf2(password, base64ToBytes(salt), Number(iter));
  const want = base64ToBytes(hash);
  let diff = got.length ^ want.length;
  for (let i = 0; i < got.length; i++) diff |= got[i] ^ (want[i] || 0);
  return diff === 0;
}

// ---------- الإعدادات ----------
export async function getSettings(env) {
  const { results } = await env.DB.prepare('SELECT key, value FROM settings').all();
  const s = {};
  for (const r of results) s[r.key] = r.value;
  return s;
}

// ---------- الحدّ من المحاولات ----------
export async function rateCheck(env, kind, key, max, windowMin) {
  const since = new Date(Date.now() - windowMin * 60000).toISOString();
  const r = await env.DB.prepare('SELECT COUNT(*) AS c FROM attempts WHERE kind=? AND key=? AND created_at>=?').bind(kind, key, since).first();
  if (r.c >= max) throw new HttpError(429, 'محاولات كثيرة. يرجى الانتظار بضع دقائق ثم المحاولة مرة أخرى.');
}
export async function rateHit(env, kind, key) {
  await env.DB.prepare('INSERT INTO attempts(kind,key,created_at) VALUES(?,?,?)').bind(kind, key, nowIso()).run();
  if (Math.random() < 0.05) {
    await env.DB.prepare('DELETE FROM attempts WHERE created_at<?').bind(new Date(Date.now() - 864e5).toISOString()).run();
  }
}
export const clientIp = (request) => request.headers.get('cf-connecting-ip') || 'local';
