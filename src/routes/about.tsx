import { createFileRoute } from "@tanstack/react-router";
import { LegalDoc } from "@/components/legal-doc";

export const Route = createFileRoute("/about")({ component: AboutPage });

function AboutPage() {
  return (
    <LegalDoc title="عن لمسة">
      <p>
        لمسة وسيط بينك وبين محل صيانة الموبايل القريب. الخصم مكتوب قبل الطلب، وتقدر تتابع الجهاز لحد ما يرجع.
      </p>
      <section className="space-y-2">
        <h2 className="text-base font-semibold">إزاي بتشتغل</h2>
        <ol className="list-decimal space-y-2 pe-5">
          <li>اختار محل ظاهر وحسابه مفعّل.</li>
          <li>اطلب صيانة أو إكسسوار. الدخول مطلوب عند الطلب فقط.</li>
          <li>تابع حالة الطلب من «طلباتي» لحد ما الجهاز يرجع.</li>
        </ol>
      </section>
      <section className="space-y-1">
        <h2 className="text-base font-semibold">التواصل</h2>
        <p>البريد: يُضاف لاحقًا</p>
        <p>التليفون: يُضاف لاحقًا</p>
      </section>
    </LegalDoc>
  );
}
