import { isNativeApp, readNativePosition } from "./native";

export const ASYUT = { lat: 27.1809, lng: 31.1837 };

export function directionsUrl(lat: number, lng: number) {
  return `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;
}

export function readGps() {
  return new Promise<{ lat: number; lng: number }>((resolve, reject) => {
    // داخل التطبيق: جرّب الموقع الأصلي الأول (إذن نظام + GPS).
    if (isNativeApp()) {
      readNativePosition()
        .then(resolve)
        .catch((e) => {
          const msg = e instanceof Error ? e.message : String(e);
          // الرفض الصريح: منرجّعش لطلب إذن تاني — نرفض فورًا والمتصل
          // بيحط أسيوط + ملاحظة "حرّك الدبوس" زي دلوقتي.
          if (msg.includes("الإذن اترفض")) reject(e);
          else readBrowserGps(resolve, reject);
        });
      return;
    }
    readBrowserGps(resolve, reject);
  });
}

// السلوك الحالي على الويب — من غير أي تغيير.
function readBrowserGps(
  resolve: (v: { lat: number; lng: number }) => void,
  reject: (e: Error) => void,
) {
  if (typeof navigator === "undefined" || !navigator.geolocation) {
    reject(new Error("الموقع مش متاح من المتصفح"));
    return;
  }
  navigator.geolocation.getCurrentPosition(
    (pos) => resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
    () => reject(new Error("مقدرناش نقرأ الموقع. حرّك الدبوس على الخريطة.")),
    { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 },
  );
}
