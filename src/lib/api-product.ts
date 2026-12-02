import { createServerFn } from "@tanstack/react-start";
import { getSql } from "@/lib/db";
import { publicReadMiddleware } from "@/lib/auth/middleware";
import { num } from "@/lib/domain";
import { mapProduct, mapShop } from "@/lib/api";
import type { ProductSql, ShopSql } from "@/lib/api";

/**
 * جلب منتج واحد (إكسسوار) مع المحل بتاعه ومنتجات تانية من نفس المحل.
 * مستخدم في صفحة تفاصيل المنتج /product/$productId.
 * القراءة عامة (نفس مستوى getCatalog/getShop) — مفيش بيانات حساسة.
 *
 * ملاحظة: جدول products فيه الأعمدة دي بس: id, shop_id, name, price_egp,
 * discount_price_egp, image_url (مفيش وصف ولا is_active ولا created_at).
 */
export const getProduct = createServerFn({ method: "GET" })
  .validator((input: unknown) => {
    const id = num(input);
    if (!Number.isInteger(id) || id < 1) throw new Error("منتج غير موجود");
    return id;
  })
  .middleware([publicReadMiddleware])
  .handler(async ({ data: productId }) => {
    const sql = await getSql();
    const products = await sql<ProductSql>`
      select p.id, p.shop_id, p.name, p.price_egp, p.discount_price_egp, p.image_url
      from products p
      join shops s on s.id = p.shop_id
      where p.id = ${productId}
        and s.merchant_status = 'active'
    `;
    const productRow = products[0];
    if (!productRow) throw new Error("منتج غير موجود");

    const shops = await sql<ShopSql>`
      select s.id, s.shop_name, s.area, s.address, s.phone, s.discount_percentage,
        s.lat, s.lng, s.location_set, s.is_demo, s.about, s.image_url,
        count(r.id)::int as review_count,
        case when count(r.id) = 0 then null
             else round(avg(r.stars)::numeric, 1)::float8 end as rating
      from shops s
      left join reviews r on r.shop_id = s.id
      where s.id = ${productRow.shop_id}
      group by s.id
    `;
    const shop = shops[0];
    if (!shop) throw new Error("منتج غير موجود");

    const otherRows = await sql<ProductSql>`
      select id, shop_id, name, price_egp, discount_price_egp, image_url
      from products
      where shop_id = ${productRow.shop_id}
        and id <> ${productId}
      order by id desc
      limit 6
    `;

    return {
      product: mapProduct(productRow),
      shop: mapShop(shop),
      others: otherRows.map(mapProduct),
    };
  });
