"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { KeyRound, LogOut, ShieldAlert } from "lucide-react";
import {
  APP_NAME,
  ROLE_LABELS,
  ROLE_PORTAL_PATHS,
  changePasswordSchema,
  type ChangePasswordInput,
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

export default function ChangePasswordPage() {
  const router = useRouter();
  const { user, isLoading, changePassword, logout } = useAuth();
  const [serverError, setServerError] = React.useState<string | null>(null);
  const [isLoggingOut, setIsLoggingOut] = React.useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ChangePasswordInput>({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: {
      currentPassword: "",
      newPassword: "",
      confirmPassword: "",
    },
  });

  React.useEffect(() => {
    if (!isLoading && !user) {
      router.replace("/login?next=/change-password");
    }
  }, [isLoading, user, router]);

  const onSubmit = async (values: ChangePasswordInput) => {
    setServerError(null);
    try {
      const updatedUser = await changePassword(values);
      router.replace(ROLE_PORTAL_PATHS[updatedUser.role]);
      router.refresh();
    } catch (error) {
      if (error instanceof ApiClientError) {
        setServerError(error.message);
      } else {
        setServerError("Unable to update password. Please try again.");
      }
    }
  };

  const handleLogout = async () => {
    setIsLoggingOut(true);
    try {
      await logout();
    } finally {
      setIsLoggingOut(false);
    }
  };

  if (isLoading || !user) {
    return (
      <div className="flex flex-1 items-center justify-center p-6">
        <p className="text-sm text-muted-foreground">
          Checking account security state...
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-1 flex-col items-center justify-center px-6 py-12">
      <div className="mb-6 text-center">
        <Link href="/" className="text-2xl font-bold tracking-tight">
          {APP_NAME}
        </Link>
        <p className="mt-1 text-sm text-muted-foreground">
          Account Security &amp; Password Setup
        </p>
      </div>

      <Card className="w-full max-w-md">
        <CardHeader>
          <div className="flex items-center gap-2 text-primary">
            <KeyRound className="h-5 w-5" />
            <CardTitle className="text-2xl">
              {user.mustChangePassword
                ? "Set a new password"
                : "Change your password"}
            </CardTitle>
          </div>
          <CardDescription>
            Signed in as <span className="font-medium">{user.name}</span> (
            {ROLE_LABELS[user.role]})
          </CardDescription>
        </CardHeader>

        <form onSubmit={handleSubmit(onSubmit)} noValidate>
          <CardContent className="space-y-4">
            {user.mustChangePassword && (
              <Alert>
                <ShieldAlert className="h-4 w-4" />
                <AlertDescription>
                  Your account uses an administrator-issued temporary password.
                  You must set your own password before accessing the{" "}
                  {ROLE_LABELS[user.role]} Portal.
                </AlertDescription>
              </Alert>
            )}

            {serverError && (
              <Alert variant="destructive">
                <AlertDescription>{serverError}</AlertDescription>
              </Alert>
            )}

            <div className="space-y-2">
              <Label htmlFor="currentPassword">
                {user.mustChangePassword
                  ? "Initial / temporary password"
                  : "Current password"}
              </Label>
              <Input
                id="currentPassword"
                type="password"
                autoComplete="current-password"
                placeholder="Enter the password you signed in with"
                {...register("currentPassword")}
              />
              {errors.currentPassword && (
                <p className="text-sm text-destructive">
                  {errors.currentPassword.message}
                </p>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="newPassword">New password</Label>
              <Input
                id="newPassword"
                type="password"
                autoComplete="new-password"
                placeholder="At least 8 characters with letters and numbers"
                {...register("newPassword")}
              />
              {errors.newPassword && (
                <p className="text-sm text-destructive">
                  {errors.newPassword.message}
                </p>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="confirmPassword">Confirm new password</Label>
              <Input
                id="confirmPassword"
                type="password"
                autoComplete="new-password"
                placeholder="Re-enter your new password"
                {...register("confirmPassword")}
              />
              {errors.confirmPassword && (
                <p className="text-sm text-destructive">
                  {errors.confirmPassword.message}
                </p>
              )}
            </div>
          </CardContent>

          <CardFooter className="flex flex-col gap-3">
            <Button
              type="submit"
              className="w-full"
              size="lg"
              disabled={isSubmitting}
            >
              {isSubmitting
                ? "Saving new password..."
                : "Update password and continue"}
            </Button>

            <div className="flex w-full items-center justify-between gap-2">
              {!user.mustChangePassword ? (
                <Link href={ROLE_PORTAL_PATHS[user.role]}>
                  <Button type="button" variant="ghost" size="sm">
                    Back to portal
                  </Button>
                </Link>
              ) : (
                <span />
              )}
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleLogout}
                disabled={isLoggingOut}
              >
                <LogOut className="h-4 w-4" />
                {isLoggingOut ? "Signing out..." : "Sign out"}
              </Button>
            </div>
          </CardFooter>
        </form>
      </Card>
    </div>
  );
}
