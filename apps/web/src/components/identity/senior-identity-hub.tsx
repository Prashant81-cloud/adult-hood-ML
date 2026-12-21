"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import type {
  SeniorIdentityRecord,
  SeniorIdentityResponseData,
} from "@adulthood/shared";
import { apiFetch } from "@/lib/api-client";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { SeniorIdentityWorkspace } from "./senior-identity-workspace";
import { SeniorIdentityProfileForm } from "./senior-identity-profile-form";

export function SeniorIdentityHub() {
  const [identity, setIdentity] = React.useState<SeniorIdentityRecord | null>(
    null
  );
  const [isLoading, setIsLoading] = React.useState(true);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);

  React.useEffect(() => {
    let active = true;
    apiFetch<SeniorIdentityResponseData>("/api/identity/me", {
      method: "GET",
    })
      .then((res) => {
        if (!active) return;
        setIdentity(res.identity);
        setErrorMessage(null);
      })
      .catch((err) => {
        if (!active) return;
        setErrorMessage(
          err instanceof Error
            ? err.message
            : "Failed to load digital identity"
        );
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="space-y-8">
      <div>
        <Link
          href="/senior"
          className="inline-flex h-9 items-center justify-center gap-2 whitespace-nowrap rounded-md border border-border bg-card px-3 text-sm font-medium text-foreground shadow-xs transition-colors hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Senior Portal
        </Link>
      </div>

      {isLoading ? (
        <Card>
          <CardHeader>
            <CardTitle>Digital Senior Citizen Identity</CardTitle>
            <CardDescription>
              Loading your adultHOOD identity card and profile details...
            </CardDescription>
          </CardHeader>
        </Card>
      ) : errorMessage && !identity ? (
        <Alert variant="destructive">
          <AlertDescription>{errorMessage}</AlertDescription>
        </Alert>
      ) : (
        <>
          <SeniorIdentityWorkspace
            externalIdentity={identity}
            onIdentityUpdated={setIdentity}
          />
          <SeniorIdentityProfileForm
            showBackLink={false}
            externalIdentity={identity}
            onIdentityUpdated={setIdentity}
          />
        </>
      )}
    </div>
  );
}
