import { useEffect, useState } from "react";
import { Link, createFileRoute } from "@tanstack/react-router";
import { UserButton } from "@/lib/auth/gates";
import { getMyDeletionRequest, requestAccountDeletion } from "@/lib/api";
import {
  deletePushSubscription,
  getPushPublicKey,
  saveAppPushToken,
  savePushSubscription,
} from "@/lib/api-push";
import {
  getStoredAppPushToken,
  isNativeApp,
  subscribeAppPush,
  unsubscribeAppPush,
} from "@/lib/app-push";
import { Gate, Shell } from "@/components/phone";
import { ThemeToggle } from "@/components/theme-toggle";
import { getServiceWorkerRegistration } from "@/components/pwa-register";
import { Alert, Button } from "@/components/ui";
import { errMsg } from "@/lib/domain";

/**
 * صفحة الإعدادات (Fixes-18) — اتنقلت لها من صفحة «حسابي»: الإشعارات
 * والمظهر وحذف الحساب وتسجيل الخروج، عشان صفحة الحساب تبقى للبيانات بس.
 */
export const Route = createFileRoute("/settings")({ component: SettingsPage });

function SettingsPage() {
  return (
    <Gate>
      <Shell>
        <div className="rise space-y-6">
          <h1 className="text-2xl font-semibold">الإعدادات</h1>
          <Link to="/account" className="inline-flex items-center gap-1 text-sm font-medium text-pine">
            <span aria-hidden>›</span> رجوع لحسابي
          </Link>
          <section className="space-y-2 rounded-xl border border-line p-4">
            <h2 className="font-semibold">المظهر</h2>
            <p className="text-sm text-muted">الوضع الليلي نسخة غامقة من الأزرق والأبيض — الاختيار بيتحفظ على الجهاز ده.</p>
            <ThemeToggle showLabel />
          </section>
          <PushNotificationsSection />
          <DeletionRequest />
          <UserButton />
        </div>
      </Shell>
    </Gate>
  );
}

function DeletionRequest() {
  const [open, setOpen] = useState<boolean | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancel = false;
    getMyDeletionRequest()
      .then((row) => {
        if (!cancel) setOpen(row.open);
      })
      .catch(() => {
        if (!cancel) setOpen(false);
      });
    return () => {
      cancel = true;
    };
  }, []);

  return (
    <section className="space-y-2 rounded-xl border border-line p-4">
      <h2 className="font-semibold">حذف الحساب</h2>
      <p className="text-sm text-muted">الطلب بيوصل للمراجعة. الحساب والبيانات ما بتتمسحش تلقائي.</p>
      {open ? (
        <p className="text-sm">طلبك وصل، وهنتراجع عليه.</p>
      ) : (
        <Button
          type="button"
          variant="danger"
          disabled={busy || open == null}
          onClick={() => {
            setBusy(true);
            setError("");
            void requestAccountDeletion()
              .then(() => setOpen(true))
              .catch((err) => setError(errMsg(err)))
              .finally(() => setBusy(false));
          }}
        >
          طلب حذف حسابي وبياناتي
        </Button>
      )}
      <Alert>{error}</Alert>
    </section>
  );
}

function urlBase64ToUint8Array(base64: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = (base64 + padding).replaceAll("-", "+").replaceAll("_", "/");
  const bytes = window.atob(raw);
  return Uint8Array.from(bytes, (c) => c.charCodeAt(0));
}

function PushNotificationsSection() {
  const [supported, setSupported] = useState<boolean | null>(null);
  const [permission, setPermission] = useState<NotificationPermission>("default");
  const [subscribed, setSubscribed] = useState(false);
  const [vapidReady, setVapidReady] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");

  useEffect(() => {
    let cancel = false;
    // جوه تطبيق أندرويد: إشعارات FCM عبر بلاجن Capacitor مش Web Push —
    // مفيش service worker ولا VAPID هنا، والحالة من التوكن المخزن.
    if (isNativeApp()) {
      setSupported(true);
      setVapidReady(true);
      const stored = getStoredAppPushToken();
      setSubscribed(stored != null);
      // لو المستخدم بدّل الحساب على نفس الجهاز، التوكن يتربط بالحساب
      // الحالي (upsert بالتوكن) — صامت، والفشل مش بيأثر على الصفحة.
      if (stored) void saveAppPushToken({ data: { token: stored } }).catch(() => undefined);
      return;
    }
    const ok =
      typeof window !== "undefined" &&
      "serviceWorker" in navigator &&
      "PushManager" in window &&
      "Notification" in window;
    if (!ok) {
      setSupported(false);
      setVapidReady(false);
      return;
    }
    setSupported(true);
    setPermission(Notification.permission);
    void getServiceWorkerRegistration()
      .then((reg) => (reg ? reg.pushManager.getSubscription() : null))
      .then((sub) => {
        if (!cancel) setSubscribed(sub != null);
      })
      .catch(() => {
        if (!cancel) setSubscribed(false);
      });
    void getPushPublicKey()
      .then((res) => {
        if (!cancel) setVapidReady(res.publicKey != null);
      })
      .catch(() => {
        if (!cancel) setVapidReady(false);
      });
    return () => {
      cancel = true;
    };
  }, []);

  async function subscribe() {
    setBusy(true);
    setError("");
    setNote("");
    try {
      // جوه تطبيق أندرويد: تسجيل FCM عبر بلاجن Capacitor.
      if (isNativeApp()) {
        await subscribeAppPush();
        setSubscribed(true);
        setNote("الإشعارات مفعّلة على الجهاز ده");
        return;
      }
      if (Notification.permission === "default") {
        const result = await Notification.requestPermission();
        setPermission(result);
        if (result !== "granted") throw new Error("لازم توافق على الإشعارات من المتصفح الأول");
      } else if (Notification.permission === "denied") {
        throw new Error("الإشعارات مرفوضة من إعدادات المتصفح — فعّلها من إعدادات الموقع");
      }
      const reg = await getServiceWorkerRegistration();
      if (!reg) throw new Error("الـ service worker مش شغال — حدّث الصفحة وحاول تاني");
      const { publicKey } = await getPushPublicKey();
      if (!publicKey) throw new Error("الإشعارات غير مفعّلة حالياً");
      const sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(publicKey),
      });
      const json = sub.toJSON();
      const keys = json.keys ?? {};
      const p256dh = keys["p256dh"];
      const auth = keys["auth"];
      if (!json.endpoint || !p256dh || !auth) throw new Error("الاشتراك فشل — حاول تاني");
      await savePushSubscription({ data: { endpoint: json.endpoint, keys: { p256dh, auth } } });
      setSubscribed(true);
      setNote("الإشعارات مفعّلة على الجهاز ده");
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setBusy(false);
    }
  }

  async function unsubscribe() {
    setBusy(true);
    setError("");
    setNote("");
    try {
      // جوه تطبيق أندرويد: إلغاء تسجيل FCM من الجهاز ومن الخادم.
      if (isNativeApp()) {
        await unsubscribeAppPush();
        setSubscribed(false);
        setNote("ألغينا إشعارات الطلبات على الجهاز ده");
        return;
      }
      const reg = await getServiceWorkerRegistration();
      const sub = await reg?.pushManager.getSubscription();
      if (sub) {
        const endpoint = sub.endpoint;
        await sub.unsubscribe();
        await deletePushSubscription({ data: { endpoint } });
      } else {
        await deletePushSubscription({ data: { endpoint: "" } });
      }
      setSubscribed(false);
      setNote("ألغينا إشعارات الطلبات على الجهاز ده");
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="space-y-2 rounded-xl border border-line p-4">
      <h2 className="font-semibold">إشعارات الطلبات</h2>
      <p className="text-sm text-muted">نبعت لك إشعار على الجهاز ده لما حالة طلبك تتغير، أو لما المحل يحدد سعر الإصلاح.</p>
      {supported === false ? (
        <p className="text-sm text-muted">الإشعارات مش مدعومة على المتصفح ده.</p>
      ) : vapidReady === false ? (
        <p className="text-sm text-muted">الإشعارات غير مفعّلة حالياً.</p>
      ) : permission === "denied" ? (
        <p className="text-sm text-muted">الإشعارات مرفوضة من إعدادات المتصفح — فعّلها من إعدادات الموقع عشان توصلك.</p>
      ) : subscribed ? (
        <>
          <p className="text-sm">الإشعارات مفعّلة على الجهاز ده.</p>
          <Button type="button" variant="ghost" disabled={busy} onClick={() => void unsubscribe()}>
            إلغاء الإشعارات
          </Button>
        </>
      ) : (
        <Button type="button" disabled={busy || vapidReady == null} onClick={() => void subscribe()}>
          فعّل إشعارات الطلبات
        </Button>
      )}
      {note ? <p className="text-sm text-pine">{note}</p> : null}
      <Alert>{error}</Alert>
    </section>
  );
}
