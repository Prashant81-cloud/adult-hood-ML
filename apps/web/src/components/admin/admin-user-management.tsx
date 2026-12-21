"use client";

import * as React from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  CheckCircle2,
  ClipboardCheck,
  History,
  KeyRound,
  Pencil,
  RefreshCw,
  ShieldCheck,
  UserCheck,
  UserPlus,
  UserX,
  Users,
} from "lucide-react";
import {
  ACCOUNT_STATUSES,
  ADMIN_AUDIT_ACTIONS,
  LANGUAGE_LABELS,
  ROLE_LABELS,
  SUPPORTED_LANGUAGES,
  USER_ROLES,
  adminCreateUserFormSchema,
  adminResetPasswordSchema,
  adminUpdateUserSchema,
  type AccountStatus,
  type AdminAuditAction,
  type AdminAuditLogEntry,
  type AdminAuditLogsListData,
  type AdminCreateUserFormInput,
  type AdminCreateUserInput,
  type AdminResetPasswordInput,
  type AdminUpdateUserInput,
  type AdminUserMutationData,
  type AdminUsersListData,
  type PublicUser,
  type SupportedLanguage,
  type UserRole,
} from "@adulthood/shared";
import { ApiClientError, apiFetch } from "@/lib/api-client";
import { useAuth } from "@/components/auth/auth-provider";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

const SELECT_CLASS =
  "flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

const STATUS_BADGE_VARIANT: Record<
  AccountStatus,
  "default" | "secondary" | "destructive" | "outline"
> = {
  active: "default",
  inactive: "secondary",
  suspended: "destructive",
};

const AUDIT_ACTION_LABELS: Record<AdminAuditAction, string> = {
  account_created: "Account Created",
  admin_created: "Admin Created",
  account_updated: "Account Updated",
  account_deactivated: "Account Deactivated",
  account_reactivated: "Account Reactivated",
  password_reset: "Password Reset",
  role_changed: "Role Changed",
  password_changed: "Password Changed",
  identity_created: "Identity Created",
  identity_updated: "Identity Updated",
  identity_document_submitted: "Identity Document Submitted",
  identity_submitted_for_verification: "Identity Submitted for Review",
  identity_verified: "Identity Verified",
  identity_rejected: "Identity Rejected",
  identity_verification_updated: "Identity Status Updated",
  identity_qr_rotated: "Identity QR Rotated",
  identity_qr_revoked: "Identity QR Revoked",
  identity_document_accessed: "Identity Document Accessed",
  welfare_scheme_created: "Welfare Scheme Created",
  welfare_scheme_updated: "Welfare Scheme Updated",
  welfare_request_created: "Welfare Request Created",
  welfare_request_assigned: "Welfare Helper Assigned",
  welfare_request_status_updated: "Welfare Status Updated",
  welfare_document_uploaded: "Welfare Document Uploaded",
  welfare_document_accessed: "Welfare Document Accessed",
  healthcare_provider_created: "Healthcare Provider Added",
  healthcare_provider_updated: "Healthcare Provider Updated",
  healthcare_request_created: "Healthcare Request Created",
  healthcare_request_assigned: "Healthcare Request Assigned",
  healthcare_request_updated: "Healthcare Request Updated",
  prescription_uploaded: "Prescription Uploaded",
  prescription_accessed: "Prescription Accessed",
  integration_config_updated: "Integration Updated",
  integration_executed: "Integration Dispatched",
  login_success: "Sign-In Succeeded",
  login_failed: "Sign-In Failed",
  consent_updated: "Consent Granted/Updated",
  consent_withdrawn: "Consent Withdrawn",
  data_export_requested: "Data Export Requested",
  data_correction_requested: "Data Correction Requested",
  data_deletion_requested: "Data Deletion Requested",
  document_deleted: "Document Deleted",
  retention_policy_updated: "Retention Policy Updated",
  retention_cleanup_run: "Retention Cleanup Executed",
};

function generateTemporaryPassword(): string {
  const letters = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
  const digits = "23456789";
  const all = `${letters}${digits}`;
  const bytes = new Uint32Array(12);
  crypto.getRandomValues(bytes);

  const chars: string[] = [];
  for (let i = 0; i < 10; i += 1) {
    chars.push(all[bytes[i] % all.length]);
  }
  chars.push(letters[bytes[10] % letters.length]);
  chars.push(digits[bytes[11] % digits.length]);
  return chars.join("");
}

function formatDateTime(value: string | null): string {
  if (!value) return "Never";
  return new Date(value).toLocaleString();
}

export function AdminUserManagement() {
  const { user: currentAdmin } = useAuth();

  const [usersData, setUsersData] = React.useState<AdminUsersListData | null>(
    null
  );
  const [isLoadingUsers, setIsLoadingUsers] = React.useState(true);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);
  const [successMessage, setSuccessMessage] = React.useState<string | null>(
    null
  );
  const [issuedCredentialsNote, setIssuedCredentialsNote] = React.useState<{
    email: string;
    temporaryPassword: string;
    actionLabel: string;
  } | null>(null);

  const [searchFilter, setSearchFilter] = React.useState("");
  const [roleFilter, setRoleFilter] = React.useState<UserRole | "all">("all");
  const [statusFilter, setStatusFilter] = React.useState<AccountStatus | "all">(
    "all"
  );

  const [showCreateForm, setShowCreateForm] = React.useState(false);
  const [editingUser, setEditingUser] = React.useState<PublicUser | null>(null);
  const [resettingUser, setResettingUser] = React.useState<PublicUser | null>(
    null
  );
  const [statusPendingId, setStatusPendingId] = React.useState<string | null>(
    null
  );

  const [showAuditLogs, setShowAuditLogs] = React.useState(false);
  const [auditLogs, setAuditLogs] = React.useState<AdminAuditLogEntry[]>([]);
  const [auditActionFilter, setAuditActionFilter] = React.useState<
    AdminAuditAction | "all"
  >("all");
  const [isLoadingAudit, setIsLoadingAudit] = React.useState(false);

  const buildUsersQueryString = React.useCallback(() => {
    const params = new URLSearchParams();
    if (searchFilter.trim()) params.set("search", searchFilter.trim());
    if (roleFilter !== "all") params.set("role", roleFilter);
    if (statusFilter !== "all") params.set("status", statusFilter);
    const qs = params.toString();
    return qs ? `?${qs}` : "";
  }, [searchFilter, roleFilter, statusFilter]);

  const loadUsers = React.useCallback(async () => {
    setIsLoadingUsers(true);
    try {
      const data = await apiFetch<AdminUsersListData>(
        `/api/admin/users${buildUsersQueryString()}`,
        { method: "GET" }
      );
      setUsersData(data);
      setErrorMessage(null);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Failed to load user accounts"
      );
    } finally {
      setIsLoadingUsers(false);
    }
  }, [buildUsersQueryString]);

  const loadAuditLogs = React.useCallback(async () => {
    setIsLoadingAudit(true);
    try {
      const params = new URLSearchParams({ limit: "40" });
      if (auditActionFilter !== "all") {
        params.set("action", auditActionFilter);
      }
      const data = await apiFetch<AdminAuditLogsListData>(
        `/api/admin/audit-logs?${params.toString()}`,
        { method: "GET" }
      );
      setAuditLogs(data.logs);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Failed to load audit logs"
      );
    } finally {
      setIsLoadingAudit(false);
    }
  }, [auditActionFilter]);

  React.useEffect(() => {
    let active = true;
    apiFetch<AdminUsersListData>(
      `/api/admin/users${buildUsersQueryString()}`,
      { method: "GET" }
    )
      .then((data) => {
        if (!active) return;
        setUsersData(data);
        setErrorMessage(null);
      })
      .catch((err) => {
        if (!active) return;
        setErrorMessage(
          err instanceof Error ? err.message : "Failed to load user accounts"
        );
      })
      .finally(() => {
        if (active) setIsLoadingUsers(false);
      });

    return () => {
      active = false;
    };
  }, [buildUsersQueryString]);

  React.useEffect(() => {
    if (!showAuditLogs) return;
    let active = true;
    const params = new URLSearchParams({ limit: "40" });
    if (auditActionFilter !== "all") {
      params.set("action", auditActionFilter);
    }

    apiFetch<AdminAuditLogsListData>(
      `/api/admin/audit-logs?${params.toString()}`,
      { method: "GET" }
    )
      .then((data) => {
        if (active) setAuditLogs(data.logs);
      })
      .catch((err) => {
        if (active) {
          setErrorMessage(
            err instanceof Error ? err.message : "Failed to load audit logs"
          );
        }
      })
      .finally(() => {
        if (active) setIsLoadingAudit(false);
      });

    return () => {
      active = false;
    };
  }, [showAuditLogs, auditActionFilter]);

  // Create user form
  const {
    register: registerCreate,
    handleSubmit: handleCreateSubmit,
    control: createControl,
    setValue: setCreateValue,
    reset: resetCreateForm,
    formState: { errors: createErrors, isSubmitting: isCreating },
  } = useForm<AdminCreateUserFormInput>({
    resolver: zodResolver(adminCreateUserFormSchema),
    defaultValues: {
      name: "",
      email: "",
      role: "senior",
      initialPassword: "",
      preferredLanguage: "en",
      phone: "",
      locality: "",
      volunteerSkillsText: "",
      volunteerBio: "",
      approveVolunteer: true,
    },
  });

  const selectedCreateRole = useWatch({
    control: createControl,
    name: "role",
  });

  const onCreateUser = async (values: AdminCreateUserFormInput) => {
    setErrorMessage(null);
    setSuccessMessage(null);

    const parsedSkills = values.volunteerSkillsText
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);

    const payload: AdminCreateUserInput = {
      name: values.name,
      email: values.email,
      role: values.role,
      initialPassword: values.initialPassword,
      preferredLanguage: values.preferredLanguage,
      phone: values.phone || undefined,
      locality: values.locality || undefined,
      ...(values.role === "volunteer"
        ? {
            volunteerSkills: parsedSkills.length > 0 ? parsedSkills : undefined,
            volunteerBio: values.volunteerBio || undefined,
            approveVolunteer: values.approveVolunteer,
          }
        : {}),
    };

    try {
      const res = await apiFetch<AdminUserMutationData>("/api/admin/users", {
        method: "POST",
        body: JSON.stringify(payload),
      });

      setSuccessMessage(
        `Created ${ROLE_LABELS[res.user.role]} account for ${res.user.name}.`
      );
      setIssuedCredentialsNote({
        email: res.user.email,
        temporaryPassword: values.initialPassword,
        actionLabel: "Provisioned Account",
      });
      resetCreateForm();
      setShowCreateForm(false);
      await loadUsers();
      if (showAuditLogs) await loadAuditLogs();
    } catch (err) {
      setErrorMessage(
        err instanceof ApiClientError
          ? err.message
          : "Failed to create account"
      );
    }
  };

  // Edit user form
  const {
    register: registerEdit,
    handleSubmit: handleEditSubmit,
    reset: resetEditForm,
    formState: { errors: editErrors, isSubmitting: isUpdating },
  } = useForm<AdminUpdateUserInput>({
    resolver: zodResolver(adminUpdateUserSchema),
  });

  const openEditUser = (target: PublicUser) => {
    setResettingUser(null);
    setEditingUser(target);
    resetEditForm({
      name: target.name,
      email: target.email,
      role: target.role,
      status: target.status,
      preferredLanguage: target.preferredLanguage,
      phone: target.phone ?? "",
      locality: target.locality ?? "",
    });
  };

  const onUpdateUser = async (values: AdminUpdateUserInput) => {
    if (!editingUser) return;
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      const res = await apiFetch<AdminUserMutationData>(
        `/api/admin/users/${editingUser.id}`,
        {
          method: "PATCH",
          body: JSON.stringify(values),
        }
      );
      setSuccessMessage(`Updated account for ${res.user.name}.`);
      setEditingUser(null);
      await loadUsers();
      if (showAuditLogs) await loadAuditLogs();
    } catch (err) {
      setErrorMessage(
        err instanceof ApiClientError
          ? err.message
          : "Failed to update account"
      );
    }
  };

  // Reset password form
  const {
    register: registerReset,
    handleSubmit: handleResetSubmit,
    setValue: setResetValue,
    reset: resetPasswordForm,
    formState: { errors: resetErrors, isSubmitting: isResetting },
  } = useForm<AdminResetPasswordInput>({
    resolver: zodResolver(adminResetPasswordSchema),
    defaultValues: { newPassword: "" },
  });

  const openResetPassword = (target: PublicUser) => {
    setEditingUser(null);
    setResettingUser(target);
    resetPasswordForm({ newPassword: "" });
  };

  const onResetPassword = async (values: AdminResetPasswordInput) => {
    if (!resettingUser) return;
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      const res = await apiFetch<AdminUserMutationData>(
        `/api/admin/users/${resettingUser.id}/reset-password`,
        {
          method: "POST",
          body: JSON.stringify(values),
        }
      );
      setSuccessMessage(
        `Reset password for ${res.user.name}. They must choose a new password on next sign in.`
      );
      setIssuedCredentialsNote({
        email: res.user.email,
        temporaryPassword: values.newPassword,
        actionLabel: "Reset Password",
      });
      setResettingUser(null);
      resetPasswordForm();
      await loadUsers();
      if (showAuditLogs) await loadAuditLogs();
    } catch (err) {
      setErrorMessage(
        err instanceof ApiClientError
          ? err.message
          : "Failed to reset password"
      );
    }
  };

  const handleToggleStatus = async (
    target: PublicUser,
    nextStatus: AccountStatus
  ) => {
    setErrorMessage(null);
    setSuccessMessage(null);
    setStatusPendingId(target.id);

    try {
      const res = await apiFetch<AdminUserMutationData>(
        `/api/admin/users/${target.id}`,
        {
          method: "PATCH",
          body: JSON.stringify({ status: nextStatus }),
        }
      );
      setSuccessMessage(
        `${res.user.name} is now ${res.user.status}.`
      );
      await loadUsers();
      if (showAuditLogs) await loadAuditLogs();
    } catch (err) {
      setErrorMessage(
        err instanceof ApiClientError
          ? err.message
          : "Failed to change account status"
      );
    } finally {
      setStatusPendingId(null);
    }
  };

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="flex items-center gap-2 text-xl font-bold tracking-tight">
            <Users className="h-5 w-5 text-primary" />
            User &amp; Access Management
          </h2>
          <p className="text-sm text-muted-foreground">
            Provision accounts, manage roles and statuses, issue password
            resets, and inspect security audit logs. Public self-registration is
            disabled.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              setIsLoadingAudit(true);
              setShowAuditLogs((prev) => !prev);
            }}
          >
            <History className="h-4 w-4" />
            {showAuditLogs ? "Hide Audit Log" : "View Audit Log"}
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => void loadUsers()}
            disabled={isLoadingUsers}
          >
            <RefreshCw className="h-4 w-4" />
            Refresh
          </Button>
          <Button
            size="sm"
            onClick={() => {
              setShowCreateForm((prev) => !prev);
              setEditingUser(null);
              setResettingUser(null);
            }}
          >
            <UserPlus className="h-4 w-4" />
            {showCreateForm ? "Close Form" : "Create Account"}
          </Button>
        </div>
      </div>

      {usersData && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Card>
            <CardHeader className="pb-2">
              <CardDescription>Total Accounts</CardDescription>
              <CardTitle className="text-2xl">
                {usersData.summary.total}
              </CardTitle>
            </CardHeader>
            <CardContent className="text-xs text-muted-foreground">
              Seniors: {usersData.summary.byRole.senior} &middot; Personnel:{" "}
              {usersData.summary.byRole.personnel} &middot; Volunteers:{" "}
              {usersData.summary.byRole.volunteer} &middot; Admins:{" "}
              {usersData.summary.byRole.admin}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardDescription>Active Accounts</CardDescription>
              <CardTitle className="text-2xl text-emerald-700">
                {usersData.summary.active}
              </CardTitle>
            </CardHeader>
            <CardContent className="text-xs text-muted-foreground">
              Currently authorized to sign in
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardDescription>Password Change Pending</CardDescription>
              <CardTitle className="text-2xl text-amber-700">
                {usersData.summary.mustChangePasswordCount}
              </CardTitle>
            </CardHeader>
            <CardContent className="text-xs text-muted-foreground">
              Awaiting first-login or reset password change
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardDescription>Inactive / Suspended</CardDescription>
              <CardTitle className="text-2xl text-muted-foreground">
                {usersData.summary.inactive + usersData.summary.suspended}
              </CardTitle>
            </CardHeader>
            <CardContent className="text-xs text-muted-foreground">
              Inactive: {usersData.summary.inactive} &middot; Suspended:{" "}
              {usersData.summary.suspended}
            </CardContent>
          </Card>
        </div>
      )}

      {errorMessage && (
        <Alert variant="destructive">
          <AlertDescription>{errorMessage}</AlertDescription>
        </Alert>
      )}

      {successMessage && (
        <Alert>
          <CheckCircle2 className="h-4 w-4" />
          <AlertDescription>{successMessage}</AlertDescription>
        </Alert>
      )}

      {issuedCredentialsNote && (
        <Card className="border-primary/40 bg-primary/5">
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between gap-2">
              <CardTitle className="flex items-center gap-2 text-base">
                <ClipboardCheck className="h-4 w-4 text-primary" />
                {issuedCredentialsNote.actionLabel} — Temporary Credentials
              </CardTitle>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setIssuedCredentialsNote(null)}
              >
                Dismiss
              </Button>
            </div>
            <CardDescription>
              Share these temporary credentials securely with the user. They
              will be required to choose a new password upon signing in.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-2 text-sm sm:grid-cols-2">
            <div>
              <span className="font-medium">Email:</span>{" "}
              <code className="rounded bg-background px-1.5 py-0.5">
                {issuedCredentialsNote.email}
              </code>
            </div>
            <div>
              <span className="font-medium">Temporary Password:</span>{" "}
              <code className="rounded bg-background px-1.5 py-0.5">
                {issuedCredentialsNote.temporaryPassword}
              </code>
            </div>
          </CardContent>
        </Card>
      )}

      {showCreateForm && (
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Provision New Account</CardTitle>
            <CardDescription>
              Only administrators can create accounts. New users must change
              their initial password on first sign in before accessing any
              portal features.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form
              onSubmit={handleCreateSubmit(onCreateUser)}
              className="space-y-4"
              noValidate
            >
              <div className="grid gap-4 md:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="create-name">Full name</Label>
                  <Input
                    id="create-name"
                    placeholder="Asha Sharma"
                    {...registerCreate("name")}
                  />
                  {createErrors.name && (
                    <p className="text-xs text-destructive">
                      {createErrors.name.message}
                    </p>
                  )}
                </div>

                <div className="space-y-2">
                  <Label htmlFor="create-email">Email address</Label>
                  <Input
                    id="create-email"
                    type="email"
                    placeholder="user@adulthood.org"
                    {...registerCreate("email")}
                  />
                  {createErrors.email && (
                    <p className="text-xs text-destructive">
                      {createErrors.email.message}
                    </p>
                  )}
                </div>

                <div className="space-y-2">
                  <Label htmlFor="create-role">Role</Label>
                  <select
                    id="create-role"
                    className={SELECT_CLASS}
                    {...registerCreate("role")}
                  >
                    {USER_ROLES.map((role) => (
                      <option key={role} value={role}>
                        {ROLE_LABELS[role]}
                      </option>
                    ))}
                  </select>
                  {createErrors.role && (
                    <p className="text-xs text-destructive">
                      {createErrors.role.message}
                    </p>
                  )}
                </div>

                <div className="space-y-2">
                  <Label htmlFor="create-language">Preferred language</Label>
                  <select
                    id="create-language"
                    className={SELECT_CLASS}
                    {...registerCreate("preferredLanguage")}
                  >
                    {SUPPORTED_LANGUAGES.map((lang: SupportedLanguage) => (
                      <option key={lang} value={lang}>
                        {LANGUAGE_LABELS[lang]}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-2 md:col-span-2">
                  <div className="flex items-center justify-between gap-2">
                    <Label htmlFor="create-password">
                      Initial temporary password
                    </Label>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() =>
                        setCreateValue(
                          "initialPassword",
                          generateTemporaryPassword(),
                          { shouldValidate: true }
                        )
                      }
                    >
                      Generate secure password
                    </Button>
                  </div>
                  <Input
                    id="create-password"
                    type="text"
                    placeholder="At least 8 characters with letters and numbers"
                    {...registerCreate("initialPassword")}
                  />
                  {createErrors.initialPassword && (
                    <p className="text-xs text-destructive">
                      {createErrors.initialPassword.message}
                    </p>
                  )}
                </div>

                <div className="space-y-2">
                  <Label htmlFor="create-phone">Phone / contact number</Label>
                  <Input
                    id="create-phone"
                    placeholder="+91 98765 43210"
                    {...registerCreate("phone")}
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="create-locality">Locality / zone</Label>
                  <Input
                    id="create-locality"
                    placeholder="Sector 14, Indiranagar, etc."
                    {...registerCreate("locality")}
                  />
                </div>
              </div>

              {selectedCreateRole === "volunteer" && (
                <div className="space-y-4 rounded-lg border border-border bg-secondary/20 p-4">
                  <p className="text-sm font-medium">
                    Volunteer Onboarding Details
                  </p>
                  <div className="grid gap-4 md:grid-cols-2">
                    <div className="space-y-2">
                      <Label htmlFor="create-skills">
                        Skills (comma-separated)
                      </Label>
                      <Input
                        id="create-skills"
                        placeholder="Medicine pickup, Hindi support, Companionship"
                        {...registerCreate("volunteerSkillsText")}
                      />
                    </div>
                    <div className="flex items-center gap-2 pt-6">
                      <input
                        id="create-approve-volunteer"
                        type="checkbox"
                        className="h-4 w-4 rounded border-input"
                        {...registerCreate("approveVolunteer")}
                      />
                      <Label htmlFor="create-approve-volunteer">
                        Approve volunteer immediately for service assignments
                      </Label>
                    </div>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="create-bio">Volunteer background</Label>
                    <Textarea
                      id="create-bio"
                      rows={2}
                      placeholder="Short background or neighborhood availability notes"
                      {...registerCreate("volunteerBio")}
                    />
                  </div>
                </div>
              )}

              <div className="flex justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setShowCreateForm(false)}
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={isCreating}>
                  {isCreating ? "Creating account..." : "Create Account"}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {editingUser && (
        <Card className="border-primary/40">
          <CardHeader>
            <CardTitle className="text-lg">
              Edit User: {editingUser.name}
            </CardTitle>
            <CardDescription>
              Update profile information, role, or account status. System guards
              prevent deactivating or demoting the last active administrator.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form
              onSubmit={handleEditSubmit(onUpdateUser)}
              className="space-y-4"
              noValidate
            >
              <div className="grid gap-4 md:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="edit-name">Full name</Label>
                  <Input id="edit-name" {...registerEdit("name")} />
                  {editErrors.name && (
                    <p className="text-xs text-destructive">
                      {editErrors.name.message}
                    </p>
                  )}
                </div>

                <div className="space-y-2">
                  <Label htmlFor="edit-email">Email</Label>
                  <Input
                    id="edit-email"
                    type="email"
                    {...registerEdit("email")}
                  />
                  {editErrors.email && (
                    <p className="text-xs text-destructive">
                      {editErrors.email.message}
                    </p>
                  )}
                </div>

                <div className="space-y-2">
                  <Label htmlFor="edit-role">Role</Label>
                  <select
                    id="edit-role"
                    className={SELECT_CLASS}
                    {...registerEdit("role")}
                  >
                    {USER_ROLES.map((role) => (
                      <option key={role} value={role}>
                        {ROLE_LABELS[role]}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="edit-status">Account status</Label>
                  <select
                    id="edit-status"
                    className={SELECT_CLASS}
                    {...registerEdit("status")}
                  >
                    {ACCOUNT_STATUSES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="edit-language">Preferred language</Label>
                  <select
                    id="edit-language"
                    className={SELECT_CLASS}
                    {...registerEdit("preferredLanguage")}
                  >
                    {SUPPORTED_LANGUAGES.map((lang: SupportedLanguage) => (
                      <option key={lang} value={lang}>
                        {LANGUAGE_LABELS[lang]}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="edit-phone">Phone</Label>
                  <Input id="edit-phone" {...registerEdit("phone")} />
                </div>

                <div className="space-y-2 md:col-span-2">
                  <Label htmlFor="edit-locality">Locality</Label>
                  <Input id="edit-locality" {...registerEdit("locality")} />
                </div>
              </div>

              <div className="flex justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setEditingUser(null)}
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={isUpdating}>
                  {isUpdating ? "Saving..." : "Save Changes"}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {resettingUser && (
        <Card className="border-amber-500/40">
          <CardHeader>
            <CardTitle className="text-lg">
              Reset Password: {resettingUser.name}
            </CardTitle>
            <CardDescription>
              Setting a new temporary password immediately revokes active
              sessions and requires the user to choose a new password when they
              sign in next.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form
              onSubmit={handleResetSubmit(onResetPassword)}
              className="space-y-4"
              noValidate
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <Label htmlFor="reset-password">New temporary password</Label>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      setResetValue(
                        "newPassword",
                        generateTemporaryPassword(),
                        { shouldValidate: true }
                      )
                    }
                  >
                    Generate secure password
                  </Button>
                </div>
                <Input
                  id="reset-password"
                  type="text"
                  placeholder="At least 8 characters with letters and numbers"
                  {...registerReset("newPassword")}
                />
                {resetErrors.newPassword && (
                  <p className="text-xs text-destructive">
                    {resetErrors.newPassword.message}
                  </p>
                )}
              </div>

              <div className="flex justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setResettingUser(null)}
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={isResetting}>
                  {isResetting ? "Resetting..." : "Confirm Password Reset"}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div>
              <CardTitle className="text-lg">User Directory</CardTitle>
              <CardDescription>
                Search and filter provisioned accounts across all platform roles.
              </CardDescription>
            </div>
            <div className="flex flex-wrap gap-2">
              <Input
                placeholder="Search name, email, phone, locality..."
                value={searchFilter}
                onChange={(e) => setSearchFilter(e.target.value)}
                className="w-60"
              />
              <select
                aria-label="Filter by role"
                value={roleFilter}
                onChange={(e) =>
                  setRoleFilter(e.target.value as UserRole | "all")
                }
                className={`${SELECT_CLASS} w-40`}
              >
                <option value="all">All Roles</option>
                {USER_ROLES.map((role) => (
                  <option key={role} value={role}>
                    {ROLE_LABELS[role]}
                  </option>
                ))}
              </select>
              <select
                aria-label="Filter by status"
                value={statusFilter}
                onChange={(e) =>
                  setStatusFilter(e.target.value as AccountStatus | "all")
                }
                className={`${SELECT_CLASS} w-36`}
              >
                <option value="all">All Statuses</option>
                {ACCOUNT_STATUSES.map((status) => (
                  <option key={status} value={status}>
                    {status}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {isLoadingUsers && !usersData ? (
            <p className="text-sm text-muted-foreground">
              Loading user accounts...
            </p>
          ) : !usersData || usersData.users.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No accounts match the current filters.
            </p>
          ) : (
            <div className="space-y-3">
              {usersData.users.map((item) => {
                const isSelf = currentAdmin?.id === item.id;
                const isToggling = statusPendingId === item.id;

                return (
                  <div
                    key={item.id}
                    className="flex flex-col justify-between gap-4 rounded-lg border border-border p-4 md:flex-row md:items-center"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold">{item.name}</span>
                        <Badge variant="outline">{ROLE_LABELS[item.role]}</Badge>
                        <Badge variant={STATUS_BADGE_VARIANT[item.status]}>
                          {item.status}
                        </Badge>
                        {item.mustChangePassword && (
                          <Badge variant="secondary">
                            Password change required
                          </Badge>
                        )}
                        {isSelf && (
                          <Badge variant="outline">
                            <ShieldCheck className="mr-1 h-3 w-3" />
                            You
                          </Badge>
                        )}
                      </div>
                      <p className="text-sm text-muted-foreground">
                        {item.email}
                        {item.phone ? ` · ${item.phone}` : ""}
                        {item.locality ? ` · ${item.locality}` : ""}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        Language: {LANGUAGE_LABELS[item.preferredLanguage]} &middot;
                        Last login: {formatDateTime(item.lastLoginAt)}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => openEditUser(item)}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        Edit
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => openResetPassword(item)}
                      >
                        <KeyRound className="h-3.5 w-3.5" />
                        Reset Password
                      </Button>
                      {item.status === "active" ? (
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={isToggling}
                          onClick={() =>
                            void handleToggleStatus(item, "inactive")
                          }
                        >
                          <UserX className="h-3.5 w-3.5" />
                          {isToggling ? "Updating..." : "Deactivate"}
                        </Button>
                      ) : (
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={isToggling}
                          onClick={() =>
                            void handleToggleStatus(item, "active")
                          }
                        >
                          <UserCheck className="h-3.5 w-3.5" />
                          {isToggling ? "Updating..." : "Reactivate"}
                        </Button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {showAuditLogs && (
        <Card>
          <CardHeader>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <CardTitle className="text-lg">
                  Administrative Security Audit Log
                </CardTitle>
                <CardDescription>
                  Immutable record of account provisioning, role changes,
                  deactivations, and password resets. No credentials are stored.
                </CardDescription>
              </div>
              <select
                aria-label="Filter audit logs by action"
                value={auditActionFilter}
                onChange={(e) =>
                  setAuditActionFilter(
                    e.target.value as AdminAuditAction | "all"
                  )
                }
                className={`${SELECT_CLASS} w-52`}
              >
                <option value="all">All Actions</option>
                {ADMIN_AUDIT_ACTIONS.map((action) => (
                  <option key={action} value={action}>
                    {AUDIT_ACTION_LABELS[action]}
                  </option>
                ))}
              </select>
            </div>
          </CardHeader>
          <CardContent>
            {isLoadingAudit ? (
              <p className="text-sm text-muted-foreground">
                Loading audit logs...
              </p>
            ) : auditLogs.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No audit entries recorded yet.
              </p>
            ) : (
              <div className="space-y-2">
                {auditLogs.map((log) => (
                  <div
                    key={log.id}
                    className="flex flex-col justify-between gap-2 rounded-md border border-border px-3 py-2 text-sm sm:flex-row sm:items-center"
                  >
                    <div className="space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant="outline">
                          {AUDIT_ACTION_LABELS[log.action]}
                        </Badge>
                        <span>
                          Actor:{" "}
                          <span className="font-medium">
                            {log.actorName ?? log.actorId}
                          </span>
                        </span>
                        <span className="text-muted-foreground">&rarr;</span>
                        <span>
                          Target:{" "}
                          <span className="font-medium">
                            {log.targetUserName ?? log.targetUserId}
                          </span>
                        </span>
                      </div>
                      {Object.keys(log.details).length > 0 && (
                        <p className="text-xs text-muted-foreground">
                          {Object.entries(log.details)
                            .map(([k, v]) => `${k}: ${String(v)}`)
                            .join(" · ")}
                        </p>
                      )}
                    </div>
                    <span className="text-xs text-muted-foreground">
                      {formatDateTime(log.createdAt)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      )}
    </section>
  );
}
