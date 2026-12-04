-- 0018: نقاط لمسة + حجز موعد + وقت متوقع للاستلام + دعوة صديق (Fixes-17).
-- إضافة فقط (add column if not exists / create table if not exists) — مفيش
-- تعديل على أعمدة موجودة، والكود بيقرأ الأعمدة الجديدة بـ ?? null فصفحة
-- قديمة من غير المايجريشن مش بتتكسر.
--
-- orders.expected_ready_at: الوقت المتوقع لاستلام الجهاز بعد الإصلاح
--   (بيتحدد لما المحل يحدد سعر الإصلاح أو يعدّله بعد كده، null = «هحدد بعد الفحص»).
-- orders.appointment_day / appointment_time: موعد الصيانة اللي العميل حجزه
--   من نموذج الطلب (يوم + خانة وقت)، null = من غير حجز.
-- orders.points_redeemed: عدد نقاط لمسة اللي اتخصمت من الطلب ده
--   (إكسسوارات بس)، null/0 = مفيش استبدال.
-- profiles.referral_code: كود دعوة خاص بكل مستخدم (LM-XXXXXX)، بيتولد
--   عند أول قراءة من صفحة «حسابي». profiles.referred_by: كود الدعوة اللي
--   المستخدم سجّل بيه (null = سجّل من غير كود).
-- points_ledger: سجل النقاط — نقطة لكل طلب مكتمل (صيانة أو إكسسوار)،
--   +10 للداعي والمدعو لما المدعو يكمل أول طلب، وسالب لما العميل يستبدل
--   نقاط في طلب إكسسوارات. unique (order_id, reason) بيمنع منح نفس
--   المكافأة لنفس الطلب مرتين (idempotent).
alter table orders add column if not exists expected_ready_at timestamptz;
alter table orders add column if not exists appointment_day date;
alter table orders add column if not exists appointment_time text;
alter table orders add column if not exists points_redeemed integer;

alter table profiles add column if not exists referral_code text;
alter table profiles add column if not exists referred_by text;

create unique index if not exists profiles_referral_code_idx
  on profiles (referral_code) where referral_code is not null;

create table if not exists points_ledger (
  id serial primary key,
  user_id text not null,
  points integer not null,
  reason text not null,
  order_id integer,
  created_at timestamptz not null default now()
);

create unique index if not exists points_ledger_order_reason_idx
  on points_ledger (order_id, reason);

create index if not exists points_ledger_user_idx on points_ledger (user_id);
