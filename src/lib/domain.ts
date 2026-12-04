export const DELIVERY_FEE = 20;

export const DISCOUNTS = [10, 15, 20, 25] as const;

/** التخصصات المسموحة للمحل — نفس القائمة في كل مكان (فلتر الصفحة
 *  الرئيسية، checkboxes في حساب المحل، والتحقق في الخادم). */
export const SPECIALTIES = ["آيفون", "سامسونج", "شاومي", "لابتوب"] as const;

/** سعر استرشادي واحد للمحل: اسم الخدمة + السعر اللي بتبدأ منه. */
export type ShopPrice = {
  id: number;
  label: string;
  minPrice: number;
};

export const AREAS = [
  { id: "asyut", name: "أسيوط", lat: 27.1809, lng: 31.1837 },
] as const;

export type ServiceType = "delivery" | "walk_in";
export type OrderKind = "repair" | "accessory";
export type Mode = "client" | "tech";
export type MerchantStatus = "pending" | "active" | "suspended" | "banned" | "rejected";

export const MERCHANT_BLOCKED = "تم إيقاف الحساب";

export function merchantStatusOf(value: unknown): MerchantStatus {
  const raw = String(value ?? "").trim().toLowerCase();
  if (
    raw === "pending" ||
    raw === "active" ||
    raw === "suspended" ||
    raw === "banned" ||
    raw === "rejected"
  ) {
    return raw;
  }
  return "pending";
}

export function merchantBlocksSession(status: MerchantStatus) {
  return status === "banned" || status === "rejected";
}

export type Shop = {
  id: number;
  shopName: string;
  area: string;
  address: string;
  phone: string;
  discount: number;
  lat: number;
  lng: number;
  located: boolean;
  isDemo: boolean;
  about: string;
  specialties: string[];
  workingHours: string | null;
  workPhotos: string[];
  warrantyDays: number | null;
  rating: number | null;
  reviewCount: number;
  imageUrl: string | null;
};

export type Product = {
  id: number;
  shopId: number;
  name: string;
  price: number;
  discountPrice: number;
  imageUrl: string;
};

export type Review = {
  id: number;
  authorName: string;
  stars: number;
  comment: string;
  createdAt: string;
};

export type Profile = {
  name: string;
  phone: string;
  address: string;
  area: string;
  role: "client" | "technician";
  blocked?: boolean;
  shop: null | {
    id: number;
    shopName: string;
    area: string;
    address: string;
    phone: string;
    discount: number;
    about: string;
    specialties: string[];
    workingHours: string | null;
    workPhotos: string[];
    warrantyDays: number | null;
    merchantStatus: MerchantStatus;
    dues: number | null;
    imageUrl: string | null;
    lat: number;
    lng: number;
    locationSet: boolean;
  };
};

export type OrderView = {
  id: number;
  shopId: number;
  shopName: string;
  area: string;
  isDemo: boolean;
  discount: number;
  kind: OrderKind;
  productName: string | null;
  productId: number | null;
  price: number | null;
  couponCode: string | null;
  discountEgp: number | null;
  quantity: number;
  problem: string;
  serviceType: ServiceType;
  deliveryClient: number;
  deliveryTech: number;
  status: string;
  createdAt: string;
  deviceImage: string | null;
  deviceImages: string[];
  repairImages: string[];
  deviceBrand: string;
  deviceModel: string;
  clientName: string;
  clientArea: string;
  clientAddress: string | null;
  clientPhone: string | null;
  clientLat: number | null;
  clientLng: number | null;
  shopAddress: string | null;
  shopPhone: string | null;
  shopImageUrl: string | null;
  warrantyDays: number | null;
  shopPublic: boolean;
  ownedShop: boolean;
  review: null | { stars: number; comment: string };
  /** الوقت المتوقع لاستلام الجهاز (ISO) — null يعني المحل لسه ما حددوش. */
  expectedReadyAt: string | null;
  /** يوم موعد الصيانة المحجوز (YYYY-MM-DD) — null يعني من غير حجز. */
  appointmentDay: string | null;
  /** خانة وقت موعد الصيانة (مثال: "٤ م") — null يعني من غير حجز. */
  appointmentTime: string | null;
  /** نقاط لمسة اللي اتخصمت من الطلب ده — null/0 يعني مفيش استبدال. */
  pointsRedeemed: number | null;
};

/** الحالات النهائية للطلب: مفيش خطوة بعدها — بتروح تبويب «طلباتك السابقة». */
export const TERMINAL_STATUSES = ["completed", "cancelled", "rejected"] as const;

export function isTerminalStatus(status: string): boolean {
  return (TERMINAL_STATUSES as readonly string[]).includes(status);
}

/** اختيارات الوقت المتوقع لاستلام الجهاز — المحل بيختار واحد لما يحدد
 * السعر (بعد الفحص) أو يعدّله بعد كده. "later" = «هحدد بعد الفحص» (null). */
export const READY_ESTIMATES = [
  { id: "1h", label: "خلال ساعة" },
  { id: "2h", label: "خلال ساعتين" },
  { id: "4h", label: "خلال ٤ ساعات" },
  { id: "tomorrow", label: "بكرة" },
  { id: "later", label: "هحدد بعد الفحص" },
] as const;

export type ReadyEstimateId = (typeof READY_ESTIMATES)[number]["id"];

/** خانات وقت حجز موعد الصيانة — نفس القائمة في نموذج الطلب وفي الخادم. */
export const APPOINTMENT_SLOTS = ["١٠ ص", "١٢ م", "٢ م", "٤ م", "٦ م", "٨ م"] as const;

/** لابل الوقت المتوقع للاستلام: «جهازك هيبقى جاهز خلال ساعتين · حوالي 12:30 م»
 * أو «بكرة · حوالي …» أو null لو مفيش وقت متحدد أو التاريخ مش صالح. */
export function readyTimeLabel(iso: string | null): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  const time = new Intl.DateTimeFormat("ar-EG-u-nu-latn", {
    hour: "numeric",
    minute: "2-digit",
  }).format(d);
  const diffMs = d.getTime() - Date.now();
  if (diffMs <= 0) return `الوقت المتوقع عدى · كان حوالي ${time} — اسأل المحل`;
  const diffH = diffMs / 3600000;
  if (diffH < 24) {
    const h = Math.max(1, Math.round(diffH));
    const within = h === 1 ? "خلال ساعة" : h === 2 ? "خلال ساعتين" : `خلال ${h} ساعات`;
    return `جهازك هيبقى جاهز ${within} · حوالي ${time}`;
  }
  return `جهازك هيبقى جاهز بكرة · حوالي ${time}`;
}

/** لابل موعد الصيانة المحجوز: «الأربعاء ١٠ ديسمبر · ٤ م» أو null. */
export function formatAppointment(day: string | null, time: string | null): string | null {
  if (!day) return null;
  const d = new Date(`${day}T12:00:00`);
  if (Number.isNaN(d.getTime())) return time ?? day;
  const date = new Intl.DateTimeFormat("ar-EG-u-nu-latn", {
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(d);
  return time ? `${date} · ${time}` : date;
}

const FLOW: Record<ServiceType, string[]> = {
  delivery: ["pending", "courier_pickup", "repairing", "courier_return", "completed"],
  walk_in: ["pending", "accepted", "repairing", "ready", "completed"],
};

/**
 * مسار أوامر الإكسسوارات: مفيش "استلام جهاز" ولا "إصلاح" — المحل يأكد الطلب
 * ويجهّز المنتج، والدليفري يوصّله (أو العميل يستلمه من المحل).
 * خطواته أقصر من مسار الصيانة: من غير repairing ومن غير خطوة السعر.
 * أوامر إكسسوار قديمة واقفة على حالة "repairing" بتتعرض كـ courier_return
 * (راجع displayStatus) عشان التتبع ما يتكسرش.
 */
const ACCESSORY_FLOW: Record<ServiceType, string[]> = {
  delivery: ["pending", "courier_pickup", "courier_return", "completed"],
  walk_in: ["pending", "accepted", "ready", "completed"],
};

/** حالة قديمة من قبل فصل المسارين: إكسسوار واقف على "repairing" معناه المنتج في الطريق. */
export function displayStatus(status: string, kind: OrderKind): string {
  if (kind === "accessory" && status === "repairing") return "courier_return";
  return status;
}

/**
 * مسار أوامر الصيانة بس — فيه خطوة زيادة "price_set": المحل يحدد سعر
 * الإصلاح بعد الفحص، والعميل يوافق عليه قبل ما يبدأ الإصلاح.
 * أوامر الإكسسوارات سعرها ثابت من الأول فبتمشي على ACCESSORY_FLOW
 * (من غير خطوة السعر ومن غير خطوات الإصلاح).
 * `kind` إجباري عشان مفيش مسار يتطبق غلط بالصدفة.
 */
const REPAIR_FLOW: Record<ServiceType, string[]> = {
  delivery: ["pending", "courier_pickup", "price_set", "repairing", "courier_return", "completed"],
  walk_in: ["pending", "accepted", "price_set", "repairing", "ready", "completed"],
};

export function flowOf(service: ServiceType, kind: OrderKind): string[] {
  return kind === "repair" ? REPAIR_FLOW[service] : ACCESSORY_FLOW[service];
}

export function techMoves(service: ServiceType, status: string, kind: OrderKind): string[] {
  // حالة قديمة من قبل فصل المسارين بتتطبيع الأول (راجع displayStatus).
  const current = displayStatus(status, kind);
  if (current === "pending") {
    return service === "delivery" ? ["courier_pickup", "rejected"] : ["accepted", "rejected"];
  }
  // خطوة تحديد السعر مش بتتقدم من زرار "التالي" — المحل بيحدد السعر من
  // نموذج مخصوص (setRepairPrice)، والعميل هو اللي يقرر (decidePrice).
  if (current === "price_set") return [];
  const flow = flowOf(service, kind);
  const i = flow.indexOf(current);
  if (i < 0 || i >= flow.length - 1) return [];
  const next = flow[i + 1]!;
  if (next === "price_set") return [];
  return [next];
}

export const STATUS_LABEL: Record<string, string> = {
  pending: "تم إرسال الطلب",
  rejected: "الطلب اترفض",
  cancelled: "الطلب اتلغى",
  courier_pickup: "الدليفري في الطريق لاستلام الجهاز",
  accepted: "المحل قبل الطلب",
  price_set: "المحل حدد سعر الإصلاح — في انتظار موافقتك",
  repairing: "الجهاز في المحل وجاري الإصلاح",
  courier_return: "تم الإصلاح والدليفري راجع لك",
  ready: "الجهاز جاهز للاستلام من المحل",
  completed: "تم التسليم",
};

/** نفس الخطوات بس بصياغة شراء: مفيش "جهاز" ولا "إصلاح" في أوامر الإكسسوارات. */
export const ACCESSORY_STATUS_LABEL: Record<string, string> = {
  pending: "تم إرسال الطلب",
  accepted: "تم تأكيد الطلب",
  courier_pickup: "تم تأكيد الطلب وجاري التجهيز",
  courier_return: "الدليفري في الطريق إليك",
  ready: "المنتج جاهز للاستلام من المحل",
  completed: "تم التسليم",
  rejected: "الطلب اترفض",
  cancelled: "الطلب اتلغى",
};

/** لابل الحالة حسب نوع الطلب (صيانة أو إكسسوار). */
export function statusLabel(status: string, kind: OrderKind): string {
  const shown = displayStatus(status, kind);
  const map = kind === "accessory" ? ACCESSORY_STATUS_LABEL : STATUS_LABEL;
  return map[shown] ?? STATUS_LABEL[shown] ?? status;
}

export function actionLabel(service: ServiceType, next: string, kind: OrderKind = "repair"): string {
  if (next === "cancelled") return "إلغاء الطلب";
  if (next === "rejected") return "رفض الطلب";
  if (kind === "accessory") {
    if (next === "accepted" || next === "courier_pickup") return "تأكيد الطلب";
    if (next === "courier_return") return "الدليفري استلم المنتج";
    if (next === "ready") return "المنتج جاهز للاستلام";
    if (next === "completed") return "تم التسليم";
    return next;
  }
  if (next === "accepted") return "قبول الطلب";
  if (next === "courier_pickup") return "الدليفري خرج يستلم";
  if (next === "repairing") return service === "walk_in" ? "بدأ الإصلاح" : "الجهاز وصل وبدأ الإصلاح";
  if (next === "courier_return") return "الإصلاح خلص والدليفري راجع";
  if (next === "ready") return "الجهاز جاهز للاستلام";
  if (next === "completed") return "تم التسليم";
  return next;
}

export function areaByName(name: string) {
  return AREAS.find((a) => a.name === name) ?? null;
}

export function areaChoices(current?: string) {
  if (current && !AREAS.some((item) => item.name === current)) {
    return [{ id: "saved", name: current, lat: 0, lng: 0 }, ...AREAS];
  }
  return [...AREAS];
}

export function num(v: unknown): number {
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? n : 0;
}

/** تطبيع نص عربي للمقارنة: أ/إ/آ ← ا، ة ← ه، ى ← ي، من غير تشكيل أو تطويل. */
export function normalizeArabic(value: string): string {
  return value
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/ى/g, "ي")
    .replace(/[\u064B-\u0652\u0640]/g, "")
    .trim();
}

/**
 * مفردات البحث بالمشكلة على الصفحة الرئيسية: كلمة/عبارة يكتبها العميل
 * ← اسم الخدمة اللي بيدوّر عليها. المفاتيح والقيم مكتوبة بعد التطبيع
 * (ا بدل أ/إ/آ، ه بدل ة، ي بدل ى) عشان تطابق نتيجة normalizeArabic()
 * بالظبط. القائمة متواضعة عمدًا: أعطال الصيانة الشائعة بس، وأي كلمة
 * مش هنا بترجع [] — يعني مفيش خدمة بتتخترع لمحل مش بيقدمها.
 */
export const PROBLEM_KEYWORDS: Record<string, string> = {
  شاش: "شاشه",
  شاشه: "شاشه",
  شاشتي: "شاشه",
  كسر: "شاشه",
  مكسور: "شاشه",
  مكسوره: "شاشه",
  "شاشه سوداء": "شاشه",
  "ما بتفتح": "شاشه",
  "ما بيفتح": "شاشه",
  بطاريه: "بطاريه",
  بطاري: "بطاريه",
  بتخلص: "بطاريه",
  بتفضي: "بطاريه",
  سوكت: "سوكت شحن",
  منفذ: "سوكت شحن",
  شاحن: "سوكت شحن",
  شحن: "سوكت شحن",
  "ما بيشحن": "سوكت شحن",
  سماعه: "سماعه",
  صوت: "سماعه",
  كاميرا: "كاميرا",
  سوفت: "سوفت وير",
  تعليق: "سوفت وير",
  بطيء: "سوفت وير",
  تهنيج: "سوفت وير",
  زراير: "ازرار",
  ازرار: "ازرار",
};

/**
 * من كلمة البحث يطلّع أسماء الخدمات اللي ممكن تقصدها (بعد التطبيع).
 * بيرجع [] لو الكلمة مش من مفردات الأعطال المعروفة. المطابقة في
 * الاتجاهين: الكلمة جوّه عبارة البحث، أو عبارة البحث جوّه الكلمة
 * (للاختصارات — بس لما عبارة البحث 3 حروف أو أكتر، عشان حرف أو حرفين
 * ما يطابقوش نص القاموس).
 */
export function problemServiceLabels(needle: string): string[] {
  const n = normalizeArabic(needle);
  if (n.length < 2) return [];
  const found: string[] = [];
  for (const [word, service] of Object.entries(PROBLEM_KEYWORDS)) {
    if (n.includes(word) || (n.length >= 3 && word.includes(n))) {
      if (!found.includes(service)) found.push(service);
    }
  }
  return found;
}

export function kmBetween(aLat: number, aLng: number, bLat: number, bLng: number) {
  const r = 6371;
  const dLat = ((bLat - aLat) * Math.PI) / 180;
  const dLng = ((bLng - aLng) * Math.PI) / 180;
  const s1 = Math.sin(dLat / 2) ** 2;
  const s2 =
    Math.cos((aLat * Math.PI) / 180) *
    Math.cos((bLat * Math.PI) / 180) *
    Math.sin(dLng / 2) ** 2;
  return 2 * r * Math.asin(Math.min(1, Math.sqrt(s1 + s2)));
}

export function formatKm(km: number) {
  if (km < 1) return `${Math.max(50, Math.round(km * 1000))} م`;
  return `${km.toFixed(1)} كم`;
}

export function formatMoney(n: number) {
  return `${n} ج.م`;
}

export function formatWhen(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat("ar-EG-u-nu-latn", {
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  }).format(d);
}

export function clientContactOpen(status: string) {
  return status !== "pending" && status !== "rejected" && status !== "cancelled";
}

export const SHOP_PLACEHOLDER = "/shop-placeholder.svg";

export function safeShopImage(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:") return null;
    if (!parsed.hostname.endsWith(".blob.vercel-storage.com")) return null;
    return url;
  } catch {
    return null;
  }
}

export function isSafeImage(src: string) {
  return (
    src.startsWith("/catalog/") ||
    src.startsWith("data:image/jpeg") ||
    src.startsWith("data:image/png") ||
    src.startsWith("data:image/webp")
  );
}

/** فكّ JSON لمصفوفة صور مخزنة في عمود نصي؛ أي قيمة مش صالحة ترجع []. */
export function parseImageList(value: unknown, ok: (url: string) => boolean): string[] {
  if (typeof value !== "string" || !value) return [];
  try {
    const parsed: unknown = JSON.parse(value);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is string => typeof item === "string" && ok(item));
  } catch {
    return [];
  }
}

/** فكّ JSON لقائمة صور شغل المحل؛ روابط Blob صالحة بس. */
export function parseWorkPhotos(value: unknown): string[] {
  return parseImageList(value, (u) => safeShopImage(u) != null);
}

export function errMsg(e: unknown) {
  const m = e instanceof Error ? e.message : "حصل خطأ";
  if (m === "Unauthorized") return "سجّل الدخول الأول";
  return m;
}

export function phoneOk(raw: string) {
  let n = raw.replace(/[^\d+]/g, "");
  if (n.startsWith("+20")) n = `0${n.slice(3)}`;
  else if (n.startsWith("20") && n.length === 12) n = `0${n.slice(2)}`;
  return /^01[0125]\d{8}$/.test(n) ? n : null;
}
