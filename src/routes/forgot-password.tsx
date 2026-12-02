import { useState, type FormEvent } from "react";
import { Link, createFileRoute } from "@tanstack/react-router";
import { authClient } from "@/lib/auth/client";
import { LEGAL_CONTACT } from "@/lib/legal";
import { Shell } from "@/components/phone";
import { Button, Field, TextInput } from "@/components/ui";

/**
 * صفحة "نسيت كلمة السر" — تطلب رابط إعادة تعيين على البريد.
 *
 * إرسال البريد يتم عن طريق authClient.requestPasswordReset، اللي بيبعت
 * POST /api/auth/request-password-reset — وده اسم النقطة (endpoint) في
 * better-auth 1.6.x. الاسم القديم authClient.forgetPassword بيبعت
 * POST /api/auth/forget-password، ودي نقطة مش موجودة أصلًا في
 * better-auth 1.6.x فالخادم بيرجع 404 (حصل فعلًا 2026-12-02).
 * لو فشل الإرسال بتظهر للمستخدم بديل واضح: التواصل مع فريق لمسة
 * (البريد / واتساب) عشان يساعده في استعادة الحساب، بدل ما يفضل
 * مستني بريد مش هيوصله.
 */
export const Route = createFileRoute("/forgot-password")({
  component: ForgotPasswordPage,
});

function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [failed, setFailed] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const addr = email.trim().toLowerCase();
    if (!addr || busy) return;
    setBusy(true);
    setFailed(false);
    try {
      const { error } = await authClient.requestPasswordReset({
        email: addr,
        redirectTo: "/reset-password",
      });
      if (error) setFailed(true);
      else setSent(true);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Shell>
      <div className="mx-auto w-full max-w-md py-6">
        {sent ? (
          <div className="rounded-xl border border-line bg-bg-elev p-5 text-center">
            <p className="text-3xl">✉️</p>
            <h1 className="mt-2 text-lg font-semibold">بعتنا رابط إعادة التعيين</h1>
            <p className="mt-2 text-sm leading-7 text-muted">
              لو البريد ده مسجل عندنا، هيوصلك رابط إعادة تعيين كلمة السر.
              افتح الرابط من نفس المتصفح واكتب كلمة سر جديدة.
            </p>
            <p className="mt-3 text-xs leading-6 text-muted">
              مش لاقي البريد؟ دور في البريد العشوائي (Spam)، ولو موصلش خلال
              دقائق كلم فريق لمسة على {LEGAL_CONTACT.email}.
            </p>
            <Link
              to="/login"
              className="mt-5 inline-flex h-11 items-center rounded-md bg-pine px-4 text-sm font-medium text-pine-ink"
            >
              رجوع لتسجيل الدخول
            </Link>
          </div>
        ) : (
          <form onSubmit={(e) => void onSubmit(e)} className="rounded-xl border border-line bg-bg-elev p-5">
            <h1 className="text-lg font-semibold">نسيت كلمة السر؟</h1>
            <p className="mt-1 text-sm leading-7 text-muted">
              اكتب البريد الإلكتروني اللي سجلت بيه، وهنبعتلك رابط تعيين كلمة
              سر جديدة.
            </p>

            <div className="mt-4">
              <Field label="البريد الإلكتروني">
                <TextInput
                  type="email"
                  required
                  dir="ltr"
                  placeholder="name@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  autoComplete="email"
                />
              </Field>
            </div>

            {failed ? (
              <div className="mt-4 rounded-md border border-line bg-bg p-3 text-sm leading-7">
                <p className="font-medium">مقدرناش نبعت رابط إعادة التعيين دلوقتي.</p>
                <p className="mt-1 text-muted">
                  كلم فريق لمسة وهنساعدك ترجع حسابك: البريد{" "}
                  <a className="font-medium text-pine underline" href={`mailto:${LEGAL_CONTACT.email}`}>
                    {LEGAL_CONTACT.email}
                  </a>{" "}
                  أو واتساب{" "}
                  <a className="font-medium text-pine underline" href={LEGAL_CONTACT.whatsapp}>
                    {LEGAL_CONTACT.phone}
                  </a>
                  . {LEGAL_CONTACT.reply}.
                </p>
              </div>
            ) : null}

            <Button type="submit" className="mt-5 w-full" disabled={busy}>
              {busy ? "جاري الإرسال…" : "ابعت رابط إعادة التعيين"}
            </Button>

            <p className="mt-4 text-center text-sm">
              افتكرت كلمة السر؟{" "}
              <Link to="/login" className="font-medium text-pine underline">
                سجل دخول
              </Link>
            </p>
          </form>
        )}
      </div>
    </Shell>
  );
}
