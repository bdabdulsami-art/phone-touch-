import { useEffect } from "react";
import { useNavigate } from "@tanstack/react-router";
import { isNativeApp, setupAppPushListeners } from "@/lib/app-push";

/**
 * مستمعات إشعارات التطبيق الدائمة — ws2-push.
 * بتتركب مرة واحدة عند تشغيل التطبيق (من `__root.tsx` جنب `PwaRegister`)،
 * وبتعمل حاجتين:
 * - حفظ توكن FCM لما يتجدد (حدث `registration` → الخادم، صامت).
 * - فتح صفحة الطلب لما المستخدم يضغط على إشعار.
 * على الويب العادي no-op تماماً (مفيش جسر Capacitor أصلاً).
 */
export function AppPushInit() {
  const navigate = useNavigate();
  useEffect(() => {
    if (!isNativeApp()) return;
    let cleanup: (() => void) | undefined;
    let cancelled = false;
    void setupAppPushListeners((orderId) => {
      void navigate({ to: "/orders/$orderId", params: { orderId: String(orderId) } });
    }).then((fn) => {
      if (cancelled) fn();
      else cleanup = fn;
    });
    return () => {
      cancelled = true;
      cleanup?.();
    };
  }, [navigate]);
  return null;
}
