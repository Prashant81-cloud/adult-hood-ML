import { Suspense } from "react";
import Link from "next/link";
import { BadgeCheck, Clock, ShieldAlert, ShieldCheck } from "lucide-react";
import {
  APP_NAME,
  IDENTITY_VERIFICATION_LABELS,
  type ApiResponse,
  type IdentityVerificationStatus,
  type PublicQrVerificationData,
} from "@adulthood/shared";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

const API_BASE_URL = (
  process.env.API_URL ??
  process.env.NEXT_PUBLIC_API_URL ??
  "http://localhost:5000"
).replace(/\/+$/, "");

async function fetchVerificationRecord(
  token: string
): Promise<PublicQrVerificationData | null> {
  try {
    const res = await fetch(
      `${API_BASE_URL}/api/identity/verify/${encodeURIComponent(token)}`,
      {
        method: "GET",
        cache: "no-store",
      }
    );
    if (!res.ok) return null;
    const json = (await res.json()) as ApiResponse<PublicQrVerificationData>;
    return json.success ? json.data : null;
  } catch {
    return null;
  }
}

const STATUS_DISPLAY: Record<
  IdentityVerificationStatus,
  { variant: "default" | "secondary" | "destructive" | "outline"; className?: string }
> = {
  verified: { variant: "default", className: "bg-emerald-700 text-white" },
  pending: { variant: "secondary", className: "bg-amber-100 text-amber-900" },
  unverified: { variant: "outline" },
  rejected: { variant: "destructive" },
};

async function VerificationLookupContent({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const record = await fetchVerificationRecord(token);

  if (!record) {
    return (
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2 text-destructive">
            <ShieldAlert className="h-5 w-5" />
            <CardTitle>Verification Record Unavailable</CardTitle>
          </div>
          <CardDescription>
            This QR verification link is invalid, expired, or has been revoked
            by the holder or platform administrator.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Link href="/">
            <Button variant="outline">Return to {APP_NAME}</Button>
          </Link>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="border-2 border-primary/30 shadow-md">
      <CardHeader className="border-b border-border bg-secondary/30">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-primary">
            <ShieldCheck className="h-5 w-5" />
            <CardTitle className="text-xl">Identity Status</CardTitle>
          </div>
          <Badge
            variant={STATUS_DISPLAY[record.verificationStatus].variant}
            className={STATUS_DISPLAY[record.verificationStatus].className}
          >
            {IDENTITY_VERIFICATION_LABELS[record.verificationStatus]}
          </Badge>
        </div>
        <CardDescription>
          Public verification shows limited status confirmation only.
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-4 pt-6">
        <div>
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            adultHOOD Identity Number
          </p>
          <p className="font-mono text-lg font-bold text-primary">
            {record.identityNumber}
          </p>
        </div>

        <div>
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            Cardholder Name
          </p>
          <p className="text-xl font-semibold text-foreground">
            {record.fullName}
          </p>
        </div>

        <div className="flex items-center gap-2 rounded-md border border-border bg-secondary/30 px-3 py-2 text-sm">
          {record.isPlatformVerified ? (
            <>
              <BadgeCheck className="h-4 w-4 text-emerald-700" />
              <span>
                Platform-verified on{" "}
                {record.verifiedAt
                  ? new Date(record.verifiedAt).toLocaleDateString()
                  : "record"}
              </span>
            </>
          ) : (
            <>
              <Clock className="h-4 w-4 text-amber-700" />
              <span>
                Current platform status:{" "}
                {IDENTITY_VERIFICATION_LABELS[record.verificationStatus]}
              </span>
            </>
          )}
        </div>

        <p className="rounded-md bg-secondary px-3 py-2 text-xs text-muted-foreground">
          {record.verificationDisclaimer}
        </p>
      </CardContent>
    </Card>
  );
}

export default function PublicVerifyPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col justify-center px-6 py-12">
      <div className="mb-6 text-center">
        <Link href="/" className="text-2xl font-bold tracking-tight">
          {APP_NAME}
        </Link>
        <p className="mt-1 text-sm text-muted-foreground">
          Digital Senior Citizen Identity Verification
        </p>
      </div>

      <Suspense
        fallback={
          <Card>
            <CardHeader>
              <CardTitle>Verifying Identity Pass...</CardTitle>
              <CardDescription>
                Checking QR token status with adultHOOD.
              </CardDescription>
            </CardHeader>
          </Card>
        }
      >
        <VerificationLookupContent params={params} />
      </Suspense>
    </main>
  );
}
