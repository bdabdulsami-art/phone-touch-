import { createServerFn } from "@tanstack/react-start";
import { getSql } from "@/lib/db";
import { authMiddleware } from "@/lib/auth/middleware";
import { assertShopOpen, ownerGate } from "@/lib/api";
import { num } from "@/lib/domain";

/**
 * خطوة تحديد سعر الإصلاح وموافقة العميل عليه (أوامر الصيانة بس).
 *
 * التدفق الجديد لأوامر الصيانة:
 *   pending → accepted/courier_pickup → [المحل يحدد السعر] → price_set
 *   → العميل يوافق → repairing … أو يرفض → cancelled
 * أوامر الإكسسوارات مش بتمر بالخطوة دي خالص (سعرها ثابت من الأول).
 *
 * - setRepairPrice: صاحب المحل بس (أو عميل الطلب التجريبي)، من حالة
 *   accepted أو courier_pickup، بيحفظ السعر في price_egp وينقل الطلب
 *   لحالة price_set. مفيش migration: العمود والحالة نصية موجودين أصلًا.
 * - decidePrice: صاحب الطلب بس، من حالة price_set: موافقة → repairing،
 *   رفض → cancelled (وبيتسجل closed_at).
 */

type PriceOrderRow = {
  status: string;
  kind: string;
  service_type: string;
  client_id: string;
  owner_user_id: string | null;
  is_demo: boolean;
};

export const setRepairPrice = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const body = (input ?? {}) as Record<string, unknown>;
    const orderId = num(body.orderId);
    const price = Math.round(num(body.price));
    if (!Number.isInteger(orderId) || orderId < 1) {
      throw new Error("طلب غير صالح");
    }
    if (price < 1) throw new Error("اكتب سعر صحيح أكبر من صفر.");
    return { orderId, price };
  })
  .middleware([authMiddleware])
  .handler(async ({ context, data }) => {
    const sql = await getSql();
    const rows = await sql<PriceOrderRow>`
      select o.status, o.kind, o.service_type, o.client_id,
        s.owner_user_id, s.is_demo
      from orders o
      join shops s on s.id = o.shop_id
      where o.id = ${data.orderId}
    `;
    const order = rows[0];
    if (!order) throw new Error("الطلب غير موجود");
    if (order.kind !== "repair") {
      throw new Error("تحديد السعر للصيانة بس، والإكسسوارات سعرها ثابت.");
    }
    if (order.status !== "accepted" && order.status !== "courier_pickup") {
      throw new Error("ماينفعش تحدد السعر في المرحلة دي.");
    }
    const isOwner = order.owner_user_id === context.userId;
    const isDemoClient = order.is_demo && order.client_id === context.userId;
    if (!isOwner && !isDemoClient) throw new Error("غير مسموح");
    if (isOwner) assertShopOpen(await ownerGate(sql, context.userId));
    const updated = await sql`
      update orders
      set price_egp = ${data.price}, status = 'price_set'
      where id = ${data.orderId}
        and status in ('accepted', 'courier_pickup')
      returning id
    `;
    if (!updated.length) throw new Error("الحالة اتغيرت. حدّث الصفحة");
    return { ok: true };
  });

export const decidePrice = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const body = (input ?? {}) as Record<string, unknown>;
    const orderId = num(body.orderId);
    if (!Number.isInteger(orderId) || orderId < 1) {
      throw new Error("طلب غير صالح");
    }
    return { orderId, approve: body.approve === true };
  })
  .middleware([authMiddleware])
  .handler(async ({ context, data }) => {
    const sql = await getSql();
    const rows = await sql<{ status: string; client_id: string }>`
      select status, client_id from orders where id = ${data.orderId}
    `;
    const order = rows[0];
    if (!order) throw new Error("الطلب غير موجود");
    if (order.client_id !== context.userId) {
      throw new Error("الموافقة على السعر من صاحب الطلب بس.");
    }
    if (order.status !== "price_set") {
      throw new Error("ماينفعش توافق على السعر في المرحلة دي.");
    }
    const next = data.approve ? "repairing" : "cancelled";
    const updated = await sql`
      update orders
      set status = ${next},
          closed_at = case
            when ${next} = 'cancelled' then coalesce(closed_at, now())
            else closed_at
          end
      where id = ${data.orderId} and status = 'price_set'
      returning id
    `;
    if (!updated.length) throw new Error("الحالة اتغيرت. حدّث الصفحة");
    return { ok: true };
  });
