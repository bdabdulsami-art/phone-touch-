import { useEffect, useState, type FormEvent } from "react";
import { Link, createFileRoute } from "@tanstack/react-router";
import { Check, ChevronRight } from "lucide-react";
import { addReview, advanceOrder, getOrder } from "@/lib/api";
import { RepairPhotosPicker } from "@/components/repair-photos";
import { ReadyEstimatePicker } from "@/components/ready-estimate";
import { decidePrice, setReadyTime, setRepairPrice } from "@/lib/api-pricing";
import { Gate, Shell, leaveIfBlocked, usePhone } from "@/components/phone";
import { Alert, Button, ConfirmDialog, Field, PhoneActions, ShopPhoto, Stars, TextArea, TextInput } from "@/components/ui";
import { DirectionsLink, GoogleMapEmbed } from "@/components/pin-map";
import {
  actionLabel,
  displayStatus,
  errMsg,
  flowOf,
  formatAppointment,
  formatMoney,
  formatWhen,
  phoneOk,
  readyTimeLabel,
  statusLabel,
  techMoves,
  type OrderView,
  type ReadyEstimateId,
} from "@/lib/domain";

export const Route = createFileRoute("/orders/$orderId")({ component: TrackPage });

function deviceLabel(order: OrderView) {
  const label = [order.deviceBrand, order.deviceModel].filter(Boolean).join(" ");
  return label || "—";
}

/** سطر السعر: الإكسسوار سعره ثابت من الأول، والصيانة سعرها بيتحدد بعد الفحص. */
function priceLine(order: OrderView) {
  if (order.kind === "accessory") {
    const coupon =
      order.couponCode && order.discountEgp != null
        ? ` · كوبون ${order.couponCode} — خصم ${formatMoney(order.discountEgp)}`
        : "";
    const points =
      order.pointsRedeemed != null && order.pointsRedeemed > 0
        ? ` · نقاط لمسة — خصم ${formatMoney(order.pointsRedeemed)}`
        : "";
    return order.price != null ? ` · المنتج ${formatMoney(order.price)}${coupon}${points}` : `${coupon}${points}`;
  }
  return order.price != null
    ? ` · سعر الإصلاح ${formatMoney(order.price)}`
    : ` · خصم الصيانة ${order.discount}%`;
}

function ShopFacts({ order }: { order: OrderView }) {
  return (
    <section className="space-y-2 rounded-xl border border-line bg-bg-elev p-4">
      <h2 className="font-semibold">المحل</h2>
      {order.shopPublic ? (
        <ShopPhoto src={order.shopImageUrl} alt={order.shopName} className="h-40 w-full rounded-lg object-cover" />
      ) : null}
      <p className="font-medium">{order.shopName}</p>
      <p className="text-sm text-muted">{order.area}</p>
      {order.shopPublic && order.shopAddress ? <p className="text-sm">{order.shopAddress}</p> : null}
      {order.shopPublic && order.shopPhone ? (
        <>
          <p className="text-sm" dir="ltr">
            {order.shopPhone}
          </p>
          <PhoneActions phone={order.shopPhone} />
        </>
      ) : null}
      {!order.shopPublic ? <p className="text-sm text-muted">المحل مش ظاهر للعملاء حالياً.</p> : null}
      <p className="text-sm text-muted">
        {order.serviceType === "delivery"
          ? `دليفري · ${formatMoney(order.deliveryClient)} عليك و${formatMoney(order.deliveryTech)} على المحل`
          : "استلام من المحل"}
        {priceLine(order)}
      </p>
      {order.warrantyDays != null ? (
        <p className="text-sm">ضمان {order.warrantyDays} يوم من المحل</p>
      ) : null}
      {order.kind === "repair" ? (
        <p className="text-sm">العطل: {order.problem}</p>
      ) : (
        <p className="text-sm">الكمية: {order.quantity}</p>
      )}
    </section>
  );
}

function ClientFacts({ order }: { order: OrderView }) {
  return (
    <section className="space-y-2 rounded-xl border border-line bg-bg-elev p-4">
      <h2 className="font-semibold">بيانات العميل</h2>
      <p className="text-sm">الاسم: {order.clientName}</p>
      <p className="text-sm">المنطقة: {order.clientArea || "—"}</p>
      {order.kind === "accessory" ? (
        <>
          <p className="text-sm">المنتج: {order.productName ?? "—"}</p>
          <p className="text-sm">الكمية: {order.quantity}</p>
        </>
      ) : (
        <>
          <p className="text-sm">الجهاز: {deviceLabel(order)}</p>
          <p className="text-sm">وصف العطل: {order.problem || "—"}</p>
        </>
      )}
      {order.clientPhone ? (
        <>
          <p className="text-sm">العنوان: {order.clientAddress || "—"}</p>
          <p className="text-sm" dir="ltr">
            {order.clientPhone}
          </p>
          <PhoneActions phone={order.clientPhone} />
        </>
      ) : (
        <p className="text-sm text-muted">العنوان والتليفون يظهروا بعد قبول الطلب.</p>
      )}
      {order.clientLat != null && order.clientLng != null ? (
        <div className="space-y-2">
          <GoogleMapEmbed lat={order.clientLat} lng={order.clientLng} title="موقع العميل" />
          <DirectionsLink lat={order.clientLat} lng={order.clientLng} />
        </div>
      ) : (
        <p className="text-sm text-muted">
          {order.clientPhone ? "العميل ما شاركش موقعه." : "الموقع الدقيق يظهر بعد قبول الطلب، لو العميل شاركه."}
        </p>
      )}
      <p className="text-sm text-muted">
        {order.serviceType === "delivery" ? "دليفري" : "حضور للمحل"}
        {priceLine(order)}
      </p>
    </section>
  );
}

function TrackPage() {
  return (
    <Gate>
      <Shell>
        <TrackBody />
      </Shell>
    </Gate>
  );
}

function TrackBody() {
  const { orderId } = Route.useParams();
  const { profile } = usePhone();
  const [order, setOrder] = useState<OrderView | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [stars, setStars] = useState(5);
  const [comment, setComment] = useState("");
  const [priceInput, setPriceInput] = useState("");
  const [priceEstimate, setPriceEstimate] = useState<ReadyEstimateId>("later");
  const [repairUrls, setRepairUrls] = useState<string[]>([]);
  // الحوار اللي بيأكد الإلغاء: null = مقفول، "cancel" = إلغاء طلب معلّق،
  // "reject-price" = رفض سعر الإصلاح وإلغاء الطلب.
  const [confirmAction, setConfirmAction] = useState<null | "cancel" | "reject-price">(null);

  async function load() {
    const next = await getOrder({ data: Number(orderId) });
    setOrder(next);
  }

  useEffect(() => {
    let cancel = false;
    getOrder({ data: Number(orderId) })
      .then((next) => {
        if (!cancel) setOrder(next);
      })
      .catch(async (e) => {
        if (cancel) return;
        if (await leaveIfBlocked(e)) return;
        setError(errMsg(e));
      });
    return () => {
      cancel = true;
    };
  }, [orderId]);

  async function act(next: string, repairImages?: string[]) {
    if (!order) return;
    setBusy(true);
    setError("");
    try {
      await advanceOrder({ data: { orderId: order.id, next, repairImages } });
      await load();
    } catch (e) {
      if (await leaveIfBlocked(e)) return;
      setError(errMsg(e));
    } finally {
      setBusy(false);
    }
  }

  async function submitPrice(e: FormEvent) {
    e.preventDefault();
    if (!order) return;
    const price = Math.round(Number(priceInput));
    if (!Number.isFinite(price) || price < 1) {
      setError("اكتب سعر صحيح أكبر من صفر.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      await setRepairPrice({ data: { orderId: order.id, price, readyEstimate: priceEstimate } });
      setPriceInput("");
      await load();
    } catch (e) {
      if (await leaveIfBlocked(e)) return;
      setError(errMsg(e));
    } finally {
      setBusy(false);
    }
  }

  async function decide(approve: boolean) {
    if (!order) return;
    setBusy(true);
    setError("");
    try {
      await decidePrice({ data: { orderId: order.id, approve } });
      await load();
    } catch (e) {
      if (await leaveIfBlocked(e)) return;
      setError(errMsg(e));
    } finally {
      setBusy(false);
    }
  }

  /** تنفيذ الإلغاء اللي اتأكد من الحوار — نفس نداء الخادم اللي كان بيتنفذ
      بعد حوار المتصفح، من غير أي تغيير في السلوك. */
  async function runConfirm() {
    const action = confirmAction;
    if (!action) return;
    setConfirmAction(null);
    if (action === "reject-price") await decide(false);
    else await act("cancelled");
  }

  if (error && !order) return <p className="text-sm text-danger">{error}</p>;
  if (!order) return <div className="h-48 animate-pulse rounded-xl bg-line" />;

  const stopped = order.status === "rejected" || order.status === "cancelled";
  const steps = flowOf(order.serviceType, order.kind);
  // حالة قديمة من قبل فصل المسارين بتتطبيع الأول (راجع displayStatus).
  const shownStatus = displayStatus(order.status, order.kind);
  const current = steps.indexOf(shownStatus);
  const moves = techMoves(order.serviceType, order.status, order.kind);
  // إنهاء الصيانة من صفحة التتبع لازم يكون معاه صور الجهاز بعد الإصلاح (المحل بس).
  const repairDoneNext =
    order.kind === "repair" && order.ownedShop && order.status === "repairing"
      ? moves.find((m) => m === "courier_return" || m === "ready")
      : undefined;
  const shopOpen = !order.ownedShop || profile.shop?.merchantStatus === "active";
  const canDrive = (order.ownedShop && shopOpen) || (order.isDemo && !order.ownedShop);
  const isClient = !order.ownedShop || profile.shop?.id !== order.shopId;
  // واتساب المحل: رقم المحل بصيغة دولية + رسالة جاهزة برقم الطلب.
  // مفيش إرسال تلقائي من الخادم — العميل هو اللي بيدوس ويبعت الرسالة.
  const shopWa = order.shopPhone ? phoneOk(order.shopPhone) : null;
  const waMessage =
    order.kind === "accessory"
      ? `السلام عليكم، أنا عميل لمسة. طلب رقم #${order.id} (${order.productName ?? "إكسسوار"}) من محل ${order.shopName} لسه قيد المراجعة، ممكن تأكيد الاستلام؟`
      : `السلام عليكم، أنا عميل لمسة. طلب صيانة رقم #${order.id} (${deviceLabel(order)}) من محل ${order.shopName} لسه قيد المراجعة، ممكن تأكيد الاستلام؟`;

  return (
    <div className="rise space-y-5">
      <Link to="/orders" className="inline-flex items-center gap-1 text-sm text-muted">
        <ChevronRight className="size-4" />
        طلباتي
      </Link>
      <div>
        <h1 className="text-2xl font-semibold">{order.kind === "accessory" ? order.productName : "طلب صيانة"}</h1>
        <p className="mt-1 text-sm text-muted">
          {order.shopName} · {order.area} · {formatWhen(order.createdAt)}
        </p>
      </div>
      {order.kind === "repair" && order.deviceImages.length ? (
        <section className="space-y-2">
          <h2 className="font-semibold">صور الجهاز</h2>
          <div className="grid grid-cols-2 gap-2">
            {order.deviceImages.map((src, i) => (
              <figure key={`${src}-${i}`} className="space-y-1">
                <img
                  src={src}
                  alt={i === 0 ? "وش الجهاز" : i === 1 ? "ضهر الجهاز" : "صورة الجهاز"}
                  className="h-44 w-full rounded-xl object-cover"
                />
                <figcaption className="text-xs text-muted">
                  {i === 0 ? "وش الجهاز" : i === 1 ? "ضهر الجهاز" : `صورة ${i + 1}`}
                </figcaption>
              </figure>
            ))}
          </div>
        </section>
      ) : null}
      {order.repairImages.length ? (
        <section className="space-y-2">
          <h2 className="font-semibold">صور الجهاز بعد الإصلاح</h2>
          <div className="grid grid-cols-2 gap-2">
            {order.repairImages.map((src, i) => (
              <img key={`${src}-${i}`} src={src} alt="الجهاز بعد الإصلاح" className="h-44 w-full rounded-xl object-cover" />
            ))}
          </div>
          <p className="text-xs text-muted">صور التقطها المحل بعد الإصلاح، قبل التوصيل.</p>
        </section>
      ) : null}
      {order.ownedShop ? <ClientFacts order={order} /> : <ShopFacts order={order} />}

      {stopped ? (
        <p className="rounded-xl border border-line bg-danger-soft p-4 text-sm font-medium text-danger">
          {statusLabel(order.status, order.kind)}
        </p>
      ) : (
        <ol className="space-y-0">
          {steps.map((step, index) => {
            const done = current > index || order.status === "completed";
            const now = step === shownStatus;
            return (
              <li key={step} className="flex gap-3">
                <div className="flex flex-col items-center">
                  <span
                    className={`grid size-7 place-items-center rounded-full border ${done || now ? "border-pine bg-pine text-pine-ink" : "border-line bg-bg-elev text-subtle"}`}
                  >
                    {done && !now ? <Check className="size-4" /> : <span className="text-xs tabular-nums">{index + 1}</span>}
                  </span>
                  {index < steps.length - 1 ? <span className={`w-px flex-1 ${done ? "bg-pine" : "bg-line"}`} /> : null}
                </div>
                <p className={`pb-5 text-sm ${now ? "font-semibold" : "text-muted"}`}>{statusLabel(step, order.kind)}</p>
              </li>
            );
          })}
        </ol>
      )}

      {order.kind === "repair" && order.appointmentDay ? (
        <section className="space-y-1 rounded-xl border border-line bg-bg-elev p-4">
          <h2 className="font-semibold">موعد الصيانة المحجوز</h2>
          <p className="text-sm font-medium">{formatAppointment(order.appointmentDay, order.appointmentTime)}</p>
          <p className="text-xs text-muted">العميل حجز المعاد ده — لو مش مناسب، بلّغه على واتساب.</p>
        </section>
      ) : null}

      {order.kind === "repair" && !stopped ? (
        <section className="space-y-1 rounded-xl border border-line bg-bg-elev p-4">
          <h2 className="font-semibold">وقت الاستلام المتوقع</h2>
          {order.expectedReadyAt ? (
            <>
              <p className="text-sm font-medium text-pine">{readyTimeLabel(order.expectedReadyAt)}</p>
              <p className="text-xs text-muted">وقت تقريبي، والمحل ممكن يعدّله بعد الفحص.</p>
            </>
          ) : (
            <p className="text-sm text-muted">المحل هحدد الوقت بعد الفحص.</p>
          )}
        </section>
      ) : null}

      {order.kind === "repair" && order.status === "price_set" && isClient && !stopped ? (
        <section className="space-y-3 rounded-xl border border-line bg-bg-elev p-4">
          <h2 className="font-semibold">سعر الإصلاح</h2>
          <p className="text-sm">
            المحل حدد سعر الإصلاح:{" "}
            <span className="font-semibold tabular-nums">
              {order.price != null ? formatMoney(order.price) : "—"}
            </span>
          </p>
          <p className="text-sm text-muted">
            لو وافقت، المحل يبدأ الإصلاح. لو رفضت، الطلب يتلغي من غير أي تكلفة عليك.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button disabled={busy} onClick={() => void decide(true)}>
              موافق، ابدأ الإصلاح
            </Button>
            <Button variant="danger" disabled={busy} onClick={() => setConfirmAction("reject-price")}>
              رفض السعر وإلغاء الطلب
            </Button>
          </div>
        </section>
      ) : null}

      {order.kind === "repair" && canDrive && (order.status === "accepted" || order.status === "courier_pickup") ? (
        <form
          className="space-y-3 rounded-xl border border-line bg-bg-elev p-4"
          onSubmit={(e) => void submitPrice(e)}
        >
          <h2 className="font-semibold">حدد سعر الإصلاح</h2>
          <p className="text-sm text-muted">
            بعد الفحص، اكتب السعر النهائي للعميل. العميل هيوافق عليه من صفحة التتبع
            قبل ما تبدأ الإصلاح.
          </p>
          <Field label="سعر الإصلاح (جنيه)">
            <TextInput
              inputMode="numeric"
              value={priceInput}
              onChange={(e) => setPriceInput(e.target.value)}
              placeholder="مثال: 350"
              required
            />
          </Field>
          <ReadyEstimatePicker value={priceEstimate} onChange={setPriceEstimate} disabled={busy} />
          <Button type="submit" disabled={busy}>
            ابعت السعر للعميل
          </Button>
        </form>
      ) : null}

      {order.kind === "repair" && canDrive && (order.status === "price_set" || order.status === "repairing") ? (
        <ReadyTimeEditBox order={order} disabled={busy} onSaved={() => void load()} />
      ) : null}


      {order.isDemo && !order.ownedShop && !stopped && order.status !== "completed" ? (
        <p className="text-sm text-muted">الطلب على محل تجريبي. حرّك الخطوة عشان تشوف مسار التتبع.</p>
      ) : null}

      {repairDoneNext && canDrive ? (
        <section className="space-y-3 rounded-xl border border-line bg-bg-elev p-4">
          <h2 className="font-semibold">إنهاء الإصلاح</h2>
          <RepairPhotosPicker orderId={order.id} urls={repairUrls} onChange={setRepairUrls} disabled={busy} />
          <Button disabled={busy || !repairUrls.length} onClick={() => void act(repairDoneNext, repairUrls)}>
            {actionLabel(order.serviceType, repairDoneNext, order.kind)}
          </Button>
          {!repairUrls.length ? (
            <p className="text-sm text-muted">لازم صورة واحدة على الأقل للجهاز بعد الإصلاح قبل إنهاء الصيانة.</p>
          ) : null}
        </section>
      ) : null}
      {isClient && order.status === "pending" && shopWa ? (
        <section className="space-y-2 rounded-xl border border-line bg-bg-elev p-4">
          <h2 className="font-semibold">بلّغ المحل</h2>
          <p className="text-sm text-muted">الطلب لسه قيد المراجعة. تقدر تنبّه المحل على واتساب برسالة جاهزة فيها رقم الطلب.</p>
          <a
            href={`https://wa.me/20${shopWa.slice(1)}?text=${encodeURIComponent(waMessage)}`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex h-11 items-center justify-center rounded-md bg-pine px-4 text-sm font-medium text-pine-ink"
          >
            بلّغ المحل على واتساب
          </a>
        </section>
      ) : null}
      <div className="flex flex-wrap gap-2">
        {canDrive && (order.ownedShop || order.isDemo)
          ? moves
              .filter((next) => next !== repairDoneNext)
              .map((next) => (
                <Button key={next} variant={next === "rejected" ? "danger" : "primary"} disabled={busy} onClick={() => void act(next)}>
                  {actionLabel(order.serviceType, next, order.kind)}
                </Button>
              ))
          : null}
        {isClient && order.status === "pending" ? (
          <Button variant="danger" disabled={busy} onClick={() => setConfirmAction("cancel")}>
            إلغاء الطلب
          </Button>
        ) : null}
      </div>
      <Alert>{error}</Alert>

      {isClient && order.status === "completed" && !order.review ? (
        <form
          className="space-y-3 rounded-xl border border-line bg-bg-elev p-4"
          onSubmit={(e) => {
            e.preventDefault();
            setBusy(true);
            setError("");
            void addReview({ data: { orderId: order.id, stars, comment } })
              .then(() => load())
              .catch((e) => setError(errMsg(e)))
              .finally(() => setBusy(false));
          }}
        >
          <h2 className="font-semibold">قيّم التجربة</h2>
          <div className="flex gap-2">
            {[1, 2, 3, 4, 5].map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => setStars(n)}
                className={`size-11 rounded-md text-sm font-medium ${n <= stars ? "bg-pine text-pine-ink" : "border border-line"}`}
              >
                {n}
              </button>
            ))}
          </div>
          <TextArea
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            placeholder={order.kind === "accessory" ? "إيه رأيك في المنتج والتوصيل؟" : "إيه اللي حصل بعد الإصلاح؟"}
          />
          <p className="text-xs text-muted">التعليق اختياري — النجوم كفاية لو حابب.</p>
          <Button type="submit" disabled={busy}>
            إرسال التقييم
          </Button>
        </form>
      ) : null}
      {order.review ? (
        <div className="rounded-xl border border-line bg-bg-elev p-4">
          <Stars value={order.review.stars} />
          <p className="mt-2 text-sm">{order.review.comment}</p>
        </div>
      ) : null}
      {confirmAction ? (
        <ConfirmDialog
          message="متأكد إنك عاوز تلغي الطلب؟"
          confirmLabel={confirmAction === "reject-price" ? "رفض السعر وإلغاء الطلب" : "إلغاء الطلب"}
          busy={busy}
          onConfirm={() => void runConfirm()}
          onCancel={() => setConfirmAction(null)}
        />
      ) : null}
    </div>
  );
}

/** تعديل الوقت المتوقع للاستلام بعد ما السعر اتحدد (المحل بس) — زرار الحفظ
 * بيتفعل بس بعد ما المحل يختار وقت، عشان ما يمسحش الوقت الحالي بالغلط. */
function ReadyTimeEditBox({
  order,
  disabled,
  onSaved,
}: {
  order: OrderView;
  disabled: boolean;
  onSaved: () => void;
}) {
  const [estimate, setEstimate] = useState<ReadyEstimateId>("later");
  const [touched, setTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  return (
    <section className="space-y-3 rounded-xl border border-line bg-bg-elev p-4">
      <h2 className="font-semibold">عدّل الوقت المتوقع للاستلام</h2>
      {order.expectedReadyAt ? (
        <p className="text-sm text-muted">الوقت الحالي: {readyTimeLabel(order.expectedReadyAt)}</p>
      ) : null}
      <ReadyEstimatePicker
        value={estimate}
        onChange={(id) => {
          setEstimate(id);
          setTouched(true);
        }}
        disabled={disabled || busy}
      />
      {error ? <p className="text-sm text-danger">{error}</p> : null}
      {note ? <p className="text-sm text-pine">{note}</p> : null}
      <Button
        disabled={disabled || busy || !touched}
        onClick={() => {
          setBusy(true);
          setError("");
          setNote("");
          void setReadyTime({ data: { orderId: order.id, readyEstimate: estimate } })
            .then(() => {
              setNote("اتحفظ الوقت المتوقع");
              setTouched(false);
              onSaved();
            })
            .catch((e) => setError(errMsg(e)))
            .finally(() => setBusy(false));
        }}
      >
        حفظ الوقت
      </Button>
    </section>
  );
}
