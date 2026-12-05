/// <reference types="google.maps" />
import { useCallback, useEffect, useRef, useState } from "react";
import type { LatLng } from "@/lib/geo";
import { haversineKm } from "@/lib/geo";
import { clampNearbyRadiusKm, type GooglePlace, type MapSearchArea } from "@/lib/google-places";

/**
 * Chave PÚBLICA do Google Maps para o navegador (Maps JavaScript API).
 * É segura aqui porque está restrita no Google Cloud ao site do app e só à Maps JavaScript API.
 * Nunca coloque neste arquivo a chave do servidor (Places), que é secreta.
 */
const RULIS_GOOGLE_MAPS_BROWSER_KEY = "AIzaSyDcARNLjkExHoC7Wu2wppYSEpzfjKBBA-A";

let mapsLoader: Promise<typeof google.maps> | null = null;

function loadGoogleMaps(): Promise<typeof google.maps> {
  if (window.google?.maps?.Map) return Promise.resolve(window.google.maps);
  if (mapsLoader) return mapsLoader;

  mapsLoader = new Promise((resolve, reject) => {
    // Ordem: variável VITE_GOOGLE_MAPS_BROWSER_KEY, chave própria acima, conector do Lovable.
    const ownKey = import.meta.env["VITE_GOOGLE_MAPS_BROWSER_KEY"] || RULIS_GOOGLE_MAPS_BROWSER_KEY;
    const key = ownKey || import.meta.env["VITE_LOVABLE_CONNECTOR_GOOGLE_MAPS_BROWSER_KEY"];
    const channel = ownKey ? undefined : import.meta.env["VITE_LOVABLE_CONNECTOR_GOOGLE_MAPS_TRACKING_ID"];
    if (!key) {
      mapsLoader = null;
      reject(new Error("A chave pública do Google Maps não está configurada."));
      return;
    }

    const callbackWindow = window as Window & { __rulisGoogleMapsReady?: () => void };
    const script = document.createElement("script");
    callbackWindow.__rulisGoogleMapsReady = () => {
      delete callbackWindow.__rulisGoogleMapsReady;
      if (window.google?.maps) resolve(window.google.maps);
      else {
        mapsLoader = null;
        reject(new Error("O Google Maps não foi inicializado."));
      }
    };
    const params = new URLSearchParams({
      key,
      loading: "async",
      callback: "__rulisGoogleMapsReady",
      language: "pt-BR",
      region: "BR",
    });
    if (channel) params.set("channel", channel);
    script.src = `https://maps.googleapis.com/maps/api/js?${params.toString()}`;
    script.async = true;
    script.onerror = () => {
      delete callbackWindow.__rulisGoogleMapsReady;
      script.remove();
      mapsLoader = null;
      reject(new Error("Não foi possível carregar o Google Maps."));
    };
    document.head.appendChild(script);
  });
  return mapsLoader;
}

/** Browser-only Google Maps renderer. Imported lazily behind <ClientOnly>. */
export default function ActivityMap({
  items,
  origin,
  maxRadiusKm,
  onSelect,
  onAreaChange,
  selectedId,
}: {
  items: GooglePlace[];
  origin: LatLng;
  maxRadiusKm: number;
  onSelect?: (id: string) => void;
  onAreaChange: (area: MapSearchArea) => void;
  selectedId?: string | null;
}) {
  const el = useRef<HTMLDivElement>(null);
  const mapRef = useRef<google.maps.Map | null>(null);
  const markersRef = useRef<Map<string, google.maps.Marker>>(new Map());
  const originMarkerRef = useRef<google.maps.Marker | null>(null);
  const circleRef = useRef<google.maps.Circle | null>(null);
  const onSelectRef = useRef(onSelect);
  const onAreaChangeRef = useRef(onAreaChange);
  const maxRadiusRef = useRef(maxRadiusKm);
  const [ready, setReady] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    onSelectRef.current = onSelect;
    onAreaChangeRef.current = onAreaChange;
    maxRadiusRef.current = maxRadiusKm;
  }, [onSelect, onAreaChange, maxRadiusKm]);

  const emitArea = useCallback(() => {
    const map = mapRef.current;
    const center = map?.getCenter();
    if (!map || !center) return;
    const areaCenter = { lat: center.lat(), lng: center.lng() };
    const bounds = map.getBounds();
    const northEast = bounds?.getNorthEast();
    const viewportRadiusKm = northEast
      ? clampNearbyRadiusKm(haversineKm(areaCenter, { lat: northEast.lat(), lng: northEast.lng() }))
      : maxRadiusRef.current;
    const searchRadius = Math.min(maxRadiusRef.current, viewportRadiusKm);

    if (!circleRef.current) {
      const styles = getComputedStyle(document.documentElement);
      circleRef.current = new google.maps.Circle({
        map,
        strokeColor: styles.getPropertyValue("--primary").trim(),
        strokeOpacity: 0.7,
        strokeWeight: 1.5,
        fillColor: styles.getPropertyValue("--primary").trim(),
        fillOpacity: 0.05,
      });
    }
    circleRef.current.setCenter(areaCenter);
    circleRef.current.setRadius(searchRadius * 1000);
    onAreaChangeRef.current({ center: areaCenter, viewportRadiusKm });
  }, []);

  useEffect(() => {
    if (!el.current || mapRef.current) return;
    let cancelled = false;
    let idleListener: google.maps.MapsEventListener | null = null;
    let areaTimer: number | undefined;

    void loadGoogleMaps()
      .then(() => {
        if (cancelled || !el.current) return;
        const map = new google.maps.Map(el.current, {
          center: origin,
          zoom: 12,
          clickableIcons: false,
          mapTypeControl: false,
          streetViewControl: false,
          fullscreenControl: false,
          zoomControl: true,
          zoomControlOptions: { position: google.maps.ControlPosition.RIGHT_BOTTOM },
          gestureHandling: "cooperative",
          internalUsageAttributionIds: ["gmp_git_agentskills_v1"],
          styles: [{ featureType: "poi", stylers: [{ visibility: "off" }] }],
        });
        mapRef.current = map;
        idleListener = map.addListener("idle", () => {
          if (areaTimer !== undefined) window.clearTimeout(areaTimer);
          areaTimer = window.setTimeout(emitArea, 600);
        });
        setReady(true);
        emitArea();
      })
      .catch((error: unknown) => {
        if (!cancelled) setLoadError(error instanceof Error ? error.message : String(error));
      });

    return () => {
      cancelled = true;
      if (areaTimer !== undefined) window.clearTimeout(areaTimer);
      idleListener?.remove();
      markersRef.current.forEach((marker) => marker.setMap(null));
      markersRef.current.clear();
      originMarkerRef.current?.setMap(null);
      circleRef.current?.setMap(null);
      circleRef.current = null;
      mapRef.current = null;
    };
    // The map is initialized once; later origin changes are handled below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [emitArea]);

  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    originMarkerRef.current?.setMap(null);
    const styles = getComputedStyle(document.documentElement);
    originMarkerRef.current = new google.maps.Marker({
      map,
      position: origin,
      title: "Ponto de partida",
      icon: {
        path: google.maps.SymbolPath.CIRCLE,
        fillColor: styles.getPropertyValue("--ink").trim(),
        fillOpacity: 1,
        strokeColor: styles.getPropertyValue("--card").trim(),
        strokeWeight: 3,
        scale: 7,
      },
    });
    map.panTo(origin);
  }, [origin.lat, origin.lng, ready]);

  useEffect(() => {
    if (ready) emitArea();
  }, [maxRadiusKm, ready, emitArea]);

  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    markersRef.current.forEach((marker) => marker.setMap(null));
    markersRef.current.clear();
    const styles = getComputedStyle(document.documentElement);
    const strokeColor = styles.getPropertyValue("--card").trim();

    for (const item of items) {
      const color = styles.getPropertyValue(`--cat-${item.group_key}`).trim() || styles.getPropertyValue("--primary").trim();
      const marker = new google.maps.Marker({
        map,
        position: { lat: item.lat, lng: item.lng },
        title: item.name,
        icon: {
          path: google.maps.SymbolPath.CIRCLE,
          fillColor: color,
          fillOpacity: 1,
          strokeColor,
          strokeWeight: item.id === selectedId ? 4 : 3,
          scale: item.id === selectedId ? 11 : 8,
        },
      });
      marker.addListener("click", () => onSelectRef.current?.(item.id));
      markersRef.current.set(item.id, marker);
    }
  }, [items, selectedId, ready]);

  return (
    <div className="relative size-full">
      <div ref={el} className="size-full" role="application" aria-label="Mapa de lugares reais do Google" />
      {loadError && (
        <div className="absolute inset-x-4 top-4 z-10 rounded-2xl bg-card p-4 text-center text-sm shadow-float" role="alert">
          {loadError}
        </div>
      )}
    </div>
  );
}
