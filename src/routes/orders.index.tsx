import { useEffect, useState } from "react";
import { Link, createFileRoute } from "@tanstack/react-router";
import { advanceOrder, getTechBoard, listMyOrders } from "@/lib/api";
import { setRepairPrice } from "@/lib/api-pricing";
import { Gate, Shell, leaveIfBlocked, usePhone } from "@/components/phone";
import { OrderList } from "@/components/tech-home";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import { errMsg, formatWhen, isTerminalStatus, readyTimeLabel, statusLabel, type OrderView, type ReadyEstimateId } from "@/lib/domain";

export const Route = createFileRoute("/orders/")({ component: OrdersPage });

function OrdersPage() {
  return (
    <Gate>
      <Shell>
        <OrdersBody />
      </Shell>
    </Gate>
  );
}

// آخر طلبات اتحملت للمستخدم ده وفي الوضع ده: بتفضل في الذاكرة طول الجلسة، فالرجوع
// لتبويب «طلباتي» يعرض الطلبات فورًا من غير هيكل التحميل، والبيانات
// بتتحدث في الخلفية. المفتاح هو id المستخدم + الوضع (عميل/محل) عشان طلبات
// وضع ما تظهرش في الوضع التاني، وطلبات مستخدم ما تظهرش لمستخدم تاني لو
// اتبدل الحساب من غير إعادة تحميل.
let cachedOrders: { userId: string | null; mode: string; rows: OrderView[] } | null = null;

function OrdersBody() {
  const { mode, profile } = usePhone();
  const { user } = useCurrentUserState();
  const userId = user?.id ?? null;
  const [orders, setOrders] = useState<OrderView[] | null>(() =>
    cachedOrders !== null && cachedOrders.userId === userId && cachedOrders.mode === mode
      ? cachedOrders.rows
      : null,
  );
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  // تبويب الطلبات: «الحالي» (كل اللي لسه مفتوح) هو الافتراضي، و«السابقة»
  // (المكتملة + الملغية + المرفوضة) تبويب جنبه — فلتر على نفس البيانات.
  const [tab, setTab] = useState<"current" | "previous">("current");
  const isTech = mode === "tech";
  const shopActive = profile.shop?.merchantStatus === "active";
  const currentOrders = (orders ?? []).filter((o) => !isTerminalStatus(o.status));
  const previousOrders = (orders ?? []).filter((o) => isTerminalStatus(o.status));
  const shownOrders = tab === "current" ? currentOrders : previousOrders;

  async function loadShopOrders() {
    const data = await getTechBoard();
    cachedOrders = { userId, mode, rows: data.orders };
    setOrders(data.orders);
  }

  async function handleAct(orderId: number, next: string, repairImages?: string[]) {
    setBusy(true);
    setError("");
    try {
      await advanceOrder({ data: { orderId, next, repairImages } });
      await loadShopOrders();
    } catch (e) {
      if (await leaveIfBlocked(e)) return;
      setError(errMsg(e));
    } finally {
      setBusy(false);
    }
  }

  async function handlePrice(orderId: number, price: number, estimate?: ReadyEstimateId) {
    setBusy(true);
    setError("");
    try {
      await setRepairPrice({ data: { orderId, price, readyEstimate: estimate } });
      await loadShopOrders();
    } catch (e) {
      if (await leaveIfBlocked(e)) return;
      setError(errMsg(e));
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    let cancel = false;
    const hasCache =
      cachedOrders !== null &&
      cachedOrders.userId === userId &&
      cachedOrders.mode === mode;
    if (!hasCache) {
      setOrders(null);
    }
    setError("");
    if (mode === "tech") {
      getTechBoard()
        .then((data) => {
          if (!cancel) {
            cachedOrders = { userId, mode, rows: data.orders };
            setOrders(data.orders);
          }
        })
        .catch(async (e) => {
          if (cancel) return;
          if (await leaveIfBlocked(e)) return;
          setError(errMsg(e));
        });
    } else {
      listMyOrders()
        .then((rows) => {
          if (!cancel) {
            cachedOrders = { userId, mode, rows };
            setOrders(rows);
          }
        })
        .catch((e) => {
          if (!cancel) setError(errMsg(e));
        });
    }
    return () => {
      cancel = true;
    };
  }, [mode, userId]);

  if (isTech) {
    return (
      <div className="rise space-y-4">
        <h1 className="text-2xl font-semibold">طلبات المحل</h1>
        <p className="text-sm text-muted">دي طلبات محلك — الطلبات اللي العملاء عملوها عندك.</p>
        {error ? <p className="text-sm text-danger">{error}</p> : null}
        {!shopActive ? (
          <p className="text-sm text-muted">
            {profile.shop?.merchantStatus === "pending"
              ? "طلب محلك قيد المراجعة — طلبات المحل هتظهر هنا بعد القبول."
              : "المحل موقوف حاليًا."}
          </p>
        ) : (
          <OrderList orders={orders} busy={busy} onAct={handleAct} onPrice={handlePrice} />
        )}
      </div>
    );
  }

  return (
    <div className="rise space-y-4">
      <h1 className="text-2xl font-semibold">طلباتي</h1>
      {error ? <p className="text-sm text-danger">{error}</p> : null}
      <div className="flex gap-2" role="tablist" aria-label="تصنيف الطلبات">
        {(
          [
            ["current", `طلبك الحالي (${currentOrders.length})`],
            ["previous", `طلباتك السابقة (${previousOrders.length})`],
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
      {orders == null && !error ? <div className="h-24 animate-pulse rounded-xl bg-line" /> : null}
      {orders && orders.length === 0 ? (
        <p className="text-sm text-muted">لسه مفيش طلبات. اختار محل من الرئيسية وابدأ بصيانة أو إكسسوار.</p>
      ) : null}
      {orders && orders.length > 0 && shownOrders.length === 0 ? (
        <p className="text-sm text-muted">
          {tab === "current"
            ? "مفيش طلبات حالية — كل طلباتك خلصت أو اتلغت."
            : "مفيش طلبات سابقة — الطلبات المكتملة والملغية هتظهر هنا."}
        </p>
      ) : null}
      <ul className="space-y-3">
        {shownOrders.map((order) => (
          <li key={order.id}>
            <Link
              to="/orders/$orderId"
              params={{ orderId: String(order.id) }}
              className="block rounded-xl border border-line bg-bg-elev p-4"
            >
              <span className="flex items-start justify-between gap-3">
                <span className="font-semibold">{order.kind === "accessory" ? order.productName : order.shopName}</span>
                <span className="text-xs text-muted">{formatWhen(order.createdAt)}</span>
              </span>
              <span className="mt-1 block text-sm text-muted">
                {order.kind === "repair" ? order.problem : order.shopName}
              </span>
              <span className="mt-2 block text-sm font-medium">{statusLabel(order.status, order.kind)}</span>
              {order.kind === "repair" && order.expectedReadyAt ? (
                <span className="mt-1 block text-sm text-pine">{readyTimeLabel(order.expectedReadyAt)}</span>
              ) : null}
            </Link>
            {order.kind === "accessory" && order.productId != null ? (
              <Link
                to="/order/new"
                search={{ shop: order.shopId, product: order.productId, qty: order.quantity }}
                className="mt-2 inline-flex h-10 items-center rounded-md border border-line bg-bg-elev px-3 text-sm font-medium"
              >
                اطلب تاني
              </Link>
            ) : null}
          </li>
        ))}
      </ul>
    </div>
  );
}
