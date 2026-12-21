"use client";

import Link from "next/link";
import {
  APP_NAME,
  ROLE_LABELS,
  ROLE_PORTAL_PATHS,
  SUPPORTED_LANGUAGES,
} from "@adulthood/shared";
import { useAuth } from "@/components/auth/auth-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export default function Home() {
  const { user, isLoading, logout } = useAuth();

  return (
    <main className="flex flex-1 flex-col items-center justify-center px-6 py-16">
      <Card className="w-full max-w-xl">
        <CardHeader>
          <div className="flex items-center justify-between gap-4">
            <Badge variant="secondary">Authentication &amp; RBAC</Badge>
            <span className="text-xs text-muted-foreground">
              Languages: {SUPPORTED_LANGUAGES.join(", ")}
            </span>
          </div>
          <CardTitle className="mt-2 text-3xl">{APP_NAME}</CardTitle>
          <CardDescription className="text-base">
            Senior citizen assistance platform connecting seniors, support
            personnel, volunteers, and administrators.
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-4">
          {isLoading ? (
            <p className="text-sm text-muted-foreground">
              Checking active session...
            </p>
          ) : user ? (
            <div className="space-y-4">
              <div className="rounded-lg border border-border bg-secondary/40 p-4 text-sm">
                <p className="font-medium text-foreground">
                  Signed in as {user.name}
                </p>
                <p className="mt-0.5 text-muted-foreground">
                  {user.email} &middot; {ROLE_LABELS[user.role]}
                </p>
              </div>
              <div className="flex flex-wrap gap-3">
                <Link
                  href={
                    user.mustChangePassword
                      ? "/change-password"
                      : ROLE_PORTAL_PATHS[user.role]
                  }
                >
                  <Button size="lg">
                    {user.mustChangePassword
                      ? "Set New Password"
                      : `Open ${ROLE_LABELS[user.role]} Portal`}
                  </Button>
                </Link>
                <Button
                  variant="outline"
                  size="lg"
                  onClick={() => void logout()}
                >
                  Sign out
                </Button>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex flex-wrap gap-3">
                <Link href="/login">
                  <Button size="lg">Sign in</Button>
                </Link>
              </div>
              <p className="text-sm text-muted-foreground">
                Access is managed by platform administrators. Use the credentials
                provided by your coordinator to sign in.
              </p>
            </div>
          )}
        </CardContent>
      </Card>
    </main>
  );
}
