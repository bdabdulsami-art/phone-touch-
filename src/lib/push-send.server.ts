/**
 * Server-only push sender — fixes-12 item 5.
 *
 * الملف ده server-only (`.server.ts`) وبيتضمّن لـ `web-push` (مكتبة Node)
 * وبيقرأ المفتاح الخاص VAPID — عشان كده مينفعش يتـ import بشكل static
 * من أي ملف مشترك مع العميل. بيتنادى بس بـ dynamic import من
 * `notifyOrderStatusChange` في `src/lib/api-push.ts`، اللي هي نفسها
 * بتتنده من جوه server-fn handlers بس — نفس نمط `blob.server.ts`.
 *
 * قواعد الإرسال:
 * - لو مفاتيح VAPID مش مضبوطة → no-op صامت (الإشعارات متوقفة بهدوء).
 * - المستلم هو الطرف التاني غير اللي حرّك الطلب (عميل ↔ صاحب محل).
 * - محتوى الإشعار: رقم الطلب + اسم المحل + لابل الحالة بس — مفيش بيانات
 *   شخصية تانية (لا اسم عميل، لا تليفون، لا عنوان، لا سعر).
 * - الاشتراكات اللي بترجع 410/404 بتتمسح (المستخدم لغى الإشعارات من
 *   المتصفح). أي فشل تاني بيتسجل من غير endpoint وبيتبلع.
+ * - بعد إرسال Web Push، بيتبعت نفس الإشعار عبر FCM لأجهزة الأندرويد
+ *   المسجلة في التطبيق (`notifyOrderFcm` — ws2-push). القناتين
+ *   مستقلتين: فشل واحدة مش بيمنع التانية، والويب بيفضل شغال زي ما هو.
 * - الدالة دي مش بترمي أبداً — أي خطأ غير متوقع بيتبلع في الـ catch
 *   الخارجي عشان تدفق الطلب ما يتكسرش.
 */
import * as webpush from "web-push";
import { getSql } from "@/lib/db";
import { vapidPushConfig } from "@/lib/env.server";
import { statusLabel, type OrderKind } from "@/lib/domain";

type OrderPushRow = {
  status: string;
  kind: OrderKind;
  client_id: string;
  owner_user_id: string | null;
  shop_name: string;
};

type StoredSubscription = {
  endpoint: string;
  p256dh: string;
  auth: string;
};

export async function notifyOrderPush(orderId: number, actorUserId: string): Promise<void> {
  try {
    // إشعار FCM لتطبيق أندرويد — best-effort ومستقل عن Web Push: لو
    // إعدادات FCM مش مضبوطة فهي no-op، ولو فشلت مش بتمنع Web Push.
    const { notifyOrderFcm } = await import("@/lib/fcm-send.server");
    await notifyOrderFcm(orderId, actorUserId).catch(() => undefined);
    const config = vapidPushConfig();
    if (!config) return;
    const sql = await getSql();
    const rows = await sql<OrderPushRow>`
      select o.status, o.kind, o.client_id, s.owner_user_id, s.name as shop_name
      from orders o
      join shops s on s.id = o.shop_id
      where o.id = ${orderId}
    `;
    const order = rows[0];
    if (!order) return;
    const recipient = actorUserId === order.owner_user_id ? order.client_id : order.owner_user_id;
    if (!recipient) return;
    const subs = await sql<StoredSubscription>`
      select endpoint, p256dh, auth
      from push_subscriptions
      where user_id = ${recipient}
    `;
    if (!subs.length) return;
    const title = `لمسة — طلب #${orderId}`;
    const body = `${order.shop_name}: ${statusLabel(order.status, order.kind)}`;
    const payload = JSON.stringify({ title, body, orderId, url: `/orders/${orderId}` });
    webpush.setVapidDetails(config.subject, config.publicKey, config.privateKey);
    await Promise.all(
      subs.map(async (sub) => {
        try {
          await webpush.sendNotification(
            { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
            payload,
            { TTL: 60 * 60 * 24, topic: `order-${orderId}` },
          );
        } catch (err) {
          const statusCode = (err as { statusCode?: unknown })?.statusCode;
          if (statusCode === 410 || statusCode === 404) {
            await sql`delete from push_subscriptions where endpoint = ${sub.endpoint}`.catch(
              () => undefined,
            );
          } else {
            console.error("[push] send failed", { statusCode });
          }
        }
      }),
    );
  } catch {
    // best-effort: أي فشل هنا مش بيأثر على الطلب.
  }
}
