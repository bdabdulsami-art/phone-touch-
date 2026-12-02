import { useState, type FormEvent } from "react";
import { Link, createFileRoute } from "@tanstack/react-router";
import { authClient, authEnabled } from "@/lib/auth/client";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import { createProfile } from "@/lib/api";
import { AREAS, errMsg } from "@/lib/domain";
import { safeNext } from "@/lib/return-path";
import {
  Alert,
  AreaSelect,
  Boot,
  Button,
  Field,
  HouseMark,
  LegalLinks,
  TermsConsent,
  TextInput,
} from "@/components/ui";

/**
 * صفحة إنشاء حساب جديد (بديل مباشر لرابط /register اللي كان بيرجع 404).
 * نفس نموذج التسجيل الموجود في /login بالظبط، لكن مثبّت على وضع
 * "حساب جديد" من غير تبديل للدخول. صفحة /login الأصلية متغيرتش.
 *
 * تسجيل المحل بيتم بنفس طريقة /login: createProfile بدور technician
 * (اسم المحل، العنوان، التليفون، المنطقة، كود الدعوة، خصم 15%)، والخادم
 * هو اللي بيطالب بكود الدعوة وبيفتح المحل بحالة "قيد المراجعة".
 */
export const Route = createFileRoute("/register")({
  validateSearch: (search: Record<string, unknown>) => ({
    next: safeNext(search.next),
  }),
  component: RegisterPage,
});

function authError(message: string) {
  if (/too many requests/i.test(message)) {
    return "محاولات كتير في وقت قصير. استنى دقيقة وجرب تاني.";
  }
  if (/invalid origin/i.test(message)) {
    return "المتصفح رفض الطلب. حدّث الصفحة وجرب تاني.";
  }
  if (/invalid email or password/i.test(message)) return "الإيميل أو كلمة السر مش صح.";
  if (/user already exists/i.test(message)) return "الحساب ده موجود. ادخل بالإيميل وكلمة السر.";
  return message || "تعذر إنشاء الحساب";
}

function RegisterPage() {
  const { user, isPending } = useCurrentUserState();
  const [kind, setKind] = useState<"client" | "shop">("client");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [inviteCode, setInviteCode] = useState("");
  const [shopName, setShopName] = useState("");
  const [shopAddress, setShopAddress] = useState("");
  const [shopPhone, setShopPhone] = useState("");
  const [shopArea, setShopArea] = useState<string>(AREAS[0].name);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [stay, setStay] = useState(false);
  const [terms, setTerms] = useState(false);
  const { next } = Route.useSearch();

  if (isPending) return <Boot />;
  if (user && !stay) {
    if (typeof window !== "undefined") window.location.replace(next);
    return <Boot />;
  }

  async function claimShop() {
    await createProfile({
      data: {
        role: "technician",
        name,
        phone: shopPhone,
        address: shopAddress,
        area: shopArea,
        shopName,
        discount: 15,
        inviteCode,
        acceptedTerms: terms,
      },
    });
  }

  async function onEmail(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      if (kind === "shop" && stay && user) {
        await claimShop();
        window.location.href = next;
        return;
      }
      const result = await authClient.signUp.email({
        email,
        password,
        name,
        callbackURL: next,
      });
      if (result.error) {
        setError(authError(result.error.message ?? "تعذر إنشاء الحساب"));
        setBusy(false);
        return;
      }
      if (kind === "shop") {
        try {
          await claimShop();
        } catch (err) {
          setStay(true);
          setError(errMsg(err));
          setBusy(false);
          return;
        }
      }
      window.location.href = next;
    } catch (err) {
      setError(authError(errMsg(err)));
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-xl flex-col justify-center px-4 py-10 pb-28">
      <p className="text-sm text-muted">Phone Touch</p>
      <h1 className="mt-2 text-3xl font-semibold leading-tight">إنشاء حساب جديد</h1>
      <p className="mt-3 max-w-md text-muted">
        سجل عشان تطلب صيانة أو إكسسوارات، وتتابع طلباتك لحد ما الجهاز يرجع.
      </p>
      {authEnabled ? (
        <form className="mt-8 space-y-3" onSubmit={(e) => void onEmail(e)}>
          <div className="flex gap-2">
            <Button type="button" variant={kind === "client" ? "primary" : "ghost"} onClick={() => setKind("client")}>
              عميل
            </Button>
            <Button type="button" variant={kind === "shop" ? "primary" : "ghost"} onClick={() => setKind("shop")}>
              محل
            </Button>
          </div>
          {kind === "shop" ? (
            <>
              <p className="rounded-md border border-line bg-bg-elev p-3 text-sm text-muted">
                تسجيل المحلات بيكون بكود دعوة من فريق لمسة، وطلبك بيتراجع عادةً
                خلال 24 ساعة.
              </p>
              <Field label="كود الدعوة">
                <TextInput value={inviteCode} onChange={(e) => setInviteCode(e.target.value)} autoComplete="off" required />
              </Field>
              <Field label="اسم المحل">
                <TextInput value={shopName} onChange={(e) => setShopName(e.target.value)} required />
              </Field>
              <Field label="العنوان">
                <TextInput value={shopAddress} onChange={(e) => setShopAddress(e.target.value)} autoComplete="street-address" required />
              </Field>
              <Field label="التليفون">
                <TextInput
                  value={shopPhone}
                  onChange={(e) => setShopPhone(e.target.value)}
                  inputMode="tel"
                  autoComplete="tel"
                  placeholder="01xxxxxxxxx"
                  required
                />
              </Field>
              <Field label="المنطقة">
                <AreaSelect value={shopArea} onChange={(e) => setShopArea(e.target.value)}>
                  {AREAS.map((item) => (
                    <option key={item.id} value={item.name}>
                      {item.name}
                    </option>
                  ))}
                </AreaSelect>
              </Field>
            </>
          ) : null}
          <Field label="الاسم">
            <TextInput value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" required />
          </Field>
          <Field label="الإيميل">
            <TextInput type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required />
          </Field>
          <Field label="كلمة السر">
            <TextInput
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="new-password"
              minLength={8}
              required
            />
          </Field>
          <TermsConsent checked={terms} onChange={setTerms} />
          <Button type="submit" className="w-full" disabled={busy || !terms}>
            {busy ? "لحظة..." : "إنشاء الحساب"}
          </Button>
          <Alert>{error}</Alert>
          <p className="text-center text-sm">
            عندك حساب بالفعل؟{" "}
            <Link to="/login" className="font-medium text-pine underline">
              سجل دخول
            </Link>
          </p>
        </form>
      ) : (
        <p className="mt-8 text-sm text-muted">تسجيل الدخول غير مفعّل.</p>
      )}
      <footer className="fixed inset-x-0 bottom-0 z-20 bg-bg">
        <div className="py-2">
          <LegalLinks />
        </div>
        <HouseMark />
      </footer>
    </main>
  );
}
