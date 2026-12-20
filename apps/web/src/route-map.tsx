import { findAirport } from "@wallet/flight-data";
import * as maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { useEffect, useRef, useState } from "react";
export default function RouteMap({ from, to }: { from: string; to: string }) {
  const container = useRef<HTMLDivElement>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    const a = findAirport(from),
      b = findAirport(to);
    if (!a || !b || !container.current) {
      setError("Coordinates unavailable for this route.");
      return;
    }
    let map: maplibregl.Map;
    const lon =
      b.lon - a.lon > 180
        ? b.lon - 360
        : b.lon - a.lon < -180
          ? b.lon + 360
          : b.lon;
    try {
      map = new maplibregl.Map({
        container: container.current,
        attributionControl: false,
        style: {
          version: 8,
          sources: { land: { type: "geojson", data: "/maps/land.geojson" } },
          layers: [
            {
              id: "water",
              type: "background",
              paint: { "background-color": "#0d1b30" },
            },
            {
              id: "land",
              type: "fill",
              source: "land",
              paint: {
                "fill-color": "#233951",
                "fill-outline-color": "#34506c",
              },
            },
          ],
        },
        center: [a.lon, a.lat],
        zoom: 2,
      });
      map.on("load", () => {
        map.addSource("route", {
          type: "geojson",
          data: {
            type: "Feature",
            properties: {},
            geometry: {
              type: "LineString",
              coordinates: [
                [a.lon, a.lat],
                [lon, b.lat],
              ],
            },
          },
        });
        map.addLayer({
          id: "route",
          type: "line",
          source: "route",
          paint: {
            "line-color": "#65a1ff",
            "line-width": 3,
            "line-dasharray": [2, 1],
          },
        });
        for (const [airport, x] of [
          [a, a.lon],
          [b, lon],
        ] as const) {
          const el = document.createElement("span");
          el.className = "map-pin";
          el.textContent = airport.iata;
          new maplibregl.Marker({ element: el })
            .setLngLat([x, airport.lat])
            .addTo(map);
        }
        map.fitBounds(
          [
            [Math.min(a.lon, lon), Math.min(a.lat, b.lat)],
            [Math.max(a.lon, lon), Math.max(a.lat, b.lat)],
          ],
          { padding: 55, maxZoom: 6, duration: 0 },
        );
      });
      map.addControl(
        new maplibregl.NavigationControl({ showCompass: false }),
        "top-right",
      );
      return () => map.remove();
    } catch {
      setError("Map rendering is unavailable in this browser.");
    }
  }, [from, to]);
  return (
    <div>
      <div
        ref={container}
        className="route-map"
        aria-label={"Map of " + from + " to " + to}
      />
      {error && <p>{error}</p>}
      <small>
        Route shown schematically · Made with{" "}
        <a href="https://www.naturalearthdata.com/about/terms-of-use/">
          Natural Earth
        </a>{" "}
        · <a href="https://ourairports.com/data/">OurAirports</a>
      </small>
    </div>
  );
}
