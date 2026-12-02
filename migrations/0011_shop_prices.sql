-- 0011: جدول أسعار المحل الاسترشادية (item 6).
-- إضافة فقط — المحلات القديمة تفضل شغالة، والمحل اللي ما دخلش أسعار
-- بتظهر صفحته "الأسعار بعد المعاينة" (مفيش أسعار افتراضية ولا مخترعة).
-- صف واحد لكل (محل، اسم خدمة): بيتفرض في كود الخادم (upsert بالاسم
-- في saveShopPrice) من غير unique index، حسب عقد المجموعة.
create table if not exists shop_prices (
  id serial primary key,
  shop_id integer not null references shops (id) on delete cascade,
  label text not null,
  min_price_egp integer not null check (min_price_egp > 0),
  created_at timestamptz not null default now()
);

create index if not exists shop_prices_shop_id_idx on shop_prices (shop_id);
