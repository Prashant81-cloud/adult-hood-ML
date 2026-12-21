"use client";

import * as React from "react";
import { Bell, Check, CheckCheck } from "lucide-react";
import {
  NOTIFICATION_SOCKET_EVENTS,
  type AppNotification,
  type NotificationListData,
} from "@adulthood/shared";
import { createAppSocket } from "@/lib/socket-client";
import { apiFetch } from "@/lib/api-client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatGrievanceDate } from "@/components/grievances/grievance-badges";

export function NotificationBell() {
  const [isOpen, setIsOpen] = React.useState(false);
  const [unreadOnly, setUnreadOnly] = React.useState(false);
  const [notifications, setNotifications] = React.useState<AppNotification[]>(
    []
  );
  const [unreadCount, setUnreadCount] = React.useState(0);
  const containerRef = React.useRef<HTMLDivElement | null>(null);

  React.useEffect(() => {
    let active = true;
    apiFetch<NotificationListData>("/api/notifications?limit=30", {
      method: "GET",
    })
      .then((data) => {
        if (!active) return;
        setNotifications(data.notifications);
        setUnreadCount(data.unreadCount);
      })
      .catch(() => {
        // Ignore transient load error in header bell
      });

    return () => {
      active = false;
    };
  }, []);

  React.useEffect(() => {
    const socket = createAppSocket();

    socket.on(NOTIFICATION_SOCKET_EVENTS.NEW, (item: AppNotification) => {
      setNotifications((prev) => {
        if (prev.some((n) => n.id === item.id)) return prev;
        return [item, ...prev].slice(0, 30);
      });
      if (!item.read) {
        setUnreadCount((c) => c + 1);
      }
    });

    return () => {
      socket.disconnect();
    };
  }, []);

  React.useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleMarkRead = async (id: string) => {
    try {
      const data = await apiFetch<{ notification: AppNotification }>(
        `/api/notifications/${id}/read`,
        { method: "PATCH" }
      );
      setNotifications((prev) =>
        prev.map((n) => (n.id === id ? data.notification : n))
      );
      setUnreadCount((c) => Math.max(0, c - 1));
    } catch {
      // Ignore
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await apiFetch<{ updatedCount: number }>("/api/notifications/read-all", {
        method: "PATCH",
      });
      setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
      setUnreadCount(0);
    } catch {
      // Ignore
    }
  };

  const visibleItems = unreadOnly
    ? notifications.filter((n) => !n.read)
    : notifications;

  return (
    <div ref={containerRef} className="relative">
      <Button
        type="button"
        variant="outline"
        size="sm"
        aria-label={`Notifications (${unreadCount} unread)`}
        aria-expanded={isOpen}
        onClick={() => setIsOpen((o) => !o)}
        className="relative"
      >
        <Bell className="h-4 w-4" />
        <span className="hidden sm:inline">Notifications</span>
        {unreadCount > 0 ? (
          <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-destructive px-1.5 text-[11px] font-bold text-destructive-foreground">
            {unreadCount > 99 ? "99+" : unreadCount}
          </span>
        ) : null}
      </Button>

      {isOpen ? (
        <div
          role="region"
          aria-label="In-app notifications"
          className="absolute right-0 z-50 mt-2 w-80 sm:w-96 rounded-2xl border border-border bg-card shadow-lg"
        >
          <div className="flex items-center justify-between gap-2 border-b border-border px-4 py-3">
            <div className="flex items-center gap-2">
              <span className="text-sm font-semibold">Notifications</span>
              <Badge variant="secondary">{unreadCount} unread</Badge>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setUnreadOnly((v) => !v)}
                className="rounded-md px-2 py-1 text-xs font-medium text-muted-foreground hover:bg-secondary cursor-pointer"
              >
                {unreadOnly ? "Show all" : "Unread only"}
              </button>
              {unreadCount > 0 ? (
                <button
                  type="button"
                  onClick={() => void handleMarkAllRead()}
                  className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-primary hover:bg-secondary cursor-pointer"
                >
                  <CheckCheck className="h-3.5 w-3.5" />
                  Mark all
                </button>
              ) : null}
            </div>
          </div>

          <div className="max-h-96 overflow-y-auto p-2">
            {visibleItems.length === 0 ? (
              <p className="p-4 text-center text-sm text-muted-foreground">
                {unreadOnly
                  ? "No unread notifications."
                  : "No notifications yet."}
              </p>
            ) : (
              <ul className="space-y-1.5">
                {visibleItems.map((item) => (
                  <li
                    key={item.id}
                    className={`rounded-xl border p-3 text-xs transition-colors ${
                      item.read
                        ? "border-border bg-card text-muted-foreground"
                        : "border-primary/30 bg-primary/5 text-foreground"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="space-y-1">
                        <div className="flex items-center gap-1.5">
                          {!item.read ? (
                            <span
                              aria-hidden="true"
                              className="h-2 w-2 rounded-full bg-primary"
                            />
                          ) : null}
                          <span className="font-semibold text-foreground">
                            {item.title}
                          </span>
                        </div>
                        <p className="leading-relaxed">{item.message}</p>
                        <p className="text-[11px] text-muted-foreground">
                          {formatGrievanceDate(item.createdAt)} &middot;{" "}
                          {item.category.replace("_", " ")}
                        </p>
                      </div>

                      {!item.read ? (
                        <button
                          type="button"
                          onClick={() => void handleMarkRead(item.id)}
                          title="Mark as read"
                          aria-label={`Mark ${item.title} as read`}
                          className="shrink-0 rounded-md p-1 text-primary hover:bg-secondary cursor-pointer"
                        >
                          <Check className="h-4 w-4" />
                        </button>
                      ) : null}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
