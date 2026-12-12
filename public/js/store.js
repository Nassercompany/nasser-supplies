/* NASSER SUPPLIES — واجهة المتجر (SPA بدون مكتبات خارجية) */
(() => {
'use strict';
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ico = (d) => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const I = {
  search: ico('<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>'),
  cart: ico('<path d="M3 4h2l2.4 11.2a1 1 0 0 0 1 .8h8.8a1 1 0 0 0 1-.8L20 8H6"/><circle cx="9.5" cy="20" r="1.3"/><circle cx="17" cy="20" r="1.3"/>'),
  track: ico('<path d="M3 7l9-4 9 4-9 4-9-4z"/><path d="M3 7v10l9 4 9-4V7"/><path d="M12 11v10"/>'),
  phone: ico('<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z"/>'),
  pin: ico('<path d="M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.800 12 21 12 21z"/><circle cx="12" cy="9.500" r="2.500"/>'),
  mail: ico('<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>'),
  clock: ico('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'),
  wa: ico('<path d="M20 11.500A8 8 0 0 1 8.200 18.600L4 20l1.400-4A8 8 0 1 1 20 11.500z"/><path d="M9 9c.5 2.500 2.500 4.500 5 5l1.200-1.200-1.800-1-.9.700a4 4 0 0 1-1.700-1.700l.7-.9-1-1.800z"/>'),
  img: ico('<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="1.800"/><path d="m21 16-5-5-9 9"/>'),
};
const money = (n) => Number(n).toLocaleString('en-US', { maximumFractionDigits: 2 });
const S = { home: null, settings: {}, cart: JSON.parse(localStorage.getItem('ns_cart') || '{}') };
const cur = () => S.settings.currency || 'ج.م';
const imgUrl = (id, t) => `/img/${id}${t ? '/t' : ''}`;

async function api(path, opts = {}) {
  const res = await fetch(path, { ...opts, headers: { 'content-type': 'application/json', ...(opts.headers || {}) } });
  let data = {};
  try { data = await res.json(); } catch { /* ignore */ }
  if (!res.ok) { const e = new Error(data.error || 'تعذر إتمام العملية، حاول مرة أخرى'); e.status = res.status; throw e; }
  return data;
}
function toast(msg, err) {
  const t = document.createElement('div');
  t.className = 'toast' + (err ? ' err' : ''); t.textContent = msg;
  $('#toasts').append(t); setTimeout(() => t.remove(), 3800);
}
const waLink = (num, text) => {
  let d = String(num || '').replace(/\D/g, '');
  if (d.startsWith('00')) d = d.slice(2); else if (d.startsWith('0')) d = '20' + d.slice(1);
  return d ? `https://wa.me/${d}${text ? '?text=' + encodeURIComponent(text) : ''}` : '';
};
const telLink = (n) => 'tel:' + String(n || '').replace(/[^\d+]/g, '');

/* ---------- السلة ---------- */
const saveCart = () => { localStorage.setItem('ns_cart', JSON.stringify(S.cart)); updateBadge(); };
const cartCount = () => Object.keys(S.cart).length;
function updateBadge() { const n = cartCount(); $$('.cart-badge').forEach((b) => { b.textContent = n; b.hidden = !n; }); }
function addToCart(id, qty) { S.cart[id] = (S.cart[id] || 0) + qty; saveCart(); }

/* ---------- القوالب ---------- */
function card(p) {
  const tags = [p.on_offer || p.discount ? `<span class="tag off">خصم ${p.discount}%</span>` : '', p.is_new ? '<span class="tag new">جديد</span>' : '', p.featured ? '<span class="tag feat">مميز</span>' : ''].join('');
  const max = p.stock_qty != null ? p.stock_qty : '';
  return `<article class="card">
    <a class="im" href="/product/${p.id}" aria-label="${esc(p.name)}">${p.cover_image ? `<img src="${imgUrl(p.cover_image, 1)}" alt="${esc(p.name)}" loading="lazy" decoding="async">` : `<div class="noimg">${I.img}</div>`}<div class="tags">${tags}</div></a>
    <div class="bd">
      ${p.category_name ? `<div class="cn">${esc(p.category_name)}</div>` : ''}
      <h3><a href="/product/${p.id}">${esc(p.name)}</a></h3>
      <div class="meta">وحدة البيع: ${esc(p.unit)} · أقل طلب: ${p.min_qty}</div>
      <div class="price"><b>${money(p.price)}</b><span>${cur()} / ${esc(p.unit)}</span>${p.price_before ? `<s>${money(p.price_before)}</s>` : ''}</div>
      ${p.available ? `<div class="buy">${qtyCtl(p.min_qty, p.min_qty, max)}<button class="btn btn-navy" data-add="${p.id}" style="flex:1">أضف للسلة</button></div>` : '<div class="soldout">غير متوفر حالياً</div>'}
    </div></article>`;
}
function qtyCtl(val, min, max) {
  return `<div class="qty" data-qty><button type="button" data-d="-1" aria-label="إنقاص">−</button><input type="number" inputmode="numeric" min="${min}" ${max !== '' ? `max="${max}"` : ''} value="${val}" aria-label="الكمية"><button type="button" data-d="1" aria-label="زيادة">+</button></div>`;
}
const skeleton = (n = 4) => `<div class="grid">${'<div class="skel"></div>'.repeat(n)}</div>`;
const section = (cls, title, body, more) => `<section class="sec ${cls}"><div class="wrap"><div class="sec-h"><h2>${esc(title)}</h2>${more || ''}</div>${body}</div></section>`;
const pos = (v) => String(v || '50,50').split(',').map((n) => `${Math.min(100, Math.max(0, +n || 50))}%`).join(' ');

function heroHtml(s) {
  const d = s.hero_image_desktop, m = s.hero_image_mobile, none = !d && !m;
  const style = `--fit:${s.hero_fit === 'contain' ? 'contain' : 'cover'};--pos-d:${pos(s.hero_pos_desktop)};--pos-m:${pos(s.hero_pos_mobile)};--ov:${+s.hero_overlay || 0};--hh-d:${+s.hero_height_desktop || 72};--hh-m:${+s.hero_height_mobile || 78}`;
  const main = d || m;
  const wa = waLink(s.whatsapp, 'مرحباً، أريد الاستفسار عن توريدات الجملة');
  return `<section class="hero in ${none ? 'noimg' : ''}" style="${style}">
    ${none ? '' : `${s.hero_fit === 'contain' ? `<img class="blur" src="${imgUrl(main)}" alt="">` : ''}<picture>${m && d ? `<source media="(max-width:700px)" srcset="${imgUrl(m)}">` : ''}<img class="main" src="${imgUrl(main)}" alt="${esc(s.company_name)}" fetchpriority="high"></picture>`}
    <div class="wrap"><div class="rule"></div><h1>${esc(s.hero_title)}</h1><p>${esc(s.hero_subtitle)}</p>
    <div class="cta"><a class="btn btn-gold" href="/products">تصفح المنتجات</a>${wa ? `<a class="btn btn-light" href="${wa}" target="_blank" rel="noopener">اطلب توريدك عبر واتساب</a>` : ''}</div></div></section>`;
}

/* ---------- الهيكل ---------- */
function shell() {
  const s = S.settings, wa = waLink(s.whatsapp, 'مرحباً، أريد الاستفسار عن توريدات الجملة');
  const logo = s.logo_image ? `<img src="${imgUrl(s.logo_image)}" alt="${esc(s.company_name)}">` : `<span class="mark">N</span>`;
  const soc = [['facebook', 'فيسبوك'], ['instagram', 'إنستجرام'], ['tiktok', 'تيك توك'], ['youtube', 'يوتيوب'], ['x_twitter', 'إكس']].filter(([k]) => s[k]);
  $('#shell').innerHTML = `
  <div class="topbar"><div class="wrap"><div class="tl">${s.phone ? `<a href="${telLink(s.phone)}">${esc(s.phone)}</a>` : ''}${s.work_hours ? `<span class="hide-m">${esc(s.work_hours)}</span>` : ''}</div><div class="tl"><a href="/track">تتبع طلبك</a></div></div></div>
  <header class="header"><div class="wrap">
    <a class="brand" href="/">${logo}<span><b>${esc(s.company_name)}</b><small>${esc(s.brand_name)}</small></span></a>
    <form class="search" data-search role="search"><input type="search" name="q" placeholder="ابحث عن منتج..." aria-label="بحث"><button aria-label="بحث">${I.search}</button></form>
    <div class="hact"><a class="hbtn" href="/track">${I.track}<span class="lbl">تتبع الطلب</span></a><a class="hbtn" href="/cart" aria-label="السلة">${I.cart}<span class="lbl">السلة</span><span class="badge cart-badge" hidden>0</span></a></div>
    <form class="search msearch" data-search role="search"><input type="search" name="q" placeholder="ابحث عن منتج..." aria-label="بحث"><button aria-label="بحث">${I.search}</button></form>
  </div></header>
  <nav class="navrow" aria-label="الأقسام"><div class="wrap" id="nav"></div></nav>
  <main id="app"></main>
  <footer class="footer"><div class="wrap"><div class="cols">
    <div><h4>${esc(s.company_name)}</h4><p>${esc(s.about)}</p></div>
    <div><h4>روابط سريعة</h4><a href="/">الرئيسية</a><a href="/products">كل المنتجات</a><a href="/products?offers=1">العروض</a><a href="/cart">سلة المشتريات</a><a href="/track">تتبع الطلب</a></div>
    <div><h4>تواصل معنا</h4>${s.phone ? `<a href="${telLink(s.phone)}">${esc(s.phone)}</a>` : ''}${s.email ? `<a href="mailto:${esc(s.email)}">${esc(s.email)}</a>` : ''}${s.address ? `<p>${esc(s.address)}</p>` : ''}${soc.length ? `<div class="social" style="margin-top:10px">${soc.map(([k, n]) => `<a href="${esc(s[k])}" target="_blank" rel="noopener">${n}</a>`).join('')}</div>` : ''}</div>
  </div><div class="copy"><span>© ${new Date().getFullYear()} ${esc(s.company_name)}</span><span>${esc(s.footer_note)}</span></div></div></footer>
  ${wa ? `<a class="wa-fab" href="${wa}" target="_blank" rel="noopener" aria-label="واتساب">${I.wa}<span>واتساب</span></a>` : ''}`;
  updateNav(); updateBadge();
}
function updateNav() {
  const nav = $('#nav'); if (!nav) return;
  const cats = S.home?.categories || [];
  nav.innerHTML = `<a href="/products">كل المنتجات</a><a href="/products?offers=1">العروض</a>` + cats.map((c) => `<a href="/products?category=${c.id}">${esc(c.name)}</a>`).join('');
}

/* ---------- الصفحات ---------- */
const pages = {};
pages.home = async (app) => {
  const d = S.home, s = d.settings, app2 = app;
  let h = heroHtml(s);
  let banners = []; try { banners = JSON.parse(s.banners || '[]'); } catch { /* ignore */ }
  if (banners.length) h += `<section class="sec" style="padding-bottom:0"><div class="wrap"><div class="banners">${banners.map((b) => `<img src="${imgUrl(b)}" alt="" loading="lazy">`).join('')}</div></div></section>`;
  if (d.offers.length) h += section('', s.offers_title, `<div class="grid">${d.offers.map(card).join('')}</div>`, '<a href="/products?offers=1">عرض كل العروض</a>');
  if (d.categories.length) h += section('alt', s.categories_title, `<div class="cats">${d.categories.map((c) => `<a class="cat" href="/products?category=${c.id}">${c.image_id ? `<img src="${imgUrl(c.image_id, 1)}" alt="" loading="lazy">` : `<div class="ph">${esc(c.name.slice(0, 1))}</div>`}<div class="nm">${esc(c.name)}<small>${c.products_count} منتج</small></div></a>`).join('')}</div>`);
  if (d.featured.length) h += section('', s.featured_title, `<div class="grid">${d.featured.map(card).join('')}</div>`, '<a href="/products?featured=1">عرض المزيد</a>');
  if (d.latest.length) h += section(d.featured.length ? 'alt' : '', s.new_title, `<div class="grid">${d.latest.map(card).join('')}</div>`, '<a href="/products?sort=newest">كل المنتجات</a>');
  if (!d.products_total) h += `<section class="sec"><div class="wrap"><div class="empty"><h3>الكتالوج قيد الإعداد</h3><p>نضيف المنتجات حالياً. للطلب أو الاستفسار تواصل معنا مباشرة.</p></div></div></section>`;
  let feats = []; try { feats = JSON.parse(s.features || '[]'); } catch { /* ignore */ }
  if (feats.length) h += section('', s.features_title, `<div class="feats">${feats.map((f) => `<div><h3>${esc(f.t)}</h3><p>${esc(f.d)}</p></div>`).join('')}</div>`);
  const wa = waLink(s.whatsapp, 'مرحباً، أريد عرض سعر توريد');
  h += `<section class="sec" style="padding-top:0"><div class="wrap"><div class="sec-h"><h2>${esc(s.supply_title)}</h2></div><div class="supply">
    <div><h3>للمطاعم</h3><p>${esc(s.supply_restaurants)}</p>${wa ? `<a class="btn btn-gold" href="${wa}" target="_blank" rel="noopener">اطلب عرض سعر</a>` : `<a class="btn btn-gold" href="/products">تصفح المنتجات</a>`}</div>
    <div><h3>للفنادق</h3><p>${esc(s.supply_hotels)}</p>${wa ? `<a class="btn btn-light" href="${wa}" target="_blank" rel="noopener">تواصل مع المبيعات</a>` : `<a class="btn btn-light" href="/products">تصفح المنتجات</a>`}</div></div></div></section>`;
  const cl = [s.phone && `<a href="${telLink(s.phone)}">${I.phone}<span>اتصل بنا<small>${esc(s.phone)}</small></span></a>`,
    wa && `<a href="${wa}" target="_blank" rel="noopener">${I.wa}<span>واتساب<small>${esc(s.whatsapp)}</small></span></a>`,
    s.email && `<a href="mailto:${esc(s.email)}">${I.mail}<span>البريد الإلكتروني<small>${esc(s.email)}</small></span></a>`,
    s.address && `<div>${I.pin}<span>العنوان<small>${esc(s.address)}</small></span></div>`,
    s.work_hours && `<div>${I.clock}<span>مواعيد العمل<small>${esc(s.work_hours)}</small></span></div>`].filter(Boolean);
  h += `<section class="sec alt" id="contact"><div class="wrap"><div class="contact"><div class="about"><h2 style="color:var(--navy);font-size:28px">${esc(s.company_name)}</h2><p>${esc(s.about)}</p>${s.delivery_info ? `<p><b>التوصيل:</b> ${esc(s.delivery_info)}</p>` : ''}</div><div class="clist">${cl.join('') || '<div>بيانات التواصل ستظهر هنا بعد إضافتها من لوحة التحكم.</div>'}</div></div></div></section>`;
  app2.innerHTML = h; document.title = `${s.company_name} | ${s.brand_name}`;
};

pages.products = async (app, q) => {
  const f = Object.fromEntries(q);
  app.innerHTML = `<div class="wrap page"><div class="crumbs"><a href="/">الرئيسية</a> / المنتجات</div><h1 class="ptitle" id="pt">المنتجات</h1>
  <div class="shop"><form class="filters" id="flt">
    <label>بحث<input class="field" type="search" name="q" value="${esc(f.q || '')}" placeholder="اسم المنتج"></label>
    <label>القسم<select class="field" name="category"><option value="">كل الأقسام</option>${(S.home?.categories || []).map((c) => `<option value="${c.id}" ${f.category == c.id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></label>
    <label>السعر (${cur()})<span class="row2"><input class="field" type="number" min="0" name="min" placeholder="من" value="${esc(f.min || '')}"><input class="field" type="number" min="0" name="max" placeholder="إلى" value="${esc(f.max || '')}"></span></label>
    <label>الترتيب<select class="field" name="sort">${[['newest', 'الأحدث'], ['price_asc', 'السعر: الأقل أولاً'], ['price_desc', 'السعر: الأعلى أولاً'], ['name', 'الاسم']].map(([v, n]) => `<option value="${v}" ${f.sort === v ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
    <label class="chk"><input type="checkbox" name="offers" value="1" ${f.offers ? 'checked' : ''}> العروض والخصومات فقط</label>
    <label class="chk"><input type="checkbox" name="featured" value="1" ${f.featured ? 'checked' : ''}> المنتجات المميزة</label>
    <label class="chk"><input type="checkbox" name="new" value="1" ${f.new ? 'checked' : ''}> المنتجات الجديدة</label>
    <button class="btn btn-navy">تطبيق</button><a class="btn btn-line" href="/products">مسح الفلاتر</a></form>
  <div><div class="bar" id="bar"></div><div id="list">${skeleton(6)}</div><div class="pager" id="pager"></div></div></div></div>`;
  $('#flt').addEventListener('submit', (e) => {
    e.preventDefault();
    const p = new URLSearchParams(new FormData(e.target));
    for (const [k, v] of [...p]) if (!v) p.delete(k);
    go('/products' + (p.toString() ? '?' + p : ''));
  });
  const d = await api('/api/products?' + new URLSearchParams({ ...f, limit: 24 }));
  const cat = (S.home?.categories || []).find((c) => c.id == f.category);
  $('#pt').textContent = cat ? cat.name : f.offers ? 'العروض والخصومات' : f.q ? `نتائج البحث: ${f.q}` : 'كل المنتجات';
  document.title = `${$('#pt').textContent} | ${S.settings.company_name}`;
  $('#bar').innerHTML = `<span>${d.total} منتج</span>`;
  $('#list').innerHTML = d.items.length ? `<div class="grid">${d.items.map(card).join('')}</div>` : `<div class="empty"><h3>لا توجد منتجات مطابقة</h3><p>جرّب تغيير كلمات البحث أو مسح الفلاتر.</p></div>`;
  if (d.pages > 1) {
    $('#pager').innerHTML = Array.from({ length: d.pages }, (_, i) => `<button data-page="${i + 1}" class="${d.page === i + 1 ? 'on' : ''}">${i + 1}</button>`).join('');
    $('#pager').onclick = (e) => { const b = e.target.closest('[data-page]'); if (!b) return; const p = new URLSearchParams(location.search); p.set('page', b.dataset.page); go('/products?' + p); };
  }
};

pages.product = async (app, q, id) => {
  app.innerHTML = `<div class="wrap page">${skeleton(1)}</div>`;
  const { product: p, related } = await api('/api/products/' + id);
  const imgs = p.images.length ? p.images : [];
  const max = p.stock_qty != null ? p.stock_qty : '';
  app.innerHTML = `<div class="wrap page"><div class="crumbs"><a href="/">الرئيسية</a> / <a href="/products">المنتجات</a>${p.category_name ? ` / <a href="/products?category=${p.category_id}">${esc(p.category_name)}</a>` : ''}</div>
  <div class="pd"><div class="gal"><div class="big" id="big">${imgs.length ? `<img src="${imgUrl(imgs[0])}" alt="${esc(p.name)}">` : `<div class="noimg" style="height:100%;display:grid;place-items:center;color:#B9B3A2">${I.img}</div>`}</div>
    ${imgs.length > 1 ? `<div class="thumbs">${imgs.map((x, i) => `<button class="${i ? '' : 'on'}" data-img="${x}" aria-label="صورة ${i + 1}"><img src="${imgUrl(x, 1)}" alt=""></button>`).join('')}</div>` : ''}</div>
  <div><div style="display:flex;gap:8px;margin-bottom:10px">${p.on_offer || p.discount ? `<span class="tag off">خصم ${p.discount}%</span>` : ''}${p.is_new ? '<span class="tag new">جديد</span>' : ''}${p.featured ? '<span class="tag feat">مميز</span>' : ''}</div>
    <h1>${esc(p.name)}</h1>
    <div class="pr price"><b>${money(p.price)}</b><span>${cur()} / ${esc(p.unit)}</span>${p.price_before ? `<s>${money(p.price_before)}</s>` : ''}</div>
    <dl class="kv"><dt>القسم</dt><dd>${esc(p.category_name || '—')}</dd><dt>وحدة البيع</dt><dd>${esc(p.unit)}</dd><dt>أقل كمية للطلب</dt><dd>${p.min_qty} ${esc(p.unit)}</dd>
    <dt>التوفر</dt><dd class="${p.available ? 'ok' : 'bad'}">${p.available ? 'متوفر' + (p.stock_qty != null ? ` (${p.stock_qty} ${esc(p.unit)})` : '') : 'غير متوفر حالياً'}</dd></dl>
    ${p.available ? `<div class="buy" style="display:flex;gap:10px;margin:18px 0">${qtyCtl(p.min_qty, p.min_qty, max)}<button class="btn btn-gold" data-add="${p.id}" style="flex:1">أضف إلى السلة</button></div>` : ''}
    ${p.description ? `<h3 style="margin:22px 0 6px;color:var(--navy)">الوصف</h3><div class="desc">${esc(p.description)}</div>` : ''}</div></div>
  ${related.length ? section('', 'منتجات مشابهة', `<div class="grid">${related.map(card).join('')}</div>`).replace('class="sec ', 'style="padding-inline:0" class="sec ') : ''}</div>`;
  document.title = `${p.name} | ${S.settings.company_name}`;
  $$('[data-img]', app).forEach((b) => b.addEventListener('click', () => { $('#big').innerHTML = `<img src="${imgUrl(b.dataset.img)}" alt="${esc(p.name)}">`; $$('[data-img]', app).forEach((x) => x.classList.toggle('on', x === b)); }));
};

pages.cart = async (app) => {
  document.title = `السلة | ${S.settings.company_name}`;
  const s = S.settings;
  if (!cartCount()) { app.innerHTML = `<div class="wrap page"><h1 class="ptitle">سلة المشتريات</h1><div class="empty"><h3>السلة فارغة</h3><p>أضف منتجات لتبدأ طلب التوريد.</p><a class="btn btn-navy" href="/products">تصفح المنتجات</a></div></div>`; return; }
  const canD = s.delivery_enabled === '1', canP = s.pickup_enabled === '1';
  let method = canD ? 'delivery' : 'pickup';
  if (s.store_open !== '1') { app.innerHTML = `<div class="wrap page"><div class="alert err">استقبال الطلبات متوقف مؤقتاً. يرجى التواصل معنا هاتفياً أو عبر واتساب.</div></div>`; return; }
  app.innerHTML = `<div class="wrap page"><h1 class="ptitle">سلة المشتريات</h1><div class="cartgrid"><div class="panel" id="lines">${skeleton(1)}</div>
  <form class="panel form" id="co" novalidate><h2>بيانات الطلب</h2><div id="cerr"></div>
    <label>الاسم<input class="field" name="name" required maxlength="120" autocomplete="name"></label>
    <label>رقم الهاتف<input class="field" name="phone" type="tel" inputmode="tel" required autocomplete="tel" dir="ltr" style="text-align:right"></label>
    <label>اسم المطعم / الفندق / المنشأة <small>(اختياري)</small><input class="field" name="org" maxlength="150"></label>
    <div class="seg" ${canD && canP ? '' : 'hidden'}>${canD ? '<label><input type="radio" name="method" value="delivery" checked> توصيل</label>' : ''}${canP ? `<label><input type="radio" name="method" value="pickup" ${canD ? '' : 'checked'}> استلام من الشركة</label>` : ''}</div>
    <label id="addr">العنوان بالتفصيل<textarea class="field" name="address" rows="3" maxlength="500" autocomplete="street-address"></textarea></label>
    <label>ملاحظات الطلب <small>(اختياري)</small><textarea class="field" name="notes" rows="2" maxlength="1000"></textarea></label>
    ${s.delivery_info ? `<div class="alert info">${esc(s.delivery_info)}</div>` : ''}
    <div class="sum" id="sum"></div>
    <button class="btn btn-gold btn-block" id="sub">تأكيد الطلب</button></form></div></div>`;
  const form = $('#co'); let quote = null, t;
  const showErr = (m) => { $('#cerr').innerHTML = m ? `<div class="alert err" role="alert">${esc(m)}</div>` : ''; };
  async function refresh() {
    try {
      quote = await api('/api/quote', { method: 'POST', body: JSON.stringify({ items: Object.entries(S.cart).map(([k, v]) => ({ product_id: +k, qty: v })), method }) });
    } catch (e) { $('#lines').innerHTML = `<div class="alert err">${esc(e.message)}</div>`; return; }
    $('#lines').innerHTML = `<h2>المنتجات (${quote.lines.length})</h2>` + quote.lines.map((l) => l.removed
      ? `<div class="line"><div class="ph"></div><div><h3>منتج غير متاح</h3><div class="iss">${esc(l.issue)}</div></div><button class="link-del" data-rm="${l.product_id}">حذف</button></div>`
      : `<div class="line">${l.image ? `<img src="${imgUrl(l.image, 1)}" alt="">` : '<div class="ph"></div>'}<div><h3><a href="/product/${l.product_id}">${esc(l.name)}</a></h3>
      <div class="meta" style="color:var(--muted);font-size:14px">${money(l.price)} ${cur()} / ${esc(l.unit)} · أقل طلب ${l.min_qty}</div>${l.issue ? `<div class="iss">${esc(l.issue)}</div>` : ''}
      <div class="ctl"><div class="qty" data-qty data-cart="${l.product_id}"><button type="button" data-d="-1">−</button><input type="number" inputmode="numeric" min="${l.min_qty}" value="${l.qty}" aria-label="الكمية"><button type="button" data-d="1">+</button></div><button class="link-del" data-rm="${l.product_id}">حذف</button></div></div>
      <div class="tot"><b>${money(l.line_total)}</b> ${cur()}</div></div>`).join('');
    $('#sum').innerHTML = `<div><span>إجمالي المنتجات</span><b>${money(quote.subtotal)} ${cur()}</b></div>${method === 'delivery' ? `<div><span>التوصيل</span><b>${quote.delivery_fee ? money(quote.delivery_fee) + ' ' + cur() : 'مجاني / يُحدد لاحقاً'}</b></div>` : ''}<div class="t"><span>الإجمالي</span><span>${money(quote.total)} ${cur()}</span></div>`;
    $('#sub').disabled = !quote.ok;
  }
  $('#lines').addEventListener('click', (e) => { const r = e.target.closest('[data-rm]'); if (r) { delete S.cart[r.dataset.rm]; saveCart(); if (!cartCount()) return render(); refresh(); } });
  $('#lines').addEventListener('change', (e) => {
    const w = e.target.closest('[data-cart]'); if (!w) return;
    S.cart[w.dataset.cart] = Math.max(1, parseInt(e.target.value) || 1); saveCart(); clearTimeout(t); t = setTimeout(refresh, 300);
  });
  form.addEventListener('change', (e) => {
    if (e.target.name === 'method') { method = e.target.value; $('#addr').firstChild.textContent = method === 'delivery' ? 'العنوان بالتفصيل' : 'العنوان (اختياري)'; refresh(); }
  });
  form.addEventListener('submit', async (e) => {
    e.preventDefault(); showErr('');
    const fd = Object.fromEntries(new FormData(form));
    if (fd.name.trim().length < 2) return showErr('أدخل اسمك'), form.name.focus();
    if (fd.phone.replace(/[٠-٩]/g, (d) => d.charCodeAt(0) - 0x660).replace(/[۰-۹]/g, (d) => d.charCodeAt(0) - 0x6f0).replace(/\D/g, '').length < 8) return showErr('أدخل رقم هاتف صحيح'), form.phone.focus();
    if (method === 'delivery' && fd.address.trim().length < 5) return showErr('أدخل العنوان بالتفصيل للتوصيل'), form.address.focus();
    const items = Object.entries(S.cart).map(([k, v]) => ({ product_id: +k, qty: v }));
    const sig = JSON.stringify([items, fd.phone, method]);
    let k = JSON.parse(sessionStorage.getItem('ns_idem') || 'null');
    if (!k || k.sig !== sig) { k = { sig, key: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random().toString(36).slice(2) }; sessionStorage.setItem('ns_idem', JSON.stringify(k)); }
    const btn = $('#sub'); btn.disabled = true; btn.textContent = 'جاري إرسال الطلب...';
    try {
      const r = await api('/api/orders', { method: 'POST', body: JSON.stringify({ idempotency_key: k.key, method, items, customer: { name: fd.name, phone: fd.phone, org: fd.org, address: fd.address, notes: fd.notes } }) });
      S.cart = {}; saveCart(); sessionStorage.removeItem('ns_idem');
      sessionStorage.setItem('ns_last', JSON.stringify({
        ...r,
        phone: fd.phone,
        customer: { name: fd.name, phone: fd.phone, org: fd.org, address: fd.address, notes: fd.notes },
        method,
        lines: (quote?.lines || []).filter((line) => !linepages.order = async (app, q, no) => {
  const last = JSON.parse(sessionStorage.getItem('ns_last') || 'null');
  const s = S.settings;
  const orderMessage = last && last.order_no === no ? [
    'مرحباً، أرسل تفاصيل طلبي الجديد:',
    `رقم الطلب: ${no}`,
    `الاسم: ${last.customer?.name || ''}`,
    `رقم الهاتف: ${last.customer?.phone || last.phone || ''}`,
    last.customer?.org ? `المنشأة: ${last.customer.org}` : '',
    `طريقة الاستلام: ${last.method === 'pickup' ? 'استلام من الشركة' : 'توصيل'}`,
    last.customer?.address ? `العنوان: ${last.customer.address}` : '',
    '',
    'تفاصيل المنتجات:',
    ...(last.lines || []).map((line) => `- ${line.name} — ${line.qty} ${line.unit} × ${money(line.price)} = ${money(line.line_total)} ${cur()}`),
    `إجمالي المنتجات: ${money(last.subtotal)} ${cur()}`,
    ...(last.method === 'delivery' && Number(last.delivery_fee) ? [`التوصيل: ${money(last.delivery_fee)} ${cur()}`] : []),
    `الإجمالي النهائي: ${money(last.total)} ${cur()}`,
    last.customer?.notes ? `ملاحظات: ${last.customer.notes}` : ''
  ].filter((line) => line !== '').join('\n') : `مرحباً، رقم طلبي ${no}`;
  const wa = waLink(s.whatsapp, orderMessage);
  document.title = `تم استلام طلبك | ${s.company_name}`;
  app.innerHTML = `<div class="wrap page"><div class="panel done"><h1 style="color:var(--green)">تم استلام طلبك بنجاح</h1><div>رقم الطلب</div><div class="no">${esc(no)}</div>
  ${last && last.order_no === no ? `<p>إجمالي الطلب: <b>${money(last.total)} ${cur()}</b></p>` : ''}
  <p style="color:var(--muted)">تم حفظ طلبك بنجاح. اضغط على زر واتساب لإرسال تفاصيل الطلب إلى رقم المتجر المسجل في لوحة التحكم، ثم اضغط إرسال داخل واتساب.</p>
  <div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap"><a class="btn btn-navy" href="/track?no=${encodeURIComponent(no)}${last ? '&phone=' + encodeURIComponent(last.phone) : ''}">تتبع الطلب</a>${wa ? `<a class="btn btn-wa" href="${wa}" target="_blank" rel="noopener">إرسال تفاصيل الطلب عبر واتساب</a>` : '<span class="alert err">رقم واتساب المتجر غير مضاف في لوحة التحكم.</span>'}<a class="btn btn-line" href="/products">متابعة التسوق</a></div></div></div>`;
};ة حالة الطلب في أي وقت بالرقم ورقم هاتفك.</p>
  <div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap"><a class="btn btn-navy" href="/track?no=${encodeURIComponent(no)}${last ? '&phone=' + encodeURIComponent(last.phone) : ''}">تتبع الطلب</a>${wa ? `<a class="btn btn-wa" href="${wa}" target="_blank" rel="noopener">تواصل عبر واتساب</a>` : ''}<a class="btn btn-line" href="/products">متابعة التسوق</a></div></div></div>`;
};

const STATUS = { new: 'جديد', review: 'قيد المراجعة', preparing: 'قيد التجهيز', delivering: 'جاري التوصيل', completed: 'مكتمل', cancelled: 'ملغي' };
pages.track = async (app, q) => {
  document.title = `تتبع الطلب | ${S.settings.company_name}`;
  app.innerHTML = `<div class="wrap page" style="max-width:760px"><h1 class="ptitle">تتبع حالة الطلب</h1><form class="panel form" id="tf"><div id="terr"></div>
  <label>رقم الطلب<input class="field" name="order_no" required dir="ltr" style="text-align:right" placeholder="NS-000000-00000" value="${esc(q.get('no') || '')}"></label>
  <label>رقم الهاتف المسجل في الطلب<input class="field" name="phone" type="tel" required dir="ltr" style="text-align:right" value="${esc(q.get('phone') || '')}"></label>
  <button class="btn btn-navy">عرض حالة الطلب</button></form><div id="tres"></div></div>`;
  const run = async (e) => {
    e && e.preventDefault(); $('#terr').innerHTML = '';
    const fd = Object.fromEntries(new FormData($('#tf')));
    try {
      const d = await api('/api/orders/track', { method: 'POST', body: JSON.stringify(fd) });
      const o = d.order;
      $('#tres').innerHTML = `<div class="panel" style="margin-top:18px"><div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;align-items:center"><h2 style="margin:0">طلب ${esc(o.order_no)}</h2><span class="pill ${o.status}">${STATUS[o.status]}</span></div>
      <table class="tbl" style="margin-top:14px"><thead><tr><th>المنتج</th><th>الكمية</th><th>الإجمالي</th></tr></thead><tbody>${d.items.map((i) => `<tr><td>${esc(i.name)}</td><td>${i.qty} ${esc(i.unit)}</td><td>${money(i.line_total)}</td></tr>`).join('')}</tbody></table>
      <div class="sum" style="margin-top:10px"><div><span>المنتجات</span><b>${money(o.subtotal)} ${cur()}</b></div>${o.delivery_fee ? `<div><span>التوصيل</span><b>${money(o.delivery_fee)} ${cur()}</b></div>` : ''}<div class="t"><span>الإجمالي</span><span>${money(o.total)} ${cur()}</span></div></div>
      <h3 style="margin-top:18px;color:var(--navy)">مراحل الطلب</h3><ul class="timeline">${d.events.map((ev) => `<li><b>${STATUS[ev.status]}</b><small>${new Date(ev.created_at).toLocaleString('ar-EG', { dateStyle: 'medium', timeStyle: 'short' })}</small></li>`).join('')}</ul></div>`;
    } catch (err) { $('#tres').innerHTML = ''; $('#terr').innerHTML = `<div class="alert err" role="alert">${esc(err.message)}</div>`; }
  };
  $('#tf').addEventListener('submit', run);
  if (q.get('no') && q.get('phone')) run();
};

pages.notfound = (app) => { app.innerHTML = `<div class="wrap page"><div class="empty"><h3>الصفحة غير موجودة</h3><p>الرابط الذي طلبته غير متاح.</p><a class="btn btn-navy" href="/">العودة للرئيسية</a></div></div>`; };

/* ---------- التوجيه ---------- */
let seq = 0;
async function render() {
  const my = ++seq, path = location.pathname.replace(/\/+$/, '') || '/', q = new URLSearchParams(location.search);
  let m, fn, arg;
  if (path === '/') fn = pages.home;
  else if (path === '/products') fn = pages.products;
  else if ((m = path.match(/^\/product\/(\d+)$/))) { fn = pages.product; arg = m[1]; }
  else if (path === '/cart') fn = pages.cart;
  else if ((m = path.match(/^\/order\/([\w-]+)$/))) { fn = pages.order; arg = m[1]; }
  else if (path === '/track') fn = pages.track;
  else fn = pages.notfound;
  try {
    if (!S.home || fn === pages.home) { const d = await api('/api/home'); S.home = d; S.settings = d.settings; if ($('#app')) updateNav(); }
    if (!$('#app')) shell();
    if (my !== seq) return;
    await fn($('#app'), q, arg);
    $$('.navrow a').forEach((a) => a.classList.toggle('on', a.getAttribute('href') === path + location.search));
  } catch (e) {
    if (my !== seq) return;
    const target = $('#app') || $('#shell');
    target.innerHTML = `<div class="wrap page"><div class="empty"><h3>تعذر تحميل الصفحة</h3><p>${esc(e.message)}</p><button class="btn btn-navy" onclick="location.reload()">إعادة المحاولة</button></div></div>`;
  }
}
function go(url) { history.pushState({}, '', url); render(); window.scrollTo({ top: 0 }); }
window.addEventListener('popstate', render);

document.addEventListener('click', (e) => {
  const a = e.target.closest('a[href]');
  if (a && !e.defaultPrevented && !e.metaKey && !e.ctrlKey && !e.shiftKey && a.target !== '_blank' && a.origin === location.origin && !/^\/(admin|api|img)/.test(a.pathname) && !a.hasAttribute('download')) {
    e.preventDefault(); go(a.pathname + a.search + a.hash); return;
  }
  const dbtn = e.target.closest('[data-qty] [data-d]');
  if (dbtn) {
    const inp = dbtn.parentElement.querySelector('input'), min = +inp.min || 1, max = inp.max ? +inp.max : Infinity;
    inp.value = Math.min(max, Math.max(min, (parseInt(inp.value) || min) + +dbtn.dataset.d));
    inp.dispatchEvent(new Event('change', { bubbles: true })); return;
  }
  const add = e.target.closest('[data-add]');
  if (add) {
    const w = add.parentElement.querySelector('input'), min = +w.min || 1, max = w.max ? +w.max : Infinity;
    let qty = parseInt(w.value) || min;
    if (qty < min) { qty = min; w.value = min; toast(`الحد الأدنى للطلب ${min}`, true); }
    const already = S.cart[add.dataset.add] || 0;
    if (already + qty > max) return toast(`الكمية المتاحة ${max} فقط`, true);
    addToCart(add.dataset.add, qty); toast('تمت الإضافة إلى السلة');
  }
});
document.addEventListener('submit', (e) => {
  const f = e.target.closest('[data-search]'); if (!f) return;
  e.preventDefault(); const v = f.q.value.trim(); go('/products' + (v ? '?q=' + encodeURIComponent(v) : ''));
});
render();
})();
