"use client";

import { useEffect, useRef, useState } from "react";
import maplibregl, { type GeoJSONSource, type LngLatLike, type Map as MapInstance, type StyleSpecification } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";

import type { RouteStop } from "./RouteMap";
import { BRAND } from "@/lib/brand";

/** OpenFreeMap: OpenStreetMap data, free for business use, no key. */
const STYLE = "https://tiles.openfreemap.org/styles/liberty";
const HOME = { lat: 47.92, lon: 106.92, name: "Улаанбаатар" };

const WORDS = {
  "NavigationControl.ZoomIn": "Томруулах",
  "NavigationControl.ZoomOut": "Жижигрүүлэх",
  "CooperativeGesturesHandler.WindowsHelpText": "Томруулахдаа Ctrl дараад гүйлгэнэ үү",
  "CooperativeGesturesHandler.MacHelpText": "Томруулахдаа ⌘ дараад гүйлгэнэ үү",
  "CooperativeGesturesHandler.MobileHelpText": "Хоёр хуруугаараа хөдөлгөнө үү",
};

type Point = [number, number];

/** The map's drawing rules with names people can read: Latin letters instead of the local script. */
let readableStyle: Promise<StyleSpecification> | null = null;
function loadStyle(): Promise<StyleSpecification> {
  readableStyle ??= fetch(STYLE).then(async (response) => {
    if (!response.ok) throw new Error(`map style ${response.status}`);
    const style = await response.json() as StyleSpecification;
    for (const layer of style.layers) {
      if (layer.type === "symbol" && JSON.stringify(layer.layout?.["text-field"] ?? "").includes("name")) {
        layer.layout = { ...layer.layout, "text-field": ["coalesce", ["get", "name_en"], ["get", "name:latin"], ["get", "name"]] };
      }
    }
    return style;
  }).catch((error) => { readableStyle = null; throw error; });
  return readableStyle;
}

/** A gently bent line between two places: a straight one lies over the names. */
function curve(from: Point, to: Point): Point[] {
  const [dx, dy] = [to[0] - from[0], to[1] - from[1]];
  const middle: Point = [(from[0] + to[0]) / 2 + dy * 0.16, (from[1] + to[1]) / 2 - dx * 0.16];
  return Array.from({ length: 41 }, (_, step) => {
    const t = step / 40;
    const at = (axis: 0 | 1) => (1 - t) ** 2 * from[axis] + 2 * (1 - t) * t * middle[axis] + t ** 2 * to[axis];
    return [at(0), at(1)];
  });
}

const line = (coordinates: Point[]) => ({ type: "Feature" as const, properties: {}, geometry: { type: "LineString" as const, coordinates } });
const calm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function pin(label: string, detail: string | undefined, number: number | null): HTMLElement {
  const element = document.createElement(number === null ? "div" : "button");
  if (element instanceof HTMLButtonElement) element.type = "button";
  element.setAttribute("aria-label", detail ? `${label}, ${detail}` : label);
  element.style.cssText = "display:flex;align-items:center;gap:7px;padding:4px 12px 4px 4px;border-radius:999px;border:0;font:600 14px/1.15 Manrope,system-ui,sans-serif;white-space:nowrap;box-shadow:0 4px 14px rgba(4,24,44,.35);"
    + (number === null ? "background:#fff;color:#0a2540;" : `background:${BRAND.navyHex};color:#fff;cursor:pointer;`);
  const dot = document.createElement("span");
  dot.textContent = number === null ? "" : String(number);
  dot.style.cssText = `display:flex;align-items:center;justify-content:center;width:24px;height:24px;border-radius:999px;background:${BRAND.goldHex};color:#0a2540;font-weight:700;font-size:13px;`;
  const name = document.createElement("span");
  name.textContent = label;
  element.append(dot, name);
  return element;
}

export default function RouteMapCanvas({ stops, view, full, onPick }: { stops: RouteStop[]; view: { stop: number | null; turn: number }; full: boolean; onPick: (stop: number) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<MapInstance | null>(null);
  const pick = useRef(onPick);
  const [failed, setFailed] = useState(false);
  useEffect(() => { pick.current = onPick; }, [onPick]);

  useEffect(() => {
    if (!box.current) return;
    const places: Point[] = stops.map((stop) => [stop.lon, stop.lat]);
    const fromHome = stops[0].country !== "Монгол";
    const way: Point[] = fromHome ? [[HOME.lon, HOME.lat], ...places] : places;
    let made: MapInstance;
    try {
      made = new maplibregl.Map({ container: box.current, style: { version: 8, sources: {}, layers: [] }, center: way[0] as LngLatLike, zoom: 3, attributionControl: { compact: true }, cooperativeGestures: true, locale: WORDS, dragRotate: false, pitchWithRotate: false });
    } catch {
      // No WebGL on this device: the city buttons under the map still list the way.
      queueMicrotask(() => setFailed(true));
      return;
    }
    map.current = made;
    made.touchZoomRotate.disableRotation();
    made.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");
    made.fitBounds(boundsOf(way), { padding: PADDING, maxZoom: 7, animate: false });

    const pins = fromHome ? [{ at: way[0], element: pin(HOME.name, undefined, null) }] : [];
    stops.forEach((stop, index) => {
      const element = pin(stop.name, stop.days, index + 1);
      element.addEventListener("click", () => pick.current(index));
      pins.push({ at: places[index], element });
    });
    for (const { at, element } of pins) new maplibregl.Marker({ element, anchor: "left", offset: [-16, 0] }).setLngLat(at).addTo(made);
    // Far out, two near cities stand on each other: the later one loses its name, or waits, until there is room.
    const makeRoom = () => {
      const taken: Array<{ x: number; y: number }> = [];
      for (const { at, element } of pins) {
        const { x, y } = made.project(at);
        const crowded = taken.some((other) => Math.abs(other.y - y) < 36 && Math.abs(other.x - x) < 130);
        element.style.visibility = taken.some((other) => Math.hypot(other.x - x, other.y - y) < 26) ? "hidden" : "";
        (element.lastChild as HTMLElement).style.display = crowded ? "none" : "";
        element.style.paddingRight = crowded ? "4px" : "12px";
        if (!crowded) taken.push({ x, y });
      }
    };
    made.on("move", makeRoom);
    makeRoom();

    let frame = 0;
    let gone = false;
    loadStyle().then((style) => { if (!gone) { made.once("style.load", drawWay); made.setStyle(style, { diff: false }); } }, () => { if (!gone) setFailed(true); });
    const drawWay = () => {
      // On a phone the map's credits would lie over a third of it; once read in, they stay behind their button.
      if (made.getContainer().clientWidth < 600) made.once("idle", () => {
        const credits = made.getContainer().querySelector(".maplibregl-ctrl-attrib");
        credits?.classList.remove("maplibregl-compact-show");
        credits?.removeAttribute("open");
      });
      if (way.length < 2) return;
      const path = way.slice(1).flatMap((point, index) => curve(way[index], point));
      made.addSource("way", { type: "geojson", data: line(calm() ? path : path.slice(0, 2)) });
      made.addLayer({ id: "way-edge", type: "line", source: "way", layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": "#ffffff", "line-width": 8 } });
      made.addLayer({ id: "way", type: "line", source: "way", layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": BRAND.navyHex, "line-width": 4 } });
      if (calm()) return;
      const started = performance.now();
      const draw = (time: number) => {
        const part = 1 - (1 - Math.min((time - started) / 1800, 1)) ** 4;
        (made.getSource("way") as GeoJSONSource | undefined)?.setData(line(path.slice(0, Math.max(2, Math.ceil(part * path.length)))));
        if (part < 1) frame = requestAnimationFrame(draw);
      };
      frame = requestAnimationFrame(draw);
    };
    return () => { gone = true; cancelAnimationFrame(frame); map.current = null; made.remove(); };
  }, [stops]);

  useEffect(() => {
    if (!map.current || view.turn === 0) return;
    const chosen = view.stop === null ? null : stops[view.stop];
    if (chosen) map.current.flyTo({ center: [chosen.lon, chosen.lat], zoom: 10.5, duration: calm() ? 0 : 2200 });
    else {
      const places: Point[] = stops.map((stop) => [stop.lon, stop.lat]);
      map.current.fitBounds(boundsOf(stops[0].country !== "Монгол" ? [[HOME.lon, HOME.lat], ...places] : places), { padding: PADDING, maxZoom: 7, duration: calm() ? 0 : 1600 });
    }
  }, [view, stops]);

  // Over the whole screen there is no page to scroll: one finger or the wheel moves the map.
  useEffect(() => {
    if (!map.current) return;
    if (full) map.current.cooperativeGestures.disable();
    else map.current.cooperativeGestures.enable();
    map.current.resize();
  }, [full]);

  if (failed) return <p className="flex h-full items-center justify-center p-8 text-center text-[15px] font-semibold text-navy-night">Газрын зураг энэ төхөөрөмж дээр нээгдсэнгүй.</p>;
  return <div ref={box} className="h-full w-full" role="group" aria-label="Аяллын замын газрын зураг" />;
}

/** Room for the buttons over the map and for a name to the right of its place. */
const PADDING = { top: 84, bottom: 72, left: 48, right: 140 };

function boundsOf(points: Point[]): [Point, Point] {
  const lons = points.map((point) => point[0]);
  const lats = points.map((point) => point[1]);
  return [[Math.min(...lons), Math.min(...lats)], [Math.max(...lons), Math.max(...lats)]];
}
