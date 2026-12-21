"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  APP_NAME,
  ROLE_PORTAL_PATHS,
  loginSchema,
  type LoginInput,
} from "@adulthood/shared";
import { ApiClientError } from "@/lib/api-client";
import { useAuth } from "@/components/auth/auth-provider";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

function resolveSafePortalTarget(
  nextParam: string | null,
  rolePortal: string
): string {
  if (
    nextParam &&
    nextParam.startsWith("/") &&
    !nextParam.startsWith("//") &&
    (nextParam === rolePortal || nextParam.startsWith(`${rolePortal}/`))
  ) {
    return nextParam;
  }
  return rolePortal;
}

function LoginFormContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextParam = searchParams.get("next");
  const { user, isLoading, login } = useAuth();
  const [serverError, setServerError] = React.useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      email: "",
      password: "",
    },
  });

  React.useEffect(() => {
    if (!isLoading && user) {
      if (user.mustChangePassword) {
        router.replace("/change-password");
        return;
      }
      const target = resolveSafePortalTarget(
        nextParam,
        ROLE_PORTAL_PATHS[user.role]
      );
      router.replace(target);
    }
  }, [isLoading, user, nextParam, router]);

  const onSubmit = async (values: LoginInput) => {
    setServerError(null);
    try {
      const authenticatedUser = await login(values);
      if (authenticatedUser.mustChangePassword) {
        router.replace("/change-password");
        router.refresh();
        return;
      }
      const target = resolveSafePortalTarget(
        nextParam,
        ROLE_PORTAL_PATHS[authenticatedUser.role]
      );
      router.replace(target);
      router.refresh();
    } catch (error) {
      if (error instanceof ApiClientError) {
        setServerError(error.message);
      } else {
        setServerError("Unable to sign in. Please try again.");
      }
    }
  };

  return (
    <div className="flex flex-1 flex-col items-center justify-center px-6 py-12">
      <div className="mb-6 text-center">
        <Link href="/" className="text-2xl font-bold tracking-tight">
          {APP_NAME}
        </Link>
        <p className="mt-1 text-sm text-muted-foreground">
          Senior citizen assistance platform
        </p>
      </div>

      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle>Sign in</CardTitle>
          <CardDescription>
            Access your role-specific {APP_NAME} portal
          </CardDescription>
        </CardHeader>

        <form onSubmit={handleSubmit(onSubmit)} noValidate>
          <CardContent className="space-y-4">
            {serverError ? (
              <Alert variant="destructive">
                <AlertDescription>{serverError}</AlertDescription>
              </Alert>
            ) : null}

            <div className="space-y-2">
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                type="email"
                autoComplete="email"
                placeholder="you@example.com"
                {...register("email")}
              />
              {errors.email ? (
                <p className="text-sm text-destructive">
                  {errors.email.message}
                </p>
              ) : null}
            </div>

            <div className="space-y-2">
              <Label htmlFor="password">Password</Label>
              <Input
                id="password"
                type="password"
                autoComplete="current-password"
                placeholder="Enter your password"
                {...register("password")}
              />
              {errors.password ? (
                <p className="text-sm text-destructive">
                  {errors.password.message}
                </p>
              ) : null}
            </div>
          </CardContent>

          <CardFooter className="flex flex-col gap-4">
            <Button
              type="submit"
              className="w-full"
              size="lg"
              disabled={isSubmitting}
            >
              {isSubmitting ? "Signing in..." : "Sign in"}
            </Button>

            <p className="text-center text-xs text-muted-foreground">
              Accounts are provisioned by platform administrators. Contact your
              support coordinator if you need access or a password reset.
            </p>
          </CardFooter>
        </form>
      </Card>
    </div>
  );
}

export default function LoginPage() {
  return (
    <React.Suspense
      fallback={
        <div className="flex flex-1 items-center justify-center p-6">
          <p className="text-sm text-muted-foreground">Loading sign in...</p>
        </div>
      }
    >
      <LoginFormContent />
    </React.Suspense>
  );
}
