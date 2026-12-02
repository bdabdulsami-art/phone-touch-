import { useEffect, useState } from "react";
import { Link, createFileRoute } from "@tanstack/react-router";
import { ChevronRight, MapPin } from "lucide-react";
import { getShop } from "@/lib/api";
import { listShopPrices } from "@/lib/api-pricing";
import { Shell } from "@/components/phone";
import { Discount, PhoneActions, ShopPhoto, Stars } from "@/components/ui";
import { DirectionsLink, GoogleMapEmbed } from "@/components/pin-map";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import { safeNext } from "@/lib/return-path";
import { errMsg, formatMoney, formatWhen, type Product, type Review, type Shop, type ShopPrice } from "@/lib/domain";

export const Route = createFileRoute("/shop/$shopId")({ component: ShopPage });

function ShopPage() {
  return (
    <Shell>
      <ShopBody />
    </Shell>
  );
}

function ShopBody() {
  const { shopId } = Route.useParams();
  const [shop, setShop] = useState<Shop | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [prices, setPrices] = useState<ShopPrice[]>([]);
  const [error, setError] = useState("");
  const [mapShown, setMapShown] = useState(true);

  useEffect(() => {
    let cancel = false;
    getShop({ data: Number(shopId) })
      .then((data) => {
        if (cancel) return;
        setShop(data.shop);
        setProducts(data.products);
        setReviews(data.reviews);
      })
      .catch((e) => {
        if (!cancel) setError(errMsg(e));
      });
    listShopPrices({ data: Number(shopId) })
      .then((data) => {
        if (cancel) return;
        setPrices(data.prices);
      })
      .catch(() => {
        if (!cancel) setPrices([]);
      });
    return () => {
      cancel = true;
    };
  }, [shopId]);

  if (error) return <p className="text-sm text-danger">{error}</p>;
  if (!shop) return <div className="h-40 animate-pulse rounded-xl bg-line" />;

  return (
    <div className="rise space-y-6">
      <Link to="/" className="inline-flex items-center gap-1 text-sm text-muted">
        <ChevronRight className="size-4" />
        المحلات
      </Link>
      <header className="space-y-3">
        <ShopPhoto src={shop.imageUrl} alt={shop.shopName} className="h-44 w-full rounded-xl object-cover" />
        <div className="flex items-start justify-between gap-3">
          <h1 className="text-2xl font-semibold">{shop.shopName}</h1>
          <Discount value={shop.discount} />
        </div>
        <p className="text-sm text-muted">{shop.area}</p>
        <p className="text-sm">{shop.address}</p>
        {shop.workingHours ? (
          <p className="text-sm">مواعيد العمل: {shop.workingHours}</p>
        ) : (
          <p className="text-sm text-muted">المحل لم يحدد مواعيد العمل بعد.</p>
        )}
        {shop.specialties.length ? (
          <ul className="flex flex-wrap gap-2">
            {shop.specialties.map((item) => (
              <li key={item} className="rounded-md border border-line bg-bg-elev px-2 py-1 text-xs font-medium">
                {item}
              </li>
            ))}
          </ul>
        ) : null}
        {shop.located ? (
          <div className="space-y-2">
            <button
              type="button"
              onClick={() => setMapShown((v) => !v)}
              className="inline-flex items-center gap-1 text-sm font-medium text-pine"
            >
              <MapPin className="size-4" strokeWidth={1.75} />
              {mapShown ? "إخفاء الخريطة" : "إظهار الخريطة"}
            </button>
            {mapShown ? (
              <GoogleMapEmbed lat={shop.lat} lng={shop.lng} title={`خريطة ${shop.shopName}`} />
            ) : null}
            <DirectionsLink lat={shop.lat} lng={shop.lng} />
          </div>
        ) : (
          <p className="text-sm text-muted">المحل لم يحدد موقعه بعد</p>
        )}
        <Stars value={shop.rating} count={shop.reviewCount} />
        <p className="text-sm">{shop.about}</p>
        <PhoneActions phone={shop.phone} whatsappOnly />
        {shop.isDemo ? (
          <p className="rounded-lg border border-line bg-bg-elev p-3 text-sm text-muted">
            محل تجريبي عشان تجرب الطلب. بعد التأكيد تقدر تحرّك خطوات التتبع بنفسك.
          </p>
        ) : null}
      </header>
      <OrderLink shopId={shop.id} className="inline-flex h-11 w-full items-center justify-center rounded-md bg-pine text-sm font-medium text-pine-ink">
        اطلب صيانة
      </OrderLink>
      <section className="space-y-3">
        <h2 className="text-lg font-semibold">أسعار استرشادية</h2>
        {prices.length === 0 ? (
          <p className="text-sm text-muted">الأسعار بعد المعاينة.</p>
        ) : (
          <>
            <ul className="space-y-2">
              {prices.map((item) => (
                <li key={item.id} className="flex items-center justify-between gap-3 rounded-xl border border-line bg-bg-elev p-3">
                  <p className="text-sm font-medium">{item.label}</p>
                  <p className="text-sm tabular-nums">تبدأ من {formatMoney(item.minPrice)}</p>
                </li>
              ))}
            </ul>
            <p className="text-xs text-muted">الأسعار استرشادية، والسعر النهائي بعد المعاينة.</p>
          </>
        )}
      </section>
      <section className="space-y-3">
        <h2 className="text-lg font-semibold">من شغل المحل</h2>
        {shop.workPhotos.length === 0 ? (
          <p className="text-sm text-muted">المحل لم يضف صور من شغله بعد.</p>
        ) : (
          <div className="grid grid-cols-2 gap-2">
            {shop.workPhotos.map((src, i) => (
              <img key={`${src}-${i}`} src={src} alt="من شغل المحل" className="h-44 w-full rounded-xl object-cover" />
            ))}
          </div>
        )}
      </section>
      <section className="space-y-3">
        <h2 className="text-lg font-semibold">الإكسسوارات</h2>
        {products.length === 0 ? <p className="text-sm text-muted">مفيش منتجات معروضة دلوقتي.</p> : null}
        <ul className="grid grid-cols-2 gap-3">
          {products.map((product) => (
            <li key={product.id} className="overflow-hidden rounded-xl border border-line bg-bg-elev">
              <Link to="/product/$productId" params={{ productId: String(product.id) }}>
                <img src={product.imageUrl} alt="" className="aspect-square w-full object-cover" />
                <div className="space-y-2 p-3">
                  <p className="text-sm font-medium">{product.name}</p>
                  <p className="text-sm tabular-nums">
                    <s className="text-subtle">{formatMoney(product.price)}</s>{" "}
                    <span className="font-medium">{formatMoney(product.discountPrice)}</span>
                  </p>
                </div>
              </Link>
              <div className="px-3 pb-3">
                <OrderLink
                  shopId={shop.id}
                  productId={product.id}
                  className="inline-flex h-10 w-full items-center justify-center rounded-md border border-line text-sm"
                >
                  اطلبه
                </OrderLink>
              </div>
            </li>
          ))}
        </ul>
      </section>
      <section className="space-y-3">
        <h2 className="text-lg font-semibold">آراء العملاء</h2>
        {shop.rating != null ? (
          <p className="text-sm text-muted">
            متوسط التقييم {shop.rating.toFixed(1)} من 5 ({shop.reviewCount})
          </p>
        ) : null}
        {reviews.length === 0 ? (
          <p className="text-sm text-muted">لسه مفيش آراء من العملاء. بعد أول صيانة هتظهر التقييمات هنا.</p>
        ) : null}
        <ul className="space-y-3">
          {reviews.map((review) => (
            <li key={review.id} className="rounded-xl border border-line bg-bg-elev p-4">
              <div className="flex items-center justify-between gap-2">
                <p className="font-medium">{review.authorName}</p>
                <Stars value={review.stars} />
              </div>
              <p className="mt-2 text-sm">{review.comment}</p>
              <p className="mt-2 text-xs text-subtle">{formatWhen(review.createdAt)}</p>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function OrderLink({
  shopId,
  productId,
  className,
  children,
}: {
  shopId: number;
  productId?: number;
  className: string;
  children: string;
}) {
  const { user, isPending } = useCurrentUserState();
  const next = safeNext(
    productId == null ? `/order/new?shop=${shopId}` : `/order/new?shop=${shopId}&product=${productId}`,
  );
  if (!isPending && !user) {
    return (
      <Link to="/login" search={{ next }} className={className}>
        {children}
      </Link>
    );
  }
  return (
    <Link
      to="/order/new"
      search={productId == null ? { shop: shopId } : { shop: shopId, product: productId }}
      className={className}
    >
      {children}
    </Link>
  );
}
