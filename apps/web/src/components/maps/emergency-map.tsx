"use client";

import * as React from "react";
import { MapPin, MapPinOff } from "lucide-react";
import type { EmergencyLocation } from "@adulthood/shared";
import "leaflet/dist/leaflet.css";

interface EmergencyMapProps {
  location: EmergencyLocation;
  label: string;
}

export function EmergencyMap({ location, label }: EmergencyMapProps) {
  const containerRef = React.useRef<HTMLDivElement | null>(null);
  const { latitude, longitude, accuracyMeters, addressLabel, permissionState } =
    location;

  const hasCoords = latitude !== null && longitude !== null;

  React.useEffect(() => {
    if (!hasCoords || !containerRef.current) return;

    let isMounted = true;
    let mapInstance: import("leaflet").Map | null = null;

    void import("leaflet").then((L) => {
      if (!isMounted || !containerRef.current) return;

      const map = L.map(containerRef.current, {
        center: [latitude, longitude],
        zoom: 15,
      });
      mapInstance = map;

      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution: "&copy; OpenStreetMap contributors",
        maxZoom: 19,
      }).addTo(map);

      const pinIcon = L.divIcon({
        className: "",
        html: `<div style="width:20px;height:20px;border-radius:9999px;background:#dc2626;border:3px solid #ffffff;box-shadow:0 2px 6px rgba(0,0,0,0.4);"></div>`,
        iconSize: [20, 20],
        iconAnchor: [10, 10],
      });

      const popupText = addressLabel ? `${label} — ${addressLabel}` : label;
      L.marker([latitude, longitude], { icon: pinIcon })
        .addTo(map)
        .bindPopup(popupText)
        .openPopup();

      if (accuracyMeters && accuracyMeters > 0) {
        L.circle([latitude, longitude], {
          radius: Math.min(accuracyMeters, 1500),
          color: "#dc2626",
          fillColor: "#ef4444",
          fillOpacity: 0.12,
          weight: 1,
        }).addTo(map);
      }
    });

    return () => {
      isMounted = false;
      mapInstance?.remove();
    };
  }, [hasCoords, latitude, longitude, accuracyMeters, addressLabel, label]);

  if (!hasCoords) {
    return (
      <div className="flex flex-col items-start gap-2 rounded-xl border border-dashed border-border bg-secondary/40 p-4 text-sm">
        <div className="flex items-center gap-2 font-medium text-foreground">
          <MapPinOff className="h-4 w-4 text-muted-foreground" />
          <span>GPS coordinates unavailable ({permissionState})</span>
        </div>
        <p className="text-muted-foreground">
          {addressLabel
            ? `Manual location provided: ${addressLabel}`
            : "Location permission was denied or unavailable when this SOS was triggered."}
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
          <MapPin className="h-3.5 w-3.5 text-destructive" />
          {latitude.toFixed(5)}, {longitude.toFixed(5)}
          {accuracyMeters ? ` (±${Math.round(accuracyMeters)}m)` : ""}
        </span>
        {addressLabel ? <span>{addressLabel}</span> : null}
      </div>
      <div
        ref={containerRef}
        className="h-64 w-full overflow-hidden rounded-xl border border-border z-0"
        aria-label={`OpenStreetMap view for ${label}`}
      />
    </div>
  );
}
