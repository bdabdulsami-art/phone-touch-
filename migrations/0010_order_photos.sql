-- 0010: أعمدة قوائم صور الطلبات (صور الجهاز + صور ما بعد الإصلاح).
-- إضافة فقط (add column if not exists) — الطلبات القديمة تفضل شغالة،
-- والقيم null معناها "مفيش صور إضافية" وبيتعامل معاها الكود كقائمة فاضية.
-- device_images: JSON array من data URLs (صور الجهاز اللي العميل رفعها،
--   مضغوطة على الجهاز، نفس نمط device_image الحالي).
-- repair_images: JSON array من روابط Vercel Blob العامة (صور الجهاز بعد
--   الإصلاح اللي المحل رفعها، نفس نمط صورة المحل).
alter table orders add column if not exists device_images text;
alter table orders add column if not exists repair_images text;
