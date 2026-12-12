-- NASSER SUPPLIES — D1 schema (آمن لإعادة التشغيل: IF NOT EXISTS)
CREATE TABLE IF NOT EXISTS admins (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  admin_id INTEGER NOT NULL REFERENCES admins(id) ON DELETE CASCADE,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL DEFAULT ''
);
-- الصور تُضغط في المتصفح قبل الرفع وتُحفظ هنا (Base64) مع نسخة مصغرة سريعة العرض
CREATE TABLE IF NOT EXISTS images (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  mime TEXT NOT NULL,
  size INTEGER NOT NULL,
  data TEXT NOT NULL,
  thumb TEXT,
  thumb_mime TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE TABLE IF NOT EXISTS categories (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  image_id INTEGER,
  sort_order INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE TABLE IF NOT EXISTS products (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  category_id INTEGER REFERENCES categories(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  price REAL NOT NULL,
  old_price REAL,
  discount_percent INTEGER NOT NULL DEFAULT 0,
  unit TEXT NOT NULL DEFAULT 'قطعة',
  min_qty INTEGER NOT NULL DEFAULT 1,
  available INTEGER NOT NULL DEFAULT 1,
  stock_qty INTEGER,              -- NULL = كمية غير محدودة
  featured INTEGER NOT NULL DEFAULT 0,
  is_new INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE TABLE IF NOT EXISTS product_images (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  image_id INTEGER NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS offers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  title TEXT NOT NULL DEFAULT '',
  offer_price REAL NOT NULL,
  discount_percent INTEGER NOT NULL DEFAULT 0,
  starts_at TEXT,                 -- YYYY-MM-DD (بتوقيت القاهرة)
  ends_at TEXT,
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE TABLE IF NOT EXISTS customers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  phone TEXT NOT NULL UNIQUE,
  org TEXT NOT NULL DEFAULT '',
  address TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS orders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_no TEXT NOT NULL UNIQUE,
  idem_key TEXT NOT NULL UNIQUE,
  customer_id INTEGER NOT NULL,
  customer_name TEXT NOT NULL,
  phone TEXT NOT NULL,
  org TEXT NOT NULL DEFAULT '',
  address TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  method TEXT NOT NULL DEFAULT 'delivery',
  subtotal REAL NOT NULL,
  delivery_fee REAL NOT NULL DEFAULT 0,
  total REAL NOT NULL,
  items_count INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'new',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS order_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  product_id INTEGER,
  name TEXT NOT NULL,
  unit TEXT NOT NULL DEFAULT '',
  price REAL NOT NULL,
  qty INTEGER NOT NULL,
  line_total REAL NOT NULL
);
CREATE TABLE IF NOT EXISTS order_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  status TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS attempts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kind TEXT NOT NULL,
  key TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_products_cat ON products(category_id);
CREATE INDEX IF NOT EXISTS idx_products_flags ON products(active, featured, is_new);
CREATE INDEX IF NOT EXISTS idx_pimg_product ON product_images(product_id, sort_order);
CREATE INDEX IF NOT EXISTS idx_offers_product ON offers(product_id, active);
CREATE INDEX IF NOT EXISTS idx_orders_created ON orders(created_at);
CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status);
CREATE INDEX IF NOT EXISTS idx_orders_customer ON orders(customer_id);
CREATE INDEX IF NOT EXISTS idx_items_order ON order_items(order_id);
CREATE INDEX IF NOT EXISTS idx_attempts ON attempts(kind, key, created_at);
CREATE INDEX IF NOT EXISTS idx_sessions_exp ON sessions(expires_at);

-- إعدادات افتراضية قابلة للتعديل بالكامل من لوحة التحكم (ليست بيانات تجريبية)
INSERT OR IGNORE INTO settings(key,value) VALUES
 ('company_name','شركة ناصر للتوكيلات وتوريدات المطاعم والفنادق'),
 ('brand_name','NASSER SUPPLIES'),
 ('tagline','توكيلات وتوريدات المطاعم والفنادق — جملة'),
 ('about','نورّد للمطاعم والفنادق والمنشآت الغذائية احتياجاتها بنظام الجملة، بأسعار واضحة وكميات مضمونة ومواعيد توصيل ملتزم بها.'),
 ('hero_title','توريدات المطاعم والفنادق بالجملة'),
 ('hero_subtitle','أسعار جملة واضحة، وتوفير مستمر، وتوصيل ملتزم لمطبخك ومخازنك.'),
 ('hero_fit','cover'),
 ('hero_pos_desktop','50,50'),
 ('hero_pos_mobile','50,50'),
 ('hero_height_desktop','72'),
 ('hero_height_mobile','78'),
 ('hero_overlay','55'),
 ('offers_title','عروض وخصومات'),
 ('categories_title','الأقسام الرئيسية'),
 ('featured_title','منتجات مميزة'),
 ('new_title','أحدث المنتجات'),
 ('supply_title','توريدات المطاعم والفنادق'),
 ('supply_restaurants','عقود توريد منتظمة للمطاعم والكافيهات والمطابخ المركزية، بكميات تناسب التشغيل اليومي وأسعار جملة ثابتة.'),
 ('supply_hotels','تجهيز وتوريد احتياجات الفنادق والمنتجعات وشركات التموين، مع فواتير رسمية وجداول توصيل متفق عليها.'),
 ('features_title','لماذا تتعامل مع ناصر للتوريدات'),
 ('features','[{"t":"أسعار جملة واضحة","d":"أسعار معلنة على كل منتج مع حد أدنى للطلب، دون مفاجآت عند الفاتورة."},{"t":"توفر مستمر","d":"متابعة المخزون يومياً حتى لا ينقطع التشغيل في مطبخك أو مخزنك."},{"t":"توصيل ملتزم","d":"تجهيز الطلبات وتوصيلها في المواعيد المتفق عليها."},{"t":"فواتير ومتابعة","d":"فاتورة لكل طلب، ومتابعة لحالة الطلب برقمه ورقم هاتفك."}]'),
 ('phone',''),
 ('whatsapp',''),
 ('email',''),
 ('address',''),
 ('work_hours',''),
 ('facebook',''),
 ('instagram',''),
 ('tiktok',''),
 ('youtube',''),
 ('x_twitter',''),
 ('logo_image',''),
 ('hero_image_desktop',''),
 ('hero_image_mobile',''),
 ('banners','[]'),
 ('delivery_info','التوصيل داخل المدينة والمحافظات المجاورة حسب جدول التوصيل. يتم تأكيد الموعد هاتفياً بعد مراجعة الطلب.'),
 ('delivery_enabled','1'),
 ('pickup_enabled','1'),
 ('delivery_fee','0'),
 ('free_delivery_min','0'),
 ('min_order_total','0'),
 ('currency','ج.م'),
 ('store_open','1'),
 ('footer_note','جميع الأسعار بنظام الجملة وقابلة للتحديث. الطلب يخضع للمراجعة والتأكيد من فريق المبيعات.');
