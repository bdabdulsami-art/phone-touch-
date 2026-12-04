import { useEffect } from "react";
import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from "react";
import { Link, useRouterState } from "@tanstack/react-router";
import { Star } from "lucide-react";
import { SHOP_PLACEHOLDER, phoneOk } from "@/lib/domain";

export const fieldClass =
  "h-11 w-full rounded-md border border-line bg-bg-elev px-3 text-base text-ink outline-none placeholder:text-subtle focus-visible:border-accent";

export function Button({
  variant = "primary",
  className = "",
  type = "button",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "ghost" | "danger" }) {
  const look =
    variant === "primary"
      ? "bg-pine text-pine-ink"
      : variant === "danger"
        ? "bg-danger-soft text-danger"
        : "border border-line bg-bg-elev text-ink";
  return (
    <button
      type={type}
      className={`inline-flex h-11 items-center justify-center gap-2 rounded-md px-4 text-sm font-medium transition-opacity duration-150 active:opacity-80 disabled:opacity-50 ${look} ${className}`}
      {...props}
    />
  );
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block space-y-1">
      <span className="text-sm font-medium text-muted">{label}</span>
      {children}
    </label>
  );
}

export function TextInput(props: InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={`${fieldClass} ${props.className ?? ""}`} />;
}

export function AreaSelect(props: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select {...props} className={`${fieldClass} ${props.className ?? ""}`} />;
}

export function TextArea(props: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      {...props}
      className={`min-h-28 w-full rounded-md border border-line bg-bg-elev px-3 py-3 text-base text-ink outline-none placeholder:text-subtle focus-visible:border-accent ${props.className ?? ""}`}
    />
  );
}

export function Stars({ value, count }: { value: number | null; count?: number }) {
  const shown = value ?? 0;
  return (
    <span className="inline-flex items-center gap-1 text-sm">
      <span className="inline-flex" aria-hidden="true">
        {[1, 2, 3, 4, 5].map((i) => (
          <Star
            key={i}
            className={`size-3.5 ${i <= Math.round(shown) && value != null ? "fill-pine text-pine" : "text-line"}`}
            strokeWidth={1.75}
          />
        ))}
      </span>
      <span className="tabular-nums text-muted">
        {value == null ? "جديد" : value.toFixed(1)}
        {count != null ? ` · ${count}` : ""}
      </span>
    </span>
  );
}

export function Discount({ value }: { value: number }) {
  return (
    <span className="inline-flex h-7 items-center rounded-md bg-pine px-2 text-xs font-medium text-pine-ink">
      خصم {value}%
    </span>
  );
}

export function PhoneActions({ phone, whatsappOnly }: { phone: string; whatsappOnly?: boolean }) {
  const local = phoneOk(phone);
  if (!local) return null;
  const wa = `20${local.slice(1)}`;
  const look =
    "inline-flex h-11 items-center justify-center rounded-md border border-line bg-bg-elev px-4 text-sm font-medium";
  if (whatsappOnly) {
    return (
      <div className="flex flex-wrap gap-2">
        <a href={`https://wa.me/${wa}`} target="_blank" rel="noreferrer" className={look}>
          كلّم المحل على واتساب
        </a>
      </div>
    );
  }
  return (
    <div className="flex flex-wrap gap-2">
      <a href={`tel:${local}`} className={look}>
        اتصال
      </a>
      <a href={`https://wa.me/${wa}`} target="_blank" rel="noreferrer" className={look}>
        واتساب
      </a>
    </div>
  );
}

export function ShopPhoto({ src, alt = "", className }: { src: string | null; alt?: string; className?: string }) {
  return (
    <img src={src || SHOP_PLACEHOLDER} alt={alt} className={className ?? "size-12 shrink-0 rounded-md object-cover"} />
  );
}

export function Alert({ children }: { children: ReactNode }) {
  if (!children) return null;
  return <p className="text-sm text-danger">{children}</p>;
}

export function HouseMark() {
  return (
    <div className="bg-pine text-pine-ink">
      <div className="mx-auto flex h-9 max-w-xl items-center justify-center gap-2 px-4 text-xs">
        <span aria-hidden className="size-2 shrink-0 rounded-sm bg-pine-ink" />
        <span className="font-semibold">عبد السميع</span>
      </div>
    </div>
  );
}

/** سطر توقيع خافت (Fixes-19) — «● عبد السميع» في آخر صفحة «حسابي»
    وصفحات المعلومات، بدل الشريط الأزرق اللي كان في الفوتر العام. */
export function CreditLine() {
  return (
    <p className="flex items-center justify-center gap-2 py-2 text-xs text-subtle">
      <span aria-hidden className="size-2 shrink-0 rounded-sm bg-subtle" />
      <span className="font-semibold">عبد السميع</span>
    </p>
  );
}

const INFO_PATHS = ["/about", "/support", "/work-with-us", "/faq", "/contact", "/privacy", "/terms"];

/**
 * لينكات صفحات المعلومات (Fixes-18 — إصلاح الجليتش اللي في الفيديو):
 * الدوس على لينك وإنت أصلاً على صفحة معلومات بيستبدل الصفحة بدل ما يضيف
 * واحدة جديدة فوقها — عشان الصفحات ما تتكومش فوق بعض في التاريخ، ودوسة
 * الرجوع ترجعك للصفحة اللي كنت فيها على طول. والدوس على لينك الصفحة
 * اللي إنت فيها أصلاً مش بيعمل حاجة.
 */
export function LegalLinks({ tone = "muted" }: { tone?: "muted" | "on-pine" }) {
  const path = useRouterState({ select: (s) => s.location.pathname });
  const look = tone === "on-pine" ? "text-pine-ink/80" : "text-muted";
  const onInfoPage = INFO_PATHS.includes(path);
  return (
    <p className={`flex flex-wrap items-center justify-center gap-3 text-xs ${look}`}>
      {(
        [
          ["/about", "عن لمسة"],
          ["/support", "الدعم والمساعدة"],
          ["/work-with-us", "اشتغل معانا"],
        ] as const
      ).map(([to, label]) => (
        <Link
          key={to}
          to={to}
          replace={onInfoPage}
          onClick={(e) => {
            if (to === path) e.preventDefault();
          }}
          className="underline"
        >
          {label}
        </Link>
      ))}
    </p>
  );
}

export function TermsConsent({
  checked,
  onChange,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className="flex items-start gap-3 text-sm">
      <input
        type="checkbox"
        className="mt-1 size-4"
        checked={checked}
        required
        onChange={(e) => onChange(e.target.checked)}
      />
      <span>
        أوافق على <Link to="/terms" className="underline">الشروط</Link> و{" "}
        <Link to="/privacy" className="underline">سياسة الخصوصية</Link>
      </span>
    </label>
  );
}

export function Boot() {
  return (
    <main className="grid min-h-dvh place-items-center bg-[#1E5A96] px-6 text-white">
      <div className="text-center">
        <img src="/icons/icon-512.png" alt="" className="mx-auto size-24 rounded-2xl" />
        <p className="mt-4 text-2xl font-semibold tracking-tight">لمسة</p>
        <p className="mt-1 text-sm text-white/80">Phone Touch</p>
      </div>
    </main>
  );
}

/** حوار تأكيد داخل التطبيق بدل حوار المتصفح الأصلي — طبقة ثابتة فوق الصفحة تمنع
    التفاعل مع اللي وراها، وبتتقفل من زر التراجع أو الضغط برّه الحوار أو زر Escape
    من غير ما تمس أي بيانات. زر التأكيد أخضر غامق (primary) وزر التراجع محايد. */
export function ConfirmDialog({
  message,
  confirmLabel,
  cancelLabel = "تراجع",
  busy = false,
  onConfirm,
  onCancel,
}: {
  message: string;
  confirmLabel: string;
  cancelLabel?: string;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape" && !busy) onCancel();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [busy, onCancel]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-4 sm:items-center"
      onClick={() => {
        if (!busy) onCancel();
      }}
    >
      <div
        className="w-full max-w-sm space-y-4 rounded-xl border border-line bg-bg-elev p-5"
        onClick={(e) => e.stopPropagation()}
      >
        <p className="text-base font-medium">{message}</p>
        <div className="flex flex-wrap gap-2">
          <Button disabled={busy} onClick={onConfirm}>
            {confirmLabel}
          </Button>
          <Button variant="ghost" disabled={busy} onClick={onCancel}>
            {cancelLabel}
          </Button>
        </div>
      </div>
    </div>
  );
}
