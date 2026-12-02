-- 0012: حقول ملف المحل (items 9 + 10b + 11-schema).
-- إضافة أعمدة فقط (add column if not exists)، كلها nullable ومن غير
-- قيم افتراضية — null معناها "المحل ما حددش"، والواجهة بتعرض حالة
-- فاضية صادقة بدل ما تخترع بيانات.
-- warranty_days: مدة الضمان بالأيام اللي المحل يحددها بنفسه (item 9).
-- working_hours: مواعيد العمل كنص حر (item 10b).
-- work_photos: JSON array من روابط Vercel Blob العامة (item 10b).
-- specialties: JSON array من القائمة الثابتة ["آيفون","سامسونج","شاومي","لابتوب"] (item 11-schema).
alter table shops add column if not exists warranty_days integer;
alter table shops add column if not exists working_hours text;
alter table shops add column if not exists work_photos text;
alter table shops add column if not exists specialties text;
