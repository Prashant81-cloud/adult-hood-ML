import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getServerSession } from "@/lib/server-auth";
import {
  ClientRefreshRecovery,
  PortalAuthBridge,
} from "@/components/auth/portal-guards";

async function PortalAuthGate({ children }: { children: React.ReactNode }) {
  const { user, hasRefreshCookie } = await getServerSession();

  if (user) {
    if (user.mustChangePassword) {
      redirect("/change-password");
    }
    return <PortalAuthBridge initialUser={user}>{children}</PortalAuthBridge>;
  }

  if (hasRefreshCookie) {
    return <ClientRefreshRecovery />;
  }

  redirect("/login");
}

export default function PortalsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <Suspense
      fallback={
        <div className="flex flex-1 items-center justify-center p-6">
          <p className="text-sm text-muted-foreground">
            Verifying authentication...
          </p>
        </div>
      }
    >
      <PortalAuthGate>{children}</PortalAuthGate>
    </Suspense>
  );
}
