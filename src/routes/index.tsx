import { createFileRoute } from "@tanstack/react-router";
import { ClientHome } from "@/components/client-home";
import { InstallBanner } from "@/components/install-banner";
import { Gate, Shell, usePhone } from "@/components/phone";
import { TechHome } from "@/components/tech-home";
import { Boot } from "@/components/ui";
import { useCurrentUserState } from "@/lib/auth/use-current-user";

export const Route = createFileRoute("/")({ component: Home });

function Home() {
  const { user, isPending } = useCurrentUserState();
  if (isPending) return <Boot />;
  if (!user) {
    return (
      <Shell>
        <InstallBanner />
        <ClientHome />
      </Shell>
    );
  }
  return (
    <Gate>
      <Shell>
        <InstallBanner />
        <HomeBody />
      </Shell>
    </Gate>
  );
}

function HomeBody() {
  const { mode } = usePhone();
  return mode === "tech" ? <TechHome /> : <ClientHome />;
}
