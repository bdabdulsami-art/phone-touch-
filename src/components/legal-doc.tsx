import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { BottomDock } from "@/components/phone";
import { CreditLine } from "@/components/ui";
import { LEGAL_CONTACT } from "@/lib/legal";

export function LegalDoc({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="min-h-dvh bg-bg">
      <main className="mx-auto w-full max-w-xl space-y-6 px-4 py-8 pb-48">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={() => {
              if (window.history.length > 1) window.history.back();
              else window.location.assign("/");
            }}
            className="inline-flex h-10 items-center gap-1 rounded-md border border-line bg-bg-elev px-3 text-sm font-medium text-ink"
          >
            <span aria-hidden>›</span> رجوع
          </button>
          <Link to="/" className="text-sm text-muted">
            لمسة
          </Link>
        </div>
        <h1 className="text-2xl font-semibold">{title}</h1>
        <div className="space-y-5 text-sm leading-7">{children}</div>
        {/* توقيع خافت في آخر الصفحة (Fixes-19) — بدل الشريط الأزرق اللي كان في الفوتر. */}
        <div className="border-t border-line pt-2">
          <CreditLine />
        </div>
      </main>
      <BottomDock />
    </div>
  );
}

export function LegalContact() {
  return (
    <section className="space-y-1">
      <h2 className="text-base font-semibold">التواصل</h2>
      <p>الاسم: {LEGAL_CONTACT.name}</p>
      <p>
        البريد:{" "}
        <a className="underline" href={`mailto:${LEGAL_CONTACT.email}`}>
          {LEGAL_CONTACT.email}
        </a>
      </p>
      <p>
        الهاتف/واتساب:{" "}
        <a className="underline" href={LEGAL_CONTACT.whatsapp} dir="ltr">
          {LEGAL_CONTACT.phone}
        </a>
      </p>
      <p>{LEGAL_CONTACT.reply}</p>
    </section>
  );
}
