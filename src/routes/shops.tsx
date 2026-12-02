import { createFileRoute } from "@tanstack/react-router";
import { Shell } from "@/components/phone";
import { ClientHome } from "@/components/client-home";

/**
 * صفحة "المحلات" — نفس قائمة المحلات والإكسسوارات الموجودة في الصفحة
 * الرئيسية (نفس البيانات، نفس البحث والفلاتر)، لكن برابط مباشر /shops.
 * كان الرابط بيرجع 404.
 */
export const Route = createFileRoute("/shops")({
  component: ShopsPage,
});

function ShopsPage() {
  return (
    <Shell>
      <ClientHome />
    </Shell>
  );
}
