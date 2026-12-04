/**
 * Server-only FCM sender — ws2-push (real push inside the Android app).
 *
 * الملف ده server-only (`.server.ts`) وبيتضمّن لـ `firebase-admin`
 * (مكتبة Node) وبيقرأ مفتاح حساب خدمة Firebase — عشان كده مينفعش يتـ
 * import بشكل static من أي ملف مشترك مع العميل. بيتنادى من
 * `notifyOrderPush` في `src/lib/push-send.server.ts` (ملف server-only
 * هو كمان)، اللي بتتنده من `notifyOrderStatusChange` في
 * `src/lib/api-push.ts` — نفس نمط `web-push`.
 *
 * قواعد الإرسال (نفس قواعد Web Push بالظبط، قناة تانية بس):
 * - لو إعدادات FCM مش مضبوطة → no-op صامت (إشعارات التطبيق متوقفة بهدوء).
 * - المستلم هو الطرف التاني غير اللي حرّك الطلب (عميل ↔ صاحب محل).
 * - محتوى الإشعار: رقم الطلب + اسم المحل + لابل الحالة بس — مفيش بيانات
 *   شخصية تانية (لا اسم عميل، لا تليفون، لا عنوان، لا سعر).
 * - الرسالة فيها `notification` (title + body) عشان أندرويد يعرضها في
 *   شريط الإشعارات حتى لو التطبيق مقفول، و `data` فيها orderId و url
 *   عشان الضغط على الإشعار يفتح صفحة الطلب في التطبيق.
 * - التوكنات اللي بترجع not-registered / invalid-registration-token
 *   بتتمسح (التطبيق اتمسح أو التوكن اتغير). أي فشل تاني بيتسجل من غير
 *   التوكن وبيتبلع.
 * - الدالة دي مش بترمي أبداً — أي خطأ غير متوقع بيتبلع في الـ catch
 *   الخارجي عشان تدفق الطلب ما يتكسرش.
 */
import { cert, getApps, initializeApp } from "firebase-admin/app";
import { getMessaging } from "firebase-admin/messaging";
import { getSql } from "@/lib/db";
import { fcmConfig } from "@/lib/env.server";
import { statusLabel, type OrderKind } from "@/lib/domain";

/** قناة إشعارات الطلبات في التطبيق — بتتعمل من العميل عند الاشتراك. */
export const FCM_ORDERS_CHANNEL_ID = "lamsa-orders";

type OrderPushRow = {
  status: string;
  kind: OrderKind;
  client_id: string;
  owner_user_id: string | null;
  shop_name: string;
};

type StoredAppToken = {
  token: string;
};

let adminReady = false;

function initAdmin(): boolean {
  if (adminReady) return true;
  const config = fcmConfig();
  if (!config) return false;
  if (!getApps().length) {
    initializeApp({
      credential: cert({
        projectId: config.projectId,
        clientEmail: config.clientEmail,
        privateKey: config.privateKey,
      }),
    });
  }
  adminReady = true;
  return true;
}

export async function notifyOrderFcm(orderId: number, actorUserId: string): Promise<void> {
  try {
    if (!initAdmin()) return;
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
    const tokens = await sql<StoredAppToken>`
      select token
      from app_push_tokens
      where user_id = ${recipient}
    `;
    if (!tokens.length) return;
    const title = `لمسة — طلب #${orderId}`;
    const body = `${order.shop_name}: ${statusLabel(order.status, order.kind)}`;
    const tokenList = tokens.map((t) => t.token);
    const result = await getMessaging().sendEachForMulticast({
      tokens: tokenList,
      notification: { title, body },
      data: { orderId: String(orderId), url: `/orders/${orderId}` },
      android: {
        priority: "high",
        notification: { channelId: FCM_ORDERS_CHANNEL_ID },
      },
    });
    const dead: string[] = [];
    result.responses.forEach((response, i) => {
      if (response.success) return;
      const code = response.error?.code;
      if (
        code === "messaging/registration-token-not-registered" ||
        code === "messaging/invalid-registration-token"
      ) {
        dead.push(tokenList[i]);
      } else {
        console.error("[fcm] send failed", { code });
      }
    });
    await Promise.all(
      dead.map((token) =>
        sql`delete from app_push_tokens where token = ${token}`.catch(() => undefined),
      ),
    );
  } catch {
    // best-effort: أي فشل هنا مش بيأثر على الطلب.
  }
}
