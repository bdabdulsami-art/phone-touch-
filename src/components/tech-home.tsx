import { useEffect, useState } from "react";
import { RepairPhotosPicker } from "@/components/repair-photos";
import { ReadyEstimatePicker } from "@/components/ready-estimate";
import { Link } from "@tanstack/react-router";
import { addProduct, advanceOrder, deleteProduct, getShopStats, getTechBoard, setDiscount, type ShopStats } from "@/lib/api";
import { deleteShopPrice, listShopPrices, saveShopPrice, setRepairPrice } from "@/lib/api-pricing";
import { usePhone, leaveIfBlocked } from "@/components/phone";
import { Alert, Button, Discount, Field, TextInput } from "@/components/ui";
import { fileToJpeg } from "@/lib/image";
import {
  DISCOUNTS,
  actionLabel,
  errMsg,
  formatAppointment,
  formatMoney,
  formatWhen,
  isTerminalStatus,
  readyTimeLabel,
  statusLabel,
  techMoves,
  type OrderView,
  type Product,
  type ReadyEstimateId,
  type ShopPrice,
} from "@/lib/domain";

// لوحة آخر مرة اتحملت للمحل ده: بتفضل في الذاكرة طول الجلسة، فالرجوع
// للرئيسية في وضع المحل يعرض الطلبات فورًا من غير هيكل التحميل،
// والبيانات بتتحدث في الخلفية. المفتاح هو id المحل عشان لوحة محل
// ما تظهرش لمحل تاني لو اتبدل الحساب من غير إعادة تحميل.
let cachedBoard: { shopId: number; orders: OrderView[]; products: Product[] } | null = null;
let cachedStats: { shopId: number; stats: ShopStats } | null = null;

export function TechHome() {
  const { profile, refresh } = usePhone();
  const shop = profile.shop;
  const open = shop?.merchantStatus === "active";
  const [tab, setTab] = useState<"orders" | "discount" | "products" | "prices" | "stats">("orders");
  const [orders, setOrders] = useState<OrderView[] | null>(() =>
    cachedBoard && cachedBoard.shopId === shop?.id ? cachedBoard.orders : null,
  );
  const [products, setProducts] = useState<Product[]>(() =>
    cachedBoard && cachedBoard.shopId === shop?.id ? cachedBoard.products : [],
  );
  const [prices, setPrices] = useState<ShopPrice[]>([]);
  const [stats, setStats] = useState<ShopStats | null>(() =>
    cachedStats && cachedStats.shopId === shop?.id ? cachedStats.stats : null,
  );
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function load() {
    const data = await getTechBoard();
    if (shop?.id != null)
      cachedBoard = { shopId: shop.id, orders: data.orders, products: data.products };
    setOrders(data.orders);
    setProducts(data.products);
  }

  async function loadPrices() {
    if (!shop?.id) return;
    try {
      const data = await listShopPrices({ data: shop.id });
      setPrices(data.prices);
    } catch (e) {
      if (await leaveIfBlocked(e)) return;
      setError(errMsg(e));
    }
  }

  async function loadStats() {
    try {
      const data = await getShopStats();
      if (shop?.id != null) cachedStats = { shopId: shop.id, stats: data };
      setStats(data);
    } catch (e) {
      if (await leaveIfBlocked(e)) return;
      setError(errMsg(e));
    }
  }

  useEffect(() => {
    if (!open) return;
    let cancel = false;
    getTechBoard()
      .then((data) => {
        if (cancel) return;
        if (shop?.id != null)
          cachedBoard = { shopId: shop.id, orders: data.orders, products: data.products };
        setOrders(data.orders);
        setProducts(data.products);
        void loadPrices();
        void loadStats();
      })
      .catch(async (e) => {
        if (cancel) return;
        if (await leaveIfBlocked(e)) return;
        setError(errMsg(e));
      });
    return () => {
      cancel = true;
    };
  }, [open]);

  if (!shop) return null;
  if (shop.merchantStatus === "pending") {
    return (
      <div className="rise space-y-5">
        <div className="space-y-2">
          <h1 className="text-2xl font-semibold">{shop.shopName}</h1>
          <p className="text-sm font-medium">طلبك قيد المراجعة</p>
          <p className="text-sm text-muted">
            نراجع طلبك عادةً خلال 24 ساعة وسنُعلمك عند القبول، وبعدها تضيف موقعك وصورتك وخدماتك.
          </p>
        </div>
        <section className="space-y-2 rounded-xl border border-line bg-bg-elev p-4">
          <h2 className="font-semibold">بيانات محلك</h2>
          <p className="text-sm text-muted">{shop.area}</p>
          <p className="text-sm">{shop.address}</p>
          <p className="text-sm" dir="ltr">
            {shop.phone}
          </p>
          <p className="text-sm">الخصم اللي اخترته: {shop.discount}%</p>
        </section>
        <section className="space-y-3 rounded-xl border border-line bg-bg-elev p-4">
          <h2 className="font-semibold">إيه اللي يحصل دلوقتي؟</h2>
          <ol className="list-decimal space-y-2 pr-5 text-sm leading-7 text-muted">
            <li>فريق لمسة بيراجع طلبك وكود الدعوة، عادةً خلال 24 ساعة.</li>
            <li>
              بعد القبول، كمّل بيانات المحل من{" "}
              <Link to="/account" className="font-medium text-pine underline">
                حسابي
              </Link>
              : الصورة والموقع على الخريطة.
            </li>
            <li>بعد كده ضيف الإكسسوارات من تبويب "الإكسسوارات" هنا، وظبط نسبة الخصم.</li>
            <li>لما يوصلك أول طلب، هتقدر تقبله، وتحدد سعر الإصلاح والعميل يوافق عليه قبل ما تبدأ.</li>
          </ol>
        </section>
      </div>
    );
  }
  if (shop.merchantStatus === "suspended") {
    return (
      <div className="rise space-y-2">
        <h1 className="text-2xl font-semibold">{shop.shopName}</h1>
        <p className="text-sm">المحل موقوف. تقدر تشوف المستحقات فقط.</p>
        <p className="text-sm font-medium">
          {shop.dues == null ? "المستحقات غير متاحة حالياً" : `المستحقات: ${formatMoney(shop.dues)}`}
        </p>
      </div>
    );
  }
  if (shop.merchantStatus !== "active") return null;

  return (
    <div className="rise space-y-5">
      <div>
        <h1 className="text-2xl font-semibold">{shop.shopName}</h1>
        <p className="mt-1 text-sm text-muted">
          {shop.area} · الخصم الحالي {shop.discount}%
        </p>
      </div>
      <div className="grid grid-cols-4 gap-2 text-center">
        <Stat label="الطلبات" value={orders == null ? "…" : String(orders.length)} />
        <Stat
          label="جديدة"
          value={orders == null ? "…" : String(orders.filter((o) => o.status === "pending").length)}
        />
        <Stat
          label="مكتملة"
          value={orders == null ? "…" : String(orders.filter((o) => o.status === "completed").length)}
        />
        <Stat label="الإكسسوارات" value={String(products.length)} />
      </div>
      <div className="scroller -mx-4 flex gap-2 overflow-x-auto px-4">
        {(
          [
            ["orders", "الطلبات"],
            ["discount", "الخصم"],
            ["products", "الإكسسوارات"],
            ["prices", "الأسعار"],
            ["stats", "الإحصائيات"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            aria-pressed={tab === id}
            onClick={() => setTab(id)}
            className={`h-10 shrink-0 rounded-md px-3 text-sm font-medium ${tab === id ? "bg-pine text-pine-ink" : "border border-line bg-bg-elev"}`}
          >
            {label}
          </button>
        ))}
        <span aria-hidden className="w-1 shrink-0" />
      </div>
      <Alert>{error}</Alert>
      {tab === "orders" ? (
        <OrderList
          orders={orders}
          busy={busy}
          onAct={async (orderId, next, repairImages) => {
            setBusy(true);
            setError("");
            try {
              await advanceOrder({ data: { orderId, next, repairImages } });
              await load();
              await loadStats();
            } catch (e) {
              if (await leaveIfBlocked(e)) return;
              setError(errMsg(e));
            } finally {
              setBusy(false);
            }
          }}
          onPrice={async (orderId, price, estimate) => {
            setBusy(true);
            setError("");
            try {
              await setRepairPrice({ data: { orderId, price, readyEstimate: estimate } });
              await load();
              await loadStats();
            } catch (e) {
              if (await leaveIfBlocked(e)) return;
              setError(errMsg(e));
            } finally {
              setBusy(false);
            }
          }}
        />
      ) : null}
      {tab === "discount" ? (
        <DiscountPanel
          current={shop.discount}
          busy={busy}
          onSave={async (value) => {
            setBusy(true);
            setError("");
            try {
              await setDiscount({ data: value });
              await refresh();
            } catch (e) {
              if (await leaveIfBlocked(e)) return;
              setError(errMsg(e));
            } finally {
              setBusy(false);
            }
          }}
        />
      ) : null}
      {tab === "prices" ? (
        <ShopPricesPanel
          prices={prices}
          busy={busy}
          onChange={async (fn) => {
            setBusy(true);
            setError("");
            try {
              await fn();
              await loadPrices();
            } catch (e) {
              if (await leaveIfBlocked(e)) return;
              setError(errMsg(e));
            } finally {
              setBusy(false);
            }
          }}
        />
      ) : null}
      {tab === "products" ? (
        <ProductsPanel
          products={products}
          busy={busy}
          onChange={async (fn) => {
            setBusy(true);
            setError("");
            try {
              await fn();
              await load();
            } catch (e) {
              if (await leaveIfBlocked(e)) return;
              setError(errMsg(e));
            } finally {
              setBusy(false);
            }
          }}
        />
      ) : null}
      {tab === "stats" ? <StatsPanel stats={stats} /> : null}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0 rounded-xl border border-line bg-bg-elev px-2 py-3">
      <p className="text-lg font-semibold tabular-nums">{value}</p>
      <p className="break-words text-xs text-muted">{label}</p>
    </div>
  );
}

function StatsPanel({ stats }: { stats: ShopStats | null }) {
  if (stats == null) return <div className="h-28 animate-pulse rounded-xl bg-line" />;
  return (
    <div className="space-y-4">
      {stats.totalOrders === 0 ? (
        <p className="text-sm text-muted">لسه مفيش طلبات. الأرقام هنا بتتحدث مع كل طلب جديد.</p>
      ) : null}
      <div className="grid grid-cols-4 gap-2 text-center">
        <Stat label="كل الطلبات" value={String(stats.totalOrders)} />
        <Stat label="مكتملة" value={String(stats.completedOrders)} />
        <Stat label="جديدة" value={String(stats.pendingOrders)} />
        <Stat label="ملغاة" value={String(stats.cancelledOrders)} />
      </div>
      <div className="grid grid-cols-2 gap-2 text-center">
        <Stat label="طلبات إكسسوارات" value={String(stats.accessoryOrders)} />
        <Stat label="طلبات صيانة" value={String(stats.repairOrders)} />
      </div>
      <section className="space-y-2 rounded-xl border border-line bg-bg-elev p-4">
        <h2 className="font-semibold">إجمالي قيمة الطلبات المكتملة</h2>
        <p className="text-lg font-semibold tabular-nums">{formatMoney(stats.totalRevenue)}</p>
        <p className="text-sm text-muted">
          دي قيمة الطلبات مش الربح: سعر الإكسسوارات + سعر الإصلاح اللي حددته، من غير الدليفري. طلب
          الصيانة بيتحسب بس بعد ما تحدد سعره.
        </p>
      </section>
      <section className="space-y-2 rounded-xl border border-line bg-bg-elev p-4">
        <h2 className="font-semibold">التقييم</h2>
        {stats.rating == null ? (
          <p className="text-sm text-muted">لسه مفيش تقييمات.</p>
        ) : (
          <p className="text-sm">
            <span className="text-lg font-semibold tabular-nums">{stats.rating} من 5</span>
            <span className="text-muted"> · عدد التقييمات: {stats.reviewCount}</span>
          </p>
        )}
      </section>
    </div>
  );
}

export function OrderList({
  orders,
  busy,
  onAct,
  onPrice,
}: {
  orders: OrderView[] | null;
  busy: boolean;
  onAct: (id: number, next: string, repairImages?: string[]) => Promise<void>;
  onPrice: (id: number, price: number, estimate?: ReadyEstimateId) => Promise<void>;
}) {
  // تبويب الطلبات للمحل زي العميل: «الحالية» (لسه مفتوحة) و«السابقة»
  // (المكتملة + الملغية + المرفوضة) — فلتر على نفس البيانات.
  const [tab, setTab] = useState<"current" | "previous">("current");
  if (orders == null) return <div className="h-28 animate-pulse rounded-xl bg-line" />;
  if (!orders.length) return <p className="text-sm text-muted">لسه مفيش طلبات. لما عميل يطلب صيانة أو إكسسوار، هيظهر هنا.</p>;
  const currentOrders = orders.filter((o) => !isTerminalStatus(o.status));
  const previousOrders = orders.filter((o) => isTerminalStatus(o.status));
  const shown = tab === "current" ? currentOrders : previousOrders;
  return (
    <div className="space-y-3">
      <div className="flex gap-2" role="tablist" aria-label="تصنيف الطلبات">
        {(
          [
            ["current", `الحالية (${currentOrders.length})`],
            ["previous", `السابقة (${previousOrders.length})`],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            onClick={() => setTab(id)}
            className={`h-10 flex-1 rounded-md px-3 text-sm font-medium ${tab === id ? "bg-pine text-pine-ink" : "border border-line bg-bg-elev"}`}
          >
            {label}
          </button>
        ))}
      </div>
      {shown.length === 0 ? (
        <p className="text-sm text-muted">
          {tab === "current" ? "مفيش طلبات حالية." : "مفيش طلبات سابقة — الطلبات المكتملة والملغية هتظهر هنا."}
        </p>
      ) : null}
    <ul className="space-y-3">
      {shown.map((order) => {
        const moves = techMoves(order.serviceType, order.status, order.kind);
        return (
          <li
            key={order.id}
            className={`space-y-3 rounded-xl border p-4 ${order.status === "pending" ? "border-pine bg-bg-elev" : "border-line bg-bg-elev"}`}
          >
            <div className="flex gap-3">
              {order.deviceImage ? (
                <img src={order.deviceImage} alt="" className="size-16 rounded-md object-cover" />
              ) : (
                <span className="grid size-16 place-items-center rounded-md bg-bg text-xs text-muted">
                  {order.kind === "accessory" ? "منتج" : "بدون صورة"}
                </span>
              )}
              <div className="min-w-0">
                <p className="font-semibold">{order.kind === "accessory" ? order.productName : "صيانة"}</p>
                <p className="text-sm text-muted">
                  {order.clientName}
                  {order.kind === "repair" && order.deviceBrand ? ` · ${order.deviceBrand} ${order.deviceModel}` : ""}
                  {order.kind === "accessory" && order.quantity > 1 ? ` · الكمية ${order.quantity}` : ""}
                  {order.clientArea ? ` · ${order.clientArea}` : ""}
                  {` · ${order.serviceType === "delivery" ? "دليفري" : "حضور للمحل"}`}
                </p>
                {order.kind === "repair" ? <p className="mt-1 text-sm">{order.problem}</p> : null}
                {order.kind === "repair" && order.appointmentDay ? (
                  <p className="mt-1 text-sm font-medium">الموعد المحجوز: {formatAppointment(order.appointmentDay, order.appointmentTime)}</p>
                ) : null}
              </div>
            </div>
            <p className="text-sm font-medium">
              {statusLabel(order.status, order.kind)}
              {order.status === "pending" ? (
                <span className="mr-2 inline-flex h-7 items-center rounded-md bg-pine px-2 text-xs font-medium text-pine-ink">
                  جديد
                </span>
              ) : null}
            </p>
            {order.kind === "repair" && order.expectedReadyAt ? (
              <p className="text-sm text-pine">{readyTimeLabel(order.expectedReadyAt)}</p>
            ) : null}
            <p className="text-xs text-subtle">{formatWhen(order.createdAt)}</p>
            {order.kind === "repair" && (order.status === "accepted" || order.status === "courier_pickup") ? (
              <PriceForm busy={busy} onSubmit={(price, estimate) => void onPrice(order.id, price, estimate)} />
            ) : null}
            {order.kind === "repair" && order.status === "price_set" ? (
              <p className="text-sm text-muted">
                سعر الإصلاح:{" "}
                <span className="font-semibold tabular-nums">
                  {order.price != null ? formatMoney(order.price) : "—"}
                </span>{" "}
                — في انتظار موافقة العميل.
              </p>
            ) : null}
            {order.kind === "repair" && order.status === "repairing" ? (
              <RepairDoneBox order={order} onAct={onAct} disabled={busy} />
            ) : null}
            <div className="flex flex-wrap gap-2">
              {moves
                .filter((next) => !(order.status === "repairing" && (next === "courier_return" || next === "ready")))
                .map((next) => (
                  <Button
                    key={next}
                    variant={next === "rejected" ? "danger" : "primary"}
                    disabled={busy}
                    onClick={() => void onAct(order.id, next)}
                  >
                    {actionLabel(order.serviceType, next, order.kind)}
                  </Button>
                ))}
              <Link
                to="/orders/$orderId"
                params={{ orderId: String(order.id) }}
                className="inline-flex h-11 items-center rounded-md border border-line px-4 text-sm"
              >
                التفاصيل
              </Link>
            </div>
          </li>
        );
      })}
    </ul>
    </div>
  );
}

function PriceForm({ busy, onSubmit }: { busy: boolean; onSubmit: (price: number, estimate?: ReadyEstimateId) => void }) {
  const [value, setValue] = useState("");
  const [estimate, setEstimate] = useState<ReadyEstimateId>("later");
  const [error, setError] = useState("");
  return (
    <form
      className="space-y-2 rounded-lg border border-line bg-bg p-3"
      onSubmit={(e) => {
        e.preventDefault();
        const price = Math.round(Number(value));
        if (!Number.isFinite(price) || price < 1) {
          setError("اكتب سعر صحيح أكبر من صفر.");
          return;
        }
        setError("");
        onSubmit(price, estimate);
      }}
    >
      <Field label="سعر الإصلاح (جنيه)">
        <TextInput
          inputMode="numeric"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder="مثال: 350"
          required
        />
      </Field>
      <ReadyEstimatePicker value={estimate} onChange={setEstimate} disabled={busy} />
      {error ? <p className="text-sm text-danger">{error}</p> : null}
      <Button type="submit" disabled={busy}>
        ابعت السعر للعميل
      </Button>
    </form>
  );
}

function RepairDoneBox({
  order,
  onAct,
  disabled,
}: {
  order: OrderView;
  onAct: (orderId: number, next: string, repairImages?: string[]) => Promise<void>;
  disabled: boolean;
}) {
  const next = techMoves(order.serviceType, order.status, order.kind).find((m) => m === "courier_return" || m === "ready");
  const [urls, setUrls] = useState<string[]>([]);
  if (!next) return null;
  return (
    <div className="space-y-2 rounded-xl border border-line bg-bg-elev p-3">
      <p className="text-sm font-semibold">إنهاء الإصلاح</p>
      <RepairPhotosPicker orderId={order.id} urls={urls} onChange={setUrls} disabled={disabled} />
      <Button disabled={disabled || !urls.length} onClick={() => void onAct(order.id, next, urls)}>
        {actionLabel(order.serviceType, next, order.kind)}
      </Button>
      {!urls.length ? (
        <p className="text-xs text-muted">لازم صورة واحدة على الأقل للجهاز بعد الإصلاح قبل إنهاء الصيانة.</p>
      ) : null}
    </div>
  );
}

function DiscountPanel({
  current,
  busy,
  onSave,
}: {
  current: number;
  busy: boolean;
  onSave: (value: number) => Promise<void>;
}) {
  return (
    <section className="space-y-3 rounded-xl border border-line bg-bg-elev p-4">
      <h2 className="font-semibold">نسبة الخصم على الصيانة</h2>
      <p className="text-sm text-muted">العميل يشوف النسبة قبل ما يأكد الطلب. الخصم على أجرة الإصلاح، مش على قطعة الغيار إلا لو اتفقتم.</p>
      <div className="flex flex-wrap gap-2">
        {DISCOUNTS.map((n) => (
          <button
            key={n}
            type="button"
            disabled={busy}
            onClick={() => void onSave(n)}
            className={`h-11 rounded-md px-4 text-sm font-medium ${n === current ? "bg-pine text-pine-ink" : "border border-line bg-bg"}`}
          >
            {n}%
          </button>
        ))}
      </div>
      <Discount value={current} />
    </section>
  );
}

function ProductsPanel({
  products,
  busy,
  onChange,
}: {
  products: Product[];
  busy: boolean;
  onChange: (fn: () => Promise<void>) => Promise<void>;
}) {
  const [name, setName] = useState("");
  const [price, setPrice] = useState("");
  const [discountPrice, setDiscountPrice] = useState("");
  const [image, setImage] = useState("");

  return (
    <div className="space-y-4">
      <form
        className="space-y-3 rounded-xl border border-line bg-bg-elev p-4"
        onSubmit={(e) => {
          e.preventDefault();
          void onChange(async () => {
            await addProduct({
              data: { name, price: Number(price), discountPrice: Number(discountPrice), image },
            });
            setName("");
            setPrice("");
            setDiscountPrice("");
            setImage("");
          });
        }}
      >
        <h2 className="font-semibold">منتج جديد</h2>
        <Field label="الاسم">
          <TextInput value={name} onChange={(e) => setName(e.target.value)} required />
        </Field>
        <div className="grid grid-cols-2 gap-2">
          <Field label="السعر">
            <TextInput inputMode="numeric" value={price} onChange={(e) => setPrice(e.target.value)} required />
          </Field>
          <Field label="بعد الخصم">
            <TextInput
              inputMode="numeric"
              value={discountPrice}
              onChange={(e) => setDiscountPrice(e.target.value)}
              required
            />
          </Field>
        </div>
        <Field label="صورة المنتج">
          <input
            type="file"
            accept="image/*"
            className="block w-full text-sm"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (!file) return;
              void fileToJpeg(file).then(setImage);
            }}
          />
        </Field>
        {image ? <img src={image} alt="" className="h-24 w-24 rounded-md object-cover" /> : null}
        <Button type="submit" disabled={busy || !image}>
          إضافة المنتج
        </Button>
      </form>
      <ul className="space-y-3">
        {products.map((product) => (
          <li key={product.id} className="flex items-center gap-3 rounded-xl border border-line bg-bg-elev p-3">
            <img src={product.imageUrl} alt="" className="size-16 rounded-md object-cover" />
            <div className="min-w-0 flex-1">
              <p className="font-medium">{product.name}</p>
              <p className="text-sm tabular-nums">
                <s className="text-subtle">{formatMoney(product.price)}</s> {formatMoney(product.discountPrice)}
              </p>
            </div>
            <Button variant="danger" disabled={busy} onClick={() => void onChange(async () => { await deleteProduct({ data: product.id }); })}>
              حذف
            </Button>
          </li>
        ))}
      </ul>
    </div>
  );
}

function ShopPricesPanel({
  prices,
  busy,
  onChange,
}: {
  prices: ShopPrice[];
  busy: boolean;
  onChange: (fn: () => Promise<void>) => Promise<void>;
}) {
  const [label, setLabel] = useState("");
  const [price, setPrice] = useState("");

  return (
    <div className="space-y-4">
      <form
        className="space-y-3 rounded-xl border border-line bg-bg-elev p-4"
        onSubmit={(e) => {
          e.preventDefault();
          void onChange(async () => {
            await saveShopPrice({ data: { label, minPrice: Number(price) } });
            setLabel("");
            setPrice("");
          });
        }}
      >
        <h2 className="font-semibold">أسعار استرشادية</h2>
        <p className="text-sm text-muted">
          الأسعار دي استرشادية وبتبدأ من السعر اللي تكتبه، والسعر النهائي بيتحدد بعد المعاينة. عشان تعدّل سعر
          خدمة، اكتب نفس الاسم بسعر جديد.
        </p>
        <Field label="اسم الخدمة">
          <TextInput value={label} onChange={(e) => setLabel(e.target.value)} placeholder="مثال: تغيير شاشة" required />
        </Field>
        <Field label="تبدأ من (جنيه)">
          <TextInput inputMode="numeric" value={price} onChange={(e) => setPrice(e.target.value)} placeholder="مثال: 500" required />
        </Field>
        <Button type="submit" disabled={busy}>
          حفظ السعر
        </Button>
      </form>
      {prices.length === 0 ? (
        <p className="text-sm text-muted">لسه مفيش أسعار استرشادية. ضيف أول خدمة وسعرها المبدئي.</p>
      ) : null}
      <ul className="space-y-3">
        {prices.map((item) => (
          <li key={item.id} className="flex items-center gap-3 rounded-xl border border-line bg-bg-elev p-3">
            <div className="min-w-0 flex-1">
              <p className="font-medium">{item.label}</p>
              <p className="text-sm tabular-nums">تبدأ من {formatMoney(item.minPrice)}</p>
            </div>
            <Button variant="danger" disabled={busy} onClick={() => void onChange(async () => { await deleteShopPrice({ data: item.id }); })}>
              حذف
            </Button>
          </li>
        ))}
      </ul>
    </div>
  );
}
