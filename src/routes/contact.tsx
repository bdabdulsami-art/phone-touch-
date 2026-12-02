import { createFileRoute } from "@tanstack/react-router";
import { LEGAL_CONTACT } from "@/lib/legal";
import { LegalDoc } from "@/components/legal-doc";
import { PhoneActions } from "@/components/ui";

export const Route = createFileRoute("/contact")({
  component: ContactPage,
});

/**
 * صفحة "تواصل معنا" — بيانات التواصل مأخوذة من صفحة "عن لمسة" وسياسة
 * الخصوصية فقط (فريق لمسة، البريد، الهاتف/واتساب، الرد خلال 24 ساعة).
 * مفيش نموذج إرسال لأن مفيش خادم بريد مهيّأ في التطبيق؛ التواصل مباشر
 * بالبريد أو واتساب.
 */
function ContactPage() {
  return (
    <LegalDoc title="تواصل معنا">
      <p>
        لو عندك سؤال عن طلب، أو مشكلة في التطبيق، أو انت صاحب محل وعايز تسجل
        معانا — كلمنا في أي وقت، وبنرد عادةً خلال 24 ساعة.
      </p>

      <div className="space-y-3">
        <div className="rounded-xl border border-line bg-bg-elev p-4">
          <p className="text-xs text-muted">البريد الإلكتروني</p>
          <a className="mt-1 block font-medium underline" href={`mailto:${LEGAL_CONTACT.email}`} dir="ltr">
            {LEGAL_CONTACT.email}
          </a>
        </div>

        <div className="rounded-xl border border-line bg-bg-elev p-4">
          <p className="text-xs text-muted">الهاتف / واتساب</p>
          <p className="mt-1 font-medium" dir="ltr">
            {LEGAL_CONTACT.phone}
          </p>
          <div className="mt-3">
            <PhoneActions phone={LEGAL_CONTACT.phone} />
          </div>
        </div>

        <div className="rounded-xl border border-line bg-bg-elev p-4">
          <p className="text-xs text-muted">وقت الرد</p>
          <p className="mt-1 font-medium">{LEGAL_CONTACT.reply}</p>
        </div>
      </div>

      <p className="text-sm leading-7 text-muted">
        لو بتتواصل بخصوص طلب معين، اكتب رقم الطلب في رسالتك عشان نرد عليك
        أسرع. ولو بتبلّغ عن مشكلة في التطبيق، اكتب نوع موبايلك والمتصفح اللي
        بتستخدمه.
      </p>
    </LegalDoc>
  );
}
