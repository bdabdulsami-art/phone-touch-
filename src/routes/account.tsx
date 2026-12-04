import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { UserButton } from "@/lib/auth/gates";
import { getMyDeletionRequest, getMyPoints, requestAccountDeletion, saveShop, saveShopLocation, updateProfile, uploadShopImage, uploadWorkPhoto } from "@/lib/api";
import type { PointsLedgerRow } from "@/lib/api";
import {
  deletePushSubscription,
  getPushPublicKey,
  saveAppPushToken,
  savePushSubscription,
} from "@/lib/api-push";
import {
  getStoredAppPushToken,
  isNativeApp,
  subscribeAppPush,
  unsubscribeAppPush,
} from "@/lib/app-push";
import { Gate, Shell, leaveIfBlocked, usePhone } from "@/components/phone";
import { ThemeToggle } from "@/components/theme-toggle";
import { PinMap } from "@/components/pin-map";
import { getServiceWorkerRegistration } from "@/components/pwa-register";
import { Alert, AreaSelect, Button, Field, ShopPhoto, TextInput } from "@/components/ui";
import { SPECIALTIES, areaChoices, errMsg, formatMoney } from "@/lib/domain";
import { ASYUT, readGps } from "@/lib/geo";
import { Camera, X } from "lucide-react";
import { compressShopPhoto } from "@/lib/image";

export const Route = createFileRoute("/account")({ component: AccountPage });

function AccountPage() {
  return (
    <Gate>
      <Shell>
        <AccountBody />
      </Shell>
    </Gate>
  );
}

function AccountBody() {
  const { profile, refresh, setMode } = usePhone();
  const [name, setName] = useState(profile.name);
  const [phone, setPhone] = useState(profile.phone);
  const [area, setArea] = useState(profile.area);
  const [address, setAddress] = useState(profile.address);
  const [shopName, setShopName] = useState(profile.shop?.shopName ?? "");
  const [shopPhone, setShopPhone] = useState(profile.shop?.phone ?? profile.phone);
  const [shopArea, setShopArea] = useState(profile.shop?.area ?? profile.area);
  const [shopAddress, setShopAddress] = useState(profile.shop?.address ?? "");
  const [warrantyDays, setWarrantyDays] = useState(
    profile.shop?.warrantyDays == null ? "" : String(profile.shop.warrantyDays),
  );
  const [workingHours, setWorkingHours] = useState(profile.shop?.workingHours ?? "");
  const [specialties, setSpecialties] = useState<string[]>([...(profile.shop?.specialties ?? [])]);
  const [workPhotos, setWorkPhotos] = useState<string[]>([...(profile.shop?.workPhotos ?? [])]);
  const [inviteCode, setInviteCode] = useState("");
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  return (
    <div className="rise space-y-6">
      <h1 className="text-2xl font-semibold">حسابي</h1>
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          setBusy(true);
          setError("");
          setNote("");
          void updateProfile({ data: { name, phone, address, area } })
            .then(() => refresh())
            .then(() => setNote("اتحفظت بياناتك"))
            .catch(async (err) => {
              if (await leaveIfBlocked(err)) return;
              setError(errMsg(err));
            })
            .finally(() => setBusy(false));
        }}
      >
        <Field label="الاسم">
          <TextInput value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label="التليفون">
          <TextInput value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" />
        </Field>
        <Field label="المنطقة">
          <AreaSelect value={area} onChange={(e) => setArea(e.target.value)}>
            {areaChoices(area).map((item) => (
              <option key={item.id} value={item.name}>
                {item.name}
              </option>
            ))}
          </AreaSelect>
        </Field>
        <Field label="العنوان">
          <TextInput value={address} onChange={(e) => setAddress(e.target.value)} />
        </Field>
        <Button type="submit" disabled={busy}>
          حفظ البيانات
        </Button>
      </form>

      <section className="space-y-3 rounded-xl border border-line bg-bg-elev p-4">
        <h2 className="font-semibold">{profile.shop ? "بيانات المحل" : "افتح محل"}</h2>
        {!profile.shop ? (
          <>
            <p className="text-sm text-muted">لو عندك محل، سجّله بكود الدعوة. يظهر للعملاء بعد المراجعة.</p>
            <form
              className="space-y-3"
              onSubmit={(e) => {
                e.preventDefault();
                setBusy(true);
                setError("");
                setNote("");
                void saveShop({
                  data: {
                    shopName,
                    phone: shopPhone,
                    address: shopAddress,
                    area: shopArea,
                    discount: 15,
                    inviteCode,
                  },
                })
                  .then(() => refresh())
                  .then(() => {
                    setMode("tech");
                    setNote("طلبك قيد المراجعة");
                  })
                  .catch(async (err) => {
                    if (await leaveIfBlocked(err)) return;
                    setError(errMsg(err));
                  })
                  .finally(() => setBusy(false));
              }}
            >
              <Field label="كود الدعوة">
                <TextInput value={inviteCode} onChange={(e) => setInviteCode(e.target.value)} autoComplete="off" />
              </Field>
              <Field label="اسم المحل">
                <TextInput value={shopName} onChange={(e) => setShopName(e.target.value)} />
              </Field>
              <Field label="تليفون المحل">
                <TextInput value={shopPhone} onChange={(e) => setShopPhone(e.target.value)} inputMode="tel" />
              </Field>
              <Field label="منطقة المحل">
                <AreaSelect value={shopArea} onChange={(e) => setShopArea(e.target.value)}>
                  {areaChoices(shopArea).map((item) => (
                    <option key={item.id} value={item.name}>
                      {item.name}
                    </option>
                  ))}
                </AreaSelect>
              </Field>
              <Field label="عنوان المحل">
                <TextInput value={shopAddress} onChange={(e) => setShopAddress(e.target.value)} />
              </Field>
              <Button type="submit" disabled={busy}>
                فتح المحل
              </Button>
            </form>
          </>
        ) : profile.shop.merchantStatus === "pending" ? (
          <div className="space-y-3">
            <p className="text-sm font-medium">طلبك قيد المراجعة</p>
            <p className="text-sm text-muted">
              طلبك قيد المراجعة، وهنبلغك أول ما يتقبل، وبعدها تضيف موقعك وصورتك وخدماتك.
            </p>
            <ShopImageForm imageUrl={profile.shop.imageUrl} onSaved={refresh} />
            <ShopPinForm
              lat={profile.shop.lat}
              lng={profile.shop.lng}
              located={profile.shop.locationSet}
              onSaved={refresh}
            />
          </div>
        ) : profile.shop.merchantStatus === "suspended" ? (
          <div className="space-y-1 text-sm">
            <p>المحل موقوف. تقدر تشوف المستحقات فقط.</p>
            <p className="font-medium">
              {profile.shop.dues == null ? "المستحقات غير متاحة حالياً" : `المستحقات: ${formatMoney(profile.shop.dues)}`}
            </p>
          </div>
        ) : profile.shop.merchantStatus === "active" ? (
          <>
            <p className="text-sm text-muted">تقدر تبدّل بين واجهة العميل وواجهة المحل من أعلى الشاشة.</p>
            <ShopImageForm imageUrl={profile.shop.imageUrl} onSaved={refresh} />
            <ShopPinForm
              lat={profile.shop.lat}
              lng={profile.shop.lng}
              located={profile.shop.locationSet}
              onSaved={refresh}
            />
            <WorkPhotosPicker urls={workPhotos} onChange={setWorkPhotos} disabled={busy} />
            <form
              className="space-y-3"
              onSubmit={(e) => {
                e.preventDefault();
                setBusy(true);
                setError("");
                setNote("");
                void saveShop({
                  data: {
                    shopName,
                    phone: shopPhone,
                    address: shopAddress,
                    area: shopArea,
                    discount: profile.shop?.discount ?? 15,
                    warrantyDays: warrantyDays.trim() === "" ? null : Number(warrantyDays),
                    workingHours,
                    specialties,
                    workPhotos,
                  },
                })
                  .then(() => refresh())
                  .then(() => setNote("اتحفظت بيانات المحل"))
                  .catch(async (err) => {
                    if (await leaveIfBlocked(err)) return;
                    setError(errMsg(err));
                  })
                  .finally(() => setBusy(false));
              }}
            >
              <Field label="اسم المحل">
                <TextInput value={shopName} onChange={(e) => setShopName(e.target.value)} />
              </Field>
              <Field label="تليفون المحل">
                <TextInput value={shopPhone} onChange={(e) => setShopPhone(e.target.value)} inputMode="tel" />
              </Field>
              <Field label="منطقة المحل">
                <AreaSelect value={shopArea} onChange={(e) => setShopArea(e.target.value)}>
                  {areaChoices(shopArea).map((item) => (
                    <option key={item.id} value={item.name}>
                      {item.name}
                    </option>
                  ))}
                </AreaSelect>
              </Field>
              <Field label="عنوان المحل">
                <TextInput value={shopAddress} onChange={(e) => setShopAddress(e.target.value)} />
              </Field>
              <Field label="مدة الضمان (يوم، اختياري)">
                <TextInput
                  value={warrantyDays}
                  onChange={(e) => setWarrantyDays(e.target.value)}
                  inputMode="numeric"
                  placeholder="عدد الأيام"
                />
              </Field>
              <Field label="مواعيد العمل (اختياري)">
                <TextInput
                  value={workingHours}
                  onChange={(e) => setWorkingHours(e.target.value)}
                  placeholder="مثال: يوميًا 10ص–10م"
                />
              </Field>
              <fieldset className="space-y-1">
                <legend className="text-sm font-medium text-muted">التخصصات (اختياري)</legend>
                <div className="flex flex-wrap gap-2">
                  {SPECIALTIES.map((item) => (
                    <label key={item} className="flex h-11 cursor-pointer items-center gap-2 rounded-md border border-line bg-bg-elev px-3 text-sm font-medium">
                      <input
                        type="checkbox"
                        className="size-4"
                        checked={specialties.includes(item)}
                        onChange={(e) =>
                          setSpecialties((prev) =>
                            e.target.checked ? [...prev, item] : prev.filter((s) => s !== item),
                          )
                        }
                      />
                      {item}
                    </label>
                  ))}
                </div>
              </fieldset>
              <Button type="submit" disabled={busy}>
                تحديث المحل
              </Button>
            </form>
          </>
        ) : null}
      </section>
      {note ? <p className="text-sm text-pine">{note}</p> : null}
      <Alert>{error}</Alert>
      <PointsSection />
      <section className="space-y-2 rounded-xl border border-line p-4">
        <h2 className="font-semibold">المظهر</h2>
        <p className="text-sm text-muted">الوضع الليلي نسخة غامقة من الأزرق والأبيض — الاختيار بيتحفظ على الجهاز ده.</p>
        <ThemeToggle showLabel />
      </section>
      <PushNotificationsSection />
      <DeletionRequest />
      <UserButton />
    </div>
  );
}

const POINTS_REASON_LABEL: Record<string, string> = {
  order_completed: "طلب مكتمل",
  referral_inviter: "دعوة صديق — مكافأتك كداعي",
  referral_invitee: "دعوة صديق — مكافأتك",
  redeem: "استبدال نقاط في طلب",
};

/** نقاط لمسة + كود الدعوة — الرصيد والسجل والكود بييجوا من الخادم. */
function PointsSection() {
  const [data, setData] = useState<{ balance: number; code: string | null; ledger: PointsLedgerRow[] } | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancel = false;
    getMyPoints()
      .then((res) => {
        if (!cancel) setData(res);
      })
      .catch((e) => {
        if (!cancel) setError(errMsg(e));
      });
    return () => {
      cancel = true;
    };
  }, []);

  const waText = data?.code
    ? `جرّب تطبيق لمسة لصيانة الموبايل — اطلب صيانة أو إكسسوار من أقرب محل بخصم واضح. سجّل بكود الدعوة بتاعي ${data.code} وهناخد إحنا الاتنين 10 نقاط لما تكمل أول طلب.`
    : "";

  return (
    <section className="space-y-3 rounded-xl border border-line bg-bg-elev p-4">
      <h2 className="font-semibold">نقاط لمسة</h2>
      {data == null ? (
        error ? (
          <p className="text-sm text-danger">{error}</p>
        ) : (
          <div className="h-12 animate-pulse rounded-md bg-line" />
        )
      ) : (
        <>
          <p className="text-sm">
            رصيدك:{" "}
            <span className="text-lg font-semibold tabular-nums">{data.balance}</span>{" "}
            نقطة
          </p>
          <p className="text-sm text-muted">
            نقطة لكل طلب مكتمل (صيانة أو إكسسوار). 10 نقاط = 10 ج.م خصم على الإكسسوارات، وأقل استبدال 10 نقاط.
          </p>
          {data.ledger.length ? (
            <ul className="space-y-1 text-sm">
              {data.ledger.map((row, i) => (
                <li key={`${row.createdAt}-${i}`} className="flex justify-between gap-3">
                  <span className="text-muted">{POINTS_REASON_LABEL[row.reason] ?? row.reason}</span>
                  <span className={`font-medium tabular-nums ${row.points > 0 ? "text-pine" : "text-danger"}`}>
                    {row.points > 0 ? `+${row.points}` : row.points}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted">لسه مفيش نقاط — كمّل أول طلب وهتاخد نقطة.</p>
          )}
        </>
      )}
      {data?.code ? (
        <div className="space-y-2 border-t border-line pt-3">
          <h3 className="font-semibold">ادعُ صاحبك</h3>
          <p className="text-sm text-muted">
            صاحبك يسجّل بكودك، ولما يكمل أول طلب هتاخدوا إنتوا الاتنين 10 نقاط.
          </p>
          <p className="text-sm">
            كود الدعوة بتاعك:{" "}
            <span className="font-semibold" dir="ltr">
              {data.code}
            </span>
          </p>
          <a
            href={`https://wa.me/?text=${encodeURIComponent(waText)}`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex h-11 items-center justify-center rounded-md bg-pine px-4 text-sm font-medium text-pine-ink"
          >
            شارك الكود على واتساب
          </a>
        </div>
      ) : null}
    </section>
  );
}

function DeletionRequest() {
  const [open, setOpen] = useState<boolean | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancel = false;
    getMyDeletionRequest()
      .then((row) => {
        if (!cancel) setOpen(row.open);
      })
      .catch(() => {
        if (!cancel) setOpen(false);
      });
    return () => {
      cancel = true;
    };
  }, []);

  return (
    <section className="space-y-2 rounded-xl border border-line p-4">
      <h2 className="font-semibold">حذف الحساب</h2>
      <p className="text-sm text-muted">الطلب بيوصل للمراجعة. الحساب والبيانات ما بتتمسحش تلقائي.</p>
      {open ? (
        <p className="text-sm">طلبك وصل، وهنتراجع عليه.</p>
      ) : (
        <Button
          type="button"
          variant="danger"
          disabled={busy || open == null}
          onClick={() => {
            setBusy(true);
            setError("");
            void requestAccountDeletion()
              .then(() => setOpen(true))
              .catch((err) => setError(errMsg(err)))
              .finally(() => setBusy(false));
          }}
        >
          طلب حذف حسابي وبياناتي
        </Button>
      )}
      <Alert>{error}</Alert>
    </section>
  );
}

function ShopPinForm({
  lat,
  lng,
  located,
  onSaved,
}: {
  lat: number;
  lng: number;
  located: boolean;
  onSaved: () => Promise<unknown>;
}) {
  const [pos, setPos] = useState(located ? { lat, lng } : ASYUT);
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  return (
    <div className="space-y-2">
      <p className="text-sm font-medium">موقع المحل</p>
      <Button
        type="button"
        variant="ghost"
        onClick={() => {
          setError("");
          void readGps()
            .then(setPos)
            .catch((err) => setError(errMsg(err)));
        }}
      >
        حدد موقعي
      </Button>
      <PinMap lat={pos.lat} lng={pos.lng} draggable onChange={(nextLat, nextLng) => setPos({ lat: nextLat, lng: nextLng })} />
      <Button
        type="button"
        disabled={busy}
        onClick={() => {
          setBusy(true);
          setError("");
          setNote("");
          void saveShopLocation({ data: pos })
            .then(() => onSaved())
            .then(() => setNote("اتحفظ الموقع"))
            .catch((err) => setError(errMsg(err)))
            .finally(() => setBusy(false));
        }}
      >
        حفظ الموقع
      </Button>
      {note ? <p className="text-sm text-pine">{note}</p> : null}
      <Alert>{error}</Alert>
    </div>
  );
}

function ShopImageForm({ imageUrl, onSaved }: { imageUrl: string | null; onSaved: () => Promise<unknown> }) {
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <div className="space-y-2">
      <ShopPhoto src={imageUrl} alt="صورة المحل" className="h-36 w-full rounded-lg object-cover" />
      <label
        className={`flex h-11 cursor-pointer items-center justify-center rounded-md border border-line text-sm font-medium ${busy ? "opacity-50" : ""}`}
      >
        {busy ? "بنرفع الصورة..." : "صورة المحل من الكاميرا أو المعرض"}
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="sr-only"
          disabled={busy}
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (!file) return;
            setBusy(true);
            setError("");
            setNote("");
            void compressShopPhoto(file)
              .then((data) => uploadShopImage({ data: { data } }))
              .then(() => onSaved())
              .then(() => setNote("اتحفظت صورة المحل"))
              .catch(async (err) => {
                if (await leaveIfBlocked(err)) return;
                setError(errMsg(err));
              })
              .finally(() => setBusy(false));
          }}
        />
      </label>
      {note ? <p className="text-sm text-pine">{note}</p> : null}
      <Alert>{error}</Alert>
    </div>
  );
}

function WorkPhotosPicker({
  urls,
  onChange,
  disabled,
}: {
  urls: string[];
  onChange: (urls: string[]) => void;
  disabled?: boolean;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function pick(file: File) {
    if (urls.length >= 4 || disabled) return;
    setBusy(true);
    setError("");
    try {
      const data = await compressShopPhoto(file);
      const res = await uploadWorkPhoto({ data: { data } });
      onChange([...urls, res.imageUrl]);
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-2">
      <p className="text-sm font-medium">صور من شغل المحل ({urls.length}/٤)</p>
      <p className="text-xs text-muted">حد أقصى ٤ صور. بتظهر على صفحة المحل، وبتتحفظ مع تحديث بيانات المحل.</p>
      {urls.length ? (
        <div className="grid grid-cols-3 gap-2">
          {urls.map((src, i) => (
            <div key={`${src}-${i}`} className="relative">
              <img src={src} alt="من شغل المحل" className="h-24 w-full rounded-lg object-cover" />
              <button
                type="button"
                aria-label="حذف الصورة"
                disabled={disabled}
                onClick={() => onChange(urls.filter((_, j) => j !== i))}
                className="absolute left-1 top-1 grid size-6 place-items-center rounded-full bg-bg-elev text-danger disabled:opacity-40"
              >
                <X className="size-4" />
              </button>
            </div>
          ))}
        </div>
      ) : null}
      {urls.length < 4 ? (
        <label className="flex h-11 cursor-pointer items-center justify-center gap-2 rounded-md border border-line bg-bg-elev text-sm font-medium">
          <Camera className="size-4" strokeWidth={1.75} />
          {busy ? "بنرفع الصورة..." : "أضف صورة من شغل المحل"}
          <input
            type="file"
            accept="image/*"
            className="sr-only"
            disabled={disabled || busy}
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (!file) return;
              e.target.value = "";
              void pick(file);
            }}
          />
        </label>
      ) : null}
      {error ? <p className="text-sm text-danger">{error}</p> : null}
    </div>
  );
}

function urlBase64ToUint8Array(base64: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = (base64 + padding).replaceAll("-", "+").replaceAll("_", "/");
  const bytes = window.atob(raw);
  return Uint8Array.from(bytes, (c) => c.charCodeAt(0));
}

function PushNotificationsSection() {
  const [supported, setSupported] = useState<boolean | null>(null);
  const [permission, setPermission] = useState<NotificationPermission>("default");
  const [subscribed, setSubscribed] = useState(false);
  const [vapidReady, setVapidReady] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");

  useEffect(() => {
    let cancel = false;
    // جوه تطبيق أندرويد: إشعارات FCM عبر بلاجن Capacitor مش Web Push —
    // مفيش service worker ولا VAPID هنا، والحالة من التوكن المخزن.
    if (isNativeApp()) {
      setSupported(true);
      setVapidReady(true);
      const stored = getStoredAppPushToken();
      setSubscribed(stored != null);
      // لو المستخدم بدّل الحساب على نفس الجهاز، التوكن يتربط بالحساب
      // الحالي (upsert بالتوكن) — صامت، والفشل مش بيأثر على الصفحة.
      if (stored) void saveAppPushToken({ data: { token: stored } }).catch(() => undefined);
      return;
    }
    const ok =
      typeof window !== "undefined" &&
      "serviceWorker" in navigator &&
      "PushManager" in window &&
      "Notification" in window;
    if (!ok) {
      setSupported(false);
      setVapidReady(false);
      return;
    }
    setSupported(true);
    setPermission(Notification.permission);
    void getServiceWorkerRegistration()
      .then((reg) => (reg ? reg.pushManager.getSubscription() : null))
      .then((sub) => {
        if (!cancel) setSubscribed(sub != null);
      })
      .catch(() => {
        if (!cancel) setSubscribed(false);
      });
    void getPushPublicKey()
      .then((res) => {
        if (!cancel) setVapidReady(res.publicKey != null);
      })
      .catch(() => {
        if (!cancel) setVapidReady(false);
      });
    return () => {
      cancel = true;
    };
  }, []);

  async function subscribe() {
    setBusy(true);
    setError("");
    setNote("");
    try {
      // جوه تطبيق أندرويد: تسجيل FCM عبر بلاجن Capacitor.
      if (isNativeApp()) {
        await subscribeAppPush();
        setSubscribed(true);
        setNote("الإشعارات مفعّلة على الجهاز ده");
        return;
      }
      if (Notification.permission === "default") {
        const result = await Notification.requestPermission();
        setPermission(result);
        if (result !== "granted") throw new Error("لازم توافق على الإشعارات من المتصفح الأول");
      } else if (Notification.permission === "denied") {
        throw new Error("الإشعارات مرفوضة من إعدادات المتصفح — فعّلها من إعدادات الموقع");
      }
      const reg = await getServiceWorkerRegistration();
      if (!reg) throw new Error("الـ service worker مش شغال — حدّث الصفحة وحاول تاني");
      const { publicKey } = await getPushPublicKey();
      if (!publicKey) throw new Error("الإشعارات غير مفعّلة حالياً");
      const sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(publicKey),
      });
      const json = sub.toJSON();
      const keys = json.keys ?? {};
      const p256dh = keys["p256dh"];
      const auth = keys["auth"];
      if (!json.endpoint || !p256dh || !auth) throw new Error("الاشتراك فشل — حاول تاني");
      await savePushSubscription({ data: { endpoint: json.endpoint, keys: { p256dh, auth } } });
      setSubscribed(true);
      setNote("الإشعارات مفعّلة على الجهاز ده");
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setBusy(false);
    }
  }

  async function unsubscribe() {
    setBusy(true);
    setError("");
    setNote("");
    try {
      // جوه تطبيق أندرويد: إلغاء تسجيل FCM من الجهاز ومن الخادم.
      if (isNativeApp()) {
        await unsubscribeAppPush();
        setSubscribed(false);
        setNote("ألغينا إشعارات الطلبات على الجهاز ده");
        return;
      }
      const reg = await getServiceWorkerRegistration();
      const sub = await reg?.pushManager.getSubscription();
      if (sub) {
        const endpoint = sub.endpoint;
        await sub.unsubscribe();
        await deletePushSubscription({ data: { endpoint } });
      } else {
        await deletePushSubscription({ data: { endpoint: "" } });
      }
      setSubscribed(false);
      setNote("ألغينا إشعارات الطلبات على الجهاز ده");
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="space-y-2 rounded-xl border border-line p-4">
      <h2 className="font-semibold">إشعارات الطلبات</h2>
      <p className="text-sm text-muted">نبعت لك إشعار على الجهاز ده لما حالة طلبك تتغير، أو لما المحل يحدد سعر الإصلاح.</p>
      {supported === false ? (
        <p className="text-sm text-muted">الإشعارات مش مدعومة على المتصفح ده.</p>
      ) : vapidReady === false ? (
        <p className="text-sm text-muted">الإشعارات غير مفعّلة حالياً.</p>
      ) : permission === "denied" ? (
        <p className="text-sm text-muted">الإشعارات مرفوضة من إعدادات المتصفح — فعّلها من إعدادات الموقع عشان توصلك.</p>
      ) : subscribed ? (
        <>
          <p className="text-sm">الإشعارات مفعّلة على الجهاز ده.</p>
          <Button type="button" variant="ghost" disabled={busy} onClick={() => void unsubscribe()}>
            إلغاء الإشعارات
          </Button>
        </>
      ) : (
        <Button type="button" disabled={busy || vapidReady == null} onClick={() => void subscribe()}>
          فعّل إشعارات الطلبات
        </Button>
      )}
      {note ? <p className="text-sm text-pine">{note}</p> : null}
      <Alert>{error}</Alert>
    </section>
  );
}
