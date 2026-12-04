import { Capacitor, type PluginListenerHandle } from "@capacitor/core";
import { deleteAppPushToken, saveAppPushToken } from "@/lib/api-push";

/**
 * Native app push (FCM) — ws2-push.
 *
 * التطبيق بيحمل الموقع الحي عبر `server.url` في Capacitor، وجسر Capacitor
 * بيتحقن في صفحة الويب جوه الـ WebView — فكود الويب ده يقدر ينادي بلاجن
 * @capacitor/push-notifications مباشرة. البلاجن ملهوش نسخة ويب، فكل
 * استدعاء هنا محمي بـ `isNativeApp()` وبيتعمل بـ dynamic import: على
 * الويب العادي الكود ده مش بيتنفذ أصلاً، واشتراكات الويب بتفضل على
 * VAPID زي ما هي (صفحة الحساب بتفرّع بين المسارين).
 *
 * - الاشتراك: طلب الإذن → إنشاء قناة «إشعارات الطلبات» → `register()`
 *   → حدث `registration` بيجيب توكن FCM → بيتحفظ على الخادم
 *   (`saveAppPushToken`) وبيتخزن نسخة منه في localStorage كعلامة إن
 *   الجهاز ده مسجّل.
 * - تحديث التوكن: FCM ممكن يغيّر التوكن والجهاز مقفول؛ `AppPushInit`
 *   (المتركّب في `__root.tsx`) بينادي `register()` تاني عند كل تشغيل
 *   لو الجهاز مسجّل، فحدث `registration` بييجي بالتوكن الحالي وبيتحفظ.
 * - الضغط على الإشعار: حدث `pushNotificationActionPerformed` بيجيب
 *   `data.orderId` من الرسالة، و `AppPushInit` بيفتح صفحة الطلب.
 * - الإلغاء: `unregister()` بيمسح التوكن من الجهاز، وبعدين التوكن
 *   بيتمسح من الخادم.
 */

export const APP_PUSH_CHANNEL_ID = "lamsa-orders";
const APP_PUSH_TOKEN_KEY = "lamsa:app-push-token";
const REGISTRATION_TIMEOUT_MS = 30_000;

/** true جوه تطبيق أندرويد (WebView + جسر Capacitor)، false على الويب. */
export function isNativeApp(): boolean {
  return Capacitor.isNativePlatform();
}

/** توكن FCM المخزن على الجهاز ده، أو null (سيرفر / مش مسجّل). */
export function getStoredAppPushToken(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(APP_PUSH_TOKEN_KEY);
  } catch {
    return null;
  }
}

function storeAppPushToken(token: string | null): void {
  if (typeof window === "undefined") return;
  try {
    if (token) window.localStorage.setItem(APP_PUSH_TOKEN_KEY, token);
    else window.localStorage.removeItem(APP_PUSH_TOKEN_KEY);
  } catch {
    // التخزين المحلي مش متاح — الاشتراك على الخادم هو الأساس.
  }
}

async function saveToken(token: string): Promise<void> {
  await saveAppPushToken({ data: { token } });
  storeAppPushToken(token);
}

/**
 * اشتراك جهاز الأندرويد ده في إشعارات التطبيق. بيرجع التوكن.
 * لازم يتنده من تفاعل المستخدم (زرار في صفحة الحساب) عشان طلب الإذن.
 */
export async function subscribeAppPush(): Promise<{ token: string }> {
  if (!isNativeApp()) throw new Error("إشعارات التطبيق متاحة في تطبيق أندرويد بس");
  const { PushNotifications } = await import("@capacitor/push-notifications");
  const permission = await PushNotifications.requestPermissions();
  if (permission.receive !== "granted") {
    throw new Error("لازم توافق على الإشعارات من إعدادات التطبيق الأول");
  }
  // قناة إشعارات الطلبات (اسم عربي + أهمية عالية) — بتتعمل مرة واحدة،
  // والاستدعاء التاني مش بيغيّرها. الفشل هنا مش بيوقف الاشتراك.
  await PushNotifications.createChannel({
    id: APP_PUSH_CHANNEL_ID,
    name: "إشعارات الطلبات",
    description: "تنبيهات حالة الطلبات وتحديد سعر الإصلاح",
    importance: 4,
    visibility: 1,
    vibration: true,
  }).catch(() => undefined);
  let handle: PluginListenerHandle | undefined;
  let timer: number | undefined;
  try {
    const tokenPromise = new Promise<string>((resolve, reject) => {
      timer = window.setTimeout(() => {
        reject(new Error("التسجيل في الإشعارات فشل — حاول تاني"));
      }, REGISTRATION_TIMEOUT_MS);
      // المستمع لازم يتركّب قبل register() عشان حدث التوكن ما يضيعش.
      void PushNotifications.addListener("registration", (event) => {
        window.clearTimeout(timer);
        resolve(event.value);
      }).then((h) => {
        handle = h;
      });
    });
    await PushNotifications.register();
    const token = await tokenPromise;
    await saveToken(token);
    return { token };
  } finally {
    if (timer !== undefined) window.clearTimeout(timer);
    await handle?.remove().catch(() => undefined);
  }
}

/** إلغاء اشتراك الجهاز ده: مسح التوكن من الجهاز ومن الخادم. */
export async function unsubscribeAppPush(): Promise<void> {
  if (!isNativeApp()) return;
  const { PushNotifications } = await import("@capacitor/push-notifications");
  const token = getStoredAppPushToken();
  await PushNotifications.unregister().catch(() => undefined);
  if (token) {
    await deleteAppPushToken({ data: { token } }).catch(() => undefined);
  } else {
    await deleteAppPushToken({ data: { token: "" } }).catch(() => undefined);
  }
  storeAppPushToken(null);
}

/**
 * مستمعات دائمة للتطبيق (بتتركب مرة واحدة عند تشغيل التطبيق من
 * `AppPushInit`): حفظ التوكن لما يتجدد، والتنقل لصفحة الطلب لما المستخدم
 * يضغط على إشعار. بيرجع دالة تنظيف بتشيل المستمعات.
 * لو الجهاز مسجّل أصلاً، بيعيد `register()` عشان يأكد التوكن الحالي
 * (بيغطي تغيير التوكن و التطبيق مقفول).
 */
export async function setupAppPushListeners(
  onOrderTap: (orderId: number) => void,
): Promise<() => void> {
  if (!isNativeApp()) return () => undefined;
  const { PushNotifications } = await import("@capacitor/push-notifications");
  const handles = await Promise.all([
    PushNotifications.addListener("registration", (event) => {
      // توكن جديد أو متجدد — حفظ صامت (upsert بالتوكن).
      void saveToken(event.value).catch(() => undefined);
    }),
    PushNotifications.addListener("registrationError", (error) => {
      console.warn("[app-push] registration failed", error.error);
    }),
    PushNotifications.addListener("pushNotificationReceived", () => {
      // التطبيق مفتوح والمستخدم شايف الشاشة — مفيش حاجة تتعرض.
    }),
    PushNotifications.addListener("pushNotificationActionPerformed", (action) => {
      const raw = (action.notification?.data as Record<string, unknown> | undefined)?.orderId;
      const orderId = typeof raw === "string" || typeof raw === "number" ? Number(raw) : NaN;
      if (Number.isInteger(orderId) && orderId > 0) onOrderTap(orderId);
    }),
  ]);
  if (getStoredAppPushToken()) {
    // تأكيد التوكن الحالي عند كل تشغيل (FCM ممكن يغيّره والتطبيق مقفول).
    await PushNotifications.register().catch(() => undefined);
  }
  return () => {
    void Promise.all(handles.map((h) => h.remove().catch(() => undefined)));
  };
}
