import { lazy, Suspense } from "react";
import { TileLayer } from "react-leaflet";
import type { DetailsState } from "../lib/mapDetails";
import type { Basemap } from "../lib/urlState";

const VectorBaseLayer = lazy(() => import("./VectorBaseLayer"));

const wmts = (layer: string, format: "image/png" | "image/jpeg") =>
  `https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=${layer}&STYLE=normal&TILEMATRIXSET=PM&FORMAT=${format}&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}`;

export const BASEMAPS: Record<Basemap, { label: string; attribution: string }> = {
  plan: { label: "Plan (OpenStreetMap)", attribution: "OpenFreeMap © OpenMapTiles, données OpenStreetMap" },
  planign: { label: "Plan IGN", attribution: "© IGN – Géoplateforme" },
  ortho: { label: "Photographies aériennes (IGN)", attribution: "© IGN – Géoplateforme (BD ORTHO)" },
};

export function BaseLayers({ basemap, cadastre, details }: { basemap: Basemap; cadastre: boolean; details: DetailsState }) {
  return (
    <>
      {basemap === "plan" && (
        <Suspense fallback={null}>
          <VectorBaseLayer details={details} />
        </Suspense>
      )}
      {basemap === "planign" && <TileLayer key="planign" url={wmts("GEOGRAPHICALGRIDSYSTEMS.PLANIGNV2", "image/png")} maxNativeZoom={19} maxZoom={19} />}
      {basemap === "ortho" && <TileLayer key="ortho" url={wmts("ORTHOIMAGERY.ORTHOPHOTOS", "image/jpeg")} maxNativeZoom={19} maxZoom={19} />}
      {cadastre && <TileLayer key="cadastre" url={wmts("CADASTRALPARCELS.PARCELLAIRE_EXPRESS", "image/png")} minZoom={13} maxNativeZoom={19} maxZoom={19} opacity={0.85} zIndex={5} />}
    </>
  );
}
