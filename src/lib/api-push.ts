import { createServerFn } from "@tanstack/react-start";
import { getSql } from "@/lib/db";
import { authMiddleware } from "@/lib/auth/middleware";

/**
 * Web Push notifications — fixes-12 item 5.
 *
 * هذا الملف فيه دوال الخادم الخاصة بالاشتراكات + الـ helper اللي بينادي
 * الإرسال. عمداً مفيش هنا أي import لـ `web-push` ولا أي قراءة للمفتاح
 * الخاص: الملف ده بيتضمّن في حزمة العميل (server fns)، فأي import لـ
 * `web-push` (مكتبة Node) أو للمفتاح الخاص كان هيتكشف أو يكسر البناء.
 * الإرسال نفسه عايش في `src/lib/push-send.server.ts` (ملف server-only)،
 * وبيتنادى من هنا بـ dynamic import — نفس نمط `blob.server.ts` في
 * `src/lib/api.ts` (dynamic import جوه كود الخادم بس).
 *
 * - getPushPublicKey: بيرجع المفتاح العام للعميل عشان `pushManager.subscribe`.
 *   لو مفاتيح VAPID مش مضبوطة بيرجع null، والواجهة بتتدهور بهدوء
 *   («الإشعارات غير مفعّلة حالياً») من غير ما تكسر أي حاجة.
 * - savePushSubscription / deletePushSubscription: حفظ ومسح اشتراك المتصفح
 *   الحالي للمستخدم المسجّل (authMiddleware → context.userId).
 * - notifyOrderStatusChange: best-effort، ومش بترمي أبداً — أي فشل
 *   (مفيش مفاتيح، مفيش اشتراكات، فشل إرسال) بيتبلع عشان تدفق الطلب
 *   ما يتأثرش بالإشعارات خالص.
 */

type PushSubscriptionInput = {
  endpoint: string;
  p256dh: string;
  auth: string;
};

function parseSubscription(input: unknown): PushSubscriptionInput {
  const body = (input ?? {}) as Record<string, unknown>;
  const endpoint = typeof body.endpoint === "string" ? body.endpoint.trim() : "";
  const keys = (body.keys ?? {}) as Record<string, unknown>;
  const p256dh = typeof keys.p256dh === "string" ? keys.p256dh.trim() : "";
  const auth = typeof keys.auth === "string" ? keys.auth.trim() : "";
  if (!endpoint.startsWith("https://") && !endpoint.startsWith("http://localhost")) {
    throw new Error("اشتراك غير صالح");
  }
  if (endpoint.length > 1000 || !p256dh || !auth || p256dh.length > 300 || auth.length > 300) {
    throw new Error("اشتراك غير صالح");
  }
  return { endpoint, p256dh, auth };
}

/** المفتاح العام VAPID للعميل — null لو الإشعارات مش مضبوطة على الخادم. */
export const getPushPublicKey = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async (): Promise<{ publicKey: string | null }> => {
    const { vapidPushConfig } = await import("@/lib/env.server");
    return { publicKey: vapidPushConfig()?.publicKey ?? null };
  });

/** حفظ اشتراك المتصفح الحالي (من `pushManager.subscribe().toJSON()`). */
export const savePushSubscription = createServerFn({ method: "POST" })
  .validator(parseSubscription)
  .middleware([authMiddleware])
  .handler(async ({ context, data }) => {
    const sql = await getSql();
    await sql`
      insert into push_subscriptions (user_id, endpoint, p256dh, auth)
      values (${context.userId}, ${data.endpoint}, ${data.p256dh}, ${data.auth})
      on conflict (endpoint) do update
        set user_id = excluded.user_id, p256dh = excluded.p256dh,
            auth = excluded.auth, created_at = now()
    `;
    return { ok: true };
  });

/** مسح اشتراك واحد (بالـ endpoint)، أو كل اشتراكات المستخدم لو مفيش endpoint. */
export const deletePushSubscription = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const body = (input ?? {}) as Record<string, unknown>;
    const endpoint = typeof body.endpoint === "string" ? body.endpoint.trim() : "";
    return { endpoint: endpoint.slice(0, 1000) };
  })
  .middleware([authMiddleware])
  .handler(async ({ context, data }) => {
    const sql = await getSql();
    if (data.endpoint) {
      await sql`
        delete from push_subscriptions
        where user_id = ${context.userId} and endpoint = ${data.endpoint}
      `;
    } else {
      await sql`delete from push_subscriptions where user_id = ${context.userId}`;
    }
    return { ok: true };
  });

/**
 * FCM app tokens — ws2-push (real push inside the Android app).
 *
 * التوكن بييجي من Firebase عبر @capacitor/push-notifications اللي شغال
 * جوه WebView التطبيق (server.url بيحمل الموقع الحي، وجسر Capacitor
 * بيتحقن في الصفحة فكود الويب يقدر ينادي البلاجن). التوكن بيتحفظ هنا
 * جنب اشتراكات Web Push مش بدلها — الويب بيفضل على VAPID، والتطبيق
 * بيتبعت له عبر FCM من `notifyOrderFcm`.
 * توكن واحد لكل جهاز (unique): لو نفس الجهاز سجّل تاني بيتعمل upsert.
 */
function parseAppToken(input: unknown): { token: string } {
  const body = (input ?? {}) as Record<string, unknown>;
  const token = typeof body.token === "string" ? body.token.trim() : "";
  if (token.length < 10 || token.length > 1000) {
    throw new Error("توكن غير صالح");
  }
  return { token };
}

/** حفظ توكن FCM لجهاز الأندرويد الحالي للمستخدم المسجّل. */
export const saveAppPushToken = createServerFn({ method: "POST" })
  .validator(parseAppToken)
  .middleware([authMiddleware])
  .handler(async ({ context, data }) => {
    const sql = await getSql();
    await sql`
      insert into app_push_tokens (user_id, token, platform)
      values (${context.userId}, ${data.token}, 'android')
      on conflict (token) do update
        set user_id = excluded.user_id, created_at = now()
    `;
    return { ok: true };
  });

/** مسح توكن FCM واحد (بالتوكن)، أو كل توكنات المستخدم لو مفيش توكن. */
export const deleteAppPushToken = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const body = (input ?? {}) as Record<string, unknown>;
    const token = typeof body.token === "string" ? body.token.trim() : "";
    return { token: token.slice(0, 1000) };
  })
  .middleware([authMiddleware])
  .handler(async ({ context, data }) => {
    const sql = await getSql();
    if (data.token) {
      await sql`
        delete from app_push_tokens
        where user_id = ${context.userId} and token = ${data.token}
      `;
    } else {
      await sql`delete from app_push_tokens where user_id = ${context.userId}`;
    }
    return { ok: true };
  });

/**
 * إشعار best-effort بعد ما حالة طلب تتغير. مش بترمي أبداً.
 * بينادي الطرف التاني: العميل لما المحل يحرّك الطلب، وصاحب المحل لما
 * العميل يتحرك (إلغاء، أو موافقة/رفض سعر الإصلاح).
 * لازم تتنده بـ `await` من جوه الـ handler (مش `void`): في serverless
 * ممكن يتجمد التنفيذ بعد ما الرد يتبعت، فالـ fire-and-forget ممكن
 * الإرسال ما يكملش أصلاً. التكلفة تأخير بسيط في ٣ أكشنز بشرية نادرة.
 */
export async function notifyOrderStatusChange(orderId: number, actorUserId: string): Promise<void> {
  try {
    const { notifyOrderPush } = await import("@/lib/push-send.server");
    await notifyOrderPush(orderId, actorUserId);
  } catch {
    // الإشعار best-effort — الفشل هنا مش بيأثر على الطلب.
  }
}
