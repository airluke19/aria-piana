"use client";
import { useEffect, useRef, useState } from "react";
import type { Map as LeafletMap, LayerGroup } from "leaflet";
import "leaflet/dist/leaflet.css";
import { usePalette } from "./theme";
import { pointName, type Place, type Station } from "@/lib/domain";

type Leaflet = typeof import("leaflet");

/** Mappa dei punti di misura. Le tessere arrivano da openstreetmap.org. */
export function StationMap({
  stations, place, selected, onSelect, colors,
}: {
  colors: Record<string, string>;
  stations: Station[];
  place: Place | null;
  selected: string | null;
  onSelect: (id: string) => void;
}) {
  const node = useRef<HTMLDivElement>(null);
  const map = useRef<{ L: Leaflet; map: LeafletMap; layer: LayerGroup } | null>(null);
  const [ready, setReady] = useState(false);
  const fitted = useRef("");
  const select = useRef(onSelect);
  const palette = usePalette();

  useEffect(() => {
    select.current = onSelect;
  }, [onSelect]);

  useEffect(() => {
    let gone = false;
    void import("leaflet").then((module) => {
      if (gone || !node.current) return;
      const L = (module.default ?? module) as Leaflet;
      const instance = L.map(node.current, { scrollWheelZoom: false, zoomAnimation: false, fadeAnimation: false, markerZoomAnimation: false }).setView([43.86, 11.1], 9);
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 18,
        referrerPolicy: "origin",
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      }).addTo(instance);
      map.current = { L, map: instance, layer: L.layerGroup().addTo(instance) };
      setReady(true);
    });
    return () => {
      gone = true;
      map.current?.map.remove();
      map.current = null;
    };
  }, []);

  useEffect(() => {
    if (!ready || !map.current) return;
    const { L, map: instance, layer } = map.current;
    layer.clearLayers();
    const points: [number, number][] = stations.map((s) => [s.lat, s.lon]);
    if (place) {
      points.push([place.lat, place.lon]);
      const label = document.createElement("span");
      label.textContent = place.name;
      L.circleMarker([place.lat, place.lon], { radius: 16, color: palette.official, weight: 2, dashArray: "4 4", fillOpacity: 0, interactive: false })
        .bindTooltip(label, { permanent: true, direction: "bottom", offset: [0, 18] })
        .addTo(layer);
    }
    for (const s of stations) {
      const marker = L.circleMarker([s.lat, s.lon], {
        radius: s.id === selected ? 11 : 8,
        color: s.id === selected ? "#000" : "#fff",
        weight: 2,
        fillColor: colors[s.id],
        fillOpacity: 1,
      });
      const label = document.createElement("span");
      label.textContent = pointName(s);
      marker.bindTooltip(label).on("click", () => select.current(s.id)).addTo(layer);
    }
    // Si inquadra di nuovo solo quando cambia l'insieme dei punti, non a ogni aggiornamento.
    const key = points.join("|");
    if (points.length && key !== fitted.current) {
      fitted.current = key;
      instance.fitBounds(points, { padding: [32, 32], maxZoom: 13, animate: false });
    }
  }, [ready, stations, place, selected, palette, colors]);

  return <div ref={node} className="relative z-0 h-72 w-full overflow-hidden rounded-[20px] md:h-96" aria-label="Mappa dei punti di misura" />;
}
