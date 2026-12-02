import { useState, type FormEvent } from "react";
import { Link, createFileRoute } from "@tanstack/react-router";
import { authClient } from "@/lib/auth/client";
import { Shell } from "@/components/phone";
import { Alert, Button, Field, TextInput } from "@/components/ui";

/**
 * صفحة تعيين كلمة سر جديدة — بيوصّلها رابط إعادة التعيين اللي اتبعت
 * على البريد (معامل token في الرابط). بتشتغل لما يكون خادم البريد
 * مهيّأ في better-auth (sendResetPassword) — شوف /forgot-password.
 */
export const Route = createFileRoute("/reset-password")({
  validateSearch: (search: Record<string, unknown>) => ({
    token: typeof search.token === "string" ? search.token : "",
    error: typeof search.error === "string" ? search.error : "",
  }),
  component: ResetPasswordPage,
});

function ResetPasswordPage() {
  const { token, error } = Route.useSearch();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [err, setErr] = useState("");

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (password.length < 8) {
      setErr("كلمة السر لازم تكون 8 أحرف على الأقل.");
      return;
    }
    if (password !== confirm) {
      setErr("كلمتا السر مش متطابقين.");
      return;
    }
    if (busy) return;
    setBusy(true);
    setErr("");
    try {
      const { error: resetError } = await authClient.resetPassword({
        newPassword: password,
        token,
      });
      if (resetError) {
        setErr("الرابط منتهي أو غير صالح. اطلب رابط جديد من صفحة نسيت كلمة السر.");
      } else {
        setDone(true);
      }
    } catch {
      setErr("حصلت مشكلة، حاول تاني بعد شوية.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Shell>
      <div className="mx-auto w-full max-w-md py-6">
        {done ? (
          <div className="rounded-xl border border-line bg-bg-elev p-5 text-center">
            <p className="text-3xl">✅</p>
            <h1 className="mt-2 text-lg font-semibold">تم تغيير كلمة السر</h1>
            <p className="mt-2 text-sm leading-7 text-muted">
              تقدر دلوقتي تسجل دخول بكلمة السر الجديدة.
            </p>
            <Link
              to="/login"
              className="mt-5 inline-flex h-11 items-center rounded-md bg-pine px-4 text-sm font-medium text-pine-ink"
            >
              سجل دخول
            </Link>
          </div>
        ) : !token || error ? (
          <div className="rounded-xl border border-line bg-bg-elev p-5 text-center">
            <h1 className="text-lg font-semibold">الرابط غير صالح</h1>
            <p className="mt-2 text-sm leading-7 text-muted">
              رابط إعادة التعيين ده منتهي أو مش صحيح. اطلب رابط جديد.
            </p>
            <Link
              to="/forgot-password"
              className="mt-5 inline-flex h-11 items-center rounded-md bg-pine px-4 text-sm font-medium text-pine-ink"
            >
              اطلب رابط جديد
            </Link>
          </div>
        ) : (
          <form onSubmit={(e) => void onSubmit(e)} className="rounded-xl border border-line bg-bg-elev p-5">
            <h1 className="text-lg font-semibold">تعيين كلمة سر جديدة</h1>
            <p className="mt-1 text-sm leading-7 text-muted">
              اختار كلمة سر جديدة لحسابك (8 أحرف على الأقل).
            </p>

            <div className="mt-4 space-y-3">
              <Field label="كلمة السر الجديدة">
                <TextInput
                  type="password"
                  required
                  dir="ltr"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete="new-password"
                />
              </Field>
              <Field label="تأكيد كلمة السر">
                <TextInput
                  type="password"
                  required
                  dir="ltr"
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                  autoComplete="new-password"
                />
              </Field>
            </div>

            <Alert>{err}</Alert>

            <Button type="submit" className="mt-5 w-full" disabled={busy}>
              {busy ? "جاري الحفظ…" : "احفظ كلمة السر الجديدة"}
            </Button>
          </form>
        )}
      </div>
    </Shell>
  );
}
