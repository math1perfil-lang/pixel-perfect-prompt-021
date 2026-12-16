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

/** Cor de reserva por categoria, usada só se a variável de cor do tema (--cat-*) não existir. */
const FALLBACK_GROUP_COLOR: Record<string, string> = {
  natureza: "#3d9a5e",
  gastronomia: "#e8553d",
  entretenimento: "#8b6fe0",
  esporte: "#3b82c4",
  cultura: "#d4a23a",
  social: "#d6568f",
  familia: "#2f9c93",
};

/** Pontos mais próximos que isto (em pixels da tela) viram um grupo com a contagem. */
const CLUSTER_PX = 46;
/** Em zoom igual ou maior que este, nunca agrupa. */
const NO_CLUSTER_ZOOM = 17;

/** Comandos do mapa para botões feitos pela página (zoom e "minha localização"). */
export type MapControls = {
  zoomIn: () => void;
  zoomOut: () => void;
  /** Leva o mapa até um ponto, com zoom de rua se estiver longe. */
  focus: (position: LatLng, minZoom?: number) => void;
};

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

function groupColor(styles: CSSStyleDeclaration, group: string): string {
  return styles.getPropertyValue(`--cat-${group}`).trim() || FALLBACK_GROUP_COLOR[group] || styles.getPropertyValue("--primary").trim();
}

/** Browser-only Google Maps renderer. Imported lazily behind <ClientOnly>. */
export default function ActivityMap({
  items,
  origin,
  maxRadiusKm,
  onSelect,
  onAreaChange,
  onReady,
  userPosition,
  selectedId,
}: {
  items: GooglePlace[];
  origin: LatLng;
  maxRadiusKm: number;
  onSelect?: (id: string) => void;
  onAreaChange: (area: MapSearchArea) => void;
  /** Entrega os comandos do mapa assim que ele fica pronto. */
  onReady?: (controls: MapControls) => void;
  /** Localização atual da pessoa, mostrada como um ponto azul. */
  userPosition?: LatLng | null;
  selectedId?: string | null;
}) {
  const el = useRef<HTMLDivElement>(null);
  const mapRef = useRef<google.maps.Map | null>(null);
  const markersRef = useRef<Map<string, google.maps.Marker>>(new Map());
  const originMarkerRef = useRef<google.maps.Marker | null>(null);
  const userMarkerRef = useRef<google.maps.Marker | null>(null);
  const circleRef = useRef<google.maps.Circle | null>(null);
  const onSelectRef = useRef(onSelect);
  const onAreaChangeRef = useRef(onAreaChange);
  const onReadyRef = useRef(onReady);
  const maxRadiusRef = useRef(maxRadiusKm);
  const [ready, setReady] = useState(false);
  // Muda sempre que o mapa fica parado: serve para reagrupar os pontos conforme o zoom.
  const [viewTick, setViewTick] = useState(0);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    onSelectRef.current = onSelect;
    onAreaChangeRef.current = onAreaChange;
    onReadyRef.current = onReady;
    maxRadiusRef.current = maxRadiusKm;
  }, [onSelect, onAreaChange, onReady, maxRadiusKm]);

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
          // Nenhum botão do Google (zoom, tela cheia, câmera, tipo de mapa, Street View):
          // os botões de zoom e de localização são da própria página e sobem e descem junto com a folha de baixo.
          disableDefaultUI: true,
          mapTypeControl: false,
          streetViewControl: false,
          fullscreenControl: false,
          zoomControl: false,
          // Um dedo arrasta o mapa; dois dedos (pinça) dão zoom, tudo dentro do quadro do mapa.
          gestureHandling: "greedy",
          internalUsageAttributionIds: ["gmp_git_agentskills_v1"],
          styles: [{ featureType: "poi", stylers: [{ visibility: "off" }] }],
        });
        mapRef.current = map;
        idleListener = map.addListener("idle", () => {
          setViewTick((tick) => tick + 1);
          if (areaTimer !== undefined) window.clearTimeout(areaTimer);
          areaTimer = window.setTimeout(emitArea, 600);
        });
        setReady(true);
        emitArea();
        onReadyRef.current?.({
          zoomIn: () => map.setZoom(Math.min((map.getZoom() ?? 12) + 1, 20)),
          zoomOut: () => map.setZoom(Math.max((map.getZoom() ?? 12) - 1, 3)),
          focus: (position, minZoom = 15) => {
            map.panTo(position);
            if ((map.getZoom() ?? 12) < minZoom) map.setZoom(minZoom);
          },
        });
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
      userMarkerRef.current?.setMap(null);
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
      zIndex: 1,
      icon: {
        path: google.maps.SymbolPath.CIRCLE,
        fillColor: styles.getPropertyValue("--ink").trim() || "#16161d",
        fillOpacity: 1,
        strokeColor: styles.getPropertyValue("--card").trim() || "#ffffff",
        strokeWeight: 3,
        scale: 7,
      },
    });
    map.panTo(origin);
  }, [origin.lat, origin.lng, ready]);

  // Ponto azul da localização atual da pessoa (aparece depois de tocar em "minha localização").
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    userMarkerRef.current?.setMap(null);
    userMarkerRef.current = null;
    if (!userPosition) return;
    userMarkerRef.current = new google.maps.Marker({
      map,
      position: userPosition,
      title: "Você está aqui",
      zIndex: 2,
      icon: {
        path: google.maps.SymbolPath.CIRCLE,
        fillColor: "#2563eb",
        fillOpacity: 1,
        strokeColor: "#ffffff",
        strokeWeight: 3,
        scale: 8,
      },
    });
  }, [userPosition?.lat, userPosition?.lng, ready]);

  useEffect(() => {
    if (ready) emitArea();
  }, [maxRadiusKm, ready, emitArea]);

  // Pontos: cada um na cor da sua categoria; pontos muito juntos viram um grupo com a contagem.
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    markersRef.current.forEach((marker) => marker.setMap(null));
    markersRef.current.clear();

    const styles = getComputedStyle(document.documentElement);
    const ringColor = styles.getPropertyValue("--card").trim() || "#ffffff";
    const inkColor = styles.getPropertyValue("--ink").trim() || "#16161d";
    const zoom = map.getZoom() ?? 12;
    const projection = map.getProjection();
    const scale = 2 ** zoom;

    const buckets = new Map<string, GooglePlace[]>();
    const singles: GooglePlace[] = [];
    for (const item of items) {
      const point = projection && zoom < NO_CLUSTER_ZOOM && item.id !== selectedId ? projection.fromLatLngToPoint(new google.maps.LatLng(item.lat, item.lng)) : null;
      if (!point) {
        singles.push(item);
        continue;
      }
      const key = `${Math.floor((point.x * scale) / CLUSTER_PX)}:${Math.floor((point.y * scale) / CLUSTER_PX)}`;
      const list = buckets.get(key);
      if (list) list.push(item);
      else buckets.set(key, [item]);
    }

    const addPlaceMarker = (item: GooglePlace) => {
      const selected = item.id === selectedId;
      const marker = new google.maps.Marker({
        map,
        position: { lat: item.lat, lng: item.lng },
        title: item.name,
        zIndex: selected ? 1000 : 10,
        icon: {
          path: google.maps.SymbolPath.CIRCLE,
          fillColor: groupColor(styles, item.group_key),
          fillOpacity: 1,
          strokeColor: ringColor,
          strokeWeight: selected ? 4 : 3,
          scale: selected ? 11 : 8,
        },
      });
      marker.addListener("click", () => onSelectRef.current?.(item.id));
      markersRef.current.set(item.id, marker);
    };

    for (const item of singles) addPlaceMarker(item);

    buckets.forEach((list, key) => {
      const [first] = list;
      if (list.length === 1 && first) {
        addPlaceMarker(first);
        return;
      }
      const lat = list.reduce((sum, item) => sum + item.lat, 0) / list.length;
      const lng = list.reduce((sum, item) => sum + item.lng, 0) / list.length;
      const sameGroup = list.every((item) => item.group_key === list[0]?.group_key);
      const marker = new google.maps.Marker({
        map,
        position: { lat, lng },
        title: `${list.length} lugares aqui — toque para ampliar`,
        zIndex: 20,
        label: { text: String(list.length), color: "#ffffff", fontSize: "13px", fontWeight: "700" },
        icon: {
          path: google.maps.SymbolPath.CIRCLE,
          fillColor: sameGroup && list[0] ? groupColor(styles, list[0].group_key) : inkColor,
          fillOpacity: 1,
          strokeColor: ringColor,
          strokeWeight: 3,
          scale: 16,
        },
      });
      marker.addListener("click", () => {
        map.panTo({ lat, lng });
        map.setZoom(Math.min(zoom + 2, 19));
      });
      markersRef.current.set(`cluster:${key}`, marker);
    });
  }, [items, selectedId, ready, viewTick]);

  return (
    <div className="relative size-full" style={{ touchAction: "none" }}>
      <div ref={el} className="size-full" role="application" aria-label="Mapa de lugares reais do Google" />
      {loadError && (
        <div className="absolute inset-x-4 top-4 z-10 rounded-2xl bg-card p-4 text-center text-sm shadow-float" role="alert">
          {loadError}
        </div>
      )}
    </div>
  );
}
