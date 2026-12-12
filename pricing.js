// منطق الأسعار والمنتجات المشترك — الأسعار تُحسب دائماً من قاعدة البيانات على السيرفر
import { HttpError, round2, cairoDate } from './lib.js';

const OFFER_SUB = `(SELECT o.offer_price FROM offers o WHERE o.product_id=p.id AND o.active=1
  AND (o.starts_at IS NULL OR o.starts_at<=?) AND (o.ends_at IS NULL OR o.ends_at>=?) ORDER BY o.offer_price ASC LIMIT 1)`;

export const PRODUCT_SELECT = `SELECT p.*, c.name AS category_name, c.active AS category_active, ${OFFER_SUB} AS offer_price,
  (SELECT pi.image_id FROM product_images pi WHERE pi.product_id=p.id ORDER BY pi.sort_order, pi.id LIMIT 1) AS cover_image
  FROM products p LEFT JOIN categories c ON c.id=p.category_id`;
export const PUBLIC_WHERE = `p.active=1 AND (c.id IS NULL OR c.active=1)`;

export function productBinds() { const t = cairoDate(); return [t, t]; }

export function shapeProduct(r) {
  const hasOffer = r.offer_price != null;
  const price = hasOffer ? r.offer_price : r.price;
  let before = null;
  if (hasOffer && r.price > r.offer_price) before = r.price;
  else if (!hasOffer && r.old_price && r.old_price > r.price) before = r.old_price;
  const inStock = r.stock_qty == null || r.stock_qty > 0;
  return {
    id: r.id, name: r.name, description: r.description, category_id: r.category_id, category_name: r.category_name,
    price: round2(price), price_before: before ? round2(before) : null,
    discount: before ? Math.round((1 - price / before) * 100) : 0, on_offer: hasOffer,
    unit: r.unit, min_qty: r.min_qty, available: !!r.available && inStock,
    stock_qty: r.stock_qty, featured: !!r.featured, is_new: !!r.is_new, cover_image: r.cover_image,
  };
}

// تسعير بنود السلة: strict=true يرمي خطأ، وإلا يُرجع ملاحظات لكل بند
export async function priceItems(env, items, strict) {
  if (!Array.isArray(items) || !items.length) throw new HttpError(400, 'السلة فارغة');
  if (items.length > 100) throw new HttpError(400, 'عدد البنود كبير جداً');
  const merged = new Map();
  for (const it of items) {
    const id = Number(it?.product_id), qty = Number(it?.qty);
    if (!Number.isInteger(id) || id < 1 || !Number.isInteger(qty) || qty < 1 || qty > 100000) throw new HttpError(400, 'بيانات السلة غير صالحة');
    merged.set(id, (merged.get(id) || 0) + qty);
  }
  const ids = [...merged.keys()];
  const { results } = await env.DB.prepare(`${PRODUCT_SELECT} WHERE p.id IN (${ids.map(() => '?').join(',')}) AND ${PUBLIC_WHERE}`)
    .bind(...productBinds(), ...ids).all();
  const found = new Map(results.map((r) => [r.id, r]));
  const lines = [];
  let subtotal = 0, ok = true;
  for (const id of ids) {
    const qty = merged.get(id), r = found.get(id);
    if (!r) {
      if (strict) throw new HttpError(409, 'أحد المنتجات لم يعد متاحاً. يرجى تحديث السلة.');
      lines.push({ product_id: id, removed: true, qty, issue: 'المنتج لم يعد متاحاً' }); ok = false; continue;
    }
    const p = shapeProduct(r);
    let issue = '';
    if (!p.available) issue = 'غير متوفر حالياً';
    else if (qty < p.min_qty) issue = `الحد الأدنى للطلب ${p.min_qty} ${p.unit}`;
    else if (p.stock_qty != null && qty > p.stock_qty) issue = `المتاح ${p.stock_qty} ${p.unit} فقط`;
    if (issue) { ok = false; if (strict) throw new HttpError(409, `${p.name}: ${issue}`); }
    const line_total = round2(p.price * qty);
    subtotal += line_total;
    lines.push({ product_id: id, name: p.name, unit: p.unit, price: p.price, price_before: p.price_before, qty, min_qty: p.min_qty,
      stock_qty: p.stock_qty, line_total, image: p.cover_image, issue });
  }
  return { lines, subtotal: round2(subtotal), ok };
}

export function deliveryFor(settings, method, subtotal) {
  const fee = Number(settings.delivery_fee) || 0, free = Number(settings.free_delivery_min) || 0;
  if (method !== 'delivery') return 0;
  return free > 0 && subtotal >= free ? 0 : round2(fee);
}
