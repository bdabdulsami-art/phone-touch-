-- 0016: جدول توكنات FCM لتطبيق أندرويد (ws2-push).
-- إضافة فقط — جدول جديد، مفيش تعديل على جداول موجودة.
-- صف واحد لكل جهاز أندرويد مسجّل في تطبيق لمسة: التوكن بييجي من
-- Firebase Cloud Messaging عبر @capacitor/push-notifications، وبيتحفظ
-- جنب اشتراكات Web Push (push_subscriptions) مش بدلها — الويب بيفضل
-- على VAPID، والتطبيق بيتبعت له عبر FCM.
-- لو التوكن بقى غير صالح (الإرسال بيرجع not-registered) الخادم بيمسحه.
create table if not exists app_push_tokens (
  id serial primary key,
  user_id text not null,
  token text not null unique,
  platform text not null default 'android',
  created_at timestamptz not null default now()
);

create index if not exists app_push_tokens_user_idx on app_push_tokens (user_id);
