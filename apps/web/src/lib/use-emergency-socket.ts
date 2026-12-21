"use client";

import * as React from "react";
import type { Socket } from "socket.io-client";
import {
  SOCKET_EVENTS,
  type Emergency,
  type EmergencySocketNotification,
} from "@adulthood/shared";
import { createAppSocket } from "./socket-client";

export type SocketConnectionStatus =
  | "connecting"
  | "connected"
  | "disconnected";

interface UseEmergencySocketOptions {
  enabled?: boolean;
  onCreated?: (emergency: Emergency) => void;
  onAssigned?: (emergency: Emergency) => void;
  onUpdated?: (emergency: Emergency) => void;
  onNotification?: (notification: EmergencySocketNotification) => void;
}

export function useEmergencySocket({
  enabled = true,
  onCreated,
  onAssigned,
  onUpdated,
  onNotification,
}: UseEmergencySocketOptions) {
  const [connectionStatus, setConnectionStatus] =
    React.useState<SocketConnectionStatus>(
      enabled ? "connecting" : "disconnected"
    );

  const callbacksRef = React.useRef({
    onCreated,
    onAssigned,
    onUpdated,
    onNotification,
  });

  React.useEffect(() => {
    callbacksRef.current = {
      onCreated,
      onAssigned,
      onUpdated,
      onNotification,
    };
  }, [onCreated, onAssigned, onUpdated, onNotification]);

  React.useEffect(() => {
    if (!enabled) {
      return;
    }

    const socket: Socket = createAppSocket();

    socket.on("connect", () => {
      setConnectionStatus("connected");
    });

    socket.on("disconnect", () => {
      setConnectionStatus("disconnected");
    });

    socket.on("connect_error", () => {
      setConnectionStatus("disconnected");
    });

    socket.on(SOCKET_EVENTS.EMERGENCY_CREATED, (payload: Emergency) => {
      callbacksRef.current.onCreated?.(payload);
    });

    socket.on(SOCKET_EVENTS.EMERGENCY_ASSIGNED, (payload: Emergency) => {
      callbacksRef.current.onAssigned?.(payload);
    });

    socket.on(SOCKET_EVENTS.EMERGENCY_UPDATED, (payload: Emergency) => {
      callbacksRef.current.onUpdated?.(payload);
    });

    socket.on(
      SOCKET_EVENTS.EMERGENCY_NOTIFICATION,
      (payload: EmergencySocketNotification) => {
        callbacksRef.current.onNotification?.(payload);
      }
    );

    return () => {
      socket.disconnect();
    };
  }, [enabled]);

  return { connectionStatus };
}
