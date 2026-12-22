"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { IdCard, LogOut, ShieldCheck, UserCheck } from "lucide-react";
import {
  APP_NAME,
  LANGUAGE_LABELS,
  ROLE_DESCRIPTIONS,
  ROLE_LABELS,
  ROLE_PORTAL_PATHS,
  type PortalVerificationData,
  type PublicUser,
  type UserRole,
} from "@adulthood/shared";
import { apiFetch, ApiClientError } from "@/lib/api-client";
import { useAuth } from "@/components/auth/auth-provider";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { NotificationBell } from "@/components/notifications/notification-bell";
import { FloatingVoiceAssistant } from "@/components/assistant/floating-voice-assistant";
import {
  SeniorLanguageOnboarding,
  SeniorLanguagePickerButton,
  SeniorLanguageProvider,
} from "@/components/onboarding/senior-language-onboarding";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export function PortalAuthBridge({
  initialUser,
  children,
}: {
  initialUser: PublicUser;
  children: React.ReactNode;
}) {
  const { setUser } = useAuth();

  React.useEffect(() => {
    setUser(initialUser);
  }, [initialUser, setUser]);

  return <>{children}</>;
}

export function ClientRefreshRecovery() {
  const router = useRouter();
  const { refreshUser } = useAuth();

  React.useEffect(() => {
    let active = true;
    void (async () => {
      const user = await refreshUser();
      if (!active) return;
      if (user) {
        if (user.mustChangePassword) {
          router.replace("/change-password");
        } else {
          router.refresh();
        }
      } else {
        router.replace("/login");
      }
    })();
    return () => {
      active = false;
    };
  }, [refreshUser, router]);

  return (
    <div className="flex flex-1 items-center justify-center p-6">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle>Verifying your session</CardTitle>
          <CardDescription>
            Refreshing secure authentication credentials...
          </CardDescription>
        </CardHeader>
      </Card>
    </div>
  );
}

export function PortalShell({
  portalRole,
  title,
  subtitle,
  children,
}: {
  portalRole: UserRole;
  title: string;
  subtitle: string;
  children?: React.ReactNode;
}) {
  const router = useRouter();
  const { user, isLoading, logout } = useAuth();
  const [verifiedData, setVerifiedData] =
    React.useState<PortalVerificationData | null>(null);
  const [portalError, setPortalError] = React.useState<string | null>(null);
  const [isLoggingOut, setIsLoggingOut] = React.useState(false);

  React.useEffect(() => {
    if (isLoading) return;

    if (!user) {
      router.replace("/login");
      return;
    }

    if (user.mustChangePassword) {
      router.replace("/change-password");
      return;
    }

    if (user.role !== portalRole) {
      router.replace(ROLE_PORTAL_PATHS[user.role]);
      return;
    }

    let cancelled = false;
    void (async () => {
      try {
        const data = await apiFetch<PortalVerificationData>(
          `/api/portals/${portalRole}`,
          { method: "GET" }
        );
        if (!cancelled) {
          setVerifiedData(data);
          setPortalError(null);
        }
      } catch (err) {
        if (!cancelled) {
          if (err instanceof ApiClientError && err.status === 401) {
            router.replace("/login");
            return;
          }
          setPortalError(
            err instanceof Error
              ? err.message
              : "Failed to verify portal access"
          );
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [isLoading, user, portalRole, router]);

  const handleLogout = async () => {
    setIsLoggingOut(true);
    try {
      await logout();
    } finally {
      setIsLoggingOut(false);
    }
  };

  if (isLoading || !user || user.mustChangePassword || user.role !== portalRole) {
    return (
      <div className="flex flex-1 items-center justify-center p-6">
        <p className="text-sm text-muted-foreground">Loading portal...</p>
      </div>
    );
  }

  const content = (
    <div className="flex flex-1 flex-col">
      <header className="sticky top-0 z-30 border-b border-border/80 bg-[#fbf8f3]/85 backdrop-blur-md">
        <div className="mx-auto flex w-full max-w-5xl items-center justify-between gap-3 px-6 py-3.5">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="flex items-center gap-2 text-xl font-extrabold tracking-tight text-foreground"
            >
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-[#f29d56] to-[#dc7238] text-xs font-extrabold text-white shadow-[0_4px_12px_rgba(220,114,56,0.35)]">
                aH
              </span>
              {APP_NAME}
            </Link>
            <Badge
              variant="secondary"
              className="border border-border bg-card text-foreground shadow-[0_1px_4px_rgba(92,64,38,0.04)]"
            >
              {ROLE_LABELS[portalRole]} Portal
            </Badge>
          </div>
          <div className="flex items-center gap-2.5">
            <span className="hidden items-center gap-2 rounded-full border border-border bg-card px-3 py-1.5 text-sm font-medium text-foreground shadow-[0_1px_4px_rgba(92,64,38,0.04)] sm:inline-flex">
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-gradient-to-br from-[#f29d56] to-[#dc7238] text-[11px] font-bold text-white">
                {user.name.trim().slice(0, 1).toUpperCase() || "U"}
              </span>
              {user.name}
            </span>
            {portalRole === "senior" ? (
              <>
                <SeniorLanguagePickerButton />
                <Link
                  href="/senior/identity-profile"
                  className="inline-flex h-9 items-center justify-center gap-2 whitespace-nowrap rounded-full border border-border bg-card px-4 text-xs font-semibold text-foreground shadow-[0_2px_8px_rgba(92,64,38,0.04)] transition-colors hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                >
                  <IdCard className="h-4 w-4 text-primary" />
                  <span className="hidden sm:inline">Digital ID &amp; Profile</span>
                  <span className="sm:hidden">ID &amp; Profile</span>
                </Link>
              </>
            ) : null}
            <NotificationBell />
            <Button
              variant="outline"
              size="sm"
              onClick={handleLogout}
              disabled={isLoggingOut}
            >
              <LogOut className="h-4 w-4" />
              {isLoggingOut ? "Signing out..." : "Sign out"}
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 px-6 py-10">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">{title}</h1>
          <p className="mt-1.5 text-base text-muted-foreground">{subtitle}</p>
        </div>

        {portalError ? (
          <Alert variant="destructive">
            <AlertDescription>{portalError}</AlertDescription>
          </Alert>
        ) : null}

        {children ? (
          children
        ) : (
          <div className="grid gap-6 md:grid-cols-2">
            <Card>
              <CardHeader>
                <div className="flex items-center gap-2">
                  <UserCheck className="h-5 w-5 text-primary" />
                  <CardTitle className="text-xl">Authenticated Profile</CardTitle>
                </div>
                <CardDescription>
                  Verified session details from the backend API
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3 text-sm">
                <div className="flex justify-between gap-4 border-b border-border pb-2">
                  <span className="text-muted-foreground">Name</span>
                  <span className="font-medium">{user.name}</span>
                </div>
                <div className="flex justify-between gap-4 border-b border-border pb-2">
                  <span className="text-muted-foreground">Email</span>
                  <span className="font-medium">{user.email}</span>
                </div>
                <div className="flex justify-between gap-4 border-b border-border pb-2">
                  <span className="text-muted-foreground">Role</span>
                  <Badge>{ROLE_LABELS[user.role]}</Badge>
                </div>
                <div className="flex justify-between gap-4 border-b border-border pb-2">
                  <span className="text-muted-foreground">Account Status</span>
                  <Badge variant="outline" className="capitalize">
                    {user.status}
                  </Badge>
                </div>
                <div className="flex justify-between gap-4">
                  <span className="text-muted-foreground">
                    Preferred Language
                  </span>
                  <span className="font-medium">
                    {LANGUAGE_LABELS[user.preferredLanguage]}
                  </span>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <div className="flex items-center gap-2">
                  <ShieldCheck className="h-5 w-5 text-primary" />
                  <CardTitle className="text-xl">Role Access Control</CardTitle>
                </div>
                <CardDescription>
                  {ROLE_DESCRIPTIONS[portalRole]}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3 text-sm">
                <p className="text-muted-foreground">
                  This portal shell is protected by HTTP-only JWT authentication
                  and role-based authorization restricted to{" "}
                  <span className="font-semibold text-foreground">
                    {portalRole}
                  </span>{" "}
                  accounts.
                </p>
                {verifiedData ? (
                  <Alert>
                    <AlertDescription>
                      Backend RBAC check passed for{" "}
                      <span className="font-medium">
                        /api/portals/{verifiedData.portal}
                      </span>
                      .
                    </AlertDescription>
                  </Alert>
                ) : (
                  <p className="text-xs text-muted-foreground">
                    Verifying backend role permissions...
                  </p>
                )}
              </CardContent>
            </Card>
          </div>
        )}
      </main>

      {portalRole === "senior" ? (
        <>
          <SeniorLanguageOnboarding />
          <FloatingVoiceAssistant />
        </>
      ) : null}
    </div>
  );

  if (portalRole === "senior") {
    return <SeniorLanguageProvider>{content}</SeniorLanguageProvider>;
  }

  return content;
}
