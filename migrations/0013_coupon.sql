-- 0013: كوبون LAMSA10 (item 1) — خصم 10% على الإكسسوارات في أول طلب.
-- إضافة عمودين بس (add column if not exists)، nullable ومن غير قيم افتراضية.
-- coupon_code: كود الكوبون اللي اتطبق على الطلب ('LAMSA10')، null يعني مفيش كوبون.
-- discount_egp: قيمة الخصم بالجنيه (floor من 10% من سعر البضاعة)، null يعني مفيش خصم.
-- price_egp بيفضل زي ما هو: إجمالي البضاعة بعد الخصم (للطلبات اللي بكوبون)،
-- ومن غير أي تغيير للطلبات اللي من غير كوبون.
alter table orders add column if not exists coupon_code text;
alter table orders add column if not exists discount_egp integer;
