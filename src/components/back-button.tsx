import { useEffect } from "react";
import { useNavigate, useRouter } from "@tanstack/react-router";
import { isNativeApp } from "@/lib/app-push";

/**
 * زر الرجوع بتاع أندرويد جوه التطبيق (Fixes-15).
 *
 * من غير مستمع `backButton`، ضغطة الرجوع بتقفل التطبيق من أي صفحة داخلية
 * (زي «عن لمسة» و«الدعم والمساعدة» و«اشتغل معانا»). المستمع ده بيخلي
 * الرجوع يمشي في تاريخ التصفح: من صفحة داخلية يرجّع للصفحة اللي قبلها،
 * ومن الرئيسية ("/") يطلع من التطبيق.
 * على الويب العادي no-op تماماً (مفيش جسر Capacitor أصلاً) — نفس نمط
 * `AppPushInit` (dynamic import + `isNativeApp()`).
 *
 * ملحوظة: البلاجن `@capacitor/app` لازم يتبني في APK جديد عشان يشتغل —
 * كود الويب لوحده مش كفاية، لأن الكلاس الأصلي للبلاجن بيتسجّل في
 * `cap sync` وقت البناء.
 */
export function BackButtonHandler() {
  const router = useRouter();
  const navigate = useNavigate();
  useEffect(() => {
    if (!isNativeApp()) return;
    let handle: { remove: () => Promise<void> } | undefined;
    let cancelled = false;
    void import("@capacitor/app").then(({ App }) => {
      if (cancelled) return;
      void App.addListener("backButton", ({ canGoBack }) => {
        if (router.state.location.pathname === "/") {
          void App.exitApp();
          return;
        }
        if (canGoBack) {
          router.history.back();
          return;
        }
        void navigate({ to: "/" });
      }).then((h) => {
        if (cancelled) void h.remove();
        else handle = h;
      });
    });
    return () => {
      cancelled = true;
      void handle?.remove();
    };
  }, [navigate, router]);
  return null;
}
