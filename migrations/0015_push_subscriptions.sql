-- 0015: جدول اشتراكات Web Push (item 5).
-- إضافة فقط — جدول جديد، مفيش تعديل على جداول موجودة.
-- صف واحد لكل اشتراك متصفح (endpoint فريد): العميل أو صاحب المحل بيفعّل
-- الإشعارات من صفحة حسابه، والخادم بيبعت للاشتراكات دي لما حالة الطلب تتغير.
-- لو المستخدم لغى الإشعارات من المتصفح، الخادم بيمسح الاشتراك لما الإرسال
-- يرجع 410/404.
create table if not exists push_subscriptions (
  id serial primary key,
  user_id text not null,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now()
);

create index if not exists push_subscriptions_user_idx on push_subscriptions (user_id);
