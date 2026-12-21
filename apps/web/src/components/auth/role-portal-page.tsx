import * as React from "react";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { ROLE_PORTAL_PATHS, type UserRole } from "@adulthood/shared";
import { getServerSession } from "@/lib/server-auth";
import { PortalShell } from "@/components/auth/portal-guards";

async function VerifiedRolePortal({
  role,
  title,
  subtitle,
  children,
}: {
  role: UserRole;
  title: string;
  subtitle: string;
  children?: React.ReactNode;
}) {
  const { user } = await getServerSession();
  if (user && user.role !== role) {
    redirect(ROLE_PORTAL_PATHS[user.role]);
  }

  return (
    <PortalShell portalRole={role} title={title} subtitle={subtitle}>
      {children}
    </PortalShell>
  );
}

export function RolePortalPage({
  role,
  title,
  subtitle,
  children,
}: {
  role: UserRole;
  title: string;
  subtitle: string;
  children?: React.ReactNode;
}) {
  return (
    <Suspense
      fallback={
        <div className="flex flex-1 items-center justify-center p-6">
          <p className="text-sm text-muted-foreground">
            Loading {role} portal...
          </p>
        </div>
      }
    >
      <VerifiedRolePortal role={role} title={title} subtitle={subtitle}>
        {children}
      </VerifiedRolePortal>
    </Suspense>
  );
}
