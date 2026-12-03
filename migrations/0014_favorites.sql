-- 0014: جدول المفضلة (item 4 — المحلات المفضلة).
-- جدول جديد بس (create table if not exists)، مفيش تعديل على جداول موجودة.
-- favorites: صف واحد لكل (عميل، محل) — بيتفرض في كود الخادم (upsert
-- بالـ unique في toggleFavorite) من غير فحص إضافي في قاعدة البيانات.
-- client_id نص زي orders.client_id (هو userId من Better Auth).
-- shop_id بيشاور على shops(id) وبيتمسح مع المحل (on delete cascade).
-- محل مفضل بقى غير نشط بيختفي من الكتالوج أصلًا (getCatalog بيفلتر
-- merchant_status = 'active')، وصف المفضلة بيفضل موجود لحد ما العميل
-- يشيله أو المحل يتمسح.
create table if not exists favorites (
  id serial primary key,
  client_id text not null,
  shop_id integer not null references shops(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (client_id, shop_id)
);
create index if not exists favorites_client_idx on favorites (client_id);
