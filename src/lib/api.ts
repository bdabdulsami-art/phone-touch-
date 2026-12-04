import { createMiddleware, createServerFn } from "@tanstack/react-start";
import { getSql } from "@/lib/db";
import { authMiddleware, publicReadMiddleware } from "@/lib/auth/middleware";
import { notifyOrderStatusChange } from "@/lib/api-push";
import {
  APPOINTMENT_SLOTS,
  DELIVERY_FEE,
  DISCOUNTS,
  MERCHANT_BLOCKED,
  areaByName,
  clientContactOpen,
  isSafeImage,
  merchantBlocksSession,
  merchantStatusOf,
  num,
  parseImageList,
  parseWorkPhotos,
  safeShopImage,
  SPECIALTIES,
  techMoves,
  type MerchantStatus,
  type OrderKind,
  type OrderView,
  type Product,
  type Profile,
  type Review,
  type ServiceType,
  type Shop,
} from "@/lib/domain";
import { consentOf, isDeletionAdmin } from "@/lib/legal";
import type { Sql } from "@/lib/db";

function text(v: unknown, max: number) {
  if (typeof v !== "string") return "";
  return v.trim().slice(0, max);
}

function asRecord(v: unknown): Record<string, unknown> {
  if (!v || typeof v !== "object") throw new Error("بيانات ناقصة");
  return v as Record<string, unknown>;
}

function phoneOf(v: unknown) {
  const raw = text(v, 20);
  let n = raw.replace(/[^\d+]/g, "");
  if (n.startsWith("+20")) n = `0${n.slice(3)}`;
  else if (n.startsWith("20") && n.length === 12) n = `0${n.slice(2)}`;
  if (!/^01[0125]\d{8}$/.test(n)) throw new Error("اكتب رقم موبايل مصري صحيح");
  return n;
}

function areaOf(v: unknown, allowSaved = false) {
  const name = text(v, 40);
  const area = areaByName(name);
  if (area) return { ...area, known: true };
  if (allowSaved && name.length >= 2) return { name, lat: 0, lng: 0, known: false };
  throw new Error("اختار منطقة من القائمة");
}

function inviteOf(v: unknown) {
  const code = text(v, 64);
  if (code.length < 4) throw new Error("اكتب كود الدعوة");
  return code;
}

type OwnerGate = { id: number; status: MerchantStatus; dues: number | null };

export async function ownerGate(sql: Sql, userId: string): Promise<OwnerGate | null> {
  const rows = await sql<{
    id: number;
    merchant_email: string | null;
    merchant_status: string;
    is_demo: boolean;
  }>`
    select id, merchant_email, merchant_status, is_demo
    from shops where owner_user_id = ${userId}
  `;
  const shop = rows[0];
  if (!shop) return null;
  if (shop.is_demo || !shop.merchant_email) {
    return { id: num(shop.id), status: merchantStatusOf(shop.merchant_status), dues: null };
  }
  try {
    const { readMerchantStatus } = await import("@/lib/merchant.server");
    const snap = await readMerchantStatus(shop.merchant_email);
    if (snap.status !== shop.merchant_status) {
      await sql`update shops set merchant_status = ${snap.status} where id = ${shop.id}`;
    }
    return { id: num(shop.id), status: snap.status, dues: snap.dues };
  } catch {
    return { id: num(shop.id), status: merchantStatusOf(shop.merchant_status), dues: null };
  }
}

export function assertShopOpen(gate: OwnerGate | null) {
  if (!gate) throw new Error("افتح المحل الأول");
  if (merchantBlocksSession(gate.status)) throw new Error(MERCHANT_BLOCKED);
  if (gate.status === "pending") throw new Error("طلبك قيد المراجعة");
  if (gate.status !== "active") throw new Error("المحل موقوف. تقدر تشوف المستحقات فقط.");
}

async function syncPublicMerchants(sql: Sql) {
  const rows = await sql<{ id: number; merchant_email: string }>`
    select id, merchant_email from shops
    where is_demo = false and merchant_email is not null and merchant_email <> ''
  `;
  if (!rows.length) return;
  const { readMerchantStatus } = await import("@/lib/merchant.server");
  for (const row of rows) {
    try {
      const snap = await readMerchantStatus(row.merchant_email);
      await sql`update shops set merchant_status = ${snap.status} where id = ${row.id}`;
    } catch {
      /* keep the last known status; a dead service must not publish the shop */
    }
  }
}

async function userIdentity(sql: Sql, userId: string) {
  const rows = await sql<{ email: string; name: string }>`
    select email, name from "user" where id = ${userId}
  `;
  const email = rows[0]?.email?.trim().toLowerCase() ?? "";
  const name = text(rows[0]?.name, 60);
  if (!email) {
    console.error("[merchant]", "missing_user_email", JSON.stringify({ userId }));
    throw new Error("تعذر قراءة إيميل الحساب. حاول لاحقاً");
  }
  return { email, name };
}

async function openClaimedShop(
  sql: Sql,
  userId: string,
  data: {
    name: string;
    shopName: string;
    phone: string;
    address: string;
    area: { name: string; lat: number; lng: number };
    discount: number;
    inviteCode: string;
  },
) {
  const identity = await userIdentity(sql, userId);
  const { claimMerchant } = await import("@/lib/merchant.server");
  await claimMerchant({
    inviteCode: data.inviteCode,
    name: data.name.length >= 2 ? data.name : identity.name || data.shopName,
    businessName: data.shopName,
    email: identity.email,
    phone: data.phone,
  });
  await sql`
    insert into shops (
      owner_user_id, shop_name, area, address, phone, discount_percentage, lat, lng,
      is_demo, about, merchant_status, merchant_email
    ) values (
      ${userId}, ${data.shopName}, ${data.area.name}, ${data.address}, ${data.phone},
      ${data.discount}, ${data.area.lat}, ${data.area.lng}, false, '', 'pending', ${identity.email}
    )
  `;
  await sql`update profiles set role = 'technician' where user_id = ${userId}`;
}

function discountOf(v: unknown) {
  const n = num(v);
  if (!(DISCOUNTS as readonly number[]).includes(n)) throw new Error("الخصم ١٠ أو ١٥ أو ٢٠ أو ٢٥ بالمية");
  return n;
}

/** مدة الضمان بالأيام: اختياري؛ فاضي = null (من غير ضمان معلن). */
function warrantyOf(v: unknown): number | null {
  if (v == null || v === "") return null;
  const n = Math.round(num(v));
  if (!Number.isInteger(n) || n < 1 || n > 365) throw new Error("اكتب عدد أيام الضمان من ١ لـ ٣٦٥.");
  return n;
}

/** مواعيد العمل: نص حر، فاضي = null. */
function workingHoursOf(v: unknown): string | null {
  const s = text(v, 120);
  return s ? s : null;
}

/**
 * التخصصات للكتابة: من القائمة الثابتة بس، وبترجع JSON أو null.
 * الاسم مختلف عن specialtiesOf (قارئ القراءة اللي ضافه patch 05) عشان
 * مفيش إعادة تعريف — دي للكتابة ودي للقراءة.
 */
function specialtiesJsonOf(v: unknown): string | null {
  if (v == null) return null;
  if (!Array.isArray(v)) throw new Error("التخصصات غير مقبولة");
  const kept = [
    ...new Set(
      v.filter(
        (item): item is string =>
          typeof item === "string" && (SPECIALTIES as readonly string[]).includes(item),
      ),
    ),
  ];
  return kept.length ? JSON.stringify(kept) : null;
}

/** صور شغل المحل للكتابة: روابط Blob صالحة بس، حد أقصى ٤، فاضية = null. */
function workPhotosOf(v: unknown): string | null {
  if (v == null) return null;
  if (!Array.isArray(v)) throw new Error("صور الشغل غير مقبولة");
  const kept = v
    .filter((item): item is string => typeof item === "string" && safeShopImage(item) != null)
    .slice(0, 4);
  return kept.length ? JSON.stringify(kept) : null;
}

function coordOf(v: unknown, kind: "lat" | "lng") {
  const n = typeof v === "number" ? v : Number(v);
  if (!Number.isFinite(n)) throw new Error("حدد الموقع على الخريطة");
  if (kind === "lat" && (n < -90 || n > 90)) throw new Error("الموقع غير صالح");
  if (kind === "lng" && (n < -180 || n > 180)) throw new Error("الموقع غير صالح");
  return n;
}

async function purgeExpiredClientPins(sql: Sql) {
  await sql`
    update orders
    set client_lat = null, client_lng = null
    where status in ('completed', 'cancelled', 'rejected')
      and closed_at is not null
      and closed_at < now() - interval '24 hours'
      and (client_lat is not null or client_lng is not null)
  `;
}

function imageOf(v: unknown, required: boolean) {
  if (typeof v !== "string" || !v) {
    if (required) throw new Error("صورة الجهاز مطلوبة");
    return null;
  }
  if (!isSafeImage(v) || v.length > 480_000) throw new Error("الصورة غير مقبولة");
  return v;
}

/** قائمة صور جهاز: كل عنصر يتفحص زي الصورة الواحدة (data URL ‏≤ ‏480KB). */
function imagesOf(v: unknown): string[] {
  if (v == null) return [];
  if (!Array.isArray(v)) throw new Error("صور الجهاز غير مقبولة");
  if (v.length > 5) throw new Error("أقصى عدد لصور الجهاز ٥");
  return v.map((item) => imageOf(item, false)).filter((item): item is string => item != null);
}

export type ShopSql = {
  id: number;
  shop_name: string;
  area: string;
  address: string;
  phone: string;
  discount_percentage: number | string;
  lat: number | string;
  lng: number | string;
  location_set: boolean;
  is_demo: boolean;
  about: string;
  specialties: string | null;
  warranty_days: number | string | null;
  working_hours: string | null;
  work_photos: string | null;
  review_count: number | string;
  rating: number | string | null;
  image_url: string | null;
};

/** تخصصات المحل: عمود `specialties` نص JSON زي ["آيفون","سامسونج"].
 *  فاضي / مش موجود / مش JSON سليم / مش مصفوفة → مفيش تخصصات (مش خطأ). */
function specialtiesOf(value: unknown): string[] {
  if (typeof value !== "string" || !value.trim()) return [];
  try {
    const parsed: unknown = JSON.parse(value);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is string => typeof item === "string" && item.trim().length > 0);
  } catch {
    return [];
  }
}

export function mapShop(row: ShopSql): Shop {
  const reviewCount = num(row.review_count);
  const located = Boolean(row.location_set);
  return {
    id: num(row.id),
    shopName: row.shop_name,
    area: row.area,
    address: row.address,
    phone: row.phone,
    discount: num(row.discount_percentage),
    lat: located ? num(row.lat) : 0,
    lng: located ? num(row.lng) : 0,
    located,
    isDemo: Boolean(row.is_demo),
    about: row.about,
    specialties: specialtiesOf(row.specialties),
    workingHours: row.working_hours ?? null,
    workPhotos: parseWorkPhotos(row.work_photos),
    warrantyDays: row.warranty_days == null ? null : num(row.warranty_days),
    reviewCount,
    rating: reviewCount === 0 || row.rating == null ? null : num(row.rating),
    imageUrl: safeShopImage(row.image_url),
  };
}

export type ProductSql = {
  id: number;
  shop_id: number;
  name: string;
  price_egp: number | string;
  discount_price_egp: number | string;
  image_url: string;
};

export function mapProduct(row: ProductSql): Product {
  return {
    id: num(row.id),
    shopId: num(row.shop_id),
    name: row.name,
    price: num(row.price_egp),
    discountPrice: num(row.discount_price_egp),
    imageUrl: row.image_url,
  };
}

type OrderSql = {
  id: number;
  shop_id: number;
  shop_name: string;
  area: string;
  is_demo: boolean;
  discount_percentage: number | string;
  kind: OrderKind;
  product_name: string | null;
  product_id: number | null;
  price_egp: number | string | null;
  coupon_code: string | null;
  discount_egp: number | string | null;
  quantity: number | string | null;
  problem_description: string;
  service_type: ServiceType;
  delivery_cost_client: number | string;
  delivery_cost_tech: number | string;
  status: string;
  created_at: string;
  device_image: string | null;
  device_images: string | null;
  repair_images: string | null;
  device_brand: string | null;
  device_model: string | null;
  client_name: string | null;
  client_phone: string | null;
  client_address: string | null;
  client_area: string | null;
  client_lat: number | string | null;
  client_lng: number | string | null;
  profile_phone: string | null;
  profile_address: string | null;
  profile_area: string | null;
  shop_address: string | null;
  shop_phone: string | null;
  shop_image_url: string | null;
  warranty_days: number | string | null;
  merchant_status: string | null;
  owner_user_id: string | null;
  review_stars: number | null;
  review_comment: string | null;
  expected_ready_at: string | null;
  appointment_day: string | null;
  appointment_time: string | null;
  points_redeemed: number | string | null;
};

function mapOrder(row: OrderSql, userId: string, withImage: boolean): OrderView {
  const ownedShop = row.owner_user_id === userId;
  const shopPublic = Boolean(row.is_demo) || row.merchant_status === "active";
  const showClient = ownedShop && clientContactOpen(row.status);
  const showShop = !ownedShop && shopPublic;
  const clientPhone = (row.client_phone || row.profile_phone || "").trim();
  const clientAddress = (row.client_address || row.profile_address || "").trim();
  const deviceImages = withImage ? parseImageList(row.device_images, isSafeImage) : [];
  if (withImage && !deviceImages.length && row.device_image && isSafeImage(row.device_image)) {
    deviceImages.push(row.device_image);
  }
  const repairImages = parseImageList(row.repair_images, (u) => safeShopImage(u) != null);
  // صور ما بعد الإصلاح بتظهر للعميل والمحل (هي إثبات الإصلاح للعميل)،
  // بعكس صور الجهاز الأصلية اللي بتتقيّد بـ withImage زي قبل كده.
  return {
    id: num(row.id),
    shopId: num(row.shop_id),
    shopName: row.shop_name,
    area: row.area,
    isDemo: Boolean(row.is_demo),
    discount: num(row.discount_percentage),
    kind: row.kind,
    productName: row.product_name,
    productId: row.product_id == null ? null : num(row.product_id),
    price: row.price_egp == null ? null : num(row.price_egp),
    couponCode: row.coupon_code ?? null,
    discountEgp: row.discount_egp == null ? null : num(row.discount_egp),
    quantity: Math.max(1, num(row.quantity ?? 1)),
    problem: row.problem_description,
    serviceType: row.service_type,
    deliveryClient: num(row.delivery_cost_client),
    deliveryTech: num(row.delivery_cost_tech),
    status: row.status,
    createdAt: row.created_at,
    deviceImage: withImage ? row.device_image : null,
    deviceImages,
    repairImages,
    deviceBrand: (row.device_brand ?? "").trim(),
    deviceModel: (row.device_model ?? "").trim(),
    clientName: row.client_name ?? "عميل",
    clientArea: (row.client_area || row.profile_area || "").trim(),
    clientAddress: showClient ? clientAddress : null,
    clientPhone: showClient ? clientPhone : null,
    clientLat: showClient && row.client_lat != null && row.client_lng != null ? num(row.client_lat) : null,
    clientLng: showClient && row.client_lat != null && row.client_lng != null ? num(row.client_lng) : null,
    shopAddress: showShop ? row.shop_address : null,
    shopPhone: showShop ? row.shop_phone : null,
    shopImageUrl: showShop ? safeShopImage(row.shop_image_url) : null,
    warrantyDays: row.warranty_days == null ? null : num(row.warranty_days),
    shopPublic: showShop,
    ownedShop,
    review:
      row.review_stars == null
        ? null
        : { stars: num(row.review_stars), comment: row.review_comment ?? "" },
    expectedReadyAt: row.expected_ready_at ?? null,
    appointmentDay: row.appointment_day ?? null,
    appointmentTime: row.appointment_time ?? null,
    pointsRedeemed: row.points_redeemed == null ? null : num(row.points_redeemed),
  };
}

export const getProfile = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }): Promise<Profile | null> => {
    const sql = await getSql();
    const rows = await sql<{
      name: string;
      phone: string;
      address: string;
      area: string;
      role: "client" | "technician";
      shop_id: number | null;
      shop_name: string | null;
      shop_area: string | null;
      shop_address: string | null;
      shop_phone: string | null;
      discount_percentage: number | null;
      shop_about: string | null;
      merchant_status: string | null;
      image_url: string | null;
      shop_lat: number | null;
      shop_lng: number | null;
      location_set: boolean | null;
      warranty_days: number | null;
      working_hours: string | null;
      work_photos: string | null;
      specialties: string | null;
    }>`
      select p.name, p.phone, p.address, p.area, p.role,
        s.id as shop_id, s.shop_name, s.area as shop_area, s.address as shop_address,
        s.phone as shop_phone, s.discount_percentage, s.about as shop_about,
        s.merchant_status, s.image_url, s.lat as shop_lat, s.lng as shop_lng, s.location_set,
        s.warranty_days, s.working_hours, s.work_photos, s.specialties
      from profiles p
      left join shops s on s.owner_user_id = p.user_id
      where p.user_id = ${context.userId}
    `;
    const row = rows[0];
    if (!row) return null;
    const gate = row.shop_id ? await ownerGate(sql, context.userId) : null;
    const merchantStatus = gate?.status ?? merchantStatusOf(row.merchant_status);
    return {
      name: row.name,
      phone: row.phone,
      address: row.address,
      area: row.area,
      role: row.role,
      blocked: gate ? merchantBlocksSession(gate.status) : false,
      shop: row.shop_id
        ? {
            id: num(row.shop_id),
            shopName: row.shop_name ?? "",
            area: row.shop_area ?? "",
            address: row.shop_address ?? "",
            phone: row.shop_phone ?? "",
            discount: num(row.discount_percentage),
            about: row.shop_about ?? "",
            specialties: specialtiesOf(row.specialties),
            workingHours: row.working_hours ?? null,
            workPhotos: parseWorkPhotos(row.work_photos),
            warrantyDays: row.warranty_days == null ? null : num(row.warranty_days),
            merchantStatus,
            dues: gate?.dues ?? null,
            imageUrl: safeShopImage(row.image_url),
            lat: num(row.shop_lat),
            lng: num(row.shop_lng),
            locationSet: Boolean(row.location_set),
          }
        : null,
    };
  });

export const createProfile = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const body = asRecord(input);
    const role = body.role === "technician" ? "technician" : body.role === "client" ? "client" : null;
    if (!role) throw new Error("اختار نوع الحساب");
    const name = text(body.name, 60);
    if (name.length < 2) throw new Error("اكتب الاسم");
    const phone = phoneOf(body.phone);
    const address = text(body.address, 160);
    if (address.length < 6) throw new Error("اكتب العنوان بالتفصيل");
    const area = areaOf(body.area);
    const shopName = text(body.shopName, 60);
    const discount = role === "technician" ? discountOf(body.discount ?? 15) : 15;
    const inviteCode = role === "technician" ? inviteOf(body.inviteCode) : "";
    if (role === "technician" && shopName.length < 2) throw new Error("اكتب اسم المحل");
    // كود دعوة صديق (اختياري، للعميل بس): بيتوحّد قبل الحفظ.
    const referralCode = text(body.referralCode, 20).toUpperCase().replace(/\s+/g, "");
    return { role, name, phone, address, area, shopName, discount, inviteCode, referralCode, termsVersion: consentOf(body.acceptedTerms).version };
  })
  .middleware([authMiddleware])
  .handler(async ({ context, data }) => {
    const sql = await getSql();
    const existing = await sql`select user_id from profiles where user_id = ${context.userId}`;
    if (existing.length) throw new Error("الحساب متسجل بالفعل");
    await sql`
      insert into profiles (user_id, name, phone, address, area, role, terms_accepted_at, terms_version)
      values (${context.userId}, ${data.name}, ${data.phone}, ${data.address}, ${data.area.name}, ${data.role}, now(), ${data.termsVersion})
    `;
    if (data.role === "technician") {
      try {
        await openClaimedShop(sql, context.userId, data);
      } catch (err) {
        await sql`delete from profiles where user_id = ${context.userId}`;
        throw err;
      }
    }
    // كود دعوة صديق: بيتسجل في referred_by لو الكود موجود وبتاع حد تاني.
    // الكود الغلط بيرجع خطأ واضح للمستخدم؛ أي خطأ تاني (مثلاً عمود لسه
    // مش موجود) بيتجاهل لأن الدعوة اختيارية ومش لازم توقف التسجيل.
    if (data.role === "client" && data.referralCode) {
      try {
        await applyReferralCode(sql, context.userId, data.referralCode);
      } catch (e) {
        if (e instanceof Error && e.message.startsWith("كود الدعوة")) throw e;
      }
    }
    return { ok: true };
  });

/** ربط حساب جديد بكود دعوة صديق: الكود لازم يكون موجود وبتاع حد تاني. */
async function applyReferralCode(sql: Sql, userId: string, code: string) {
  const rows = await sql<{ user_id: string }>`
    select user_id from profiles where referral_code = ${code}
  `;
  const inviter = rows[0];
  if (!inviter) throw new Error("كود الدعوة مش صحيح — اتأكد من الكود");
  if (inviter.user_id === userId) throw new Error("كود الدعوة ده بتاعك");
  await sql`update profiles set referred_by = ${code} where user_id = ${userId}`;
}

export const updateProfile = createServerFn({ method: "POST" })
 .validator((input: unknown) => {
    const body = asRecord(input);
    const name = text(body.name, 60);
    if (name.length < 2) throw new Error("اكتب الاسم");
    const address = text(body.address, 160);
    if (address.length < 6) throw new Error("اكتب العنوان بالتفصيل");
    return { name, phone: phoneOf(body.phone), address, area: areaOf(body.area, true) };
  })
  .middleware([authMiddleware])
  .handler(async ({ context, data }) => {
    const sql = await getSql();
    const rows = await sql`
      update profiles
      set name = ${data.name}, phone = ${data.phone}, address = ${data.address}, area = ${data.area.name}
      where user_id = ${context.userId}
      returning user_id
    `;
    if (!rows.length) throw new Error("كمّل بيانات الحساب الأول");
    return { ok: true };
  });

export const saveShop = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const body = asRecord(input);
    const shopName = text(body.shopName, 60);
    if (shopName.length < 2) throw new Error("اكتب اسم المحل");
    const address = text(body.address, 160);
    if (address.length < 6) throw new Error("اكتب عنوان المحل");
    return {
      shopName,
      phone: phoneOf(body.phone),
      address,
      area: areaOf(body.area, true),
      discount: discountOf(body.discount ?? 15),
      inviteCode: text(body.inviteCode, 64),
      warrantyDays: warrantyOf(body.warrantyDays),
      workingHours: workingHoursOf(body.workingHours),
      specialties: specialtiesJsonOf(body.specialties),
      workPhotos: workPhotosOf(body.workPhotos),
    };
  })
  .middleware([authMiddleware])
  .handler(async ({ context, data }) => {
    const sql = await getSql();
    const profile = await sql<{ name: string }>`select name from profiles where user_id = ${context.userId}`;
    if (!profile.length) throw new Error("كمّل بيانات الحساب الأول");
    const owned = await sql<{ id: number }>`select id from shops where owner_user_id = ${context.userId}`;
    if (owned[0]) {
      assertShopOpen(await ownerGate(sql, context.userId));
      await sql`
        update shops
        set shop_name = ${data.shopName}, area = ${data.area.name}, address = ${data.address},
            phone = ${data.phone}, warranty_days = ${data.warrantyDays},
            working_hours = ${data.workingHours}, specialties = ${data.specialties},
            work_photos = ${data.workPhotos}
        where owner_user_id = ${context.userId}
      `;
    } else {
      if (!data.area.known) throw new Error("اختار منطقة من القائمة");
      await openClaimedShop(sql, context.userId, {
        ...data,
        name: profile[0]?.name ?? data.shopName,
        inviteCode: inviteOf(data.inviteCode),
      });
    }
    return { ok: true };
  });

export const saveShopLocation = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const body = asRecord(input);
    return { lat: coordOf(body.lat, "lat"), lng: coordOf(body.lng, "lng") };
  })
  .middleware([authMiddleware])
  .handler(async ({ context, data }) => {
    const sql = await getSql();
    const gate = await ownerGate(sql, context.userId);
    if (!gate) throw new Error("افتح المحل الأول");
    if (merchantBlocksSession(gate.status)) throw new Error(MERCHANT_BLOCKED);
    const rows = await sql`
      update shops
      set lat = ${data.lat}, lng = ${data.lng}, location_set = true
      where owner_user_id = ${context.userId}
      returning id
    `;
    if (!rows.length) throw new Error("افتح المحل الأول");
    return { ok: true };
  });

export const setDiscount = createServerFn({ method: "POST" })
  .validator((input: unknown) => discountOf(input))
  .middleware([authMiddleware])
  .handler(async ({ context, data }) => {
    const sql = await getSql();
    assertShopOpen(await ownerGate(sql, context.userId));
    const rows = await sql`
      update shops set discount_percentage = ${data}
      where owner_user_id = ${context.userId}
      returning id
    `;
    if (!rows.length) throw new Error("افتح المحل الأول");
    return { ok: true };
  });

export const getCatalog = createServerFn({ method: "GET" })
  .middleware([publicReadMiddleware])
  .handler(
    async (): Promise<{
      shops: Shop[];
      products: Product[];
      priceLabels: { shopId: number; label: string }[];
    }> => {
    const sql = await getSql();
    await syncPublicMerchants(sql);
    const shops = await sql<ShopSql>`
      select s.id, s.shop_name, s.area, s.address, s.phone, s.discount_percentage,
        s.lat, s.lng, s.location_set, s.is_demo, s.about, s.specialties,
        s.warranty_days, s.working_hours, s.work_photos, s.image_url,
        count(r.id)::int as review_count,
        case when count(r.id) = 0 then null
             else round(avg(r.stars)::numeric, 1)::float8 end as rating
      from shops s
      left join reviews r on r.shop_id = s.id
      where s.merchant_status = 'active'
      group by s.id
      order by s.id
    `;
    const products = await sql<ProductSql>`
      select p.id, p.shop_id, p.name, p.price_egp, p.discount_price_egp, p.image_url
      from products p
      join shops s on s.id = p.shop_id
      where s.merchant_status = 'active'
      order by p.id
    `;
    // لابلات الأسعار الاسترشادية (أسماء الخدمات بس، من غير أسعار) عشان
    // البحث بالمشكلة على الصفحة الرئيسية — نفس نمط listShopPrices بس
    // لكل المحلات النشطة في استعلام واحد، من غير N طلبات من العميل.
    const priceLabels = await sql<{ shop_id: number; label: string }>`
      select sp.shop_id, sp.label
      from shop_prices sp
      join shops s on s.id = sp.shop_id
      where s.merchant_status = 'active'
      order by sp.shop_id, sp.id
    `;
    return {
      shops: shops.map(mapShop),
      products: products.map(mapProduct),
      priceLabels: priceLabels.map((r) => ({ shopId: num(r.shop_id), label: r.label })),
    };
  });

export const getShop = createServerFn({ method: "GET" })
  .validator((input: unknown) => {
    const id = num(input);
    if (!Number.isInteger(id) || id < 1) throw new Error("محل غير موجود");
    return id;
  })
  .middleware([publicReadMiddleware])
  .handler(async ({ data: id }): Promise<{ shop: Shop; products: Product[]; reviews: Review[] }> => {
    const sql = await getSql();
    await syncPublicMerchants(sql);
    const shops = await sql<ShopSql>`
      select s.id, s.shop_name, s.area, s.address, s.phone, s.discount_percentage,
        s.lat, s.lng, s.location_set, s.is_demo, s.about, s.specialties,
        s.warranty_days, s.working_hours, s.work_photos, s.image_url,
        count(r.id)::int as review_count,
        case when count(r.id) = 0 then null
             else round(avg(r.stars)::numeric, 1)::float8 end as rating
      from shops s
      left join reviews r on r.shop_id = s.id
      where s.id = ${id}
        and s.merchant_status = 'active'
      group by s.id
    `;
    const shop = shops[0];
    if (!shop) throw new Error("محل غير موجود");
    const products = await sql<ProductSql>`
      select id, shop_id, name, price_egp, discount_price_egp, image_url
      from products where shop_id = ${id} order by id
    `;
    const reviews = await sql<{
      id: number;
      author_name: string;
      stars: number;
      comment: string;
      created_at: string;
    }>`
      select id, author_name, stars, comment, created_at::text as created_at
      from reviews where shop_id = ${id}
      order by id desc
      limit 20
    `;
    return {
      shop: mapShop(shop),
      products: products.map(mapProduct),
      reviews: reviews.map((r) => ({
        id: num(r.id),
        authorName: r.author_name,
        stars: num(r.stars),
        comment: r.comment,
        createdAt: r.created_at,
      })),
    };
  });

export const listFavorites = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }): Promise<number[]> => {
    const sql = await getSql();
    const rows = await sql<{ shop_id: number }>`
      select shop_id from favorites where client_id = ${context.userId} order by shop_id
    `;
    return rows.map((r) => num(r.shop_id));
  });

export const toggleFavorite = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const id = num(input);
    if (!Number.isInteger(id) || id < 1) throw new Error("محل غير موجود");
    return id;
  })
  .middleware([authMiddleware])
  .handler(async ({ context, data: shopId }): Promise<{ favorited: boolean }> => {
    const sql = await getSql();
    const shops = await sql<{ merchant_status: string }>`
      select merchant_status from shops where id = ${shopId}
    `;
    const shop = shops[0];
    if (!shop) throw new Error("محل غير موجود");
    const existing = await sql<{ id: number }>`
      select id from favorites where client_id = ${context.userId} and shop_id = ${shopId}
    `;
    if (existing.length) {
      // إلغاء المفضلة مسموح حتى لو المحل بقى غير نشط — العميل لازم يقدر
      // يشيل محل من مفضلته من غير ما يتحبس فيها.
      await sql`delete from favorites where client_id = ${context.userId} and shop_id = ${shopId}`;
      return { favorited: false };
    }
    if (merchantStatusOf(shop.merchant_status) !== "active") throw new Error("المحل مش متاح حالياً");
    await sql`
      insert into favorites (client_id, shop_id) values (${context.userId}, ${shopId})
      on conflict (client_id, shop_id) do nothing
    `;
    return { favorited: true };
  });

/** كود دعوة جديد: LM- + ٦ حروف/أرقام من غير الحروف الملتبسة (0/O/1/I). */
function newReferralCode(): string {
  const alphabet = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
  let code = "LM-";
  for (let i = 0; i < 6; i += 1) {
    code += alphabet[Math.floor(Math.random() * alphabet.length)];
  }
  return code;
}

/** كود الدعوة بتاع المستخدم — بيتولد ويتحفظ عند أول قراءة لو مش موجود. */
async function ensureReferralCode(sql: Sql, userId: string): Promise<string | null> {
  const rows = await sql<{ referral_code: string | null }>`
    select referral_code from profiles where user_id = ${userId}
  `;
  if (!rows.length) return null;
  const existing = rows[0]?.referral_code?.trim();
  if (existing) return existing;
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const code = newReferralCode();
    try {
      const updated = await sql`
        update profiles set referral_code = ${code}
        where user_id = ${userId} and referral_code is null
        returning referral_code
      `;
      if (updated.length) return code;
      return null;
    } catch {
      // تعارض نادر في الكود — جرّب كود تاني.
    }
  }
  return null;
}

/** تسجيل نقاط في السجل — idempotent: نفس (order_id, reason) مش بيتسجل مرتين. */
async function awardPoints(sql: Sql, userId: string, points: number, reason: string, orderId: number) {
  try {
    await sql`
      insert into points_ledger (user_id, points, reason, order_id)
      values (${userId}, ${points}, ${reason}, ${orderId})
      on conflict (order_id, reason) do nothing
    `;
  } catch {
    // النقاط best-effort — مفيش خطأ يوقف إتمام الطلب.
  }
}

/** مكافآت إتمام الطلب: نقطة لصاحب الطلب، ولو ده أول طلب مكتمل لمدعو،
 *  +10 للداعي و+10 للمدعو. بتتنده بعد ما الطلب يبقى completed. */
async function awardOrderCompletion(sql: Sql, orderId: number, clientId: string) {
  try {
    await awardPoints(sql, clientId, 1, "order_completed", orderId);
    const completed = await sql<{ n: number }>`
      select count(*)::int as n from orders
      where client_id = ${clientId} and status = 'completed'
    `;
    if (num(completed[0]?.n ?? 0) !== 1) return; // مش أول طلب مكتمل
    const ref = await sql<{ referred_by: string | null }>`
      select referred_by from profiles where user_id = ${clientId}
    `;
    const code = ref[0]?.referred_by?.trim();
    if (!code) return;
    const inviter = await sql<{ user_id: string }>`
      select user_id from profiles where referral_code = ${code}
    `;
    const inviterId = inviter[0]?.user_id;
    if (!inviterId || inviterId === clientId) return;
    await awardPoints(sql, inviterId, 10, "referral_inviter", orderId);
    await awardPoints(sql, clientId, 10, "referral_invitee", orderId);
  } catch {
    // النقاط best-effort.
  }
}

export type PointsLedgerRow = { points: number; reason: string; createdAt: string };

/** رصيد نقاط لمسة + كود الدعوة + آخر حركات النقاط — لصفحة «حسابي». */
export const getMyPoints = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }): Promise<{ balance: number; code: string | null; ledger: PointsLedgerRow[] }> => {
    const sql = await getSql();
    try {
      const code = await ensureReferralCode(sql, context.userId);
      const balanceRows = await sql<{ balance: number }>`
        select coalesce(sum(points), 0)::int as balance from points_ledger where user_id = ${context.userId}
      `;
      const ledgerRows = await sql<{ points: number; reason: string; created_at: string }>`
        select points, reason, created_at::text as created_at
        from points_ledger where user_id = ${context.userId}
        order by id desc limit 10
      `;
      return {
        balance: num(balanceRows[0]?.balance ?? 0),
        code,
        ledger: ledgerRows.map((r) => ({
          points: num(r.points),
          reason: r.reason,
          createdAt: r.created_at,
        })),
      };
    } catch {
      // جدول النقاط لسه مش موجود (قبل المايجريشن) — رجّع أصفار من غير ما تكسر الصفحة.
      return { balance: 0, code: null, ledger: [] };
    }
  });

export const createOrder = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const body = asRecord(input);
    const shopId = num(body.shopId);
    if (!Number.isInteger(shopId) || shopId < 1) throw new Error("محل غير موجود");
    const kind: OrderKind = body.kind === "accessory" ? "accessory" : "repair";
    const serviceType: ServiceType = body.serviceType === "walk_in" ? "walk_in" : "delivery";
    const problem = text(body.problem, 500);
    const brand = text(body.brand, 40);
    const model = text(body.model, 60);
    const productId = body.productId == null ? null : num(body.productId);
    const quantity = body.quantity == null ? 1 : num(body.quantity);
    if (kind === "accessory" && (!Number.isInteger(quantity) || quantity < 1 || quantity > 99)) {
      throw new Error("اختار كمية من ١ لـ ٩٩");
    }
    const deviceImages = imagesOf(body.deviceImages);
    if (deviceImages.length === 0) {
      const single = imageOf(body.deviceImage, false);
      if (single) deviceImages.push(single);
    }
    if (kind === "repair" && deviceImages.length < 2) {
      throw new Error("صوّر وش الجهاز وضهره على الأقل — صورتين");
    }
    const deviceImage = deviceImages[0] ?? null;
    const share = body.shareLocation === true;
    const clientLat = share ? coordOf(body.clientLat, "lat") : null;
    const clientLng = share ? coordOf(body.clientLng, "lng") : null;
    if (kind === "repair" && problem.length < 8) throw new Error("اوصف العطل في جملة واضحة");
    if (kind === "repair" && brand.length < 2) throw new Error("اكتب ماركة الجهاز");
    if (kind === "repair" && model.length < 1) throw new Error("اكتب موديل الجهاز");
    // كود الخصم: بيتقص وبيتكبّر (case-insensitive)؛ فاضي يعني مفيش كوبون.
    const couponCode = text(body.couponCode, 20).toUpperCase();
    // موعد الصيانة (اختياري، للصيانة بس): يوم (النهاردة لحد ١٤ يوم) + خانة وقت من القائمة.
    const appointmentDay = text(body.appointmentDay, 10);
    const appointmentTime = text(body.appointmentTime, 10);
    if (appointmentDay || appointmentTime) {
      if (kind !== "repair") throw new Error("الموعد للصيانة بس");
      if (!/^\d{4}-\d{2}-\d{2}$/.test(appointmentDay)) throw new Error("اختار يوم الموعد");
      if (!(APPOINTMENT_SLOTS as readonly string[]).includes(appointmentTime)) {
        throw new Error("اختار وقت الموعد");
      }
      const day = new Date(`${appointmentDay}T12:00:00`);
      if (Number.isNaN(day.getTime())) throw new Error("اختار يوم الموعد");
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const max = new Date(today);
      max.setDate(max.getDate() + 14);
      if (day < today || day > max) throw new Error("الموعد من النهاردة لحد ١٤ يوم");
    }
    // استبدال نقاط لمسة (للإكسسوارات بس): 10 نقاط = 10 ج.م، أقل حاجة 10 نقاط،
    // ومينفعش يجتمع مع كوبون — الخصم الفعلي والرصيد بيتأكدوا في الخادم.
    const pointsToRedeem = Math.round(num(body.pointsToRedeem ?? 0));
    if (!Number.isInteger(pointsToRedeem) || pointsToRedeem < 0) {
      throw new Error("عدد النقاط غير صحيح");
    }
    if (pointsToRedeem > 0) {
      if (kind !== "accessory") throw new Error("النقاط للإكسسوارات بس");
      if (pointsToRedeem < 10) throw new Error("أقل استبدال 10 نقاط");
      if (couponCode) throw new Error("اختار خصم واحد: الكوبون أو النقاط");
    }
    return { shopId, kind, serviceType, problem, productId, quantity: kind === "accessory" ? quantity : 1, deviceImage, deviceImages, brand, model, clientLat, clientLng, couponCode, appointmentDay: appointmentDay || null, appointmentTime: appointmentTime || null, pointsToRedeem };
  })
  .middleware([authMiddleware])
  .handler(async ({ context, data }) => {
    const sql = await getSql();
    const shops = await sql<{
      id: number;
      owner_user_id: string | null;
      discount_percentage: number;
      is_demo: boolean;
      merchant_status: string;
      merchant_email: string | null;
    }>`
      select id, owner_user_id, discount_percentage, is_demo, merchant_status, merchant_email
      from shops where id = ${data.shopId}
    `;
    const shop = shops[0];
    if (!shop) throw new Error("محل غير موجود");
    if (shop.owner_user_id === context.userId) throw new Error("متقدرش تطلب من محلك");
    let status = merchantStatusOf(shop.merchant_status);
    if (!shop.is_demo && shop.merchant_email) {
      try {
        const { readMerchantStatus } = await import("@/lib/merchant.server");
        const snap = await readMerchantStatus(shop.merchant_email);
        status = snap.status;
        if (status !== shop.merchant_status) {
          await sql`update shops set merchant_status = ${status} where id = ${shop.id}`;
        }
      } catch {
        status = merchantStatusOf(shop.merchant_status);
      }
    }
    if (status !== "active") throw new Error("المحل مش متاح حالياً");
    const people = await sql<{ name: string; phone: string; address: string; area: string }>`
      select name, phone, address, area from profiles where user_id = ${context.userId}
    `;
    const person = people[0];
    if (!person) throw new Error("كمّل بيانات الحساب الأول");
    let productName: string | null = null;
    let price: number | null = null;
    let productId: number | null = null;
    if (data.kind === "accessory") {
      if (!data.productId) throw new Error("اختار المنتج");
      const products = await sql<ProductSql>`
        select id, shop_id, name, price_egp, discount_price_egp, image_url
        from products where id = ${data.productId} and shop_id = ${data.shopId}
      `;
      const product = products[0];
      if (!product) throw new Error("المنتج مش موجود في المحل ده");
      productName = product.name;
      price = num(product.discount_price_egp) * data.quantity;
      productId = num(product.id);
    }
    // كوبون LAMSA10: خصم 10% على سعر البضاعة بس (price_egp)، وأول طلب إكسسوارات للعميل بس.
    // التوصيل (20 جنيه، متقسّم بين العميل والمحل) مش داخل في الخصم، والصيانة
    // مستثناة أصلاً لأن سعرها بيتحدد بعد الفحص (price_set) فالكوبون للإكسسوارات بس.
    // الحد الأقصى للخصم 50 ج.م (قرار المستخدم 2026-12-03).
    let couponCode: string | null = null;
    let discountEgp: number | null = null;
    if (data.couponCode) {
      if (data.couponCode !== "LAMSA10") throw new Error("كود الخصم غير صحيح");
      if (data.kind !== "accessory") throw new Error("الكوبون للإكسسوارات بس");
      // أول طلب إكسسوارات بس: طلبات الصيانة (مفتوحة أو مكتملة) ما بتمنعش الكوبون
      // (قرار المستخدم 2026-12-03).
      const prior = await sql<{ n: number }>`
        select count(*)::int as n from orders
        where client_id = ${context.userId}
          and kind = 'accessory'
          and status not in ('cancelled', 'rejected')
      `;
      if (num(prior[0]?.n ?? 0) > 0) throw new Error("الكوبون لأول طلب بس");
      couponCode = "LAMSA10";
      discountEgp = Math.min(50, Math.floor((price ?? 0) * 10 / 100));
      price = (price ?? 0) - discountEgp;
    }
    // استبدال نقاط لمسة: الخصم من سعر البضاعة زي الكوبون، والرصيد بيتأكد هنا
    // (العميل ممكن يبعت أي رقم — الخادم هو الحكم).
    let pointsRedeemed: number | null = null;
    if (data.pointsToRedeem > 0) {
      let balance = 0;
      try {
        const balanceRows = await sql<{ balance: number }>`
          select coalesce(sum(points), 0)::int as balance from points_ledger where user_id = ${context.userId}
        `;
        balance = num(balanceRows[0]?.balance ?? 0);
      } catch {
        balance = 0; // جدول النقاط مش موجود — مفيش رصيد يتستبدل.
      }
      if (balance < data.pointsToRedeem) throw new Error("نقاطك مش كفاية");
      if (data.pointsToRedeem > (price ?? 0)) throw new Error("النقاط أكتر من سعر المنتج");
      pointsRedeemed = data.pointsToRedeem;
      discountEgp = pointsRedeemed;
      price = (price ?? 0) - pointsRedeemed;
    }
    const delivery = data.serviceType === "delivery";
    const rows = await sql<{ id: number }>`
      insert into orders (
        client_id, shop_id, kind, product_id, product_name, price_egp, quantity, device_image, device_images,
        device_brand, device_model, client_phone, client_address, client_area, client_lat, client_lng,
        problem_description, service_type, delivery_cost_client, delivery_cost_tech, status,
        coupon_code, discount_egp, appointment_day, appointment_time, points_redeemed
      ) values (
        ${context.userId}, ${data.shopId}, ${data.kind}, ${productId}, ${productName}, ${price}, ${data.quantity},
        ${data.deviceImage}, ${JSON.stringify(data.deviceImages)}, ${data.brand}, ${data.model}, ${person.phone}, ${person.address}, ${person.area},
        ${data.clientLat}, ${data.clientLng},
        ${data.kind === "accessory" && !data.problem ? productName ?? "" : data.problem},
        ${data.serviceType}, ${delivery ? DELIVERY_FEE : 0}, ${delivery ? DELIVERY_FEE : 0}, 'pending',
        ${couponCode}, ${discountEgp}, ${data.appointmentDay}, ${data.appointmentTime}, ${pointsRedeemed}
      )
      returning id
    `;
    const newId = num(rows[0]?.id);
    // خصم النقاط من السجل بعد إنشاء الطلب — best-effort مع تسجيل الخطأ،
    // عشان فشل السجل ما يلغيش طلب اتعمل فعلاً.
    if (pointsRedeemed) {
      try {
        await sql`
          insert into points_ledger (user_id, points, reason, order_id)
          values (${context.userId}, ${-pointsRedeemed}, 'redeem', ${newId})
          on conflict (order_id, reason) do nothing
        `;
      } catch {
        console.error("[points]", "redeem_ledger_failed", JSON.stringify({ orderId: newId }));
      }
    }
    return { id: newId };
  });

async function loadOrder(orderId: number, userId: string, withImage: boolean) {
  const sql = await getSql();
  await purgeExpiredClientPins(sql);
  const rows = await sql<OrderSql>`
    select o.id, o.shop_id, s.shop_name, s.area, s.is_demo, s.discount_percentage, s.warranty_days,
      o.kind, o.product_id, o.product_name, o.price_egp, o.quantity, o.problem_description, o.service_type,
      o.coupon_code, o.discount_egp,
      o.delivery_cost_client, o.delivery_cost_tech, o.status, o.created_at::text as created_at,
 o.expected_ready_at::text as expected_ready_at, o.appointment_day, o.appointment_time, o.points_redeemed,
      o.device_image, o.device_images, o.repair_images, o.device_brand, o.device_model,
      o.client_phone, o.client_address, o.client_area, o.client_lat, o.client_lng,
      p.name as client_name, p.phone as profile_phone, p.address as profile_address, p.area as profile_area,
      s.address as shop_address, s.phone as shop_phone, s.image_url as shop_image_url, s.merchant_status,
      s.owner_user_id, rv.stars as review_stars, rv.comment as review_comment,
      o.client_id
    from orders o
    join shops s on s.id = o.shop_id
    left join profiles p on p.user_id = o.client_id
    left join reviews rv on rv.order_id = o.id
    where o.id = ${orderId}
  `;
  const row = rows[0] as (OrderSql & { client_id?: string }) | undefined;
  if (!row) return null;
  if (row.client_id !== userId && row.owner_user_id !== userId) return null;
  return { order: mapOrder(row, userId, withImage), clientId: row.client_id ?? "" };
}

export const listMyOrders = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }): Promise<OrderView[]> => {
    const sql = await getSql();
    await purgeExpiredClientPins(sql);
    const rows = await sql<OrderSql>`
      select o.id, o.shop_id, s.shop_name, s.area, s.is_demo, s.discount_percentage,
        o.kind, o.product_id, o.product_name, o.price_egp, o.quantity, o.problem_description, o.service_type,
        o.delivery_cost_client, o.delivery_cost_tech, o.status, o.created_at::text as created_at,
 o.expected_ready_at::text as expected_ready_at, o.appointment_day, o.appointment_time, o.points_redeemed,
        null::text as device_image, null::text as device_images, null::text as repair_images, o.device_brand, o.device_model,
        o.client_phone, o.client_address, o.client_area, o.client_lat, o.client_lng,
        p.name as client_name, p.phone as profile_phone, p.address as profile_address, p.area as profile_area,
        s.address as shop_address, s.phone as shop_phone, s.image_url as shop_image_url, s.merchant_status,
        s.owner_user_id, rv.stars as review_stars, rv.comment as review_comment
      from orders o
      join shops s on s.id = o.shop_id
      left join profiles p on p.user_id = o.client_id
      left join reviews rv on rv.order_id = o.id
      where o.client_id = ${context.userId}
      order by o.id desc
      limit 40
    `;
    return rows.map((row) => mapOrder(row, context.userId, false));
  });

export const getTechBoard = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }): Promise<{ orders: OrderView[]; products: Product[] }> => {
    const sql = await getSql();
    const gate = await ownerGate(sql, context.userId);
    if (gate && merchantBlocksSession(gate.status)) throw new Error(MERCHANT_BLOCKED);
    if (!gate || gate.status !== "active") return { orders: [], products: [] };
    await purgeExpiredClientPins(sql);
    const orders = await sql<OrderSql>`
      select o.id, o.shop_id, s.shop_name, s.area, s.is_demo, s.discount_percentage,
        o.kind, o.product_id, o.product_name, o.price_egp, o.quantity, o.problem_description, o.service_type,
        o.delivery_cost_client, o.delivery_cost_tech, o.status, o.created_at::text as created_at,
 o.expected_ready_at::text as expected_ready_at, o.appointment_day, o.appointment_time, o.points_redeemed,
        o.device_image, o.device_images, o.repair_images, o.device_brand, o.device_model,
        o.client_phone, o.client_address, o.client_area, o.client_lat, o.client_lng,
        p.name as client_name, p.phone as profile_phone, p.address as profile_address, p.area as profile_area,
        s.address as shop_address, s.phone as shop_phone, s.image_url as shop_image_url, s.merchant_status,
        s.owner_user_id, rv.stars as review_stars, rv.comment as review_comment
      from orders o
      join shops s on s.id = o.shop_id
      left join profiles p on p.user_id = o.client_id
      left join reviews rv on rv.order_id = o.id
      where s.owner_user_id = ${context.userId}
      order by o.id desc
      limit 40
    `;
    const products = await sql<ProductSql>`
      select pr.id, pr.shop_id, pr.name, pr.price_egp, pr.discount_price_egp, pr.image_url
      from products pr
      join shops s on s.id = pr.shop_id
      where s.owner_user_id = ${context.userId}
      order by pr.id desc
    `;
    return {
      orders: orders.map((row) => mapOrder(row, context.userId, true)),
      products: products.map(mapProduct),
    };
  });

export type ShopStats = {
  totalOrders: number;
  completedOrders: number;
  pendingOrders: number;
  cancelledOrders: number;
  accessoryOrders: number;
  repairOrders: number;
  totalRevenue: number;
  reviewCount: number;
  rating: number | null;
};

export const getShopStats = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }): Promise<ShopStats> => {
    const sql = await getSql();
    const gate = await ownerGate(sql, context.userId);
    if (gate && merchantBlocksSession(gate.status)) throw new Error(MERCHANT_BLOCKED);
    if (!gate || gate.status !== "active") {
      return {
        totalOrders: 0,
        completedOrders: 0,
        pendingOrders: 0,
        cancelledOrders: 0,
        accessoryOrders: 0,
        repairOrders: 0,
        totalRevenue: 0,
        reviewCount: 0,
        rating: null,
      };
    }
    const rows = await sql<{
      total_orders: number;
      completed_orders: number;
      pending_orders: number;
      cancelled_orders: number;
      accessory_orders: number;
      repair_orders: number;
      total_revenue: number;
    }>`
      select count(*)::int as total_orders,
        count(*) filter (where o.status = 'completed')::int as completed_orders,
        count(*) filter (where o.status = 'pending')::int as pending_orders,
        count(*) filter (where o.status = 'cancelled')::int as cancelled_orders,
        count(*) filter (where o.kind = 'accessory')::int as accessory_orders,
        count(*) filter (where o.kind = 'repair')::int as repair_orders,
        coalesce(sum(o.price_egp) filter (where o.status = 'completed'), 0)::int as total_revenue
      from orders o
      join shops s on s.id = o.shop_id
      where s.owner_user_id = ${context.userId}
    `;
    const reviewRows = await sql<{
      review_count: number;
      rating: number | null;
    }>`
      select count(r.id)::int as review_count,
        case when count(r.id) = 0 then null
             else round(avg(r.stars)::numeric, 1)::float8 end as rating
      from reviews r
      join shops s on s.id = r.shop_id
      where s.owner_user_id = ${context.userId}
    `;
    const row = rows[0];
    const reviewRow = reviewRows[0];
    const reviewCount = num(reviewRow?.review_count ?? 0);
    return {
      totalOrders: num(row?.total_orders ?? 0),
      completedOrders: num(row?.completed_orders ?? 0),
      pendingOrders: num(row?.pending_orders ?? 0),
      cancelledOrders: num(row?.cancelled_orders ?? 0),
      accessoryOrders: num(row?.accessory_orders ?? 0),
      repairOrders: num(row?.repair_orders ?? 0),
      totalRevenue: num(row?.total_revenue ?? 0),
      reviewCount,
      rating: reviewCount === 0 || reviewRow?.rating == null ? null : num(reviewRow.rating),
    };
  });

export const getOrder = createServerFn({ method: "GET" })
  .validator((input: unknown) => {
    const id = num(input);
    if (!Number.isInteger(id) || id < 1) throw new Error("طلب غير موجود");
    return id;
  })
  .middleware([authMiddleware])
  .handler(async ({ context, data }): Promise<OrderView> => {
    const loaded = await loadOrder(data, context.userId, true);
    if (!loaded) throw new Error("الطلب غير موجود");
    if (loaded.order.ownedShop) {
      const sql = await getSql();
      const gate = await ownerGate(sql, context.userId);
      if (gate && merchantBlocksSession(gate.status)) throw new Error(MERCHANT_BLOCKED);
    }
    return loaded.order;
  });

export const advanceOrder = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const body = asRecord(input);
    const orderId = num(body.orderId);
    const next = text(body.next, 40);
    if (!Number.isInteger(orderId) || orderId < 1 || !next) throw new Error("طلب غير صالح");
    const repairImages = Array.isArray(body.repairImages)
      ? body.repairImages.filter((item): item is string => typeof item === "string")
      : [];
    if (repairImages.length > 5) throw new Error("أقصى عدد لصور الإصلاح ٥");
    return { orderId, next, repairImages };
  })
  .middleware([authMiddleware])
  .handler(async ({ context, data }) => {
    const sql = await getSql();
    const rows = await sql<{
      status: string;
      service_type: ServiceType;
      kind: OrderKind;
      client_id: string;
      owner_user_id: string | null;
      is_demo: boolean;
    }>`
      select o.status, o.service_type, o.kind, o.client_id, s.owner_user_id, s.is_demo
      from orders o
      join shops s on s.id = o.shop_id
      where o.id = ${data.orderId}
    `;
    const order = rows[0];
    if (!order) throw new Error("الطلب غير موجود");
    const isOwner = order.owner_user_id === context.userId;
    const isClient = order.client_id === context.userId;
    if (!isOwner && !isClient) throw new Error("غير مسموح");
    if (data.next === "cancelled") {
      if (!isClient || order.status !== "pending") throw new Error("لا يمكن إلغاء الطلب الآن");
    } else {
      const allowed = techMoves(order.service_type, order.status, order.kind);
      if (!allowed.includes(data.next)) throw new Error("الخطوة دي مش متاحة");
      if (!isOwner && !(isClient && order.is_demo)) throw new Error("استنى المحل يحدّث الحالة");
      if (isOwner) assertShopOpen(await ownerGate(sql, context.userId));
    }
    // إنهاء الصيانة (من "repairing" للخطوة اللي بعدها) لازم يكون معاه على الأقل
    // صورة واحدة للجهاز بعد الإصلاح — إثبات للعميل قبل التوصيل. البوابة دي للمحل
    // بس؛ طلبات الديمو اللي العميل بيحرّكها بنفسه مش مشمولة.
    const needsRepairPhotos =
      order.kind === "repair" &&
      order.status === "repairing" &&
      (data.next === "courier_return" || data.next === "ready");
    let repairImagesJson: string | null = null;
    if (needsRepairPhotos && isOwner) {
      const urls = data.repairImages.filter((u) => safeShopImage(u) != null);
      if (!urls.length) throw new Error("صوّر الجهاز بعد الإصلاح على الأقل صورة واحدة قبل إنهاء الصيانة");
      repairImagesJson = JSON.stringify(urls);
    }
    const updated = await sql`
      update orders
      set status = ${data.next},
          repair_images = coalesce(${repairImagesJson}::text, repair_images),
          closed_at = case
            when ${data.next} = 'completed' or ${data.next} = 'cancelled' or ${data.next} = 'rejected'
              then coalesce(closed_at, now())
            else closed_at
          end
      where id = ${data.orderId} and status = ${order.status}
      returning id
    `;
    if (!updated.length) throw new Error("الحالة اتغيرت. حدّث الصفحة");
    // إتمام الطلب = نقطة لصاحب الطلب (صيانة أو إكسسوار)، ومكافآت الدعوة لو
    // ده أول طلب مكتمل لمدعو — طلبات الديمو مش بتاخد نقاط.
    if (data.next === "completed" && !order.is_demo) {
      await awardOrderCompletion(sql, data.orderId, order.client_id);
    }
    // إشعار push للطرف التاني — await مش void: في serverless ممكن يتجمد
    // التنفيذ بعد الرد، فبنستنى الإرسال (best-effort ومش بيرمي أبداً).
    await notifyOrderStatusChange(data.orderId, context.userId);
    return { ok: true };
  });

export const addReview = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const body = asRecord(input);
    const orderId = num(body.orderId);
    const stars = num(body.stars);
    const comment = text(body.comment, 280);
    if (!Number.isInteger(orderId) || stars < 1 || stars > 5) throw new Error("التقييم من ١ لـ ٥");
    return { orderId, stars, comment };
  })
  .middleware([authMiddleware])
  .handler(async ({ context, data }) => {
    const sql = await getSql();
    const rows = await sql<{ id: number }>`
      insert into reviews (shop_id, order_id, client_id, author_name, stars, comment)
      select o.shop_id, o.id, ${context.userId}, p.name, ${data.stars}, ${data.comment}
      from orders o
      join profiles p on p.user_id = ${context.userId}
      where o.id = ${data.orderId}
        and o.client_id = ${context.userId}
        and o.status = 'completed'
        and not exists (select 1 from reviews r where r.order_id = o.id)
      returning id
    `;
    if (!rows.length) throw new Error("التقييم متاح بعد التسليم، ومرة واحدة");
    return { ok: true };
  });

export const addProduct = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const body = asRecord(input);
    const name = text(body.name, 80);
    const price = Math.round(num(body.price));
    const discountPrice = Math.round(num(body.discountPrice));
    if (name.length < 2) throw new Error("اكتب اسم المنتج");
    if (price < 1 || discountPrice < 0 || discountPrice > price) {
      throw new Error("سعر الخصم لازم يكون أقل من السعر أو مساوي له");
    }
    return { name, price, discountPrice, image: imageOf(body.image, true) as string };
  })
  .middleware([authMiddleware])
  .handler(async ({ context, data }) => {
    const sql = await getSql();
    assertShopOpen(await ownerGate(sql, context.userId));
    const rows = await sql<{ id: number }>`
      insert into products (shop_id, name, price_egp, discount_price_egp, image_url)
      select s.id, ${data.name}, ${data.price}, ${data.discountPrice}, ${data.image}
      from shops s
      where s.owner_user_id = ${context.userId}
      returning id
    `;
    if (!rows.length) throw new Error("افتح المحل الأول");
    return { id: num(rows[0]?.id) };
  });

export const deleteProduct = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const id = num(input);
    if (!Number.isInteger(id) || id < 1) throw new Error("منتج غير موجود");
    return id;
  })
  .middleware([authMiddleware])
  .handler(async ({ context, data }) => {
    const sql = await getSql();
    assertShopOpen(await ownerGate(sql, context.userId));
    const rows = await sql`
      delete from products p
      using shops s
      where p.id = ${data} and p.shop_id = s.id and s.owner_user_id = ${context.userId}
      returning p.id
    `;
    if (!rows.length) throw new Error("المنتج مش عندك");
    return { ok: true };
  });

const SHOP_IMAGE_MAX = 5 * 1024 * 1024;

function shopImagePayload(v: unknown) {
  if (typeof v !== "string") throw new Error("اختار صورة");
  const data = v.trim().replace(/^data:image\/(?:jpeg|jpg|png|webp);base64,/i, "");
  if (data.length < 32 || data.length > 7_000_000) throw new Error("الصورة لازم تكون أصغر من ٥ ميجا");
  return data;
}

function sniffImage(bytes: Uint8Array): "image/jpeg" | "image/png" | "image/webp" | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return "image/png";
  }
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return "image/webp";
  }
  return null;
}

export const uploadShopImage = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const body = asRecord(input);
    return { data: shopImagePayload(body.data) };
  })
  .middleware([authMiddleware])
  .handler(async ({ context, data }) => {
    const sql = await getSql();
    const gate = await ownerGate(sql, context.userId);
    if (!gate) throw new Error("افتح المحل الأول");
    if (merchantBlocksSession(gate.status)) throw new Error(MERCHANT_BLOCKED);
    if (gate.status === "suspended") throw new Error("المحل موقوف. تقدر تشوف المستحقات فقط.");
    if (gate.status !== "active" && gate.status !== "pending") throw new Error("المحل مش متاح");
    const bytes = Buffer.from(data.data, "base64");
    if (bytes.length < 32 || bytes.length > SHOP_IMAGE_MAX) throw new Error("الصورة لازم تكون أصغر من ٥ ميجا");
    const mime = sniffImage(bytes);
    if (!mime) throw new Error("الصور المسموحة JPG أو PNG أو WebP فقط");
    const { storeShopImage } = await import("@/lib/blob.server");
    const url = await storeShopImage(bytes, mime, gate.id);
    const saved = safeShopImage(url);
    if (!saved) throw new Error("تعذر حفظ الصورة");
    const rows = await sql`
      update shops set image_url = ${saved}
      where id = ${gate.id} and owner_user_id = ${context.userId}
      returning id
    `;
    if (!rows.length) throw new Error("المحل مش عندك");
    return { imageUrl: saved };
  });

/** رفع صورة للجهاز بعد الإصلاح (المحل بس، والطلب لسه في مرحلة الإصلاح). */
export const uploadRepairImage = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const body = asRecord(input);
    const orderId = num(body.orderId);
    if (!Number.isInteger(orderId) || orderId < 1) throw new Error("طلب غير صالح");
    return { orderId, data: shopImagePayload(body.data) };
  })
  .middleware([authMiddleware])
  .handler(async ({ context, data }) => {
    const sql = await getSql();
    const rows = await sql<{ owner_user_id: string | null; kind: OrderKind; status: string }>`
      select s.owner_user_id, o.kind, o.status
      from orders o join shops s on s.id = o.shop_id
      where o.id = ${data.orderId}
    `;
    const order = rows[0];
    if (!order || order.owner_user_id !== context.userId) throw new Error("غير مسموح");
    if (order.kind !== "repair") throw new Error("صور ما بعد الإصلاح للصيانة فقط");
    if (order.status !== "repairing") throw new Error("ارفع صور الإصلاح والجهاز لسه في مرحلة الإصلاح");
    const bytes = Buffer.from(data.data, "base64");
    if (bytes.length < 32 || bytes.length > SHOP_IMAGE_MAX) throw new Error("الصورة لازم تكون أصغر من ٥ ميجا");
    const mime = sniffImage(bytes);
    if (!mime) throw new Error("الصور المسموحة JPG أو PNG أو WebP فقط");
    const { storeRepairImage } = await import("@/lib/blob.server");
    const url = await storeRepairImage(bytes, mime, data.orderId);
    const saved = safeShopImage(url);
    if (!saved) throw new Error("تعذر حفظ الصورة");
    return { imageUrl: saved };
  });

/**
 * رفع صورة من شغل المحل (item 10b): صاحب المحل بس، والمحل لازم يكون
 * مفتوح (active). نفس مسار صورة المحل: ضغط على الجهاز (compressShopPhoto)،
 * تخزين في Vercel Blob (storeWorkPhoto)، والرابط بس اللي بيرجع للعميل.
 * الدالة دي بترفع بس — الحفظ في shops.work_photos بيتم مع حفظ بيانات
 * المحل (saveShop)، زي ما RepairPhotosPicker بيجمع الروابط الأول.
 */
export const uploadWorkPhoto = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const body = asRecord(input);
    return { data: shopImagePayload(body.data) };
  })
  .middleware([authMiddleware])
  .handler(async ({ context, data }) => {
    const sql = await getSql();
    const gate = await ownerGate(sql, context.userId);
    if (!gate) throw new Error("افتح المحل الأول");
    assertShopOpen(gate);
    const bytes = Buffer.from(data.data, "base64");
    if (bytes.length < 32 || bytes.length > SHOP_IMAGE_MAX) throw new Error("الصورة لازم تكون أصغر من ٥ ميجا");
    const mime = sniffImage(bytes);
    if (!mime) throw new Error("الصور المسموحة JPG أو PNG أو WebP فقط");
    const { storeWorkPhoto } = await import("@/lib/blob.server");
    const url = await storeWorkPhoto(bytes, mime, gate.id);
    const saved = safeShopImage(url);
    if (!saved) throw new Error("تعذر حفظ الصورة");
    return { imageUrl: saved };
  });

async function requireDeletionAdmin(bearerToken?: string) {
  const { getSessionUser } = await import("@/lib/auth/verify.server");
  const { setResponseStatus } = await import("@tanstack/react-start/server");
  const user = await getSessionUser(bearerToken);
  if (!user || !isDeletionAdmin(user.email, process.env.DELETION_ADMIN_EMAILS)) {
    setResponseStatus(404);
    throw new Error("Not Found");
  }
  return user;
}

const deletionAdminMiddleware = createMiddleware({ type: "function" })
  .client(async ({ next }) => {
    const { getBearerToken } = await import("@/lib/auth/client");
    return next({ sendContext: { bearerToken: getBearerToken() ?? undefined } });
  })
  .server(async ({ next, context }) => {
    const { assertSameSiteRequest } = await import("@/lib/auth/isolation.server");
    assertSameSiteRequest();
    const admin = await requireDeletionAdmin(context.bearerToken);
    return next({ context: { adminId: admin.id } });
  });

export type DeletionRequestView = {
  id: number;
  email: string;
  name: string | null;
  phone: string | null;
  shopName: string | null;
  status: "open" | "done";
  createdAt: string;
  doneAt: string | null;
};

export const getMyDeletionRequest = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }): Promise<{ open: boolean }> => {
    const sql = await getSql();
    const rows = await sql<{ id: number }>`
      select id from deletion_requests
      where user_id = ${context.userId} and status = 'open'
      limit 1
    `;
    return { open: rows.length > 0 };
  });

export const requestAccountDeletion = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .handler(async ({ context }): Promise<{ already: boolean }> => {
    const sql = await getSql();
    const people = await sql<{ email: string }>`
      select email from "user" where id = ${context.userId}
    `;
    const email = people[0]?.email?.trim().toLowerCase() ?? "";
    if (!email) throw new Error("تعذر قراءة إيميل الحساب");
    try {
      await sql`
        insert into deletion_requests (user_id, email)
        values (${context.userId}, ${email})
      `;
    } catch (err) {
      const code = typeof err === "object" && err && "code" in err ? String(err.code) : "";
      if (code === "23505") return { already: true };
      throw err;
    }
    return { already: false };
  });

export const listDeletionRequests = createServerFn({ method: "GET" })
  .middleware([deletionAdminMiddleware])
  .handler(async (): Promise<DeletionRequestView[]> => {
    const sql = await getSql();
    const rows = await sql<{
      id: number | string;
      email: string;
      name: string | null;
      phone: string | null;
      shop_name: string | null;
      status: string;
      created_at: string;
      done_at: string | null;
    }>`
      select d.id, d.email, p.name, p.phone, s.shop_name, d.status,
        d.created_at::text as created_at, d.done_at::text as done_at
      from deletion_requests d
      left join profiles p on p.user_id = d.user_id
      left join shops s on s.owner_user_id = d.user_id
      order by d.created_at desc
      limit 100
    `;
    return rows.map((row) => ({
      id: num(row.id),
      email: row.email,
      name: row.name,
      phone: row.phone,
      shopName: row.shop_name,
      status: row.status === "done" ? "done" : "open",
      createdAt: row.created_at,
      doneAt: row.done_at,
    }));
  });

export const reviewDeletionRequest = createServerFn({ method: "POST" })
  .middleware([deletionAdminMiddleware])
  .validator((input: unknown) => {
    const id = num(input);
    if (!Number.isInteger(id) || id < 1) throw new Error("طلب غير موجود");
    return id;
  })
  .handler(async ({ data }): Promise<{ ok: true }> => {
    const sql = await getSql();
    const rows = await sql`
      update deletion_requests
      set status = 'done', done_at = now()
      where id = ${data} and status = 'open'
      returning id
    `;
    if (!rows.length) throw new Error("الطلب مش مفتوح");
    return { ok: true };
  });



