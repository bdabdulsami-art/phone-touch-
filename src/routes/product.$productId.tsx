import { useEffect, useState } from "react";
import { Link, createFileRoute } from "@tanstack/react-router";
import { ChevronRight } from "lucide-react";
import { getProduct } from "@/lib/api-product";
import { Shell } from "@/components/phone";
import { Discount, ShopPhoto, Stars } from "@/components/ui";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import { safeNext } from "@/lib/return-path";
import { errMsg, formatMoney, type Product, type Shop } from "@/lib/domain";

export const Route = createFileRoute("/product/$productId")({
  component: ProductPage,
});

function ProductPage() {
  return (
    <Shell>
      <ProductBody />
    </Shell>
  );
}

function ProductBody() {
  const { productId } = Route.useParams();
  const [product, setProduct] = useState<Product | null>(null);
  const [shop, setShop] = useState<Shop | null>(null);
  const [others, setOthers] = useState<Product[]>([]);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancel = false;
    getProduct({ data: Number(productId) })
      .then((data) => {
        if (cancel) return;
        setProduct(data.product);
        setShop(data.shop);
        setOthers(data.others);
      })
      .catch((e) => {
        if (!cancel) setError(errMsg(e));
      });
    return () => {
      cancel = true;
    };
  }, [productId]);

  if (error) return <p className="text-sm text-danger">{error}</p>;
  if (!product || !shop) return <div className="h-40 animate-pulse rounded-xl bg-line" />;

  return (
    <div className="rise space-y-6">
      <Link to="/shop/$shopId" params={{ shopId: String(shop.id) }} className="inline-flex items-center gap-1 text-sm text-muted">
        <ChevronRight className="size-4" />
        {shop.shopName}
      </Link>

      <div className="space-y-3">
        <img src={product.imageUrl} alt={product.name} className="aspect-square w-full rounded-xl border border-line object-cover" />
        <h1 className="text-2xl font-semibold">{product.name}</h1>
        <p className="text-lg tabular-nums">
          {product.discountPrice < product.price ? (
            <>
              <s className="text-subtle">{formatMoney(product.price)}</s>{" "}
              <span className="font-semibold">{formatMoney(product.discountPrice)}</span>
            </>
          ) : (
            <span className="font-semibold">{formatMoney(product.price)}</span>
          )}
        </p>
        <OrderLink
          shopId={shop.id}
          productId={product.id}
          className="inline-flex h-11 w-full items-center justify-center rounded-md bg-pine text-sm font-medium text-pine-ink"
        >
          اطلبه
        </OrderLink>
      </div>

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
          <span className="mt-1 block text-sm text-muted">{shop.area}</span>
          <span className="mt-2 block">
            <Stars value={shop.rating} count={shop.reviewCount} />
          </span>
        </span>
      </Link>

      {others.length > 0 ? (
        <section className="space-y-3">
          <h2 className="text-lg font-semibold">منتجات تانية من نفس المحل</h2>
          <ul className="grid grid-cols-2 gap-3">
            {others.map((other) => (
              <li key={other.id} className="overflow-hidden rounded-xl border border-line bg-bg-elev">
                <Link to="/product/$productId" params={{ productId: String(other.id) }}>
                  <img src={other.imageUrl} alt="" className="aspect-square w-full object-cover" />
                  <div className="space-y-1 p-3">
                    <p className="line-clamp-2 text-sm font-medium">{other.name}</p>
                    <p className="text-sm tabular-nums">
                      <s className="text-subtle">{formatMoney(other.price)}</s>{" "}
                      <span className="font-medium">{formatMoney(other.discountPrice)}</span>
                    </p>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}

/** نفس OrderLink الموجود في صفحة المحل: للضيف يروح /login، وللمسجل يروح نموذج الطلب. */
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
  const next = safeNext(`/order/new?shop=${shopId}&product=${productId}`);
  if (!isPending && !user) {
    return (
      <Link to="/login" search={{ next }} className={className}>
        {children}
      </Link>
    );
  }
  return (
    <Link to="/order/new" search={{ shop: shopId, product: productId }} className={className}>
      {children}
    </Link>
  );
}
