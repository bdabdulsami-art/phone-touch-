import { createFileRoute } from "@tanstack/react-router";
import { LegalContact, LegalDoc } from "@/components/legal-doc";

export const Route = createFileRoute("/privacy")({ component: PrivacyPage });

function PrivacyPage() {
  return (
    <LegalDoc title="سياسة الخصوصية">
      <p>لمسة وسيط بينك وبين محل صيانة الموبايل. الصفحة دي بتوضح البيانات اللي بنسجلها، ومين يشوفها.</p>
      <section className="space-y-1">
        <h2 className="text-base font-semibold">إيه اللي بنجمعه، وليه</h2>
        <p>الاسم والتليفون والعنوان عشان الطلب يوصل للمحل الصح، وتقدر تتابع جهازك.</p>
        <p>موقع المحل على الخريطة عشان العميل يشوف المكان ويطلب الاتجاهات.</p>
        <p>موقعك أنت بنسجله مع الطلب فقط لو علّمت «شارك موقعي».</p>
        <p>صورة المحل، وصور الجهاز في طلب الصيانة، وتفاصيل الطلب والخصم.</p>
      </section>
      <section className="space-y-1">
        <h2 className="text-base font-semibold">مين يشوف إيه</h2>
        <p>موقع المحل يظهر للعملاء بعد ما المحل يثبّت دبوسه ويكون حسابه نشط.</p>
        <p>موقع العميل ما يظهرش في أي صفحة عامة. صاحب المحل يشوفه بعد قبول الطلب فقط، وإحداثياته بتتبعت لخدمة خرائط جوجل لما تتفتح خريطة الطلب.</p>
        <p>بعد ٢٤ ساعة من اكتمال الطلب أو إلغائه أو رفضه، إحداثيات العميل بتتمسح من الطلب. الطلب نفسه يفضل للتبع.</p>
        <p>قبل القبول، المحل يشوف المنطقة من غير الإحداثيات.</p>
      </section>
      <section className="space-y-1">
        <h2 className="text-base font-semibold">خدمات بنعتمد عليها</h2>
        <p>الاستضافة على Vercel، وقاعدة البيانات على Neon.</p>
        <p>صور المحل على Vercel Blob.</p>
        <p>خرائط العرض (صفحة المحل وصفحة الطلب) من خرائط جوجل بتضمين من غير مفتاح. خريطة تحديد الدبوس في «حسابي» ونموذج الطلب من Esri ومساهمي OpenStreetMap. زرار الاتجاهات بيفتح رابط خرائط جوجل في صفحة برّه التطبيق.</p>
      </section>
      <section className="space-y-1">
        <h2 className="text-base font-semibold">حذف البيانات</h2>
        <p>من «حسابي» اضغط «طلب حذف حسابي وبياناتي». الطلب بيوصل للمراجعة، ومفيش حذف تلقائي. هنكلّمك على بيانات التواصل تحت قبل ما يتمسح الحساب.</p>
      </section>
      <LegalContact />
    </LegalDoc>
  );
}
