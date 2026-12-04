import { useEffect, useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Heart, MapPin, Search } from "lucide-react";
import { getCatalog, listFavorites, toggleFavorite } from "@/lib/api";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import { safeNext } from "@/lib/return-path";
import { Discount, ShopPhoto, Stars } from "@/components/ui";
import {
  AREAS,
  errMsg,
  formatKm,
  formatMoney,
  kmBetween,
  normalizeArabic,
  problemServiceLabels,
  SPECIALTIES,
  type Product,
  type Shop,
} from "@/lib/domain";

// كتالوج آخر مرة اتحمل (محلات وإكسسوارات عامة، مش بيانات مستخدم): بيفضل
// في الذاكرة طول الجلسة، فالرجوع للرئيسية يعرض المحلات فورًا من غير
// هيكل التحميل، والبيانات بتتحدث في الخلفية.
let cachedCatalog: {
  shops: Shop[];
  products: Product[];
  priceLabels: { shopId: number; label: string }[];
} | null = null;

export function ClientHome() {
  const [shops, setShops] = useState<Shop[] | null>(cachedCatalog?.shops ?? null);
  const [products, setProducts] = useState<Product[]>(cachedCatalog?.products ?? []);
  const [priceLabels, setPriceLabels] = useState<{ shopId: number; label: string }[]>(
    cachedCatalog?.priceLabels ?? [],
  );
  const [error, setError] = useState("");
  const [q, setQ] = useState("");
  const [area, setArea] = useState(AREAS[0].name);
  const [minRating, setMinRating] = useState(0);
  const [specialty, setSpecialty] = useState<string | null>(null);
  const [sort, setSort] = useState<"near" | "rating">("near");
  const [origin, setOrigin] = useState<{ lat: number; lng: number } | null>(null);
  const [geoNote, setGeoNote] = useState("");
  const { user, isPending } = useCurrentUserState();
  const [favorites, setFavorites] = useState<number[]>([]);
  // تبويبا الرئيسية (Fixes-20): صيانة لوحدها وإكسسوارات لوحدها.
  const [tab, setTab] = useState<"repair" | "accessories">("repair");

  useEffect(() => {
    let cancel = false;
    getCatalog()
      .then((data) => {
        if (cancel) return;
        cachedCatalog = data;
        setShops(data.shops);
        setProducts(data.products);
        setPriceLabels(data.priceLabels);
      })
      .catch((e) => {
        if (!cancel) setError(errMsg(e));
      });
    return () => {
      cancel = true;
    };
  }, []);

  // المفضلة: بتتحمل للمسجل بس؛ الضيف بيشوف القلب بس والضغطة بتوديه /login.
  useEffect(() => {
    if (isPending) return;
    if (!user) {
      setFavorites([]);
      return;
    }
    let cancel = false;
    listFavorites()
      .then((ids) => {
        if (!cancel) setFavorites(ids);
      })
      .catch(() => {
        if (!cancel) setFavorites([]);
      });
    return () => {
      cancel = true;
    };
  }, [user, isPending]);

  // تبديل المفضلة بتحديث متفائل، ولو الخادم رفض بيرجع القلب زي ما كان.
  async function toggleFav(shopId: number) {
    const wasFav = favorites.includes(shopId);
    setFavorites((prev) => (wasFav ? prev.filter((id) => id !== shopId) : [...prev, shopId]));
    try {
      const res = await toggleFavorite({ data: shopId });
      if (res.favorited === wasFav) {
        setFavorites((prev) =>
          res.favorited ? [...prev, shopId] : prev.filter((id) => id !== shopId),
        );
      }
    } catch (e) {
      setFavorites((prev) => (wasFav ? [...prev, shopId] : prev.filter((id) => id !== shopId)));
      setError(errMsg(e));
    }
  }

  // كل الإكسسوارات (لتبويب «إكسسوارات»): بتتفلتر بالبحث والمنطقة وشريحة
  // الماركة، وبتترتب بالأعلى خصم. العروض تحت مشتقة منها.
  const accessories = useMemo(() => {
    const shopsById = new Map((shops ?? []).map((s) => [s.id, s]));
    const needle = normalizeArabic(q.trim());
    const spec = specialty ? normalizeArabic(specialty) : "";
    return products
      .filter((p) => shopsById.has(p.shopId))
      .filter((p) => {
        const shop = shopsById.get(p.shopId)!;
        return (
          normalizeArabic(shop.area) === normalizeArabic(area) ||
          !AREAS.some((a) => normalizeArabic(a.name) === normalizeArabic(shop.area))
        );
      })
      .filter((p) =>
        needle
          ? normalizeArabic(p.name).includes(needle) ||
            normalizeArabic(shopsById.get(p.shopId)?.shopName ?? "").includes(needle)
          : true,
      )
      .filter((p) =>
        spec
          ? normalizeArabic(p.name).includes(spec) ||
            (shopsById.get(p.shopId)?.specialties ?? []).some(
              (item) => normalizeArabic(item) === spec,
            )
          : true,
      )
      .map((p) => ({
        ...p,
        shopName: shopsById.get(p.shopId)?.shopName ?? "",
        off: Math.round((1 - p.discountPrice / p.price) * 100),
      }))
      .sort((a, b) => b.off - a.off || a.id - b.id);
  }, [products, shops, q, area, specialty]);

  const deals = useMemo(
    () => accessories.filter((p) => p.discountPrice < p.price).slice(0, 8),
    [accessories],
  );

  const list = useMemo(() => {
    const needle = normalizeArabic(q.trim());
    const productsByShop = new Map<number, string[]>();
    for (const p of products) {
      const names = productsByShop.get(p.shopId) ?? [];
      names.push(normalizeArabic(p.name));
      productsByShop.set(p.shopId, names);
    }
    const priceLabelsByShop = new Map<number, string[]>();
    for (const row of priceLabels) {
      const labels = priceLabelsByShop.get(row.shopId) ?? [];
      labels.push(normalizeArabic(row.label));
      priceLabelsByShop.set(row.shopId, labels);
    }
    // كلمات الخدمة اللي بيدوّر عليها العميل: الكلمة نفسها + خدمات مفردات
    // الأعطال (مكسورة ← شاشة…). بتتطابق مع الأسعار الاسترشادية والوصف
    // والتخصصات وأسماء الإكسسوارات، من غير ما نخترع خدمة مش عند المحل.
    const problemLabels = needle ? problemServiceLabels(needle) : [];
    const serviceWords = [...new Set([needle, ...problemLabels])].filter(Boolean);
    return (shops ?? [])
      // فلتر المنطقة: مطابقة بعد التطبيع (أ/إ/آ، ة/ه…)، أو المحل منطقته مش
      // من المناطق المعروفة أصلًا — يتعرض بمنطقته بدل ما يختفي بصمت.
      // الاستثناء القديم باسم محل معين اتشال.
      .filter(
        (s) =>
          normalizeArabic(s.area) === normalizeArabic(area) ||
          !AREAS.some((a) => normalizeArabic(a.name) === normalizeArabic(s.area)),
      )
      // فلتر التقييم: المحل الجديد اللي لسه مفيش تقييمات (reviewCount = 0)
      // ما يتخفيش بفلتر "4.5 وأكثر" — تقييم null معناه "لسه جديد" مش "صفر".
      .filter((s) => (minRating ? s.reviewCount === 0 || (s.rating ?? 0) >= minRating : true))
      // فلتر التخصص: بيشتغل بس لما شريحة تخصص تكون مفعّلة. المحل اللي
      // مفيش تخصصات متسجلة ليه (specialties فاضية) بيظهر عادي طول ما
      // مفيش شريحة مفعّلة، وبيتخفي بس لو المستخدم اختار تخصص معين.
      .filter((s) =>
        specialty
          ? s.specialties.some((item) => normalizeArabic(item) === normalizeArabic(specialty))
          : true,
      )
      // البحث: اسم المحل أو اسم أي إكسسوار من منتجاته، أو المشكلة:
      // الكلمة نفسها أو خدمة من مفردات الأعطال في وصف المحل أو تخصصاته
      // أو أسعاره الاسترشادية أو أسماء إكسسواراته. المحل بيظهر بس لو
      // الخدمة دي موجودة عنده فعلًا — مفيش خدمات مخترعة.
      .filter((s) =>
        needle
          ? normalizeArabic(s.shopName).includes(needle) ||
            (productsByShop.get(s.id) ?? []).some((name) =>
              serviceWords.some((word) => name.includes(word)),
            ) ||
            serviceWords.some(
              (word) =>
                normalizeArabic(s.about).includes(word) ||
                s.specialties.some((item) => normalizeArabic(item).includes(word)) ||
                (priceLabelsByShop.get(s.id) ?? []).some((label) => label.includes(word)),
            )
          : true,
      )
      .map((s) => ({
        ...s,
        km: origin && s.located ? kmBetween(origin.lat, origin.lng, s.lat, s.lng) : null,
      }))
      .sort((a, b) => {
        if (sort === "rating") return (b.rating ?? 0) - (a.rating ?? 0) || a.id - b.id;
        if (a.km == null && b.km == null) return a.id - b.id;
        if (a.km == null) return 1;
        if (b.km == null) return -1;
        return a.km - b.km;
      });
  }, [shops, products, priceLabels, area, minRating, specialty, q, sort, origin]);

  // فلتر التقييم يظهر بس لما يكون فيه محل واحد على الأقل ليه تقييم حقيقي
  // (reviewCount > 0). طول ما كل المحلات جديدة من غير تقييمات، الزر بيبان
  // مفعّل والمحلات كلها ظاهرة، فشكله بايظ — مع إن قاعدة الفلتر نفسها
  // متغيرتش: المحل الجديد مش بيتخفي أبدًا بفلتر التقييم.
  const hasRatedShop = (shops ?? []).some((s) => s.reviewCount > 0);

  function locate() {
    if (!navigator.geolocation) {
      setGeoNote("الموقع مش متاح من المتصفح");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setOrigin({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setGeoNote("الترتيب والمسافة حسب موقعك دلوقتي");
      },
      () => setGeoNote("مقدرناش نقرأ الموقع، والمسافة مخفية."),
      { enableHighAccuracy: false, timeout: 8000 },
    );
  }

  return (
    <div className="rise space-y-6">
      {/* تبويبا الرئيسية (Fixes-20) — صيانة لوحدها وإكسسوارات لوحدها. */}
      <div className="flex rounded-md border border-line bg-bg-elev p-1" role="tablist" aria-label="أقسام الرئيسية">
        {(
          [
            ["repair", "صيانة"],
            ["accessories", "إكسسوارات"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            onClick={() => setTab(id)}
            className={`h-10 flex-1 rounded-sm px-3 text-sm font-medium ${tab === id ? "bg-pine text-pine-ink" : "text-muted"}`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === "repair" ? (
        <div>
          <h1 className="text-2xl font-semibold leading-tight">أقرب محل يصلح موبايلك</h1>
          <p className="mt-1 text-sm text-muted">خصم الصيانة مكتوب قبل الطلب، والدليفري ٢٠ جنيه لو مش هتروح بنفسك.</p>
          <p className="mt-1 text-sm text-muted">
            لمسة بتوصّلك لأقرب محل صيانة، بخصم واضح قبل الطلب، وتتبع طلبك لحد ما جهازك يرجع.
          </p>
        </div>
      ) : (
        <div>
          <h1 className="text-2xl font-semibold leading-tight">إكسسوارات موبايل بخصم واضح</h1>
          <p className="mt-1 text-sm text-muted">إكسسوارات أصلية من محلات قريبة — السعر والخصم مكتوبين قبل الطلب.</p>
        </div>
      )}

      <div className="flex h-11 items-center gap-2 rounded-md border border-line bg-bg-elev px-3">
        <Search className="size-5 shrink-0 text-subtle" strokeWidth={1.75} />
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="ابحث عن محل أو إكسسوار..."
          aria-label="بحث"
          className="h-full w-full bg-transparent text-base text-ink outline-none placeholder:text-subtle"
        />
      </div>

      {tab === "repair" ? (
        <>
      <div className="scroller -mx-4 flex gap-2 overflow-x-auto px-4">
        {(
          [
            ["near", "الأقرب"],
            ["rating", "الأعلى تقييمًا"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            aria-pressed={sort === id}
            onClick={() => setSort(id)}
            className={`h-10 shrink-0 rounded-md px-3 text-sm font-medium ${sort === id ? "bg-pine text-pine-ink" : "border border-line bg-bg-elev text-ink"}`}
          >
            {label}
          </button>
        ))}
        <button
          type="button"
          onClick={locate}
          className="inline-flex h-10 shrink-0 items-center gap-1 rounded-md border border-line bg-bg-elev px-3 text-sm"
        >
          <MapPin className="size-4" strokeWidth={1.75} />
          موقعي
        </button>
        <span aria-hidden className="w-1 shrink-0" />
      </div>
      {geoNote ? <p className="text-sm text-muted">{geoNote}</p> : null}
        </>
      ) : null}

      <div className="scroller -mx-4 flex gap-2 overflow-x-auto px-4">
        {AREAS.map((item) => (
          <FilterChip key={item.id} active={area === item.name} onClick={() => setArea(item.name)}>
            {item.name}
          </FilterChip>
        ))}
        {tab === "repair" && hasRatedShop ? (
          <>
            <FilterChip active={minRating === 4} onClick={() => setMinRating(minRating === 4 ? 0 : 4)}>
              ٤ نجوم وأكثر
            </FilterChip>
            <FilterChip active={minRating === 4.5} onClick={() => setMinRating(minRating === 4.5 ? 0 : 4.5)}>
              ٤٫٥ وأكثر
            </FilterChip>
          </>
        ) : null}
        {SPECIALTIES.map((name) => (
          <FilterChip
            key={name}
            active={specialty === name}
            onClick={() => setSpecialty(specialty === name ? null : name)}
          >
            {name}
          </FilterChip>
        ))}
        <span aria-hidden className="w-1 shrink-0" />
      </div>

      {tab === "repair" ? (
      <section className="space-y-3">
        <h2 className="text-lg font-semibold">عروض النهاردة</h2>
        <p className="text-sm text-muted">أعلى خصومات الصيانة النهاردة — الخصم مكتوب قبل الطلب.</p>
        {shops != null && shops.length === 0 ? <p className="text-sm text-muted">لا توجد عروض الآن</p> : null}
        {(shops ?? []).length > 0 ? (
          <div className="scroller -mx-4 flex gap-3 overflow-x-auto px-4">
            {[...(shops ?? [])]
              .sort((a, b) => b.discount - a.discount || a.id - b.id)
              .slice(0, 8)
              .map((shop) => (
                <Link
                  key={shop.id}
                  to="/shop/$shopId"
                  params={{ shopId: String(shop.id) }}
                  className="w-40 shrink-0 overflow-hidden rounded-xl border border-line bg-bg-elev"
                >
                  {/* بانر المحل عريض — نسبة 16/10 بدل المربع عشان البانر ما يتقصش من تحت (Fixes-20). */}
                  <ShopPhoto src={shop.imageUrl} alt="" className="aspect-[16/10] w-full object-cover" />
                  <div className="space-y-1 p-3">
                    <p className="line-clamp-2 text-sm font-medium">{shop.shopName}</p>
                    <p className="text-xs text-muted">{shop.area}</p>
                    <Discount value={shop.discount} />
                  </div>
                </Link>
              ))}
            <span aria-hidden className="w-1 shrink-0" />
          </div>
        ) : null}
      </section>
      ) : null}

      {tab === "accessories" ? (
      <section className="space-y-3">
        <h2 className="text-lg font-semibold">عروض الإكسسوارات</h2>
        {shops != null && deals.length === 0 ? <p className="text-sm text-muted">لا توجد عروض الآن</p> : null}
        {deals.length > 0 ? (
          <div className="scroller -mx-4 flex gap-3 overflow-x-auto px-4">
            {deals.map((deal) => (
              <Link
                key={deal.id}
                to="/product/$productId"
                params={{ productId: String(deal.id) }}
                className="w-40 shrink-0 overflow-hidden rounded-xl border border-line bg-bg-elev"
              >
                <img src={deal.imageUrl} alt="" className="aspect-square w-full object-cover" />
                <div className="space-y-1 p-3">
                  <p className="line-clamp-2 text-sm font-medium">{deal.name}</p>
                  <p className="text-xs text-muted">{deal.shopName}</p>
                  <p className="text-sm">
                    <s className="text-subtle">{formatMoney(deal.price)}</s>{" "}
                    <span className="font-medium tabular-nums">{formatMoney(deal.discountPrice)}</span>
                  </p>
                </div>
              </Link>
            ))}
            <span aria-hidden className="w-1 shrink-0" />
          </div>
        ) : null}
      </section>
      ) : null}

      {tab === "repair" ? (
      <section className="space-y-3">
        <h2 className="text-lg font-semibold">المحلات والفنيين</h2>
        {error ? <p className="text-sm text-danger">{error}</p> : null}
        {shops == null && !error ? (
          <div className="space-y-3">
            <div className="h-24 animate-pulse rounded-xl bg-line" />
            <div className="h-24 animate-pulse rounded-xl bg-line" />
          </div>
        ) : null}
        {shops && shops.length === 0 ? <p className="text-sm text-muted">لا توجد محلات بعد</p> : null}
        {shops && shops.length > 0 && list.length === 0 ? (
          <p className="text-sm text-muted">مفيش محلات بالمواصفات دي.</p>
        ) : null}
        <ul className="space-y-3">
          {list.map((shop) => (
            <li key={shop.id} className="relative">
              <Link
                to="/shop/$shopId"
                params={{ shopId: String(shop.id) }}
                className="flex items-start gap-3 rounded-xl border border-line bg-bg-elev p-4"
              >
                <ShopPhoto src={shop.imageUrl} alt="" />
                <span className="min-w-0 flex-1">
                  <span className="flex items-start justify-between gap-2">
                    <span className="font-semibold">{shop.shopName}</span>
                    <Discount value={shop.discount} />
                  </span>
                  <span className="mt-1 block text-sm text-muted">
                    {shop.km == null ? shop.area : `${shop.area} · ${formatKm(shop.km)}`}
                  </span>
                  <span className="mt-2 block">
                    <Stars value={shop.rating} count={shop.reviewCount} />
                  </span>
                </span>
              </Link>
              {user ? (
                <button
                  type="button"
                  aria-label={favorites.includes(shop.id) ? "أزل من المفضلة" : "أضف للمفضلة"}
                  aria-pressed={favorites.includes(shop.id)}
                  onClick={() => void toggleFav(shop.id)}
                  className="absolute bottom-3 left-3 grid size-9 place-items-center rounded-full border border-line bg-bg-elev"
                >
                  <Heart
                    className={`size-5 ${favorites.includes(shop.id) ? "text-danger" : "text-muted"}`}
                    fill={favorites.includes(shop.id) ? "currentColor" : "none"}
                    strokeWidth={1.75}
                  />
                </button>
              ) : (
                <Link
                  to="/login"
                  search={{ next: safeNext("/") }}
                  aria-label="أضف للمفضلة"
                  className="absolute bottom-3 left-3 grid size-9 place-items-center rounded-full border border-line bg-bg-elev"
                >
                  <Heart className="size-5 text-muted" strokeWidth={1.75} />
                </Link>
              )}
            </li>
          ))}
        </ul>
      </section>
      ) : null}

      {tab === "accessories" ? (
      <section className="space-y-3">
        <h2 className="text-lg font-semibold">كل الإكسسوارات</h2>
        {shops != null && accessories.length === 0 ? (
          <p className="text-sm text-muted">مفيش إكسسوارات بالمواصفات دي.</p>
        ) : null}
        {accessories.length > 0 ? (
          <ul className="grid grid-cols-2 gap-3">
            {accessories.map((p) => (
              <li key={p.id} className="overflow-hidden rounded-xl border border-line bg-bg-elev">
                <Link to="/product/$productId" params={{ productId: String(p.id) }} className="block">
                  <img src={p.imageUrl} alt="" className="aspect-square w-full object-cover" />
                  <div className="space-y-1 p-3">
                    <p className="line-clamp-2 text-sm font-medium">{p.name}</p>
                    <p className="text-xs text-muted">{p.shopName}</p>
                    <p className="text-sm">
                      {p.discountPrice < p.price ? (
                        <>
                          <s className="text-subtle">{formatMoney(p.price)}</s>{" "}
                        </>
                      ) : null}
                      <span className="font-medium tabular-nums">{formatMoney(p.discountPrice)}</span>
                    </p>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        ) : null}
      </section>
      ) : null}
    </div>
  );
}

function FilterChip({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`h-10 shrink-0 rounded-md px-3 text-sm ${active ? "bg-pine text-pine-ink" : "border border-line bg-bg-elev text-ink"}`}
    >
      {children}
    </button>
  );
}
