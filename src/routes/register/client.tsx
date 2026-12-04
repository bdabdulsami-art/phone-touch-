import { useState, type FormEvent } from "react";
import { Link, createFileRoute } from "@tanstack/react-router";
import { authClient, authEnabled } from "@/lib/auth/client";
import { REFERRAL_KEY } from "@/components/phone";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import { errMsg } from "@/lib/domain";
import { safeNext } from "@/lib/return-path";
import { Alert, Boot, Button, Field, HouseMark, LegalLinks, TermsConsent, TextInput } from "@/components/ui";

/**
 * إنشاء حساب عميل بس — نفس نموذج العميل اللي كان في /register بالظبط
 * (الاسم، الإيميل، كلمة السر، موافقة الشروط)، من غير أي حقول محل.
 */
export const Route = createFileRoute("/register/client")({
  validateSearch: (search: Record<string, unknown>) => ({
    next: safeNext(search.next),
  }),
  component: RegisterClientPage,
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

function RegisterClientPage() {
  const { user, isPending } = useCurrentUserState();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  // كود دعوة صديق (اختياري): بيتخزن مؤقتًا وبيتطبق لما البروفايل يكمل.
  const [referralCode, setReferralCode] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [terms, setTerms] = useState(false);
  const { next } = Route.useSearch();

  if (isPending) return <Boot />;
  if (user) {
    if (typeof window !== "undefined") window.location.replace(next);
    return <Boot />;
  }

  async function onEmail(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      // كود الدعوة بيتخزن قبل التسجيل، وبيتطبق لما البروفايل يكمل بعد كده.
      try {
        const code = referralCode.trim().toUpperCase();
        if (code) window.localStorage.setItem(REFERRAL_KEY, code);
        else window.localStorage.removeItem(REFERRAL_KEY);
      } catch {
        /* ignore */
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
      window.location.href = next;
    } catch (err) {
      setError(authError(errMsg(err)));
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-xl flex-col justify-center px-4 py-10 pb-28">
      <p className="text-sm text-muted">Phone Touch</p>
      <h1 className="mt-2 text-3xl font-semibold leading-tight">إنشاء حساب عميل</h1>
      <p className="mt-3 max-w-md text-muted">
        سجل عشان تطلب صيانة أو إكسسوارات، وتتابع طلباتك لحد ما الجهاز يرجع.
      </p>
      {authEnabled ? (
        <form className="mt-8 space-y-3" onSubmit={(e) => void onEmail(e)}>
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
          <Field label="كود دعوة صديق (اختياري)">
            <TextInput
              value={referralCode}
              onChange={(e) => setReferralCode(e.target.value)}
              autoComplete="off"
              dir="ltr"
              placeholder="مثال: LM-AB12CD"
            />
            <p className="mt-1 text-xs text-muted">
              لو صاحبك دعاك، اكتب كوده هنا — هتاخدوا إنتوا الاتنين 10 نقاط لما تكمل أول طلب.
            </p>
          </Field>
          <TermsConsent checked={terms} onChange={setTerms} />
          <Button type="submit" className="w-full" disabled={busy || !terms}>
            {busy ? "لحظة..." : "إنشاء الحساب"}
          </Button>
          <Alert>{error}</Alert>
          <p className="text-center text-sm">
            <Link to="/register" search={{ next }} className="font-medium text-pine underline">
              رجوع
            </Link>
            {" · "}
            عندك حساب بالفعل؟{" "}
            <Link to="/login" search={{ next }} className="font-medium text-pine underline">
              سجل دخول
            </Link>
          </p>
          <Link
            to="/"
            className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-md border border-line bg-bg-elev px-4 text-sm font-medium text-ink transition-opacity duration-150 active:opacity-80"
          >
            تصفح كزائر
          </Link>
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
