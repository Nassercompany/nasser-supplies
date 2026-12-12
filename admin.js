/* NASSER SUPPLIES — لوحة التحكم */
(() => {
'use strict';
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
class Raw { constructor(s) { this.s = s; } toString() { return this.s; } }
const raw = (s) => new Raw(s);
const part = (v) => (v instanceof Raw ? v.s : Array.isArray(v) ? v.map(part).join('') : esc(v));
const html = (st, ...v) => new Raw(st.reduce((a, s, i) => a + s + (i < v.length ? part(v[i]) : ''), ''));
const ico = (d) => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const NAV = [
  ['stats', 'الإحصائيات', ico('<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>')],
  ['orders', 'الطلبات', ico('<path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6"/>')],
  ['products', 'المنتجات', ico('<path d="M3 7l9-4 9 4-9 4-9-4z"/><path d="M3 7v10l9 4 9-4V7"/>')],
  ['categories', 'الأقسام', ico('<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>')],
  ['offers', 'العروض', ico('<path d="M20 12 12 20 4 12V4h8z"/><circle cx="8.500" cy="8.500" r="1.200"/>')],
  ['customers', 'العملاء', ico('<circle cx="9" cy="8" r="3.500"/><path d="M2.500 20a6.500 6.500 0 0 1 13 0M16 4.500a3.500 3.500 0 0 1 0 7M18 14a6 6 0 0 1 3.500 6"/>')],
  ['settings', 'إعدادات الموقع', ico('<circle cx="12" cy="12" r="3"/><path d="M19.400 15a1.700 1.700 0 0 0 .3 1.800l.1.1a2 2 0 1 1-2.800 2.800l-.1-.1a1.700 1.700 0 0 0-1.800-.3 1.700 1.700 0 0 0-1 1.500V21a2 2 0 1 1-4 0v-.1a1.700 1.700 0 0 0-1.100-1.500 1.700 1.700 0 0 0-1.800.3l-.1.1a2 2 0 1 1-2.800-2.800l.1-.1a1.700 1.700 0 0 0 .3-1.800 1.700 1.700 0 0 0-1.500-1H3a2 2 0 1 1 0-4h.1a1.700 1.700 0 0 0 1.500-1.100 1.700 1.700 0 0 0-.3-1.800l-.1-.1a2 2 0 1 1 2.800-2.800l.1.100a1.700 1.700 0 0 0 1.800.3H9a1.700 1.700 0 0 0 1-1.500V3a2 2 0 1 1 4 0v.1a1.700 1.700 0 0 0 1 1.500 1.700 1.700 0 0 0 1.800-.3l.1-.1a2 2 0 1 1 2.800 2.800l-.1.1a1.700 1.700 0 0 0-.3 1.800V9a1.700 1.700 0 0 0 1.500 1H21a2 2 0 1 1 0 4h-.1a1.700 1.700 0 0 0-1.500 1z"/>')],
];
const STATUS = { new: 'جديد', review: 'قيد المراجعة', preparing: 'قيد التجهيز', delivering: 'جاري التوصيل', completed: 'مكتمل', cancelled: 'ملغي' };
const money = (n) => Number(n || 0).toLocaleString('en-US', { maximumFractionDigits: 2 });
const fdate = (iso) => iso ? new Date(iso).toLocaleString('ar-EG', { timeZone: 'Africa/Cairo', dateStyle: 'medium', timeStyle: 'short' }) : '—';
const img = (id, t) => `/img/${id}${t ? '/t' : ''}`;
let SET = {};
const cur = () => SET.currency || 'ج.م';

async function api(path, { method = 'GET', body, raw: rawBody, headers = {} } = {}) {
  const h = { 'x-requested-with': 'nasser-admin', ...headers };
  let b = rawBody;
  if (body !== undefined) { b = JSON.stringify(body); h['content-type'] = 'application/json'; }
  const res = await fetch('/api/admin' + path, { method, headers: h, body: b, credentials: 'same-origin' });
  let data = {};
  try { data = await res.json(); } catch { /* ignore */ }
  if (res.status === 401 && path !== '/login' && path !== '/me') { showLogin(); throw new Error('انتهت الجلسة، سجّل الدخول مرة أخرى'); }
  if (!res.ok) throw new Error(data.error || 'حدث خطأ، حاول مرة أخرى');
  return data;
}
function toast(msg, err) { const t = document.createElement('div'); t.className = 'toast' + (err ? ' err' : ''); t.textContent = msg; $('#toasts').append(t); setTimeout(() => t.remove(), 3600); }
const fail = (e) => toast(e.message || 'حدث خطأ', true);
function modal(title, body, { wide, footer, onMount } = {}) {
  const ov = document.createElement('div'); ov.className = 'ov';
  ov.innerHTML = `<div class="modal ${wide ? 'wide' : ''}" role="dialog" aria-modal="true"><div class="mh"><h3>${esc(title)}</h3><button type="button" aria-label="إغلاق" data-x>×</button></div><div class="mb">${part(body)}</div>${footer ? `<div class="mf">${part(footer)}</div>` : ''}</div>`;
  document.body.append(ov); document.body.style.overflow = 'hidden';
  const close = () => { ov.remove(); if (!$('.ov')) document.body.style.overflow = ''; };
  ov.addEventListener('mousedown', (e) => { if (e.target === ov) close(); });
  $('[data-x]', ov).onclick = close;
  const api2 = { el: ov, close, $: (s) => $(s, ov) };
  onMount && onMount(api2);
  return api2;
}
const ask = (msg, ok = 'تأكيد') => new Promise((res) => {
  const m = modal('تأكيد الإجراء', html`<p style="margin:0;font-size:16px">${msg}</p>`, { footer: html`<button class="btn btn-line" data-no>إلغاء</button><button class="btn btn-red" data-yes>${ok}</button>` });
  m.$('[data-yes]').onclick = () => { m.close(); res(true); }; m.$('[data-no]').onclick = () => { m.close(); res(false); };
  m.el.querySelector('[data-x]').addEventListener('click', () => res(false));
});
const pager = (d, fn) => d.pages > 1 ? html`<div class="pager">${Array.from({ length: d.pages }, (_, i) => html`<button data-pg="${i + 1}" class="${d.page === i + 1 ? 'on' : ''}">${i + 1}</button>`)}</div>` : '';
function bindPager(root, fn) { $$('[data-pg]', root).forEach((b) => b.addEventListener('click', () => fn(+b.dataset.pg))); }
const debounce = (f, ms = 350) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => f(...a), ms); }; };

/* ---------- الصور: ضغط تلقائي في المتصفح ثم رفع ---------- */
async function loadBitmap(file) {
  if (window.createImageBitmap) { try { return await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch { /* fallback */ } }
  return new Promise((res, rej) => { const u = URL.createObjectURL(file), i = new Image(); i.onload = () => { res(i); URL.revokeObjectURL(u); }; i.onerror = () => rej(new Error('تعذر قراءة الصورة. اختر ملف JPG أو PNG أو WebP.')); i.src = u; });
}
function toBlob(c, type, q) { return new Promise((r) => c.toBlob(r, type, q)); }
async function compress(file, { max = 1400, cap = 900 * 1024, q0 = 0.84 } = {}) {
  const bmp = await loadBitmap(file);
  let w = bmp.width, h = bmp.height, k = Math.min(1, max / Math.max(w, h));
  let blob;
  for (let attempt = 0; attempt < 6; attempt++) {
    const cw = Math.max(1, Math.round(w * k)), ch = Math.max(1, Math.round(h * k));
    const c = document.createElement('canvas'); c.width = cw; c.height = ch;
    const g = c.getContext('2d'); g.imageSmoothingQuality = 'high';
    let type = 'image/webp';
    let test = await toBlob(c, type, 0.5);
    if (!test || test.type !== 'image/webp') { type = 'image/jpeg'; g.fillStyle = '#fff'; g.fillRect(0, 0, cw, ch); }
    g.drawImage(bmp, 0, 0, cw, ch);
    for (let q = q0; q >= 0.5; q -= 0.1) { blob = await toBlob(c, type, q); if (blob && blob.size <= cap) return blob; }
    k *= 0.8;
  }
  if (!blob || blob.size > 1250 * 1024) throw new Error('الصورة كبيرة جداً حتى بعد الضغط. اختر صورة أصغر.');
  return blob;
}
async function uploadImage(file, { max = 1400, thumb = true } = {}) {
  if (!file.type.startsWith('image/')) throw new Error('الملف المختار ليس صورة');
  const main = await compress(file, { max });
  const r = await api('/images', { method: 'POST', raw: main, headers: { 'content-type': main.type } });
  if (thumb) { try { const t = await compress(file, { max: 480, cap: 90 * 1024, q0: 0.78 }); await api(`/images/${r.id}/thumb`, { method: 'PUT', raw: t, headers: { 'content-type': t.type } }); } catch { /* الصورة الأصلية تكفي */ } }
  return r.id;
}
// منتقي صور: قائمة معرفات صور مع رفع من الاستوديو
function imagePicker(host, { ids = [], multiple = false, max = 10, size = 1400, thumb = true, label = 'إضافة صورة', onChange } = {}) {
  let list = [...ids], busy = 0;
  const draw = () => {
    host.innerHTML = `<div class="imgs">${list.map((id, i) => `<div class="it ${i === 0 && multiple ? 'first' : ''}"><img src="${img(id, 1)}" alt="" onerror="this.src='${img(id)}'">${i === 0 && multiple ? '<span class="cv">الرئيسية</span>' : ''}<button type="button" class="x" data-rm="${i}" aria-label="حذف">×</button>${multiple && i > 0 ? `<button type="button" class="mv" data-first="${i}" title="جعلها الرئيسية">★</button>` : ''}</div>`).join('')}${busy ? '<div class="it busy">جاري الرفع...</div>' : ''}${list.length + busy < max ? `<button type="button" class="add" data-add>＋<br>${label}</button>` : ''}</div><input type="file" accept="image/*" ${multiple ? 'multiple' : ''} hidden>`;
    const inp = $('input[type=file]', host);
    const addBtn = $('[data-add]', host); if (addBtn) addBtn.onclick = () => inp.click();
    inp.onchange = async () => {
      const files = [...inp.files].slice(0, max - list.length); inp.value = '';
      for (const f of files) {
        busy++; draw();
        try { const id = await uploadImage(f, { max: size, thumb }); if (multiple) list.push(id); else list = [id]; onChange && onChange(list); }
        catch (e) { fail(e); }
        busy--; draw();
      }
    };
    $$('[data-rm]', host).forEach((b) => b.onclick = () => { list.splice(+b.dataset.rm, 1); onChange && onChange(list); draw(); });
    $$('[data-first]', host).forEach((b) => b.onclick = () => { const [x] = list.splice(+b.dataset.first, 1); list.unshift(x); onChange && onChange(list); draw(); });
  };
  draw();
  return { get: () => list, set: (l) => { list = [...l]; draw(); } };
}

/* ---------- الدخول والهيكل ---------- */
function showLogin() {
  $('#root').innerHTML = `<div class="login"><form id="lf"><div class="logo"><span class="mark">N</span><div><h1>لوحة تحكم المتجر</h1><small>NASSER SUPPLIES</small></div></div><div id="le"></div>
  <label class="f">اسم المستخدم<input class="field" name="username" autocomplete="username" required dir="ltr" style="text-align:right"></label>
  <label class="f">كلمة المرور<input class="field" name="password" type="password" autocomplete="current-password" required dir="ltr" style="text-align:right"></label>
  <button class="btn btn-gold" style="width:100%">تسجيل الدخول</button></form></div>`;
  $('#lf').onsubmit = async (e) => {
    e.preventDefault(); const b = $('#lf button'); b.disabled = true; $('#le').innerHTML = '';
    try { await api('/login', { method: 'POST', body: Object.fromEntries(new FormData(e.target)) }); start(); }
    catch (err) { $('#le').innerHTML = `<div class="err">${esc(err.message)}</div>`; b.disabled = false; }
  };
}
function shell() {
  $('#root').innerHTML = `<div class="app"><aside class="side" id="side"><div class="br"><span class="mark">N</span><div><b>${esc(SET.company_name || 'ناصر للتوريدات')}</b><small>NASSER SUPPLIES</small></div></div>
  ${NAV.map(([k, n, ic]) => `<a href="#/${k}" data-nav="${k}">${ic}<span>${n}</span></a>`).join('')}<span class="sp"></span><a href="/" target="_blank" rel="noopener">${ico('<path d="M14 4h6v6M20 4l-9 9M18 14v5H5V6h5"/>')}<span>عرض المتجر</span></a>
  <button class="lo" id="logout">${ico('<path d="M9 4H5v16h4M16 8l4 4-4 4M20 12H9"/>')}<span>تسجيل الخروج</span></button></aside>
  <main class="main"><div class="top"><div style="display:flex;gap:10px;align-items:center"><button class="burger" id="bg" aria-label="القائمة">${ico('<path d="M3 6h18M3 12h18M3 18h18"/>')}</button><h1 id="ttl"></h1></div><div id="topact"></div></div><div id="view"></div></main></div>`;
  $('#logout').onclick = async () => { try { await api('/logout', { method: 'POST' }); } catch { /* ignore */ } showLogin(); };
  $('#bg').onclick = () => { $('#side').classList.add('open'); const s = document.createElement('div'); s.className = 'scrim'; s.onclick = () => { $('#side').classList.remove('open'); s.remove(); }; document.body.append(s); };
}
const PAGES = {};
async function route() {
  const k = (location.hash.replace('#/', '').split('?')[0]) || 'stats';
  const page = PAGES[k] ? k : 'stats';
  $$('[data-nav]').forEach((a) => a.classList.toggle('on', a.dataset.nav === page));
  $('#side')?.classList.remove('open'); $('.scrim')?.remove();
  $('#ttl').textContent = NAV.find((n) => n[0] === page)[1]; $('#topact').innerHTML = '';
  const v = $('#view'); v.innerHTML = '<div class="empty">جاري التحميل...</div>';
  try { await PAGES[page](v); } catch (e) { v.innerHTML = `<div class="err">${esc(e.message)}</div>`; }
}
async function start() {
  try { SET = (await api('/settings')).settings; } catch { return showLogin(); }
  shell(); route();
}
window.addEventListener('hashchange', () => $('#view') && route());

/* ---------- الإحصائيات ---------- */
function lineChart(host, data, key, { color, fmt, label }) {
  const W = 720, H = 250, pl = 54, pr = 14, pt = 14, pb = 30, n = data.length;
  const max = Math.max(...data.map((d) => d[key]), key === 'orders' ? 4 : 1);
  const nice = (() => { const p = 10 ** Math.floor(Math.log10(max)); return Math.ceil(max / p * 2) / 2 * p || 1; })();
  const x = (i) => pl + i * (W - pl - pr) / (n - 1), y = (v) => pt + (1 - v / nice) * (H - pt - pb);
  const pts = data.map((d, i) => [x(i), y(d[key])]);
  const path = pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join('');
  const grid = [0, .25, .5, .75, 1].map((f) => `<line x1="${pl}" x2="${W - pr}" y1="${y(nice * f)}" y2="${y(nice * f)}" stroke="#E5E0D3" stroke-dasharray="3 4"/><text x="${pl - 8}" y="${y(nice * f) + 4}" text-anchor="end" font-size="11" fill="#667086">${fmt(nice * f, true)}</text>`).join('');
  const xl = data.map((d, i) => (i % 5 === 0 || i === n - 1) ? `<text x="${x(i)}" y="${H - 8}" text-anchor="middle" font-size="11" fill="#667086">${d.date.slice(8)}/${d.date.slice(5, 7)}</text>` : '').join('');
  host.innerHTML = `<div class="chart"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(label)}">${grid}${xl}<path d="${path}L${x(n - 1)} ${y(0)}L${x(0)} ${y(0)}Z" fill="${color}" opacity=".12"/><path d="${path}" fill="none" stroke="${color}" stroke-width="2.4" stroke-linejoin="round"/>
  <line id="cl" y1="${pt}" y2="${H - pb}" stroke="${color}" stroke-dasharray="3 3" opacity="0"/><circle id="cd" r="5" fill="#fff" stroke="${color}" stroke-width="2.500" opacity="0"/><rect id="ca" x="${pl}" y="${pt}" width="${W - pl - pr}" height="${H - pt - pb}" fill="transparent"/></svg><div class="tip"></div></div>
  <details><summary>عرض البيانات اليومية</summary><div class="tw" style="max-height:300px;overflow:auto"><table><thead><tr><th>التاريخ</th><th>${label}</th></tr></thead><tbody>${[...data].reverse().map((d) => `<tr><td>${d.date}</td><td>${fmt(d[key])}</td></tr>`).join('')}</tbody></table></div></details>`;
  const svg = $('svg', host), tip = $('.tip', host), cl = $('#cl', host), cd = $('#cd', host), box = $('.chart', host);
  const move = (e) => {
    const r = svg.getBoundingClientRect(), px = ((e.touches ? e.touches[0].clientX : e.clientX) - r.left) / r.width * W;
    const i = Math.max(0, Math.min(n - 1, Math.round((px - pl) / ((W - pl - pr) / (n - 1)))));
    cl.setAttribute('x1', pts[i][0]); cl.setAttribute('x2', pts[i][0]); cd.setAttribute('cx', pts[i][0]); cd.setAttribute('cy', pts[i][1]);
    cl.style.opacity = cd.style.opacity = 1;
    tip.style.display = 'block'; tip.textContent = `${data[i].date} — ${fmt(data[i][key])}`;
    tip.style.left = (pts[i][0] / W * box.clientWidth) + 'px'; tip.style.top = (pts[i][1] / H * (box.clientWidth * H / W)) + 'px';
  };
  const out = () => { cl.style.opacity = cd.style.opacity = 0; tip.style.display = 'none'; };
  const a = $('#ca', host); a.addEventListener('mousemove', move); a.addEventListener('touchmove', move, { passive: true }); a.addEventListener('mouseleave', out); a.addEventListener('touchend', out);
}
PAGES.stats = async (v) => {
  const d = await api('/stats'), c = d.cards;
  const card = (t, val, cls = '', sub = '') => html`<div class="stat ${cls}"><small>${t}</small><b>${val}</b>${sub ? html`<em>${sub}</em>` : ''}</div>`;
  v.innerHTML = html`<div class="cards">
    ${card('إجمالي الطلبات', c.total_orders)}${card('طلبات اليوم', c.today_orders, 'g', 'مبيعات اليوم ' + money(c.today_sales) + ' ' + cur())}${card('الطلبات الجديدة', c.new_orders, 'g')}
    ${card('الطلبات المكتملة', c.completed_orders, 'ok')}${card('الطلبات الملغاة', c.cancelled_orders, 'bad')}${card('إجمالي المبيعات', money(c.total_sales) + ' ' + cur(), 'g', 'بدون الطلبات الملغاة')}
    ${card('عدد العملاء', c.customers)}${card('عدد المنتجات', c.products)}${card('عدد الأقسام', c.categories)}</div>
    <div class="two"><div class="panel"><h2>الطلبات — آخر 30 يوماً</h2><div id="c1"></div></div><div class="panel"><h2>المبيعات — آخر 30 يوماً</h2><div id="c2"></div></div></div>
    ${d.low_stock.length ? html`<div class="panel"><h2>منتجات قاربت على النفاد</h2><div class="tw"><table><tbody>${d.low_stock.map((p) => html`<tr><td>${p.name}</td><td><span class="pill ${p.stock_qty ? '' : 'bad'}">${p.stock_qty ? 'المتبقي ' + p.stock_qty + ' ' + p.unit : 'نفدت الكمية'}</span></td></tr>`)}</tbody></table></div></div>` : ''}`.s;
  lineChart($('#c1'), d.daily, 'orders', { color: '#1A3A66', fmt: (n) => String(Math.round(n)), label: 'عدد الطلبات' });
  lineChart($('#c2'), d.daily, 'sales', { color: '#B8913A', fmt: (n, short) => short && n >= 1000 ? Math.round(n / 1000) + 'k' : money(n), label: 'المبيعات (' + cur() + ')' });
};

/* ---------- الطلبات ---------- */
const stSel = (id, st) => html`<select class="field" style="min-width:140px;padding:5px 8px;min-height:36px" data-st="${id}">${Object.entries(STATUS).map(([k, n]) => html`<option value="${k}" ${k === st ? 'selected' : ''}>${n}</option>`)}</select>`;
PAGES.orders = async (v) => {
  const F = { q: '', status: '', from: '', to: '', page: 1 };
  v.innerHTML = html`<div class="panel"><div class="tools"><input class="field grow" id="oq" type="search" placeholder="بحث برقم الطلب أو اسم العميل أو الهاتف"><select class="field" id="os" style="width:auto"><option value="">كل الحالات</option>${Object.entries(STATUS).map(([k, n]) => html`<option value="${k}">${n}</option>`)}</select><input class="field" id="of" type="date" style="width:auto" title="من تاريخ"><input class="field" id="ot" type="date" style="width:auto" title="إلى تاريخ"></div><div id="ol"></div></div>`.s;
  const load = async () => {
    const d = await api('/orders?' + new URLSearchParams({ ...F, limit: 20 }));
    $('#ol').innerHTML = d.items.length ? html`<div class="tw"><table class="rt"><thead><tr><th>رقم الطلب</th><th>العميل</th><th>الهاتف</th><th>المنتجات</th><th>الإجمالي</th><th>التاريخ</th><th>الحالة</th><th>إجراءات</th></tr></thead><tbody>${d.items.map((o) => html`<tr>
      <td data-l="رقم الطلب"><b dir="ltr">${o.order_no}</b></td><td data-l="العميل">${o.customer_name}${o.org ? html`<br><small style="color:var(--muted)">${o.org}</small>` : ''}</td><td data-l="الهاتف" dir="ltr">${o.phone}</td><td data-l="المنتجات">${o.items_count}</td>
      <td data-l="الإجمالي"><b>${money(o.total)}</b> ${cur()}</td><td data-l="التاريخ">${fdate(o.created_at)}</td><td data-l="الحالة">${stSel(o.id, o.status)}</td>
      <td class="nl"><div class="acts"><button class="btn btn-line btn-sm" data-view="${o.id}">تفاصيل</button><button class="btn btn-line btn-sm" data-inv="${o.id}">فاتورة</button>${o.status === 'cancelled' ? html`<button class="btn btn-red btn-sm" data-del="${o.id}">حذف</button>` : html`<button class="btn btn-red btn-sm" data-cancel="${o.id}">إلغاء</button>`}</div></td></tr>`)}</tbody></table></div>${pager(d)}`.s : '<div class="empty">لا توجد طلبات مطابقة</div>';
    bindPager($('#ol'), (p) => { F.page = p; load().catch(fail); });
    $$('[data-st]', $('#ol')).forEach((s) => s.onchange = async () => { try { await api(`/orders/${s.dataset.st}/status`, { method: 'POST', body: { status: s.value } }); toast('تم تحديث حالة الطلب'); } catch (e) { fail(e); } load().catch(fail); });
    $$('[data-view]', $('#ol')).forEach((b) => b.onclick = () => orderModal(+b.dataset.view, load));
    $$('[data-inv]', $('#ol')).forEach((b) => b.onclick = () => printInvoice(+b.dataset.inv));
    $$('[data-cancel]', $('#ol')).forEach((b) => b.onclick = async () => { if (await ask('سيتم إلغاء الطلب وإرجاع الكميات إلى المخزون. متابعة؟', 'إلغاء الطلب')) { try { await api(`/orders/${b.dataset.cancel}/status`, { method: 'POST', body: { status: 'cancelled' } }); toast('تم إلغاء الطلب'); load(); } catch (e) { fail(e); } } });
    $$('[data-del]', $('#ol')).forEach((b) => b.onclick = async () => { if (await ask('سيتم حذف الطلب نهائياً. لا يمكن التراجع.', 'حذف نهائي')) { try { await api(`/orders/${b.dataset.del}`, { method: 'DELETE' }); toast('تم حذف الطلب'); load(); } catch (e) { fail(e); } } });
  };
  const re = () => { F.page = 1; load().catch(fail); };
  $('#oq').oninput = debounce((e) => { F.q = e.target.value; re(); });
  $('#os').onchange = (e) => { F.status = e.target.value; re(); }; $('#of').onchange = (e) => { F.from = e.target.value; re(); }; $('#ot').onchange = (e) => { F.to = e.target.value; re(); };
  await load();
};
async function orderModal(id, after) {
  const d = await api('/orders/' + id), o = d.order;
  modal('طلب ' + o.order_no, html`<div class="kvs"><div><small>العميل</small><b>${o.customer_name}</b></div><div><small>الهاتف</small><b dir="ltr">${o.phone}</b></div>
    <div><small>المنشأة</small>${o.org || '—'}</div><div><small>طريقة الاستلام</small>${o.method === 'delivery' ? 'توصيل' : 'استلام من الشركة'}</div><div style="grid-column:1/-1"><small>العنوان</small>${o.address || '—'}</div>${o.notes ? html`<div style="grid-column:1/-1"><small>ملاحظات</small>${o.notes}</div>` : ''}
    <div><small>تاريخ الطلب</small>${fdate(o.created_at)}</div><div><small>الحالة</small>${stSel(o.id, o.status)}</div></div>
    <div class="tw"><table><thead><tr><th>المنتج</th><th>السعر</th><th>الكمية</th><th>الإجمالي</th></tr></thead><tbody>${d.items.map((i) => html`<tr><td>${i.name}</td><td>${money(i.price)}</td><td>${i.qty} ${i.unit}</td><td>${money(i.line_total)}</td></tr>`)}
    <tr><td colspan="3">إجمالي المنتجات</td><td>${money(o.subtotal)}</td></tr>${o.delivery_fee ? html`<tr><td colspan="3">التوصيل</td><td>${money(o.delivery_fee)}</td></tr>` : ''}<tr><td colspan="3"><b>الإجمالي</b></td><td><b>${money(o.total)} ${cur()}</b></td></tr></tbody></table></div>
    <h3 style="margin:16px 0 8px;font-size:15px">سجل الحالات</h3>${d.events.map((e) => html`<div style="padding:3px 0"><span class="pill ${e.status}">${STATUS[e.status]}</span> <small style="color:var(--muted)">${fdate(e.created_at)}</small></div>`)}`,
    { wide: true, footer: html`<button class="btn btn-navy" data-p>طباعة الفاتورة</button>`,
      onMount: (m) => { m.$('[data-p]').onclick = () => printInvoice(id); const s = m.$('[data-st]'); s.onchange = async () => { try { await api(`/orders/${id}/status`, { method: 'POST', body: { status: s.value } }); toast('تم تحديث حالة الطلب'); m.close(); after && after(); } catch (e) { fail(e); } }; } });
}
async function printInvoice(id) {
  const w = window.open('', '_blank');
  if (!w) return toast('اسمح بالنوافذ المنبثقة لطباعة الفاتورة', true);
  w.document.write('<p style="font-family:sans-serif;padding:20px">جاري تجهيز الفاتورة...</p>');
  try {
    const [d, s] = await Promise.all([api('/orders/' + id), api('/settings')]); const o = d.order, S = s.settings, cu = S.currency || 'ج.م';
    w.document.open();
    w.document.write(`<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>فاتورة ${esc(o.order_no)}</title><style>
    body{font-family:Tahoma,Arial,sans-serif;color:#17202F;margin:0;padding:28px;font-size:14px}.h{display:flex;justify-content:space-between;align-items:flex-start;border-bottom:3px solid #0A1B33;padding-bottom:14px;margin-bottom:18px;gap:20px}
    .h img{max-height:70px}.h h1{margin:0;font-size:22px;color:#0A1B33}.h small{color:#B8913A;letter-spacing:.12em}.m{display:grid;grid-template-columns:1fr 1fr;gap:6px 24px;margin-bottom:18px}.m span{color:#667086}
    table{width:100%;border-collapse:collapse}th{background:#0A1B33;color:#fff;padding:8px;text-align:start}td{padding:8px;border-bottom:1px solid #ddd}.t td{border:0;text-align:end}.tot{font-size:17px;font-weight:700}
    .f{margin-top:30px;text-align:center;color:#667086;font-size:12.5px;border-top:1px solid #ddd;padding-top:10px}@media print{body{padding:0}}</style></head><body>
    <div class="h"><div><h1>${esc(S.company_name)}</h1><small>${esc(S.brand_name)}</small><div>${esc(S.address)}</div><div dir="ltr" style="text-align:right">${esc(S.phone)}</div></div>${S.logo_image ? `<img src="/img/${esc(S.logo_image)}" alt="">` : ''}<div style="text-align:end"><b style="font-size:18px">فاتورة طلب</b><div dir="ltr">${esc(o.order_no)}</div><div>${esc(fdate(o.created_at))}</div></div></div>
    <div class="m"><div><span>العميل:</span> ${esc(o.customer_name)}</div><div><span>الهاتف:</span> <span dir="ltr" style="color:inherit">${esc(o.phone)}</span></div><div><span>المنشأة:</span> ${esc(o.org || '—')}</div><div><span>الاستلام:</span> ${o.method === 'delivery' ? 'توصيل' : 'استلام من الشركة'}</div><div style="grid-column:1/-1"><span>العنوان:</span> ${esc(o.address || '—')}</div>${o.notes ? `<div style="grid-column:1/-1"><span>ملاحظات:</span> ${esc(o.notes)}</div>` : ''}</div>
    <table><thead><tr><th>#</th><th>المنتج</th><th>السعر</th><th>الكمية</th><th>الإجمالي</th></tr></thead><tbody>${d.items.map((i, n) => `<tr><td>${n + 1}</td><td>${esc(i.name)}</td><td>${money(i.price)}</td><td>${i.qty} ${esc(i.unit)}</td><td>${money(i.line_total)}</td></tr>`).join('')}</tbody></table>
    <table class="t" style="margin-top:10px"><tr><td>إجمالي المنتجات</td><td style="width:140px">${money(o.subtotal)} ${esc(cu)}</td></tr>${o.delivery_fee ? `<tr><td>التوصيل</td><td>${money(o.delivery_fee)} ${esc(cu)}</td></tr>` : ''}<tr class="tot"><td>الإجمالي المستحق</td><td>${money(o.total)} ${esc(cu)}</td></tr></table>
    <div class="f">${esc(S.footer_note || '')}</div><script>window.onload=()=>setTimeout(()=>window.print(),300)<\/script></body></html>`);
    w.document.close();
  } catch (e) { w.close(); fail(e); }
}

/* ---------- المنتجات ---------- */
const UNITS = ['قطعة', 'كرتونة', 'كيلو', 'عبوة', 'شوال', 'لتر', 'جركن', 'علبة', 'دستة', 'طن', 'جرام', 'باكيت'];
const r2 = (n) => Math.round(n * 100) / 100;
async function catOptions() { return (await api('/categories')).items; }
PAGES.products = async (v) => {
  const F = { q: '', category: '', state: '', page: 1 };
  const cats = await catOptions();
  $('#topact').innerHTML = '<button class="btn btn-gold" id="addp">＋ إضافة منتج</button>';
  $('#addp').onclick = () => productForm(null, cats, () => load().catch(fail));
  v.innerHTML = html`<div class="panel"><div class="tools"><input class="field grow" id="pq" type="search" placeholder="ابحث باسم المنتج"><select class="field" id="pc" style="width:auto"><option value="">كل الأقسام</option>${cats.map((c) => html`<option value="${c.id}">${c.name}</option>`)}</select><select class="field" id="ps" style="width:auto"><option value="">كل الحالات</option><option value="hidden">المخفية</option><option value="low">كمية قليلة</option></select></div><div id="pl"></div></div>`.s;
  const load = async () => {
    const d = await api('/products?' + new URLSearchParams({ ...F, limit: 20 }));
    $('#pl').innerHTML = d.items.length ? html`<div class="tw"><table class="rt"><thead><tr><th>الصورة</th><th>الاسم</th><th>القسم</th><th>السعر</th><th>الخصم</th><th>المتاح</th><th>الحالة</th><th>الإجراءات</th></tr></thead><tbody>${d.items.map((p) => html`<tr>
      <td data-l="الصورة">${p.cover_image ? html`<img class="thumb" src="${img(p.cover_image, 1)}" alt="">` : html`<div class="thumb"></div>`}</td><td data-l="الاسم"><b>${p.name}</b>${p.featured ? html` <span class="pill review">مميز</span>` : ''}${p.is_new ? html` <span class="pill ok">جديد</span>` : ''}</td>
      <td data-l="القسم">${p.category_name || '—'}</td><td data-l="السعر"><b>${money(p.price)}</b> / ${p.unit}${p.price_before ? html`<br><s style="color:var(--muted)">${money(p.price_before)}</s>` : ''}</td>
      <td data-l="الخصم">${p.discount ? html`<span class="pill bad">${p.discount}%${p.on_offer ? ' (عرض)' : ''}</span>` : '—'}</td><td data-l="المتاح">${p.stock_qty == null ? 'غير محدود' : p.stock_qty}</td>
      <td data-l="الحالة"><span class="pill ${p.active ? 'ok' : 'bad'}">${p.active ? 'ظاهر' : 'مخفي'}</span> ${p.available ? '' : html`<span class="pill bad">غير متوفر</span>`}</td>
      <td class="nl"><div class="acts"><button class="btn btn-line btn-sm" data-edit="${p.id}">تعديل</button><button class="btn btn-line btn-sm" data-tg="${p.id}" data-v="${p.active ? 0 : 1}">${p.active ? 'إخفاء' : 'إظهار'}</button><button class="btn btn-red btn-sm" data-del="${p.id}" data-n="${p.name}">حذف</button></div></td></tr>`)}</tbody></table></div>${pager(d)}`.s : '<div class="empty">لا توجد منتجات. اضغط «إضافة منتج» للبدء.</div>';
    bindPager($('#pl'), (p) => { F.page = p; load().catch(fail); });
    $$('[data-edit]', $('#pl')).forEach((b) => b.onclick = () => productForm(+b.dataset.edit, cats, () => load().catch(fail)).catch(fail));
    $$('[data-tg]', $('#pl')).forEach((b) => b.onclick = async () => { try { await api(`/products/${b.dataset.tg}/toggle`, { method: 'POST', body: { field: 'active', value: +b.dataset.v } }); toast('تم التحديث'); load(); } catch (e) { fail(e); } });
    $$('[data-del]', $('#pl')).forEach((b) => b.onclick = async () => { if (await ask(`حذف المنتج «${b.dataset.n}» نهائياً مع صوره وعروضه؟ الطلبات السابقة تحتفظ ببياناتها.`, 'حذف المنتج')) { try { await api('/products/' + b.dataset.del, { method: 'DELETE' }); toast('تم حذف المنتج'); load(); } catch (e) { fail(e); } } });
  };
  const re = () => { F.page = 1; load().catch(fail); };
  $('#pq').oninput = debounce((e) => { F.q = e.target.value; re(); }); $('#pc').onchange = (e) => { F.category = e.target.value; re(); }; $('#ps').onchange = (e) => { F.state = e.target.value; re(); };
  await load();
};
async function productForm(id, cats, done) {
  const p = id ? (await api('/products/' + id)).product : { name: '', description: '', category_id: '', price: '', old_price: '', discount_percent: '', unit: 'قطعة', min_qty: 1, available: 1, stock_qty: null, featured: 0, is_new: 0, active: 1, images: [] };
  let imgs = [...p.images];
  const m = modal(id ? 'تعديل المنتج' : 'إضافة منتج', html`<div id="pe"></div><div class="fgrid">
    <label class="f full">اسم المنتج *<input class="field" id="f-name" maxlength="200" value="${p.name}"></label>
    <label class="f">القسم<select class="field" id="f-cat"><option value="">بدون قسم</option>${cats.map((c) => html`<option value="${c.id}" ${c.id === p.category_id ? 'selected' : ''}>${c.name}</option>`)}</select></label>
    <label class="f">وحدة البيع<input class="field" id="f-unit" list="units" maxlength="30" value="${p.unit}"><datalist id="units">${UNITS.map((u) => html`<option value="${u}">`)}</datalist></label>
    <label class="f">سعر الجملة (${cur()}) *<input class="field" id="f-price" type="number" step="0.01" min="0" inputmode="decimal" value="${p.price}"></label>
    <label class="f">السعر قبل الخصم <small>(اختياري)</small><input class="field" id="f-old" type="number" step="0.01" min="0" inputmode="decimal" value="${p.old_price ?? ''}"></label>
    <label class="f">نسبة الخصم % <small>(تُحسب تلقائياً)</small><input class="field" id="f-pct" type="number" min="0" max="99" inputmode="numeric" value="${p.discount_percent || ''}"></label>
    <label class="f">أقل كمية للطلب<input class="field" id="f-min" type="number" min="1" inputmode="numeric" value="${p.min_qty}"></label>
    <label class="f">الكمية المتاحة <small>(اتركها فارغة = غير محدودة)</small><input class="field" id="f-stock" type="number" min="0" inputmode="numeric" value="${p.stock_qty ?? ''}"></label>
    <div class="f"><label class="sw"><input type="checkbox" id="f-av" ${p.available ? 'checked' : ''}> متوفر للطلب</label><label class="sw"><input type="checkbox" id="f-act" ${p.active ? 'checked' : ''}> ظاهر في المتجر</label></div>
    <div class="f full"><div style="display:flex;gap:22px;flex-wrap:wrap"><label class="sw"><input type="checkbox" id="f-feat" ${p.featured ? 'checked' : ''}> منتج مميز</label><label class="sw"><input type="checkbox" id="f-new" ${p.is_new ? 'checked' : ''}> منتج جديد</label></div></div>
    <label class="f full">وصف المنتج<textarea class="field" id="f-desc" rows="4" maxlength="4000">${p.description}</textarea></label>
    <div class="f full">صور المنتج <small>(أول صورة هي الرئيسية — تُضغط وتُحسَّن تلقائياً)</small><div id="f-imgs"></div></div></div>`,
    { wide: true, footer: html`<button class="btn btn-line" data-c>إلغاء</button><button class="btn btn-gold" data-s>${id ? 'حفظ التعديلات' : 'إضافة المنتج'}</button>`,
      onMount: (m) => {
        imagePicker(m.$('#f-imgs'), { ids: imgs, multiple: true, max: 10, onChange: (l) => { imgs = l; } });
        const price = m.$('#f-price'), old = m.$('#f-old'), pct = m.$('#f-pct');
        const fromPct = () => { const o = +old.value, c = +pct.value; if (o > 0 && c > 0 && c < 100) price.value = r2(o * (1 - c / 100)); };
        old.oninput = fromPct; pct.oninput = fromPct;
        price.oninput = () => { const o = +old.value, pr = +price.value; pct.value = o > pr && pr > 0 ? Math.round((1 - pr / o) * 100) : ''; };
        m.$('[data-c]').onclick = m.close;
        m.$('[data-s]').onclick = async () => {
          const b = m.$('[data-s]'); b.disabled = true; m.$('#pe').innerHTML = '';
          const body = { name: m.$('#f-name').value, category_id: m.$('#f-cat').value || null, unit: m.$('#f-unit').value, price: price.value, old_price: old.value || null,
            min_qty: m.$('#f-min').value || 1, stock_qty: m.$('#f-stock').value === '' ? null : m.$('#f-stock').value, available: m.$('#f-av').checked, active: m.$('#f-act').checked,
            featured: m.$('#f-feat').checked, is_new: m.$('#f-new').checked, description: m.$('#f-desc').value, images: imgs };
          try { await api(id ? '/products/' + id : '/products', { method: id ? 'PUT' : 'POST', body }); toast(id ? 'تم حفظ التعديلات' : 'تمت إضافة المنتج'); m.close(); done(); }
          catch (e) { m.$('#pe').innerHTML = `<div class="err">${esc(e.message)}</div>`; m.el.scrollTo(0, 0); b.disabled = false; }
        };
      } });
}

/* ---------- الأقسام ---------- */
PAGES.categories = async (v) => {
  $('#topact').innerHTML = '<button class="btn btn-gold" id="addc">＋ إضافة قسم</button>';
  $('#addc').onclick = () => catForm(null, load);
  v.innerHTML = '<div class="panel" id="cl"></div>';
  async function load() {
    const { items } = await api('/categories');
    $('#cl').innerHTML = items.length ? html`<div class="tw"><table class="rt"><thead><tr><th>الصورة</th><th>القسم</th><th>الوصف</th><th>المنتجات</th><th>الترتيب</th><th>الحالة</th><th>الإجراءات</th></tr></thead><tbody>${items.map((c, i) => html`<tr>
      <td data-l="الصورة">${c.image_id ? html`<img class="thumb" src="${img(c.image_id, 1)}" alt="">` : html`<div class="thumb"></div>`}</td><td data-l="القسم"><b>${c.name}</b></td><td data-l="الوصف" style="max-width:260px;color:var(--muted)">${c.description || '—'}</td><td data-l="المنتجات">${c.products_count}</td>
      <td data-l="الترتيب"><div class="acts"><button class="btn btn-line btn-sm" data-mv="${i}" data-d="-1" ${i === 0 ? 'disabled' : ''} aria-label="أعلى">▲</button><button class="btn btn-line btn-sm" data-mv="${i}" data-d="1" ${i === items.length - 1 ? 'disabled' : ''} aria-label="أسفل">▼</button></div></td>
      <td data-l="الحالة"><span class="pill ${c.active ? 'ok' : 'bad'}">${c.active ? 'ظاهر' : 'مخفي'}</span></td>
      <td class="nl"><div class="acts"><button class="btn btn-line btn-sm" data-ed="${c.id}">تعديل</button><button class="btn btn-red btn-sm" data-del="${c.id}" data-n="${c.name}" data-c="${c.products_count}">حذف</button></div></td></tr>`)}</tbody></table></div>`.s : '<div class="empty">لا توجد أقسام. أضف أول قسم.</div>';
    $$('[data-mv]', $('#cl')).forEach((b) => b.onclick = async () => {
      const i = +b.dataset.mv, j = i + +b.dataset.d, ids = items.map((c) => c.id); [ids[i], ids[j]] = [ids[j], ids[i]];
      try { await api('/categories/reorder', { method: 'POST', body: { ids } }); load(); } catch (e) { fail(e); }
    });
    $$('[data-ed]', $('#cl')).forEach((b) => b.onclick = () => catForm(items.find((c) => c.id === +b.dataset.ed), load));
    $$('[data-del]', $('#cl')).forEach((b) => b.onclick = async () => { if (await ask(`حذف القسم «${b.dataset.n}»؟${+b.dataset.c ? ` سيبقى ${b.dataset.c} منتج بدون قسم.` : ''}`, 'حذف القسم')) { try { await api('/categories/' + b.dataset.del, { method: 'DELETE' }); toast('تم حذف القسم'); load(); } catch (e) { fail(e); } } });
  }
  await load();
};
function catForm(c, done) {
  let ids = c && c.image_id ? [c.image_id] : [];
  modal(c ? 'تعديل القسم' : 'إضافة قسم', html`<div id="ce"></div><div class="fgrid"><label class="f full">اسم القسم *<input class="field" id="c-name" maxlength="100" value="${c?.name || ''}"></label>
    <label class="f full">وصف القسم<textarea class="field" id="c-desc" rows="3" maxlength="500">${c?.description || ''}</textarea></label>
    <label class="f">ترتيب الظهور <small>(الأصغر أولاً)</small><input class="field" id="c-sort" type="number" value="${c?.sort_order ?? ''}"></label>
    <div class="f"><label class="sw" style="margin-top:22px"><input type="checkbox" id="c-act" ${!c || c.active ? 'checked' : ''}> ظاهر في المتجر</label></div>
    <div class="f full">صورة القسم<div id="c-img"></div></div></div>`,
    { footer: html`<button class="btn btn-line" data-c>إلغاء</button><button class="btn btn-gold" data-s>حفظ</button>`,
      onMount: (m) => {
        imagePicker(m.$('#c-img'), { ids, size: 1000, onChange: (l) => { ids = l; } });
        m.$('[data-c]').onclick = m.close;
        m.$('[data-s]').onclick = async () => {
          const b = m.$('[data-s]'); b.disabled = true;
          const body = { name: m.$('#c-name').value, description: m.$('#c-desc').value, sort_order: m.$('#c-sort').value || 0, active: m.$('#c-act').checked, image_id: ids[0] || null };
          try { await api(c ? '/categories/' + c.id : '/categories', { method: c ? 'PUT' : 'POST', body }); toast('تم الحفظ'); m.close(); done(); }
          catch (e) { m.$('#ce').innerHTML = `<div class="err">${esc(e.message)}</div>`; b.disabled = false; }
        };
      } });
}

/* ---------- العروض ---------- */
const todayCairo = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Africa/Cairo' });
PAGES.offers = async (v) => {
  $('#topact').innerHTML = '<button class="btn btn-gold" id="addo">＋ إنشاء عرض</button>';
  $('#addo').onclick = () => offerForm(null, load);
  v.innerHTML = '<div class="panel" id="ol"></div>';
  async function load() {
    const { items } = await api('/offers'), t = todayCairo();
    $('#ol').innerHTML = items.length ? html`<div class="tw"><table class="rt"><thead><tr><th>المنتج</th><th>السعر العادي</th><th>سعر العرض</th><th>الخصم</th><th>الفترة</th><th>الحالة</th><th>الإجراءات</th></tr></thead><tbody>${items.map((o) => {
      const st = !o.active ? ['متوقف', 'bad'] : o.running ? ['ساري الآن', 'ok'] : o.ends_at && o.ends_at < t ? ['منتهي', 'bad'] : ['لم يبدأ بعد', 'review'];
      return html`<tr><td data-l="المنتج"><b>${o.product_name}</b>${o.title ? html`<br><small style="color:var(--muted)">${o.title}</small>` : ''}</td><td data-l="السعر العادي">${money(o.product_price)}</td><td data-l="سعر العرض"><b>${money(o.offer_price)}</b> / ${o.unit}</td><td data-l="الخصم"><span class="pill bad">${o.discount_percent}%</span></td>
        <td data-l="الفترة">${o.starts_at || 'من الآن'} ← ${o.ends_at || 'مفتوح'}</td><td data-l="الحالة"><span class="pill ${st[1]}">${st[0]}</span></td>
        <td class="nl"><div class="acts"><button class="btn btn-line btn-sm" data-tg="${o.id}" data-v="${o.active ? 0 : 1}">${o.active ? 'إيقاف' : 'تفعيل'}</button><button class="btn btn-line btn-sm" data-ed="${o.id}">تعديل</button><button class="btn btn-red btn-sm" data-del="${o.id}">حذف</button></div></td></tr>`;
    })}</tbody></table></div>`.s : '<div class="empty">لا توجد عروض. المنتجات المخفضة تظهر في الصفحة الرئيسية تلقائياً بمجرد تفعيل العرض.</div>';
    $$('[data-tg]', $('#ol')).forEach((b) => b.onclick = async () => { try { await api(`/offers/${b.dataset.tg}/toggle`, { method: 'POST', body: { value: +b.dataset.v } }); toast('تم التحديث'); load(); } catch (e) { fail(e); } });
    $$('[data-ed]', $('#ol')).forEach((b) => b.onclick = () => offerForm(items.find((o) => o.id === +b.dataset.ed), load));
    $$('[data-del]', $('#ol')).forEach((b) => b.onclick = async () => { if (await ask('حذف هذا العرض؟', 'حذف')) { try { await api('/offers/' + b.dataset.del, { method: 'DELETE' }); toast('تم حذف العرض'); load(); } catch (e) { fail(e); } } });
  }
  await load();
};
async function offerForm(o, done) {
  const { items: prods } = await api('/product-options');
  if (!prods.length) return toast('أضف منتجات أولاً قبل إنشاء عرض', true);
  modal(o ? 'تعديل العرض' : 'إنشاء عرض جديد', html`<div id="oe"></div><div class="fgrid">
    <label class="f full">المنتج *<input class="field" id="o-find" type="search" placeholder="اكتب للبحث في المنتجات..." style="margin-bottom:6px"><select class="field" id="o-prod" size="1">${prods.map((p) => html`<option value="${p.id}" data-p="${p.price}" ${o && o.product_id === p.id ? 'selected' : ''}>${p.name} — ${money(p.price)} ${cur()}</option>`)}</select></label>
    <label class="f full">عنوان العرض <small>(اختياري)</small><input class="field" id="o-title" maxlength="120" value="${o?.title || ''}"></label>
    <label class="f">نسبة الخصم %<input class="field" id="o-pct" type="number" min="1" max="99" inputmode="numeric" value="${o?.discount_percent || ''}"></label>
    <label class="f">السعر بعد الخصم (${cur()})<input class="field" id="o-price" type="number" step="0.01" min="0" inputmode="decimal" value="${o?.offer_price ?? ''}"></label>
    <label class="f">تاريخ البداية<input class="field" id="o-from" type="date" value="${o?.starts_at || ''}"></label>
    <label class="f">تاريخ النهاية<input class="field" id="o-to" type="date" value="${o?.ends_at || ''}"></label>
    <label class="sw"><input type="checkbox" id="o-act" ${!o || o.active ? 'checked' : ''}> العرض مفعّل</label></div>`,
    { footer: html`<button class="btn btn-line" data-c>إلغاء</button><button class="btn btn-gold" data-s>حفظ العرض</button>`,
      onMount: (m) => {
        const sel = m.$('#o-prod'), pct = m.$('#o-pct'), pr = m.$('#o-price'), base = () => +sel.selectedOptions[0].dataset.p;
        pct.oninput = () => { if (+pct.value > 0) pr.value = r2(base() * (1 - +pct.value / 100)); };
        pr.oninput = () => { pct.value = +pr.value > 0 && +pr.value < base() ? Math.round((1 - +pr.value / base()) * 100) : ''; };
        sel.onchange = () => { if (pct.value) pct.oninput(); };
        m.$('#o-find').oninput = (e) => { const q = e.target.value.trim(); [...sel.options].forEach((op) => { op.hidden = q && !op.textContent.includes(q); }); const f = [...sel.options].find((op) => !op.hidden); if (q && f && sel.selectedOptions[0].hidden) sel.value = f.value; };
        m.$('[data-c]').onclick = m.close;
        m.$('[data-s]').onclick = async () => {
          const b = m.$('[data-s]'); b.disabled = true;
          const body = { product_id: sel.value, title: m.$('#o-title').value, discount_percent: pct.value || null, offer_price: pr.value || null, starts_at: m.$('#o-from').value || null, ends_at: m.$('#o-to').value || null, active: m.$('#o-act').checked };
          try { await api(o ? '/offers/' + o.id : '/offers', { method: o ? 'PUT' : 'POST', body }); toast('تم حفظ العرض'); m.close(); done(); }
          catch (e) { m.$('#oe').innerHTML = `<div class="err">${esc(e.message)}</div>`; b.disabled = false; }
        };
      } });
}

/* ---------- العملاء ---------- */
PAGES.customers = async (v) => {
  const F = { q: '', page: 1 };
  v.innerHTML = '<div class="panel"><div class="tools"><input class="field grow" id="cq" type="search" placeholder="ابحث بالاسم أو الهاتف أو المنشأة"></div><div id="cl"></div></div>';
  const load = async () => {
    const d = await api('/customers?' + new URLSearchParams({ ...F, limit: 20 }));
    $('#cl').innerHTML = d.items.length ? html`<div class="tw"><table class="rt"><thead><tr><th>العميل</th><th>الهاتف</th><th>المنشأة</th><th>عدد الطلبات</th><th>إجمالي المشتريات</th><th>آخر طلب</th><th></th></tr></thead><tbody>${d.items.map((c) => html`<tr>
      <td data-l="العميل"><b>${c.name}</b></td><td data-l="الهاتف" dir="ltr">${c.phone}</td><td data-l="المنشأة">${c.org || '—'}</td><td data-l="عدد الطلبات">${c.orders_count}</td><td data-l="إجمالي المشتريات"><b>${money(c.total_spent)}</b> ${cur()}</td><td data-l="آخر طلب">${fdate(c.last_order)}</td>
      <td class="nl"><button class="btn btn-line btn-sm" data-v="${c.id}">الطلبات السابقة</button></td></tr>`)}</tbody></table></div>${pager(d)}`.s : '<div class="empty">لا يوجد عملاء بعد. يُسجَّل العميل تلقائياً عند أول طلب.</div>';
    bindPager($('#cl'), (p) => { F.page = p; load().catch(fail); });
    $$('[data-v]', $('#cl')).forEach((b) => b.onclick = async () => {
      try {
        const d2 = await api('/customers/' + b.dataset.v), c = d2.customer;
        modal(c.name, html`<div class="kvs"><div><small>الهاتف</small><b dir="ltr">${c.phone}</b></div><div><small>المنشأة</small>${c.org || '—'}</div><div style="grid-column:1/-1"><small>آخر عنوان</small>${c.address || '—'}</div></div>
          <div class="tw"><table><thead><tr><th>رقم الطلب</th><th>التاريخ</th><th>الإجمالي</th><th>الحالة</th></tr></thead><tbody>${d2.orders.map((o) => html`<tr><td dir="ltr">${o.order_no}</td><td>${fdate(o.created_at)}</td><td>${money(o.total)} ${cur()}</td><td><span class="pill ${o.status}">${STATUS[o.status]}</span></td></tr>`)}</tbody></table></div>`, { wide: true });
      } catch (e) { fail(e); }
    });
  };
  $('#cq').oninput = debounce((e) => { F.q = e.target.value; F.page = 1; load().catch(fail); });
  await load();
};

/* ---------- إعدادات الموقع ---------- */
PAGES.settings = async (v) => {
  const s = (await api('/settings')).settings; SET = s;
  let banners = []; try { banners = JSON.parse(s.banners || '[]'); } catch { /* ignore */ }
  let feats = []; try { feats = JSON.parse(s.features || '[]'); } catch { /* ignore */ }
  const hp = { fit: s.hero_fit === 'contain' ? 'contain' : 'cover', d: s.hero_image_desktop || '', m: s.hero_image_mobile || '', dp: (s.hero_pos_desktop || '50,50').split(',').map(Number), mp: (s.hero_pos_mobile || '50,50').split(',').map(Number) };
  let logo = s.logo_image ? [s.logo_image] : [];
  const t = (k, l, o = {}) => html`<label class="f ${o.full ? 'full' : ''}">${l}${o.hint ? html` <small>${o.hint}</small>` : ''}${o.area ? html`<textarea class="field" data-k="${k}" rows="${o.area}">${s[k] || ''}</textarea>` : html`<input class="field" data-k="${k}" ${o.type ? raw(`type="${o.type}"`) : ''} ${o.dir ? raw('dir="ltr" style="text-align:right"') : ''} value="${s[k] || ''}">`}</label>`;
  const ck = (k, l) => html`<label class="sw"><input type="checkbox" data-ck="${k}" ${s[k] === '1' ? 'checked' : ''}> ${l}</label>`;
  v.innerHTML = html`
  <div class="panel"><h2>بيانات الشركة</h2><div class="fgrid">${t('company_name', 'اسم الشركة')}${t('brand_name', 'الاسم التجاري (إنجليزي)', { dir: 1 })}${t('tagline', 'الشعار النصي', { full: 1 })}${t('about', 'وصف الشركة', { full: 1, area: 3 })}<div class="f full">الشعار<div id="logo"></div><p class="hint">يظهر في الهيدر والفاتورة. يفضّل صورة بخلفية شفافة أو بيضاء.</p></div></div></div>
  <div class="panel"><h2>الصورة الرئيسية (Hero)</h2><p class="hint" style="margin-top:-6px;margin-bottom:12px">تُضبط أبعاد الصورة وتُضغط تلقائياً عند الرفع. اضغط على المعاينة لتحديد النقطة المهمة التي يجب ألا تُقص، واختر طريقة العرض لكل جهاز.</p>
    <div class="hp"><div><b>الكمبيوتر والتابلت</b><div id="hd"></div><div class="frame d" id="fd" style="margin-top:8px"></div></div><div><b>الموبايل</b> <small style="color:var(--muted)">(اختياري — وإلا تُستخدم نفس الصورة)</small><div id="hm"></div><div class="frame m" id="fm" style="margin-top:8px;max-width:210px"></div></div></div>
    <div class="fgrid" style="margin-top:16px"><label class="f">طريقة العرض<select class="field" id="h-fit"><option value="cover" ${hp.fit === 'cover' ? 'selected' : ''}>ملء الشاشة (قد يُقص الأطراف حسب النقطة المحددة)</option><option value="contain" ${hp.fit === 'contain' ? 'selected' : ''}>عرض الصورة كاملة بدون قص</option></select></label>
    <label class="f">شدة تعتيم الصورة خلف النص: <span id="ov-v">${s.hero_overlay}</span>%<input type="range" min="0" max="85" data-k="hero_overlay" value="${s.hero_overlay}"></label>
    <label class="f">ارتفاع الواجهة على الكمبيوتر: <span id="hd-v">${s.hero_height_desktop}</span>%<input type="range" min="40" max="100" data-k="hero_height_desktop" value="${s.hero_height_desktop}"></label>
    <label class="f">ارتفاع الواجهة على الموبايل: <span id="hm-v">${s.hero_height_mobile}</span>%<input type="range" min="40" max="100" data-k="hero_height_mobile" value="${s.hero_height_mobile}"></label>
    ${t('hero_title', 'عنوان الواجهة', { full: 1 })}${t('hero_subtitle', 'النص التعريفي', { full: 1, area: 2 })}</div></div>
  <div class="panel"><h2>صور البنرات</h2><div id="bn"></div><p class="hint">تظهر أسفل الواجهة الرئيسية في الصفحة الرئيسية (حتى 8 صور، يفضّل أبعاد عريضة).</p></div>
  <div class="panel"><h2>نصوص الصفحة الرئيسية</h2><div class="fgrid">${t('offers_title', 'عنوان قسم العروض')}${t('categories_title', 'عنوان قسم الأقسام')}${t('featured_title', 'عنوان المنتجات المميزة')}${t('new_title', 'عنوان أحدث المنتجات')}${t('supply_title', 'عنوان قسم التوريدات', { full: 1 })}${t('supply_restaurants', 'نص توريدات المطاعم', { area: 3, full: 1 })}${t('supply_hotels', 'نص توريدات الفنادق', { area: 3, full: 1 })}${t('features_title', 'عنوان قسم المميزات', { full: 1 })}</div>
    <h3 style="font-size:15px;margin:16px 0 8px">مميزات التعامل مع الشركة</h3><div id="fe"></div><button class="btn btn-line btn-sm" id="fa" type="button">＋ إضافة ميزة</button></div>
  <div class="panel"><h2>التواصل والتواصل الاجتماعي</h2><div class="fgrid">${t('phone', 'رقم الهاتف', { dir: 1 })}${t('whatsapp', 'رقم واتساب', { dir: 1, hint: '(بالصيغة المحلية أو الدولية)' })}${t('email', 'البريد الإلكتروني', { dir: 1 })}${t('work_hours', 'مواعيد العمل')}${t('address', 'العنوان', { full: 1 })}
    ${t('facebook', 'فيسبوك', { dir: 1, hint: '(رابط https://)' })}${t('instagram', 'إنستجرام', { dir: 1 })}${t('tiktok', 'تيك توك', { dir: 1 })}${t('youtube', 'يوتيوب', { dir: 1 })}${t('x_twitter', 'إكس (تويتر)', { dir: 1 })}</div></div>
  <div class="panel"><h2>التوصيل وإعدادات المتجر</h2><div class="fgrid">${t('delivery_info', 'معلومات التوصيل (تظهر للعميل)', { full: 1, area: 3 })}${t('delivery_fee', 'رسوم التوصيل', { type: 'number' })}${t('free_delivery_min', 'توصيل مجاني عند إجمالي', { type: 'number', hint: '(0 = غير مفعّل)' })}${t('min_order_total', 'أقل إجمالي للطلب', { type: 'number', hint: '(0 = بدون حد)' })}${t('currency', 'رمز العملة')}${t('footer_note', 'ملاحظة أسفل الموقع', { full: 1 })}
    <div class="f full" style="display:flex;gap:24px;flex-wrap:wrap">${ck('delivery_enabled', 'التوصيل متاح')}${ck('pickup_enabled', 'الاستلام من الشركة متاح')}${ck('store_open', 'استقبال الطلبات مفتوح')}</div></div></div>
  <div class="sticky no-print"><button class="btn btn-gold" id="save">حفظ كل الإعدادات</button></div>
  <div class="panel" style="margin-top:18px"><h2>الأمان — تغيير كلمة المرور</h2><div class="fgrid"><label class="f">كلمة المرور الحالية<input class="field" id="pw0" type="password" autocomplete="current-password"></label><label class="f">كلمة المرور الجديدة (8 أحرف فأكثر)<input class="field" id="pw1" type="password" autocomplete="new-password"></label></div><button class="btn btn-navy" id="pwb" style="margin-top:12px">تغيير كلمة المرور</button></div>`.s;

  imagePicker($('#logo'), { ids: logo, size: 600, thumb: false, label: 'رفع الشعار', onChange: (l) => { logo = l; } });
  // معاينة الصورة الرئيسية
  const draw = () => {
    for (const [fid, id, pos] of [['fd', hp.d || hp.m, hp.dp], ['fm', hp.m || hp.d, hp.mp]]) {
      const f = $('#' + fid), ov = (+$('[data-k=hero_overlay]').value) / 100 * 0.6;
      f.innerHTML = id ? `<img class="main" src="${img(id)}" alt="" style="object-fit:${hp.fit};object-position:${pos[0]}% ${pos[1]}%"><div style="position:absolute;inset:0;background:rgba(6,16,32,${ov})"></div><div class="dot" style="left:${pos[0]}%;top:${pos[1]}%"></div>` : '<div class="ph">ارفع صورة لتظهر المعاينة (سيتم عرض تصميم افتراضي كحلي حتى ترفع صورة)</div>';
      f.onclick = (e) => { if (!id) return; const r = f.getBoundingClientRect(); pos[0] = Math.round(Math.min(100, Math.max(0, (e.clientX - r.left) / r.width * 100))); pos[1] = Math.round(Math.min(100, Math.max(0, (e.clientY - r.top) / r.height * 100))); draw(); };
    }
  };
  imagePicker($('#hd'), { ids: hp.d ? [hp.d] : [], size: 2400, thumb: false, label: 'رفع صورة', onChange: (l) => { hp.d = l[0] || ''; draw(); } });
  imagePicker($('#hm'), { ids: hp.m ? [hp.m] : [], size: 1400, thumb: false, label: 'صورة الموبايل', onChange: (l) => { hp.m = l[0] || ''; draw(); } });
  $('#h-fit').onchange = (e) => { hp.fit = e.target.value; draw(); };
  [['hero_overlay', 'ov-v'], ['hero_height_desktop', 'hd-v'], ['hero_height_mobile', 'hm-v']].forEach(([k, o]) => $(`[data-k=${k}]`).oninput = (e) => { $('#' + o).textContent = e.target.value; draw(); });
  draw();
  imagePicker($('#bn'), { ids: banners, multiple: true, max: 8, size: 1800, thumb: false, label: 'إضافة بنر', onChange: (l) => { banners = l; } });
  const drawF = () => {
    $('#fe').innerHTML = feats.map((f, i) => `<div class="feat-row"><input class="field" data-ft="${i}" placeholder="العنوان" maxlength="80" value="${esc(f.t)}"><input class="field" data-fd="${i}" placeholder="الوصف" maxlength="300" value="${esc(f.d)}"><button class="btn btn-red btn-sm" data-fx="${i}" type="button">حذف</button></div>`).join('');
    $$('[data-ft]').forEach((x) => x.oninput = () => { feats[+x.dataset.ft].t = x.value; }); $$('[data-fd]').forEach((x) => x.oninput = () => { feats[+x.dataset.fd].d = x.value; });
    $$('[data-fx]').forEach((x) => x.onclick = () => { feats.splice(+x.dataset.fx, 1); drawF(); });
  };
  $('#fa').onclick = () => { if (feats.length < 8) { feats.push({ t: '', d: '' }); drawF(); } }; drawF();

  $('#save').onclick = async () => {
    const body = {}; $$('[data-k]').forEach((x) => { body[x.dataset.k] = x.value; }); $$('[data-ck]').forEach((x) => { body[x.dataset.ck] = x.checked ? '1' : '0'; });
    Object.assign(body, { logo_image: logo[0] || '', hero_image_desktop: hp.d || '', hero_image_mobile: hp.m || '', hero_fit: hp.fit, hero_pos_desktop: hp.dp.join(','), hero_pos_mobile: hp.mp.join(','), banners: JSON.stringify(banners), features: JSON.stringify(feats.filter((f) => f.t.trim())) });
    const b = $('#save'); b.disabled = true;
    try { await api('/settings', { method: 'PUT', body }); SET = (await api('/settings')).settings; toast('تم حفظ الإعدادات'); } catch (e) { fail(e); }
    b.disabled = false;
  };
  $('#pwb').onclick = async () => {
    try { await api('/password', { method: 'POST', body: { current: $('#pw0').value, next: $('#pw1').value } }); toast('تم تغيير كلمة المرور'); $('#pw0').value = $('#pw1').value = ''; } catch (e) { fail(e); }
  };
};

api('/me').then(start).catch(showLogin);
})();
