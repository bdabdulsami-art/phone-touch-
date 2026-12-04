-- 0017: إضافة حالة price_set لقايمة حالات الطلبات (orders_status_check).
-- setRepairPrice بيكتب status = 'price_set' لما المحل يحدد سعر الإصلاح،
-- لكن قايمة migration 0002 مفيهاش price_set فالحفظ كان بيفشل بخطأ
-- violates check constraint "orders_status_check" (اتأكد حي 2026-12-04:
-- محل «شاشه» حدد سعر 700 واترفض).
-- القايمة الجديدة = قايمة 0002 + price_set، بعد مراجعة كل الحالات اللي
-- الكود بيكتبها فعلاً في orders.status (pending عند الإنشاء، price_set،
-- repairing/cancelled من decidePrice، وباقي خطوات techMoves) — مفيش حالة
-- تانية ناقصة.
alter table orders drop constraint orders_status_check;
alter table orders add constraint orders_status_check check (status in (
  'pending', 'rejected', 'cancelled', 'courier_pickup', 'accepted',
  'price_set', 'repairing', 'courier_return', 'ready', 'completed'
));
