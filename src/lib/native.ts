/**
 * طبقة الميزات الأصلية (Native) — كاميرا وموقع داخل تطبيق أندرويد فقط.
 *
 * القاعدة: أي استدعاء لـ Capacitor هنا لازم يعدّي على isNativeApp() الأول،
 * والاستيراد ديناميكي (await import) عشان كود البلجن ميدخلش حزمة الويب
 * إلا لما التطبيق الأصلي يطلبه فعلًا. على الويب كل الدوال دي بترجع null
 * أو بترمي خطأ، والمتصل بيقع على السلوك الحالي (file picker / navigator.geolocation).
 *
 * جاهز للنسخ إلى: src/lib/native.ts
 */
import { Capacitor } from "@capacitor/core";

/** true فقط داخل تطبيق أندرويد (WebView) — على الويب بيرجع false دايمًا. */
export function isNativeApp(): boolean {
  return Capacitor.isNativePlatform();
}

/** حوّل data URL لصورة إلى File عشان نعيد استخدام ضغط الصور الحالي (fileToJpeg / compressShopPhoto). */
export async function dataUrlToFile(dataUrl: string, name = "photo.jpg"): Promise<File> {
  const res = await fetch(dataUrl);
  const blob = await res.blob();
  return new File([blob], name, { type: blob.type || "image/jpeg" });
}

/**
 * التقاط صورة بالكاميرا الأصلية داخل التطبيق.
 * بيرجع data URL، أو null لو المستخدم لغى الكاميرا، أو على الويب.
 * أي خطأ تاني بيترمي للمتصل عشان يعرضه.
 */
export async function takeNativePhoto(): Promise<string | null> {
  if (!isNativeApp()) return null;
  const { Camera, CameraResultType, CameraSource } = await import("@capacitor/camera");
  try {
    const photo = await Camera.getPhoto({
      quality: 85,
      allowEditing: false,
      resultType: CameraResultType.DataUrl,
      source: CameraSource.Camera,
      correctOrientation: true,
    });
    return photo.dataUrl ?? null;
  } catch (e) {
    // إلغاء المستخدم مش خطأ — نرجع null بهدوء من غير رسالة.
    const msg = e instanceof Error ? e.message : String(e);
    if (/cancel/i.test(msg)) return null;
    throw e;
  }
}

/**
 * قراءة الموقع عبر Geolocation الأصلية مع تدفق إذن سليم:
 * checkPermissions → requestPermissions عند الحاجة → getCurrentPosition.
 * - الرفض: بيرمي خطأ رسالته بتبدأ بـ "الإذن اترفض" — المتصل يرفض فورًا
 *   من غير ما يجرّب navigator.geolocation (عشان منطلعش طلب إذن تاني).
 * - أي فشل تاني (GPS مقفول، timeout): بيرمي خطأ عادي — المتصل يجرّب
 *   navigator.geolocation كبديل، وبعدين يقع على السلوك الحالي.
 */
export async function readNativePosition(): Promise<{ lat: number; lng: number }> {
  const { Geolocation } = await import("@capacitor/geolocation");
  const check = await Geolocation.checkPermissions();
  if (check.location !== "granted") {
    const req = await Geolocation.requestPermissions();
    if (req.location !== "granted") {
      throw new Error("الإذن اترفض. حرّك الدبوس على الخريطة.");
    }
  }
  const pos = await Geolocation.getCurrentPosition({
    enableHighAccuracy: true,
    timeout: 10000,
    maximumAge: 0,
  });
  return { lat: pos.coords.latitude, lng: pos.coords.longitude };
}
