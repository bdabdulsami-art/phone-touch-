import { useEffect, useRef, useState } from "react";
import { directionsUrl } from "@/lib/geo";

// ملاحظة: leaflet.css بيتعملها import عالميًا في src/styles.css، مش هنا.
// side-effect import هنا كان بيتشال من نسخة الإنتاج (package.json فيه
// "sideEffects": false)، وده كان سبب الخريطة الفاضية.

export function PinMap({
  lat,
  lng,
  draggable = false,
  onChange,
}: {
  lat: number;
  lng: number;
  draggable?: boolean;
  onChange?: (lat: number, lng: number) => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const mapRef = useRef<import("leaflet").Map | null>(null);
  const markerRef = useRef<import("leaflet").Marker | null>(null);
  const onChangeRef = useRef(onChange);
  const posRef = useRef({ lat, lng });
  const [tilesFailed, setTilesFailed] = useState(false);
  const [retryKey, setRetryKey] = useState(0);
  onChangeRef.current = onChange;
  posRef.current = { lat, lng };

  useEffect(() => {
    let cancel = false;
    const node = host.current;
    if (!node) return;
    setTilesFailed(false);
    let tileErrors = 0;
    let tileLoaded = false;
    let resizeObserver: ResizeObserver | null = null;
    let watchdog: number | undefined;
    let sizeTimer: number | undefined;
    let onResize: (() => void) | null = null;

    void import("leaflet").then((L) => {
      if (cancel || mapRef.current) return;
      const start = posRef.current;
      const map = L.map(node, { zoomControl: true }).setView([start.lat, start.lng], 15);
      const layer = L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19,
        subdomains: "abc",
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      });
      layer.on("tileerror", () => {
        tileErrors += 1;
        if (tileErrors >= 6 && !tileLoaded) setTilesFailed(true);
      });
      layer.on("tileload", () => {
        tileLoaded = true;
      });
      layer.addTo(map);
      const marker = L.marker([start.lat, start.lng], {
        draggable,
        icon: L.divIcon({
          className: "lamsa-pin",
          iconSize: [22, 22],
          iconAnchor: [11, 22],
        }),
      }).addTo(map);
      marker.on("dragend", () => {
        const point = marker.getLatLng();
        onChangeRef.current?.(point.lat, point.lng);
      });
      mapRef.current = map;
      markerRef.current = marker;
      // المقاس ممكن يتغير بعد الأنيميشن أو تدوير الشاشة.
      sizeTimer = window.setTimeout(() => map.invalidateSize(), 350);
      if (typeof ResizeObserver !== "undefined") {
        resizeObserver = new ResizeObserver(() => map.invalidateSize());
        resizeObserver.observe(node);
      }
      onResize = () => map.invalidateSize();
      window.addEventListener("resize", onResize);
      window.addEventListener("orientationchange", onResize);
      // لو مفيش ولا بلاطة اتحملت خلال 8 ثواني، اعتبر الخريطة فاشلة.
      watchdog = window.setTimeout(() => {
        if (!tileLoaded) setTilesFailed(true);
      }, 8000);
    });
    return () => {
      cancel = true;
      window.clearTimeout(watchdog);
      window.clearTimeout(sizeTimer);
      resizeObserver?.disconnect();
      if (onResize) {
        window.removeEventListener("resize", onResize);
        window.removeEventListener("orientationchange", onResize);
      }
      mapRef.current?.remove();
      mapRef.current = null;
      markerRef.current = null;
    };
  }, [draggable, retryKey]);

  useEffect(() => {
    markerRef.current?.setLatLng([lat, lng]);
    mapRef.current?.panTo([lat, lng]);
  }, [lat, lng]);

  if (tilesFailed) {
    return (
      <div className="space-y-1">
        <div className="flex h-56 w-full flex-col items-center justify-center gap-2 rounded-xl border border-line bg-bg-elev p-4 text-center">
          <p className="text-sm font-medium">الخريطة مش راضية تتحمّل دلوقتي</p>
          <p className="text-xs text-muted">ممكن تكون مشكلة شبكة. تقدر تفتح الاتجاهات أو تجرب تاني.</p>
          <div className="flex w-full gap-2">
            <div className="flex-1">
              <DirectionsLink lat={lat} lng={lng} />
            </div>
            <button
              type="button"
              onClick={() => setRetryKey((k) => k + 1)}
              className="inline-flex h-11 flex-1 items-center justify-center rounded-md border border-line bg-bg-elev text-sm font-medium"
            >
              جرّب تاني
            </button>
          </div>
        </div>
        <p className="text-xs text-muted">الخريطة © مساهمو OpenStreetMap</p>
      </div>
    );
  }

  return (
    <div className="space-y-1">
      <div
        ref={host}
        key={retryKey}
        style={{ height: "14rem" }}
        className="h-56 w-full overflow-hidden rounded-xl border border-line"
      />
      <p className="text-xs text-muted">الخريطة © مساهمو OpenStreetMap</p>
    </div>
  );
}

export function DirectionsLink({ lat, lng }: { lat: number; lng: number }) {
  return (
    <a
      href={directionsUrl(lat, lng)}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex h-11 w-full items-center justify-center rounded-md border border-line bg-bg-elev text-sm font-medium"
    >
      اتجاهات
    </a>
  );
}
