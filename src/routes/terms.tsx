import { createFileRoute } from "@tanstack/react-router";
import { LegalContact, LegalDoc } from "@/components/legal-doc";

export const Route = createFileRoute("/terms")({ component: TermsPage });

function TermsPage() {
  return (
    <LegalDoc title="شروط الاستخدام">
      <p>لمسة تطبيق وسيط. بنعرّف العميل على محل، وبننقل الطلب. العقد على الصيانة أو الإكسسوار بين العميل والمحل.</p>
      <section className="space-y-1">
        <h2 className="text-base font-semibold">المحل</h2>
        <p>المحلات مسؤولة عن جودة الشغل، وميعاد التسليم، وسلامة الجهاز بعد ما تستلمه.</p>
        <p>الخصم المكتوب على الإصلاح يلتزم بيه المحل بعد الفحص. سعر الإكسسوار هو السعر الظاهر وقت الطلب.</p>
        <p>الحساب يظهر للعملاء بعد مراجعة كود الدعوة. لو الحساب اتوقف أو اتحظر، الطلبات الجديدة تقف والمحل يشوف حالة الحساب.</p>
      </section>
      <section className="space-y-1">
        <h2 className="text-base font-semibold">العميل</h2>
        <p>اكتب وصف العطل بصدق، ومتسلّمش جهاز فيه بيانات مفتوحة لو هتستخدم الدليفري. حط قفل للشاشة قبل التسليم.</p>
        <p>مشاركة الموقع اختيار. من غيرها المحل يشوف المنطقة فقط لحد ما تقبل الطلب وتتفقوا على العنوان.</p>
      </section>
      <section className="space-y-1">
        <h2 className="text-base font-semibold">المسموح والممنوع</h2>
        <p>ممنوع حساب باسم محل مش بتاعك، أو طلب وهمي، أو إساءة للطرف التاني.</p>
        <p>نقدر نوقف الحساب لو الاستخدام يضر عميل أو محل أو التطبيق. الإيقاف مش حذف للبيانات؛ الحذف يتم بطلب منفصل وبعد مراجعة.</p>
      </section>
      <LegalContact />
    </LegalDoc>
  );
}
