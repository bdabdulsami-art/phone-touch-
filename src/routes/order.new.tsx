import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { Camera, ChevronRight, MapPin, ShieldAlert, Store, Truck } from "lucide-react";
import { createOrder, getMyPoints, getShop } from "@/lib/api";
import { Gate, Shell } from "@/components/phone";
import { Alert, Button, TextArea, TextInput } from "@/components/ui";
import { PinMap } from "@/components/pin-map";
import { APPOINTMENT_SLOTS, DELIVERY_FEE, errMsg, formatMoney, type Product, type ServiceType, type Shop } from "@/lib/domain";
import { ASYUT, readGps } from "@/lib/geo";
import { fileToJpeg } from "@/lib/image";
import { dataUrlToFile, isNativeApp, takeNativePhoto } from "@/lib/native";

export const Route = createFileRoute("/order/new")({
  validateSearch: (search: Record<string, unknown>): { shop: number; product?: number; qty?: number } => {
    const shop = Number(search.shop);
    const productRaw = search.product;
    const product = productRaw == null || productRaw === "" ? undefined : Number(productRaw);
    const qtyRaw = search.qty;
    const qty = qtyRaw == null || qtyRaw === "" ? undefined : Number(qtyRaw);
    return {
      shop: Number.isInteger(shop) ? shop : 0,
      ...(product != null && Number.isInteger(product) ? { product } : {}),
      ...(qty != null && Number.isInteger(qty) && qty >= 1 && qty <= 99 ? { qty } : {}),
    };
  },
  component: OrderPage,
});

/** توحيد كود الخصم اللي المستخدم كتبه أو لصقه قبل المقارنة: يشيل أي مسافات
    (برّه أو في نص الكود، بما فيها المسافات غير المرئية) ويحوّل الأرقام
    العربية (١٠) والشرقية (۱۰) للاتينية (10)، وبعدين يوحّد حالة الحروف.
    من غير ده كود زي "LAMSA 10" أو "LAMSA١٠" أو كود ملصوق مع حرف غير مرئي
    بيبان مكتوب صح في الخانة لكن المقارنة مع "LAMSA10" بتفشل والخصم
    مبيتطبقش والإجمالي بيفضل من غير خصم. */
function normalizeCoupon(value: string): string {
  const eastern = "٠١٢٣٤٥٦٧٨٩";
  const extended = "۰۱۲۳۴۵۶۷۸۹";
  return value
    .replace(/[٠-٩]/g, (d) => String(eastern.indexOf(d)))
    .replace(/[۰-۹]/g, (d) => String(extended.indexOf(d)))
    .replace(/[\s\u200b\u200c\u200d\ufeff]+/g, "")
    .toUpperCase();
}

/** تاريخ محلي YYYY-MM-DD من غير مشاكل المنطقة الزمنية (toISOString بتوقيت UTC). */
function localDateStr(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function OrderPage() {
  return (
    <Gate>
      <Shell>
        <OrderBody />
      </Shell>
    </Gate>
  );
}

function OrderBody() {
  const { shop: shopId, product: productId, qty: qtyParam } = Route.useSearch();
  const navigate = useNavigate();
  const [shop, setShop] = useState<Shop | null>(null);
  const [product, setProduct] = useState<Product | null>(null);
  const [problem, setProblem] = useState("");
  const [brand, setBrand] = useState("");
  const [model, setModel] = useState("");
  const [service, setService] = useState<ServiceType>("delivery");
  const [qty, setQty] = useState(qtyParam ?? 1);
  const [coupon, setCoupon] = useState("");
  // حجز موعد صيانة (اختياري، للصيانة بس): يوم + خانة وقت.
  const [apptDay, setApptDay] = useState("");
  const [apptSlot, setApptSlot] = useState("");
  // نقاط لمسة (للإكسسوارات بس): الرصيد بيتحمل لما يكون فيه منتج.
  const [pointsBalance, setPointsBalance] = useState(0);
  const [usePoints, setUsePoints] = useState(false);
  const [pointsInput, setPointsInput] = useState("");
  const [images, setImages] = useState<string[]>([]);
  const [mapShown, setMapShown] = useState(true);
  const [share, setShare] = useState(false);
  const [pos, setPos] = useState<{ lat: number; lng: number } | null>(null);
  const [geoNote, setGeoNote] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!shopId) return;
    let cancel = false;
    getShop({ data: shopId })
      .then((data) => {
        if (cancel) return;
        setShop(data.shop);
        setProduct(productId ? (data.products.find((item) => item.id === productId) ?? null) : null);
      })
      .catch((e) => {
        if (!cancel) setError(errMsg(e));
      });
    return () => {
      cancel = true;
    };
  }, [shopId, productId]);

  // رصيد النقاط للمعاينة بس — الخادم هو اللي بيتحقق منه عند تأكيد الطلب.
  useEffect(() => {
    if (!productId) return;
    let cancel = false;
    getMyPoints()
      .then((data) => {
        if (!cancel) setPointsBalance(data.balance);
      })
      .catch(() => {
        if (!cancel) setPointsBalance(0);
      });
    return () => {
      cancel = true;
    };
  }, [productId]);

  const accessory = Boolean(product);

  async function pickDevicePhoto(file: File, slot: number) {
    try {
      const url = await fileToJpeg(file);
      setImages((prev) => {
        const next = [...prev];
        next[slot] = url;
        return next;
      });
    } catch (err) {
      setError(errMsg(err));
    }
  }

  const native = isNativeApp();

  async function takeDevicePhoto(slot: number) {
    try {
      const dataUrl = await takeNativePhoto();
      if (!dataUrl) return; // المستخدم لغى الكاميرا
      const file = await dataUrlToFile(dataUrl);
      await pickDevicePhoto(file, slot);
    } catch (err) {
      setError(errMsg(err));
    }
  }

  async function takeExtraPhoto() {
    try {
      const dataUrl = await takeNativePhoto();
      if (!dataUrl) return;
      const file = await dataUrlToFile(dataUrl);
      const url = await fileToJpeg(file);
      setImages((prev) => (prev.length < 5 ? [...prev, url] : prev));
    } catch (err) {
      setError(errMsg(err));
    }
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!shop) return;
    if (!accessory && images.length < 2) {
      setError("صوّر وش الجهاز وضهره على الأقل — صورتين");
      return;
    }
    if (!accessory && apptDay && !apptSlot) {
      setError("اختار وقت الموعد");
      return;
    }
    if (accessory && couponApplied && usePoints) {
      setError("اختار خصم واحد: الكوبون أو النقاط");
      return;
    }
    if (accessory && usePoints) {
      const n = Math.round(Number(pointsInput));
      if (!Number.isFinite(n) || n < 10) {
        setError("أقل استبدال 10 نقاط");
        return;
      }
      if (n > pointsBalance) {
        setError("نقاطك مش كفاية");
        return;
      }
    }
    setBusy(true);
    setError("");
    try {
      const created = await createOrder({
        data: {
          shopId: shop.id,
          kind: accessory ? "accessory" : "repair",
          productId: product?.id,
          quantity: accessory ? qty : 1,
          problem: accessory ? problem || product?.name || "" : problem,
          brand: accessory ? "" : brand,
          model: accessory ? "" : model,
          serviceType: service,
          couponCode: couponApplied ? "LAMSA10" : undefined,
          appointmentDay: !accessory && apptDay ? apptDay : undefined,
          appointmentTime: !accessory && apptDay && apptSlot ? apptSlot : undefined,
          pointsToRedeem: accessory && usePoints ? Math.round(Number(pointsInput)) : undefined,
          deviceImage: images[0] || undefined,
          deviceImages: images,
          shareLocation: share,
          clientLat: share ? pos?.lat : undefined,
          clientLng: share ? pos?.lng : undefined,
        },
      });
      void navigate({ to: "/orders/$orderId", params: { orderId: String(created.id) } });
    } catch (err) {
      setError(errMsg(err));
      setBusy(false);
    }
  }

  if (!shopId) return <p className="text-sm text-danger">اختار محل الأول.</p>;
  if (error && !shop) return <p className="text-sm text-danger">{error}</p>;
  if (!shop) return <div className="h-40 animate-pulse rounded-xl bg-line" />;

  const delivery = service === "delivery";
  const goods = accessory ? product!.discountPrice * qty : 0;
  // عرض محلي بس بنفس حساب الخادم (10% من البضاعة، من غير التوصيل، بحد أقصى 50 ج.م)؛
  // الخادم هو اللي بيتحقق من الكود ومن أول طلب عند تأكيد الطلب.
  // حساب واحد مشترك للمعاينة وللإرسال: الكود بيتوحّد بـ normalizeCoupon قبل
  // المقارنة، والخصم والإجمالي محسوبين منه — مفيش حساب تاني في أي مكان،
  // والإرسال بيستخدم نفس couponApplied (couponCode: couponApplied ? "LAMSA10" : undefined).
  const couponCode = normalizeCoupon(coupon);
  const couponApplied = accessory && couponCode === "LAMSA10";
  const discount = couponApplied ? Math.min(50, Math.floor(goods * 10 / 100)) : 0;
  // استبدال النقاط: كل 10 نقاط = 10 ج.م من سعر البضاعة، أقل حاجة 10 نقاط،
  // ومن غير كوبون — المعاينة هنا والتحقق النهائي في الخادم.
  const pointsMax = Math.min(pointsBalance, goods);
  const pointsValue = usePoints ? Math.round(Number(pointsInput)) || 0 : 0;
  const pointsDiscount = usePoints && pointsValue >= 10 ? Math.min(pointsValue, goods) : 0;
  const discountConflict = accessory && couponApplied && usePoints;
  const totalKnown = goods - discount - pointsDiscount + (delivery ? DELIVERY_FEE : 0);

  return (
    <form className="rise space-y-5" onSubmit={(e) => void submit(e)}>
      <Link to="/shop/$shopId" params={{ shopId: String(shop.id) }} className="inline-flex items-center gap-1 text-sm text-muted">
        <ChevronRight className="size-4" />
        {shop.shopName}
      </Link>
      <div>
        <h1 className="text-2xl font-semibold">{accessory ? "طلب إكسسوار" : "طلب صيانة"}</h1>
        <p className="mt-1 text-sm text-muted">
          {accessory
            ? `${product?.name} · ${formatMoney(product?.discountPrice ?? 0)}`
            : `خصم الصيانة في ${shop.shopName}: ${shop.discount}% على أجرة الإصلاح بعد الفحص.`}
        </p>
      </div>

      {accessory ? (
        <div className="flex items-center justify-between rounded-xl border border-line bg-bg-elev p-4">
          <span className="text-sm font-medium">الكمية</span>
          <span className="flex items-center gap-3">
            <button
              type="button"
              aria-label="تقليل الكمية"
              disabled={qty <= 1}
              onClick={() => setQty((q) => Math.max(1, q - 1))}
              className="grid size-9 place-items-center rounded-md border border-line text-lg disabled:opacity-40"
            >
              −
            </button>
            <span className="w-6 text-center text-sm font-semibold tabular-nums">{qty}</span>
            <button
              type="button"
              aria-label="زيادة الكمية"
              disabled={qty >= 99}
              onClick={() => setQty((q) => Math.min(99, q + 1))}
              className="grid size-9 place-items-center rounded-md border border-line text-lg disabled:opacity-40"
            >
              +
            </button>
          </span>
        </div>
      ) : null}

      {accessory ? null : (
        <>
          <div className="space-y-2">
            <p className="text-sm font-medium">صور الجهاز (صورتين على الأقل)</p>
            <div className="grid grid-cols-2 gap-2">
              <PhotoSlot
                label="صورة وش الجهاز"
                src={images[0]}
                native={native}
                onTakePhoto={() => void takeDevicePhoto(0)}
                onPick={(file) => void pickDevicePhoto(file, 0)}
                onRemove={() => setImages((prev) => prev.filter((_, i) => i !== 0))}
              />
              <PhotoSlot
                label="صورة ضهر الجهاز"
                src={images[1]}
                native={native}
                onTakePhoto={() => void takeDevicePhoto(1)}
                onPick={(file) => void pickDevicePhoto(file, 1)}
                onRemove={() => setImages((prev) => prev.filter((_, i) => i !== 1))}
              />
            </div>
            {images.length > 2 ? (
              <div className="grid grid-cols-3 gap-2">
                {images.slice(2).map((src, i) => (
                  <div key={`extra-${i}`} className="relative">
                    <img src={src} alt="صورة إضافية للجهاز" className="h-24 w-full rounded-lg object-cover" />
                    <button
                      type="button"
                      aria-label="حذف الصورة"
                      onClick={() => setImages((prev) => prev.filter((_, j) => j !== i + 2))}
                      className="absolute left-1 top-1 grid size-6 place-items-center rounded-full bg-bg-elev text-danger"
                    >
                      ✕
                    </button>
                  </div>
                ))}
              </div>
            ) : null}
            {images.length >= 2 && images.length < 5 ? (
              native ? (
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => void takeExtraPhoto()}
                    className="flex h-11 flex-1 items-center justify-center gap-2 rounded-md border border-line bg-bg-elev text-sm font-medium"
                  >
                    <Camera className="size-4" strokeWidth={1.75} />
                    التقط صورة
                  </button>
                  <label className="flex h-11 flex-1 cursor-pointer items-center justify-center gap-2 rounded-md border border-line bg-bg-elev text-sm font-medium">
                    من المعرض ({images.length}/٥)
                    <input
                      type="file"
                      accept="image/*"
                      className="sr-only"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        e.target.value = "";
                        void fileToJpeg(file)
                          .then((url) => setImages((prev) => (prev.length < 5 ? [...prev, url] : prev)))
                          .catch((err) => setError(errMsg(err)));
                      }}
                    />
                  </label>
                </div>
              ) : (
                <label className="flex h-11 cursor-pointer items-center justify-center gap-2 rounded-md border border-line bg-bg-elev text-sm font-medium">
                  <Camera className="size-4" strokeWidth={1.75} />
                  أضف صورة أخرى ({images.length}/٥)
                  <input
                    type="file"
                    accept="image/*"
                    className="sr-only"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      e.target.value = "";
                      void fileToJpeg(file)
                        .then((url) => setImages((prev) => (prev.length < 5 ? [...prev, url] : prev)))
                        .catch((err) => setError(errMsg(err)));
                    }}
                  />
                </label>
              )
            ) : null}
            <p className="text-xs text-muted">صورتين على الأقل: وش الجهاز وضهره. تقدر تضيف لحد ٥ صور.</p>
          </div>
          <TextInput value={brand} onChange={(e) => setBrand(e.target.value)} placeholder="الماركة، مثال: سامسونج" required />
          <TextInput value={model} onChange={(e) => setModel(e.target.value)} placeholder="الموديل، مثال: A54" required />
          <TextArea
            value={problem}
            onChange={(e) => setProblem(e.target.value)}
            placeholder="مثال: الشاشة مكسورة والجهاز مش بيفتح"
            required
          />
          <div className="space-y-2 rounded-xl border border-line bg-bg-elev p-4">
            <p className="text-sm font-medium">احجز موعد للصيانة (اختياري)</p>
            <p className="text-xs text-muted">اختار اليوم والوقت اللي يناسبك تروح فيهم المحل — من النهاردة لحد ١٤ يوم.</p>
            <input
              type="date"
              value={apptDay}
              min={localDateStr(new Date())}
              max={localDateStr(new Date(Date.now() + 14 * 86400000))}
              onChange={(e) => {
                setApptDay(e.target.value);
                setApptSlot("");
              }}
              className="h-11 w-full rounded-md border border-line bg-bg px-3 text-sm"
            />
            {apptDay ? (
              <div className="flex flex-wrap gap-2">
                {APPOINTMENT_SLOTS.map((slot) => (
                  <button
                    key={slot}
                    type="button"
                    aria-pressed={apptSlot === slot}
                    onClick={() => setApptSlot(slot)}
                    className={`h-10 rounded-md px-3 text-sm font-medium ${apptSlot === slot ? "bg-pine text-pine-ink" : "border border-line bg-bg"}`}
                  >
                    {slot}
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        </>
      )}

      <div className="grid gap-2">
        <ServiceCard
          active={service === "delivery"}
          icon={<Truck className="size-5" strokeWidth={1.75} />}
          title="دليفري"
          body={`توصيل ${DELIVERY_FEE} جنيه منك، و${DELIVERY_FEE} جنيه على المحل.`}
          onClick={() => setService("delivery")}
        />
        <ServiceCard
          active={service === "walk_in"}
          icon={<Store className="size-5" strokeWidth={1.75} />}
          title="هروح بنفسي"
          body={accessory ? "من غير تكلفة توصيل. تستلم من المحل لما المنتج يبقى جاهز." : "من غير تكلفة توصيل. تستلم من المحل لما يخلّص."}
          onClick={() => setService("walk_in")}
        />
      </div>

      {delivery && !accessory ? (
        <div className="flex gap-3 rounded-lg border border-line bg-bg-elev p-3">
          <ShieldAlert className="mt-0.5 size-5 shrink-0" strokeWidth={1.75} />
          <p className="text-sm">
            قبل ما تسلّم الجهاز للدليفري، حط باسورد أو قفل للشاشة. كده خصوصيتك تفضل معاك لحد ما تستلم الموبايل.
          </p>
        </div>
      ) : null}

      <div className="rounded-xl border border-line bg-bg-elev p-4 text-sm">
        {accessory ? (
          <p>
            سعر المنتج {formatMoney(product?.discountPrice ?? 0)}
            {qty > 1 ? ` × ${qty} = ${formatMoney(goods)}` : ""}
          </p>
        ) : (
          <p>
            تكلفة الإصلاح تتحدد بعد الفحص، والخصم {shop.discount}%. بعد الفحص، المحل هيحدد
            السعر، وانت توافق عليه من صفحة التتبع قبل ما يبدأ الإصلاح.
          </p>
        )}
        {accessory ? (
          <div className="mt-2 space-y-1">
            <p>كود الخصم</p>
            <TextInput
              value={coupon}
              onChange={(e) => setCoupon(e.target.value)}
              placeholder="اكتب الكود هنا"
              dir="ltr"
            />
            {couponApplied ? (
              <p>تم تطبيق الكوبون — خصم ١٠٪ من سعر المنتج، من غير التوصيل، بحد أقصى 50 ج.م.</p>
            ) : couponCode ? (
              <p className="text-xs text-muted">الكود ده مش صحيح — الخصم بيتأكد من الخادم عند تأكيد الطلب.</p>
            ) : (
              <p className="text-xs text-muted">معاك كود خصم؟ LAMSA10 خصم ١٠٪ على الإكسسوارات في أول طلب.</p>
            )}
          </div>
        ) : null}
        {accessory && pointsBalance >= 10 ? (
          <div className="mt-3 space-y-2 border-t border-line pt-3">
            <label className="flex items-center gap-2 text-sm font-medium">
              <input
                type="checkbox"
                className="size-4"
                checked={usePoints}
                onChange={(e) => {
                  const next = e.target.checked;
                  setUsePoints(next);
                  if (next && !pointsInput) setPointsInput(String(Math.min(pointsBalance, goods)));
                }}
              />
              استخدم نقاط لمسة (عندك {pointsBalance} نقطة)
            </label>
            {usePoints ? (
              <>
                <TextInput
                  inputMode="numeric"
                  value={pointsInput}
                  onChange={(e) => setPointsInput(e.target.value)}
                  placeholder="عدد النقاط"
                />
                <p className="text-xs text-muted">
                  كل 10 نقاط = 10 ج.م خصم من سعر المنتج، أقل حاجة 10 نقاط، وأقصى حاجة {pointsMax} نقطة.
                </p>
              </>
            ) : null}
            {discountConflict ? (
              <p className="text-xs text-danger">اختار خصم واحد: الكوبون أو النقاط.</p>
            ) : null}
          </div>
        ) : null}
        <p className="mt-1">{delivery ? `توصيل ${formatMoney(DELIVERY_FEE)}` : "من غير توصيل"}</p>
        {accessory ? (
          <p>
            الخصم:{" "}
            {couponApplied
              ? `−${formatMoney(discount)} (كوبون)`
              : pointsDiscount > 0
                ? `−${formatMoney(pointsDiscount)} (نقاط)`
                : "—"}
          </p>
        ) : null}
        {accessory ? <p className="mt-2 font-semibold tabular-nums">المطلوب الآن {formatMoney(totalKnown)}</p> : null}
      </div>
      <label className="flex items-start gap-3 rounded-xl border border-line bg-bg-elev p-4 text-sm">
        <input
          type="checkbox"
          className="mt-1 size-4"
          checked={share}
          onChange={(e) => {
            const next = e.target.checked;
            setShare(next);
            setGeoNote("");
            if (!next) {
              setPos(null);
              return;
            }
            void readGps()
              .then((point) => setPos(point))
              .catch(() => {
                setPos(ASYUT);
                setGeoNote("الإذن اترفض. حرّك الدبوس لتحديد مكانك.");
              });
          }}
        />
        <span>
          شارك موقعي مع المحل. قبل القبول يشوف المنطقة فقط، وبعد القبول يظهر مكانك على خريطة جوجل في صفحة الطلب. المكان يتحذف بعد ٢٤ ساعة من انتهاء الطلب.
        </span>
      </label>
      {share && pos ? (
        <div className="space-y-2">
          <button
            type="button"
            onClick={() => setMapShown((v) => !v)}
            className="inline-flex items-center gap-1 text-sm font-medium text-pine"
          >
            <MapPin className="size-4" strokeWidth={1.75} />
            {mapShown ? "إخفاء الخريطة" : "إظهار الخريطة"}
          </button>
          {mapShown ? <PinMap lat={pos.lat} lng={pos.lng} draggable onChange={(lat, lng) => setPos({ lat, lng })} /> : null}
        </div>
      ) : null}
      {geoNote ? <p className="text-sm text-muted">{geoNote}</p> : null}
      <Alert>{error}</Alert>
      <Button type="submit" className="w-full" disabled={busy || (!accessory && images.length < 2) || (share && !pos) || discountConflict}>
        {busy ? "بنبعت الطلب..." : "تأكيد الطلب"}
      </Button>
    </form>
  );
}

function ServiceCard({
  active,
  icon,
  title,
  body,
  onClick,
}: {
  active: boolean;
  icon: ReactNode;
  title: string;
  body: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`rounded-xl border p-4 text-start ${active ? "border-pine bg-bg-elev" : "border-line bg-bg-elev"}`}
    >
      <span className="flex items-center gap-2 font-semibold">
        {icon}
        {title}
      </span>
      <span className="mt-1 block text-sm text-muted">{body}</span>
    </button>
  );
}

function PhotoSlot({
  label,
  src,
  native,
  onTakePhoto,
  onPick,
  onRemove,
}: {
  label: string;
  src: string | undefined;
  native?: boolean;
  onTakePhoto?: () => void;
  onPick: (file: File) => void;
  onRemove: () => void;
}) {
  return (
    <div className="space-y-1">
      {native && !src ? (
        <>
          <button
            type="button"
            onClick={onTakePhoto}
            className="flex h-28 w-full flex-col items-center justify-center gap-1 overflow-hidden rounded-xl border border-line bg-bg-elev text-center text-xs font-medium"
          >
            <Camera className="size-5" strokeWidth={1.75} />
            {label}
            <span className="text-muted">التقط صورة</span>
          </button>
          <label className="flex cursor-pointer items-center justify-center gap-1 text-xs text-muted">
            أو اختر من المعرض
            <input
              type="file"
              accept="image/*"
              className="sr-only"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                e.target.value = "";
                onPick(file);
              }}
            />
          </label>
        </>
      ) : (
        <label className="flex h-28 cursor-pointer flex-col items-center justify-center gap-1 overflow-hidden rounded-xl border border-line bg-bg-elev text-center text-xs font-medium">
          {src ? (
            <img src={src} alt={label} className="h-full w-full object-cover" />
          ) : (
            <>
              <Camera className="size-5" strokeWidth={1.75} />
              {label}
            </>
          )}
          <input
            type="file"
            accept="image/*"
            className="sr-only"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (!file) return;
              e.target.value = "";
              onPick(file);
            }}
          />
        </label>
      )}
      <div className="flex items-center justify-between px-1">
        <span className="text-xs text-muted">{label}</span>
        {src ? (
          <button type="button" onClick={onRemove} className="text-xs text-danger">
            حذف
          </button>
        ) : (
          <span className="text-xs text-danger">مطلوبة</span>
        )}
      </div>
    </div>
  );
}
