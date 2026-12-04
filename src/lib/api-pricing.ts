import { createServerFn } from "@tanstack/react-start";
import { getSql } from "@/lib/db";
import { authMiddleware, publicReadMiddleware } from "@/lib/auth/middleware";
import { assertShopOpen, ownerGate } from "@/lib/api";
import { notifyOrderStatusChange } from "@/lib/api-push";
import { num, READY_ESTIMATES, type ShopPrice } from "@/lib/domain";

/** تحويل اختيار الوقت المتوقع لتاريخ (ISO) — 'later' يعني null (من غير وقت). */
function readyEstimateToDate(id: string): string | null {
  const now = Date.now();
  if (id === "1h") return new Date(now + 3600000).toISOString();
  if (id === "2h") return new Date(now + 2 * 3600000).toISOString();
  if (id === "4h") return new Date(now + 4 * 3600000).toISOString();
  if (id === "tomorrow") return new Date(now + 24 * 3600000).toISOString();
  return null;
}

/** تطبيع اختيار الوقت المتوقع — أي قيمة مش من القائمة (أو 'later') ترجع null. */
function readyEstimateOf(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const id = v.trim();
  if (id === "later") return null;
  return (READY_ESTIMATES as readonly { id: string }[]).some((e) => e.id === id) ? id : null;
}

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
    // الوقت المتوقع للاستلام (اختياري): المحل بيختاره مع السعر بعد الفحص.
    const estimate = readyEstimateOf(body.readyEstimate);
    return { orderId, price, estimate };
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
    // الوقت المتوقع بيتسجل في خطوة منفصلة best-effort: لو العمود لسه مش
    // موجود (قبل المايجريشن) السعر يفضل محفوظ والوقت يتحدد بعدين.
    const readyAt = data.estimate ? readyEstimateToDate(data.estimate) : null;
    if (readyAt) {
      try {
        await sql`
          update orders set expected_ready_at = ${readyAt}::timestamptz
          where id = ${data.orderId}
        `;
      } catch {
        /* ignore — السعر اتحفظ */
      }
    }
    // إشعار push للعميل إن المحل حدد سعر الإصلاح — best-effort ومش بيرمي أبداً.
    await notifyOrderStatusChange(data.orderId, context.userId);
    return { ok: true };
  });

/**
 * تعديل الوقت المتوقع للاستلام بعد كده (بعد الفحص مثلاً) — صاحب المحل بس
 * (أو عميل الطلب التجريبي)، لأي طلب صيانة لسه مفتوح. 'later' بيمسح الوقت.
 */
export const setReadyTime = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const body = (input ?? {}) as Record<string, unknown>;
    const orderId = num(body.orderId);
    if (!Number.isInteger(orderId) || orderId < 1) {
      throw new Error("طلب غير صالح");
    }
    return { orderId, estimate: readyEstimateOf(body.readyEstimate) };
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
      throw new Error("الوقت المتوقع للصيانة بس.");
    }
    if (["completed", "cancelled", "rejected"].includes(order.status)) {
      throw new Error("الطلب ده خلص.");
    }
    const isOwner = order.owner_user_id === context.userId;
    const isDemoClient = order.is_demo && order.client_id === context.userId;
    if (!isOwner && !isDemoClient) throw new Error("غير مسموح");
    if (isOwner) assertShopOpen(await ownerGate(sql, context.userId));
    const readyAt = data.estimate ? readyEstimateToDate(data.estimate) : null;
    const updated = await sql`
      update orders
      set expected_ready_at = ${readyAt}::timestamptz
      where id = ${data.orderId}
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
    // إشعار push لصاحب المحل إن العميل وافق/رفض السعر — best-effort ومش بيرمي أبداً.
    await notifyOrderStatusChange(data.orderId, context.userId);
    return { ok: true };
  });

/**
 * قائمة الأسعار الاسترشادية للمحل (item 6) — جدول shop_prices (migration 0011).
 * أسعار "تبدأ من" بيكتبها المحل بنفسه من لوحة التحكم؛ مفيش أسعار افتراضية
 * ولا أسعار مخترعة: المحل اللي ما دخلش أسعار بتظهر صفحته "الأسعار بعد المعاينة".
 * - listShopPrices: قراءة عامة (صفحة المحل + لوحة المحل).
 * - saveShopPrice: صاحب المحل بس؛ upsert بالاسم (shop + label) من غير
 *   unique index — لو فيه صف بنفس الاسم بيتحدّث سعره، غير كده بيتضاف صف جديد.
 * - deleteShopPrice: صاحب المحل بس، بيمسح صف من محله.
 */

type ShopPriceRow = {
  id: number;
  label: string;
  min_price_egp: number | string;
};

export const listShopPrices = createServerFn({ method: "GET" })
  .validator((input: unknown) => {
    const id = num(input);
    if (!Number.isInteger(id) || id < 1) throw new Error("محل غير موجود");
    return id;
  })
  .middleware([publicReadMiddleware])
  .handler(async ({ data: shopId }): Promise<{ prices: ShopPrice[] }> => {
    const sql = await getSql();
    const rows = await sql<ShopPriceRow>`
      select id, label, min_price_egp
      from shop_prices where shop_id = ${shopId}
      order by id
    `;
    return {
      prices: rows.map((r) => ({ id: num(r.id), label: r.label, minPrice: num(r.min_price_egp) })),
    };
  });

export const saveShopPrice = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const body = (input ?? {}) as Record<string, unknown>;
    const label = typeof body.label === "string" ? body.label.trim().slice(0, 80) : "";
    const minPrice = Math.round(num(body.minPrice));
    if (label.length < 2) throw new Error("اكتب اسم الخدمة");
    if (!Number.isInteger(minPrice) || minPrice < 1) throw new Error("اكتب سعر صحيح أكبر من صفر.");
    return { label, minPrice };
  })
  .middleware([authMiddleware])
  .handler(async ({ context, data }) => {
    const sql = await getSql();
    const gate = await ownerGate(sql, context.userId);
    if (!gate) throw new Error("افتح المحل الأول");
    assertShopOpen(gate);
    const existing = await sql<{ id: number }>`
      select id from shop_prices
      where shop_id = ${gate.id} and label = ${data.label}
      limit 1
    `;
    if (existing[0]) {
      await sql`
        update shop_prices set min_price_egp = ${data.minPrice}
        where id = ${existing[0].id} and shop_id = ${gate.id}
      `;
      return { id: num(existing[0].id) };
    }
    const rows = await sql<{ id: number }>`
      insert into shop_prices (shop_id, label, min_price_egp)
      values (${gate.id}, ${data.label}, ${data.minPrice})
      returning id
    `;
    return { id: num(rows[0]?.id) };
  });

export const deleteShopPrice = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const id = num(input);
    if (!Number.isInteger(id) || id < 1) throw new Error("سعر غير موجود");
    return id;
  })
  .middleware([authMiddleware])
  .handler(async ({ context, data }) => {
    const sql = await getSql();
    const gate = await ownerGate(sql, context.userId);
    if (!gate) throw new Error("افتح المحل الأول");
    assertShopOpen(gate);
    const rows = await sql`
      delete from shop_prices
      where id = ${data} and shop_id = ${gate.id}
      returning id
    `;
    if (!rows.length) throw new Error("السعر مش عندك");
    return { ok: true };
  });
