import { Link, createFileRoute } from "@tanstack/react-router";
import { LegalContact, LegalDoc } from "@/components/legal-doc";

export const Route = createFileRoute("/support")({
  component: SupportPage,
});

/**
 * صفحة "الدعم والمساعدة" — تجمع روابط المساعدة والمعلومات في مكان واحد.
 * ملحوظة: التذييل بقى فيه «اشتغل معانا» كمان بقرار صريح من المستخدم
 * (fixes-12)، فالحد القديم «رابطين بس» ما عادش ساري.
 * كل وصف مختصر من محتوى الصفحة نفسها، ومفيش أي بيانات جديدة.
 */
function SupportPage() {
  return (
    <LegalDoc title="الدعم والمساعدة">
      <p>كل روابط المساعدة والمعلومات عن لمسة في مكان واحد.</p>
      <div className="space-y-3">
        <SupportLink
          to="/about"
          title="عن لمسة"
          desc="لمسة وسيط بينك وبين محل صيانة الموبايل القريب — الخصم مكتوب قبل الطلب، وتقدر تتابع جهازك لحد ما يرجع."
        />
        <SupportLink
          to="/faq"
          title="الأسئلة الشائعة"
          desc="إجابات عن أشهر الأسئلة: طلب الصيانة، سعر الإصلاح بعد الفحص، التوصيل، وتتبع الطلب."
        />
        <SupportLink
          to="/contact"
          title="تواصل معنا"
          desc="كلمنا بالبريد أو واتساب بخصوص طلب أو مشكلة في التطبيق، وبنرد عادةً خلال 24 ساعة."
        />
        <SupportLink
          to="/privacy"
          title="سياسة الخصوصية"
          desc="إزاي بياناتك بتتجمع وتتخزن، وإن موقعك الدقيق بيتمسح تلقائيًا بعد 24 ساعة من اكتمال الطلب أو إلغائه أو رفضه."
        />
        <SupportLink
          to="/terms"
          title="الشروط"
          desc="شروط استخدام المنصة، والاتفاق بينك وبين المحل — والخصم المكتوب ملزم بعد الفحص."
        />
        <SupportLink
          to="/work-with-us"
          title="اشتغل معانا"
          desc="ازاي تسجّل محلك بكود دعوة من فريق لمسة، وإيه اللي بيقدّمه لمسة للمحلات."
        />
      </div>
      <LegalContact />
    </LegalDoc>
  );
}

function SupportLink({
  to,
  title,
  desc,
}: {
  to: "/about" | "/faq" | "/contact" | "/privacy" | "/terms" | "/work-with-us";
  title: string;
  desc: string;
}) {
  return (
    <Link to={to} className="block rounded-xl border border-line bg-bg-elev p-4">
      <p className="font-medium">{title}</p>
      <p className="mt-1 text-sm leading-7 text-muted">{desc}</p>
    </Link>
  );
}
