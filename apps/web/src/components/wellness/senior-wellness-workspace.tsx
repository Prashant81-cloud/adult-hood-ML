"use client";

import * as React from "react";
import { Bell, CheckCircle2, HeartHandshake, History } from "lucide-react";
import {
  MEDICINES_TAKEN_LABELS,
  MEDICINES_TAKEN_OPTIONS,
  WELLNESS_MOOD_LABELS,
  WELLNESS_MOODS,
  WELLNESS_STATE_LABELS,
  type MedicinesTakenOption,
  type SeniorWellnessSummary,
  type WellnessMood,
  type WellnessReminderConfig,
} from "@adulthood/shared";
import { apiFetch, ApiClientError } from "@/lib/api-client";
import { Alert, AlertDescription } from "@/components/ui/alert";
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
import { WellnessOverallStatusBadge } from "./wellness-badges";

export function SeniorWellnessWorkspace() {
  const [summary, setSummary] = React.useState<SeniorWellnessSummary | null>(
    null
  );
  const [isLoading, setIsLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [successMsg, setSuccessMsg] = React.useState<string | null>(null);

  // Simple large-button form state
  const [mood, setMood] = React.useState<WellnessMood>("good");
  const [medicinesTaken, setMedicinesTaken] =
    React.useState<MedicinesTakenOption>("yes");
  const [needsAssistance, setNeedsAssistance] = React.useState(false);
  const [wantsContact, setWantsContact] = React.useState(false);
  const [notes, setNotes] = React.useState("");
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  // Reminder config state
  const [reminderEnabled, setReminderEnabled] = React.useState(true);
  const [reminderTime, setReminderTime] = React.useState("09:00");
  const [isSavingReminder, setIsSavingReminder] = React.useState(false);

  React.useEffect(() => {
    let active = true;
    apiFetch<SeniorWellnessSummary>("/api/wellness/my", { method: "GET" })
      .then((data) => {
        if (!active) return;
        setSummary(data);
        setReminderEnabled(data.reminderConfig.enabled);
        setReminderTime(data.reminderConfig.reminderTime);
        setError(null);
      })
      .catch((err) => {
        if (!active) return;
        setError(
          err instanceof Error
            ? err.message
            : "Failed to load wellness information"
        );
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const handleSubmitCheckIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    setIsSubmitting(true);
    try {
      const updated = await apiFetch<SeniorWellnessSummary>(
        "/api/wellness/check-ins",
        {
          method: "POST",
          body: JSON.stringify({
            mood,
            medicinesTaken,
            needsAssistance,
            wantsContact,
            notes: notes.trim(),
          }),
        }
      );
      setSummary(updated);
      setNotes("");
      setSuccessMsg("Thank you! Your daily wellness check-in is saved.");
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "Unable to save check-in. Please try again."
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSaveReminder = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    setIsSavingReminder(true);
    try {
      const data = await apiFetch<{ reminderConfig: WellnessReminderConfig }>(
        "/api/wellness/reminders/me",
        {
          method: "PUT",
          body: JSON.stringify({
            enabled: reminderEnabled,
            reminderTime,
          }),
        }
      );
      setSummary((prev) =>
        prev ? { ...prev, reminderConfig: data.reminderConfig } : prev
      );
      setSuccessMsg("Daily check-in reminder settings saved.");
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "Unable to update reminder settings."
      );
    } finally {
      setIsSavingReminder(false);
    }
  };

  if (isLoading) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="text-xl">Daily Wellness Check-In</CardTitle>
          <CardDescription>Loading your wellness status...</CardDescription>
        </CardHeader>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <Card className="border-emerald-200/80 shadow-sm">
        <CardHeader className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <HeartHandshake className="h-6 w-6 text-primary" />
              <div>
                <CardTitle className="text-2xl">
                  Daily Wellness Check-In
                </CardTitle>
                <CardDescription className="text-base">
                  A quick daily check-in so family coordinators know how you are
                  doing.
                </CardDescription>
              </div>
            </div>
            {summary ? (
              <WellnessOverallStatusBadge status={summary.overallStatus} />
            ) : null}
          </div>
        </CardHeader>

        <CardContent className="space-y-6">
          {error ? (
            <Alert variant="destructive">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          ) : null}
          {successMsg ? (
            <Alert>
              <AlertDescription>{successMsg}</AlertDescription>
            </Alert>
          ) : null}

          {summary ? (
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="rounded-xl border border-border bg-secondary/40 p-4">
                <p className="text-xs text-muted-foreground">Today&apos;s Date</p>
                <p className="mt-1 text-lg font-semibold">{summary.todayDate}</p>
              </div>
              <div className="rounded-xl border border-border bg-secondary/40 p-4">
                <p className="text-xs text-muted-foreground">
                  Check-In Streak
                </p>
                <p className="mt-1 text-lg font-semibold">
                  {summary.streakDays} day{summary.streakDays === 1 ? "" : "s"}
                </p>
              </div>
              <div className="rounded-xl border border-border bg-secondary/40 p-4">
                <p className="text-xs text-muted-foreground">
                  Consecutive Missed
                </p>
                <p className="mt-1 text-lg font-semibold">
                  {summary.consecutiveMissedDays} day
                  {summary.consecutiveMissedDays === 1 ? "" : "s"}
                </p>
              </div>
            </div>
          ) : null}

          {summary?.activeEscalation ? (
            <Alert>
              <AlertDescription>
                A non-emergency wellness follow-up (
                <span className="font-mono font-semibold">
                  {summary.activeEscalation.alertCode}
                </span>
                ) is currently{" "}
                <span className="font-medium">
                  {summary.activeEscalation.status.replace("_", " ")}
                </span>{" "}
                so our support team can check in with you.
              </AlertDescription>
            </Alert>
          ) : null}

          {summary?.checkedInToday && summary.todayCheckIn ? (
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-5 space-y-3">
              <div className="flex items-center gap-2 text-emerald-950 font-semibold text-lg">
                <CheckCircle2 className="h-5 w-5 text-emerald-700" />
                <span>You checked in today!</span>
              </div>
              <dl className="grid gap-3 text-sm sm:grid-cols-2">
                <div>
                  <dt className="text-xs text-emerald-900/75">Feeling</dt>
                  <dd className="font-medium text-emerald-950">
                    {WELLNESS_MOOD_LABELS[summary.todayCheckIn.mood]}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-emerald-900/75">Medicines</dt>
                  <dd className="font-medium text-emerald-950">
                    {
                      MEDICINES_TAKEN_LABELS[
                        summary.todayCheckIn.medicinesTaken
                      ]
                    }
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-emerald-900/75">
                    Needs Assistance
                  </dt>
                  <dd className="font-medium text-emerald-950">
                    {summary.todayCheckIn.needsAssistance ? "Yes" : "No"}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-emerald-900/75">
                    Contact Requested
                  </dt>
                  <dd className="font-medium text-emerald-950">
                    {summary.todayCheckIn.wantsContact ? "Yes" : "No"}
                  </dd>
                </div>
              </dl>
            </div>
          ) : (
            <form onSubmit={handleSubmitCheckIn} className="space-y-6">
              <div className="space-y-2.5">
                <Label className="text-base font-semibold">
                  1. How are you feeling today?
                </Label>
                <div className="grid gap-3 sm:grid-cols-3">
                  {WELLNESS_MOODS.map((option) => (
                    <button
                      key={option}
                      type="button"
                      onClick={() => setMood(option)}
                      className={`min-h-14 rounded-xl border-2 px-4 py-3 text-base font-medium transition-colors cursor-pointer ${
                        mood === option
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-border bg-card text-foreground hover:bg-secondary/60"
                      }`}
                    >
                      {WELLNESS_MOOD_LABELS[option]}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2.5">
                <Label className="text-base font-semibold">
                  2. Have you taken your medicines?
                </Label>
                <div className="grid gap-3 sm:grid-cols-3">
                  {MEDICINES_TAKEN_OPTIONS.map((option) => (
                    <button
                      key={option}
                      type="button"
                      onClick={() => setMedicinesTaken(option)}
                      className={`min-h-14 rounded-xl border-2 px-4 py-3 text-base font-medium transition-colors cursor-pointer ${
                        medicinesTaken === option
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-border bg-card text-foreground hover:bg-secondary/60"
                      }`}
                    >
                      {MEDICINES_TAKEN_LABELS[option]}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid gap-5 sm:grid-cols-2">
                <div className="space-y-2.5">
                  <Label className="text-base font-semibold">
                    3. Do you need assistance?
                  </Label>
                  <div className="grid grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => setNeedsAssistance(false)}
                      className={`min-h-14 rounded-xl border-2 px-4 py-3 text-base font-medium cursor-pointer ${
                        !needsAssistance
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-border bg-card text-foreground hover:bg-secondary/60"
                      }`}
                    >
                      No, I&apos;m fine
                    </button>
                    <button
                      type="button"
                      onClick={() => setNeedsAssistance(true)}
                      className={`min-h-14 rounded-xl border-2 px-4 py-3 text-base font-medium cursor-pointer ${
                        needsAssistance
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-border bg-card text-foreground hover:bg-secondary/60"
                      }`}
                    >
                      Yes, need help
                    </button>
                  </div>
                </div>

                <div className="space-y-2.5">
                  <Label className="text-base font-semibold">
                    4. Would you like someone to contact you?
                  </Label>
                  <div className="grid grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => setWantsContact(false)}
                      className={`min-h-14 rounded-xl border-2 px-4 py-3 text-base font-medium cursor-pointer ${
                        !wantsContact
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-border bg-card text-foreground hover:bg-secondary/60"
                      }`}
                    >
                      No, thank you
                    </button>
                    <button
                      type="button"
                      onClick={() => setWantsContact(true)}
                      className={`min-h-14 rounded-xl border-2 px-4 py-3 text-base font-medium cursor-pointer ${
                        wantsContact
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-border bg-card text-foreground hover:bg-secondary/60"
                      }`}
                    >
                      Yes, contact me
                    </button>
                  </div>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="wellness-notes" className="text-base">
                  Anything else you&apos;d like to share? (optional)
                </Label>
                <Textarea
                  id="wellness-notes"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Optional note for your support team..."
                />
              </div>

              <Button
                type="submit"
                size="lg"
                disabled={isSubmitting}
                className="h-14 w-full text-lg font-semibold"
              >
                <CheckCircle2 className="h-5 w-5" />
                {isSubmitting
                  ? "Saving Check-In..."
                  : "Complete Today's Check-In"}
              </Button>
            </form>
          )}
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-5">
          <CardHeader>
            <div className="flex items-center gap-2">
              <Bell className="h-5 w-5 text-primary" />
              <CardTitle className="text-xl">Daily Reminder Settings</CardTitle>
            </div>
            <CardDescription>
              Configure your daily check-in reminder schedule
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSaveReminder} className="space-y-4">
              <div className="flex items-center justify-between gap-4 rounded-lg border border-border p-3.5">
                <div>
                  <p className="text-sm font-medium">Daily Check-In Reminders</p>
                  <p className="text-xs text-muted-foreground">
                    Escalates after{" "}
                    {summary?.reminderConfig.escalationThresholdDays ?? 2}{" "}
                    missed days
                  </p>
                </div>
                <Button
                  type="button"
                  variant={reminderEnabled ? "default" : "outline"}
                  size="sm"
                  onClick={() => setReminderEnabled((prev) => !prev)}
                >
                  {reminderEnabled ? "Enabled" : "Paused"}
                </Button>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="reminder-time">Preferred Reminder Time</Label>
                <Input
                  id="reminder-time"
                  type="time"
                  value={reminderTime}
                  onChange={(e) => setReminderTime(e.target.value)}
                />
              </div>

              <Button
                type="submit"
                variant="outline"
                disabled={isSavingReminder}
                className="w-full"
              >
                {isSavingReminder ? "Saving..." : "Save Reminder Settings"}
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card className="lg:col-span-7">
          <CardHeader>
            <div className="flex items-center gap-2">
              <History className="h-5 w-5 text-primary" />
              <CardTitle className="text-xl">Check-In History</CardTitle>
            </div>
            <CardDescription>Your recent daily wellness records</CardDescription>
          </CardHeader>
          <CardContent>
            {!summary || summary.history.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No daily check-ins recorded yet.
              </p>
            ) : (
              <ul className="space-y-2.5">
                {summary.history.map((item) => (
                  <li
                    key={item.id}
                    className="rounded-xl border border-border bg-card p-3.5 text-sm"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono text-xs font-semibold text-muted-foreground">
                        {item.checkInDate}
                      </span>
                      <span className="rounded-full border border-border bg-secondary px-2.5 py-0.5 text-xs font-medium">
                        {WELLNESS_STATE_LABELS[item.wellnessState]}
                      </span>
                    </div>
                    <p className="mt-1.5 font-medium">
                      {WELLNESS_MOOD_LABELS[item.mood]} &middot; Medicines:{" "}
                      {MEDICINES_TAKEN_LABELS[item.medicinesTaken]}
                    </p>
                    {item.needsAssistance || item.wantsContact ? (
                      <p className="mt-0.5 text-xs text-amber-800">
                        {item.needsAssistance ? "Requested assistance" : ""}
                        {item.needsAssistance && item.wantsContact
                          ? " • "
                          : ""}
                        {item.wantsContact ? "Requested contact" : ""}
                      </p>
                    ) : null}
                    {item.notes ? (
                      <p className="mt-1 text-xs text-muted-foreground">
                        {item.notes}
                      </p>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
