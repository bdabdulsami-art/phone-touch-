import { Link, createFileRoute } from "@tanstack/react-router";
import { LegalContact, LegalDoc } from "@/components/legal-doc";

export const Route = createFileRoute("/work-with-us")({ component: WorkWithUsPage });

function WorkWithUsPage() {
  return (
    <LegalDoc title="اشتغل معانا">
      <p>
        لو عندك محل صيانة موبايل، لمسة بتوصّلك لعملاء قريبين منك. محلك بيبقى له
        صفحة خاصة، والخصم مكتوب قبل الطلب، والعميل يقدر يتابع طلبه لحد ما جهازه
        يرجع.
      </p>
      <section className="space-y-2">
        <h2 className="text-base font-semibold">إزاي تسجّل محلك</h2>
        <ol className="list-decimal space-y-2 pe-5">
          <li>
            اطلب كود دعوة من فريق لمسة — من صفحة{" "}
            <Link to="/contact" className="underline">
              تواصل معنا
            </Link>
            ، بالبريد أو واتساب.
          </li>
          <li>
            افتح صفحة التسجيل واختار «محل»، وبعدين اكتب اسم المحل والعنوان
            والتليفون والمنطقة وكود الدعوة.
          </li>
          <li>
            طلبك بيتراجع، وبعد الموافقة تقدر تدير طلباتك ومنتجاتك من لوحة المحل.
          </li>
        </ol>
      </section>
      <section className="space-y-2">
        <h2 className="text-base font-semibold">إيه اللي بيقدّمه لمسة لمحلك</h2>
        <ul className="list-disc space-y-2 pe-5">
          <li>صفحة خاصة لمحلك فيها الخصم والأسعار الاسترشادية وآراء العملاء.</li>
          <li>العميل بيشوف نسبة الخصم قبل ما يأكّد الطلب.</li>
          <li>تواصل واتساب مباشر بينك وبين العميل.</li>
          <li>لوحة للمحل تدير منها الطلبات والإكسسوارات والأسعار ونسبة الخصم.</li>
          <li>العميل يقدر يقيّم محلك بعد اكتمال الصيانة.</li>
        </ul>
      </section>
      <div>
        <Link
          to="/register"
          search={{ next: "/" }}
          className="inline-flex h-10 items-center rounded-md bg-pine px-4 text-sm font-medium text-pine-ink"
        >
          سجّل محلك
        </Link>
      </div>
      <LegalContact />
    </LegalDoc>
  );
}
