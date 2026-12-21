"use client";

import * as React from "react";
import {
  Activity,
  CheckCircle2,
  PlugZap,
  RefreshCw,
  Settings2,
} from "lucide-react";
import {
  INTEGRATION_AUTH_TYPES,
  INTEGRATION_CATEGORY_LABELS,
  INTEGRATION_MODES,
  type IntegrationAuthType,
  type IntegrationConfigData,
  type IntegrationConfigDto,
  type IntegrationDispatchData,
  type IntegrationLogDto,
  type IntegrationMode,
  type IntegrationsListData,
} from "@adulthood/shared";
import { ApiClientError, apiFetch } from "@/lib/api-client";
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

const SELECT_CLASS =
  "flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

export function AdminIntegrationsWorkspace() {
  const [integrations, setIntegrations] = React.useState<
    IntegrationConfigDto[]
  >([]);
  const [logs, setLogs] = React.useState<IntegrationLogDto[]>([]);
  const [isLoading, setIsLoading] = React.useState(true);
  const [editingItem, setEditingItem] =
    React.useState<IntegrationConfigDto | null>(null);

  const [editMode, setEditMode] =
    React.useState<IntegrationMode>("demo_fallback");
  const [editBaseUrl, setEditBaseUrl] = React.useState("");
  const [editAuthType, setEditAuthType] =
    React.useState<IntegrationAuthType>("none");
  const [editCredential, setEditCredential] = React.useState("");
  const [editMaxRetries, setEditMaxRetries] = React.useState("2");
  const [editEnabled, setEditEnabled] = React.useState(true);

  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);
  const [successMessage, setSuccessMessage] = React.useState<string | null>(
    null
  );

  const reload = React.useCallback(async () => {
    setIsLoading(true);
    try {
      const res = await apiFetch<IntegrationsListData>("/api/integrations", {
        method: "GET",
      });
      setIntegrations(res.integrations);
      setLogs(res.logs);
      setErrorMessage(null);
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : "Failed to load integration configurations"
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  React.useEffect(() => {
    let active = true;
    apiFetch<IntegrationsListData>("/api/integrations", { method: "GET" })
      .then((res) => {
        if (!active) return;
        setIntegrations(res.integrations);
        setLogs(res.logs);
      })
      .catch((err) => {
        if (active) {
          setErrorMessage(
            err instanceof Error ? err.message : "Failed to load integrations"
          );
        }
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const openEdit = (item: IntegrationConfigDto) => {
    setEditingItem(item);
    setEditMode(item.mode);
    setEditBaseUrl(item.baseUrl ?? "");
    setEditAuthType(item.authType);
    setEditCredential("");
    setEditMaxRetries(String(item.retryPolicy.maxRetries));
    setEditEnabled(item.isEnabled);
  };

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingItem) return;
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      await apiFetch<IntegrationConfigData>(
        `/api/integrations/${editingItem.id}`,
        {
          method: "PATCH",
          body: JSON.stringify({
            mode: editMode,
            baseUrl: editBaseUrl.trim() ? editBaseUrl.trim() : null,
            authType: editAuthType,
            ...(editCredential.trim()
              ? { authCredential: editCredential.trim() }
              : {}),
            retryPolicy: {
              maxRetries: Number(editMaxRetries) || 0,
              backoffMs: editingItem.retryPolicy.backoffMs,
              timeoutMs: editingItem.retryPolicy.timeoutMs,
            },
            isEnabled: editEnabled,
          }),
        }
      );
      setSuccessMessage(`Saved configuration for ${editingItem.name}.`);
      setEditingItem(null);
      await reload();
    } catch (err) {
      setErrorMessage(
        err instanceof ApiClientError
          ? err.message
          : "Failed to save integration configuration"
      );
    }
  };

  const handleTestDispatch = async (item: IntegrationConfigDto) => {
    setErrorMessage(null);
    setSuccessMessage(null);
    try {
      const res = await apiFetch<IntegrationDispatchData>(
        `/api/integrations/${item.id}/execute`,
        {
          method: "POST",
          body: JSON.stringify({ action: "connection_check" }),
        }
      );
      if (res.outcome.status === "failed" || res.outcome.status === "rejected_no_integration") {
        setErrorMessage(res.outcome.message);
      } else {
        setSuccessMessage(res.outcome.message);
      }
      await reload();
    } catch (err) {
      setErrorMessage(
        err instanceof ApiClientError
          ? err.message
          : "Integration execution failed"
      );
    }
  };

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="flex items-center gap-2 text-xl font-bold tracking-tight">
            <PlugZap className="h-5 w-5 text-primary" />
            Government, Emergency &amp; Pharmacy Integrations
          </h2>
          <p className="text-sm text-muted-foreground">
            Extensible adapter registry with encrypted credential storage,
            retry policies, execution logs, and clearly labelled demo fallbacks
            when official external APIs are unavailable.
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => void reload()}
          disabled={isLoading}
        >
          <RefreshCw className="h-4 w-4" />
          Refresh
        </Button>
      </div>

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

      {editingItem && (
        <Card className="border-primary/40">
          <CardHeader>
            <CardTitle className="text-lg">
              Configure Adapter: {editingItem.name}
            </CardTitle>
            <CardDescription>
              Switch between clearly labelled Demo Fallback and authorized Live
              HTTP endpoints. Existing credentials remain encrypted and hidden.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSaveConfig} className="space-y-4">
              <div className="grid gap-3 md:grid-cols-2">
                <div className="space-y-1">
                  <Label>Adapter mode</Label>
                  <select
                    className={SELECT_CLASS}
                    value={editMode}
                    onChange={(e) =>
                      setEditMode(e.target.value as IntegrationMode)
                    }
                  >
                    {INTEGRATION_MODES.map((m) => (
                      <option key={m} value={m}>
                        {m === "demo_fallback"
                          ? "Demo Fallback (Simulated)"
                          : "Live HTTP Endpoint"}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <Label>Endpoint URL (for Live HTTP)</Label>
                  <Input
                    type="url"
                    placeholder="https://api.authorized-partner.gov.in/v1/dispatch"
                    value={editBaseUrl}
                    onChange={(e) => setEditBaseUrl(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <Label>Authentication type</Label>
                  <select
                    className={SELECT_CLASS}
                    value={editAuthType}
                    onChange={(e) =>
                      setEditAuthType(e.target.value as IntegrationAuthType)
                    }
                  >
                    {INTEGRATION_AUTH_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <Label>
                    New API key / Bearer token (leave blank to keep existing)
                  </Label>
                  <Input
                    type="password"
                    placeholder={
                      editingItem.hasCredentials
                        ? "Stored securely (enter to replace)"
                        : "Enter credential"
                    }
                    value={editCredential}
                    onChange={(e) => setEditCredential(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <Label>Max transient retries (0–5)</Label>
                  <Input
                    type="number"
                    min={0}
                    max={5}
                    value={editMaxRetries}
                    onChange={(e) => setEditMaxRetries(e.target.value)}
                  />
                </div>
                <div className="flex items-center gap-2 pt-6">
                  <input
                    id="int-enabled"
                    type="checkbox"
                    checked={editEnabled}
                    onChange={(e) => setEditEnabled(e.target.checked)}
                  />
                  <Label htmlFor="int-enabled">Integration enabled</Label>
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setEditingItem(null)}
                >
                  Cancel
                </Button>
                <Button type="submit">Save Configuration</Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">
            External Integration Adapters ({integrations.length})
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-2.5">
            {integrations.map((item) => (
              <div
                key={item.id}
                className="flex flex-col justify-between gap-3 rounded-lg border border-border p-3 text-sm sm:flex-row sm:items-center"
              >
                <div className="space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold">{item.name}</span>
                    <Badge variant="outline">
                      {INTEGRATION_CATEGORY_LABELS[item.category]}
                    </Badge>
                    <Badge
                      variant={
                        item.connectionStatus === "connected"
                          ? "default"
                          : item.connectionStatus === "error"
                            ? "destructive"
                            : "secondary"
                      }
                    >
                      {item.connectionStatus}
                    </Badge>
                    <Badge variant="outline">{item.mode}</Badge>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {item.description}
                    {item.lastErrorMessage
                      ? ` · Last error: ${item.lastErrorMessage}`
                      : ""}
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => openEdit(item)}
                  >
                    <Settings2 className="h-3.5 w-3.5" />
                    Configure
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => void handleTestDispatch(item)}
                  >
                    <Activity className="h-3.5 w-3.5" />
                    Test Adapter
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">
            Recent Integration Execution Logs ({logs.length})
          </CardTitle>
        </CardHeader>
        <CardContent>
          {logs.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No adapter executions recorded yet.
            </p>
          ) : (
            <div className="space-y-2">
              {logs.map((log) => (
                <div
                  key={log.id}
                  className="flex flex-col justify-between gap-1 rounded border border-border px-3 py-2 text-xs sm:flex-row sm:items-center"
                >
                  <div>
                    <Badge variant="outline" className="mr-2">
                      {log.status}
                    </Badge>
                    <span className="font-semibold">{log.integrationKey}</span>{" "}
                    ({log.action}, {log.attemptCount} attempt(s),{" "}
                    {log.durationMs} ms) &mdash; {log.responseSummary}
                  </div>
                  <span className="text-muted-foreground">
                    {new Date(log.createdAt).toLocaleString()}
                  </span>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </section>
  );
}
