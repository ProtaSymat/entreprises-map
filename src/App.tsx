import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { CategoryKey, Company, LatLng } from "./types";
import type { Place } from "./api/places";
import { CATEGORIES, CATEGORY_KEYS } from "./lib/categories";
import { DEFAULT_DETAILS, type DetailKey, type DetailsState } from "./lib/mapDetails";
import { fmt, fmtPct, plural } from "./lib/format";
import { aliveAt } from "./lib/timeline";
import { bboxOf, type Position } from "./lib/geometry";
import { autoHexSize } from "./lib/hexbin";
import { areasToGeoJSON, companiesToCSV, companiesToGeoJSON, download, slug } from "./lib/export";
import { ImportError, parseGeoJSON, type ImportedLayer } from "./lib/importGeo";
import { decodeShare, encodeShare, type AnalysisMode, type Basemap, type ZoneMode } from "./lib/urlState";
import { SOURCE_LABELS, zoneGeometry } from "./lib/zone";
import type { Pole } from "./lib/dbscan";
import { densityOf, type SpatialUnit } from "./lib/units";
import { COMPANIES_PER_LOAD, useCompanies } from "./hooks/useCompanies";
import { useDebounced } from "./hooks/useDebounced";
import { useZone } from "./hooks/useZone";
import { useAnalysis, type AnalysisSettings } from "./hooks/useAnalysis";
import type { TravelProfile } from "./api/geo";
import { MapView, type MapBounds } from "./components/MapView";
import { Sidebar } from "./components/Sidebar";
import { LoadToast } from "./components/LoadToast";
import { CategoryDrawer } from "./components/CategoryDrawer";
import { MapTools, type MapTool } from "./components/MapTools";
import { MeasureLayer } from "./components/MeasureLayer";
import { InspectLayer } from "./components/InspectLayer";
import { ZonePanel } from "./components/ZonePanel";
import { AnalysisPanel } from "./components/AnalysisPanel";
import { ExchangePanel, LayersPanel } from "./components/DataPanel";
import { HeatLayer } from "./components/HeatLayer";
import { ChoroplethLayer } from "./components/ChoroplethLayer";
import { PoleLayer } from "./components/PoleLayer";
import { AnalysisLegend } from "./components/AnalysisLegend";
import { Timeline } from "./components/Timeline";

const MIN_RADIUS_KM = 0.2;
const initial = decodeShare(window.location.hash);

export default function App() {
  const [anchor, setAnchor] = useState(initial.anchor);
  const [zoneMode, setZoneMode] = useState<ZoneMode>(initial.zoneMode);
  const [radiusKm, setRadiusKm] = useState(initial.radiusKm);
  const [iso, setIso] = useState<{ profile: TravelProfile; minutes: number }>(initial.iso);
  const [drawn, setDrawn] = useState<Position[] | null>(initial.drawn);
  const [drawing, setDrawing] = useState(false);
  const [imported, setImported] = useState<ImportedLayer | null>(null);
  const [importError, setImportError] = useState<string | null>(null);

  const [hideSoleTraders, setHideSoleTraders] = useState(true);
  const [hideClosed, setHideClosed] = useState(true);
  const [active, setActive] = useState<Set<CategoryKey>>(() => new Set(CATEGORY_KEYS.filter((k) => !initial.hidden.includes(k))));
  const [apiFilter, setApiFilter] = useState(initial.apiFilter);
  const [year, setYear] = useState<number | null>(initial.year);
  const [selected, setSelected] = useState<Company | null>(null);
  const [details, setDetails] = useState<DetailsState>(DEFAULT_DETAILS);
  const [basemap, setBasemap] = useState<Basemap>(initial.basemap);
  const [cadastre, setCadastre] = useState(initial.cadastre);
  const [message, setMessage] = useState("Cherche une ville, une adresse ou une entreprise, ou fais un clic droit sur la carte.");
  const [toastDismissed, setToastDismissed] = useState(false);
  const [focus, setFocus] = useState<{ bounds: MapBounds; key: number } | null>(null);
  const [tool, setTool] = useState<MapTool>("pan");
  const [categoriesOpen, setCategoriesOpen] = useState(false);

  const [settings, setSettings] = useState<AnalysisSettings>({
    mode: initial.analysis,
    metric: initial.metric,
    method: initial.method,
    lqCategory: initial.lqCategory,
    hexSize: initial.hexSize,
    poles: initial.poles,
  });
  const [bandwidthM, setBandwidthM] = useState(initial.bandwidthM);
  const [showPoints, setShowPoints] = useState(false);
  const [heatMax, setHeatMax] = useState(0);

  const effectiveRadius = useDebounced(radiusKm, 500);
  const effectiveIso = useDebounced(iso, 500);
  const { zone, loading: zoneLoading, error: zoneError } = useZone({
    anchor,
    mode: zoneMode,
    radiusKm: effectiveRadius,
    iso: effectiveIso,
    drawn,
    imported: imported?.area ? { name: imported.name, area: imported.area } : null,
  });
  const settledActive = useDebounced(active, 700);
  const sections = useMemo(
    () => (apiFilter && settledActive.size < CATEGORY_KEYS.length ? CATEGORY_KEYS.filter((k) => settledActive.has(k)).flatMap((k) => CATEGORIES[k].sections).sort() : null),
    [apiFilter, settledActive],
  );
  const load = useCompanies(zone, sections);
  const { companies, loading, error, hasMore, totalResults, loadedResults, apiLimited, dropped, progress, truncated } = load;

  useEffect(() => setToastDismissed(false), [zone]);

  const filtered = useMemo(
    () => companies.filter((c) => active.has(c.category) && !(hideSoleTraders && c.isSoleTrader)),
    [companies, active, hideSoleTraders],
  );
  const visible = useMemo(
    () => (year !== null ? filtered.filter((c) => aliveAt(c, year) === true) : filtered.filter((c) => !(hideClosed && c.isClosed))),
    [filtered, year, hideClosed],
  );

  const { counts, soleHidden } = useMemo(() => {
    const c = Object.fromEntries(CATEGORY_KEYS.map((k) => [k, 0])) as Record<CategoryKey, number>;
    let sole = 0;
    for (const co of companies) {
      if (hideSoleTraders && co.isSoleTrader) {
        if (active.has(co.category)) sole++;
        continue;
      }
      if (year !== null ? aliveAt(co, year) !== true : hideClosed && co.isClosed) continue;
      c[co.category]++;
    }
    return { counts: c, soleHidden: sole };
  }, [companies, hideSoleTraders, hideClosed, year, active]);

  const analysis = useAnalysis(visible, zone, settings, loading);

  const shareHash = encodeShare({
    anchor, zoneMode, radiusKm: effectiveRadius, iso: effectiveIso, drawn, analysis: settings.mode, metric: settings.metric, method: settings.method,
    lqCategory: settings.lqCategory, hexSize: settings.hexSize, bandwidthM, poles: settings.poles, basemap, cadastre, year,
    hidden: CATEGORY_KEYS.filter((k) => !active.has(k)),
    apiFilter,
  });
  useEffect(() => {
    window.history.replaceState(null, "", shareHash ? `#${shareHash}` : window.location.pathname);
  }, [shareHash]);

  function toggle(k: CategoryKey) {
    setActive((prev) => {
      const next = new Set(prev);
      if (next.has(k)) next.delete(k); else next.add(k);
      return next;
    });
  }

  const setAll = (on: boolean) => setActive(new Set(on ? CATEGORY_KEYS : []));

  function changeTool(t: MapTool) {
    setTool(t);
    if (t !== "pan") setDrawing(false);
  }

  function goTo(pos: LatLng, label: string) {
    setSelected(null);
    setAnchor({ pos: { ...pos }, label });
    if (zoneMode === "draw" || zoneMode === "import") setZoneMode("radius");
  }

  function goToCompany(c: Company) {
    goTo({ lat: c.lat, lng: c.lng }, c.name);
    setSelected(c);
  }

  function locate() {
    if (!navigator.geolocation) return setMessage("Géolocalisation non supportée.");
    setMessage("Localisation…");
    navigator.geolocation.getCurrentPosition(
      (p) => goTo({ lat: p.coords.latitude, lng: p.coords.longitude }, "Ma position"),
      () => setMessage("Position refusée : cherche une ville ou une adresse."),
      { enableHighAccuracy: true, timeout: 10000 },
    );
  }

  function changeZoneMode(m: ZoneMode) {
    setZoneMode(m);
    const draw = m === "draw" && !drawn;
    setDrawing(draw);
    if (draw) setTool("pan");
  }

  const lastFocus = useRef(0);
  const focusOn = (bounds: MapBounds) => setFocus({ bounds, key: ++lastFocus.current });
  const focusGeometry = (g: Parameters<typeof bboxOf>[0]) => {
    const b = bboxOf(g);
    focusOn([[b.minLat, b.minLng], [b.maxLat, b.maxLng]]);
  };

  async function importFile(file: File) {
    setImportError(null);
    try {
      const layer = parseGeoJSON(await file.text(), file.name.replace(/\.(geo)?json$/i, ""));
      setImported(layer);
    } catch (e) {
      setImportError(e instanceof ImportError ? e.message : "Import impossible.");
    }
  }

  function exportData(what: "geojson" | "csv" | "zone" | "analysis") {
    const base = `${slug(zone?.label ?? "zone")}-${new Date().toISOString().slice(0, 10)}`;
    if (what === "csv") return download(`${base}.csv`, companiesToCSV(visible), "text/csv;charset=utf-8");
    if (what === "geojson") return download(`${base}.geojson`, JSON.stringify(companiesToGeoJSON(visible)), "application/geo+json");
    if (what === "zone" && zone)
      return download(`${base}-zone.geojson`, JSON.stringify(areasToGeoJSON([{ geometry: zoneGeometry(zone), properties: { nom: zone.label, type: zone.kind === "circle" ? "cercle" : SOURCE_LABELS[zone.source], surface_km2: round(analysis.areaKm2, 4), etablissements: visible.length, population: zone.kind === "area" ? zone.population ?? null : null } }])), "application/geo+json");
    if (what === "analysis") {
      if (analysis.poles) {
        const items = analysis.poles.poles.map((p) => ({ geometry: p.hull, properties: { pole: `P${p.id}`, etablissements: p.companies.length, surface_km2: round(p.areaKm2, 4), secteur_dominant: CATEGORIES[p.dominant.category].label, part_secteur_dominant: round(p.dominant.share, 3), eps_m: settings.poles.eps, min_pts: settings.poles.minPts } }));
        return download(`${base}-poles.geojson`, JSON.stringify(areasToGeoJSON(items)), "application/geo+json");
      }
      if (analysis.choropleth) {
        const c = analysis.choropleth;
        const items = c.units.map((u: SpatialUnit) => ({
          geometry: u.geometry,
          properties: {
            id: u.id, nom: u.label, etablissements: u.companies.length, surface_km2: round(u.areaKm2, 4), part_dans_zone: round(u.coverage, 3),
            densite_km2: round(densityOf(u), 2), indicateur: settings.metric, valeur: c.values.get(u.id) === null ? null : round(c.values.get(u.id) ?? 0, 3),
            ...(settings.metric === "lq" ? { secteur: CATEGORIES[settings.lqCategory].label } : {}),
          },
        }));
        return download(`${base}-${settings.mode === "hex" ? `hexagones-${c.hexSize}m` : "iris"}.geojson`, JSON.stringify(areasToGeoJSON(items)), "application/geo+json");
      }
    }
  }

  const onDeselect = useCallback((c: Company) => setSelected((prev) => (prev?.id === c.id ? null : prev)), []);
  const onDrawDone = useCallback((ring: Position[]) => {
    setDrawn(ring);
    setDrawing(false);
    setSelected(null);
  }, []);
  const onDrawCancel = useCallback(() => setDrawing(false), []);
  const onPickPoint = useCallback((pos: LatLng) => {
    setSelected(null);
    setAnchor({ pos, label: `Point ${pos.lat.toFixed(4)}, ${pos.lng.toFixed(4)}` });
    setZoneMode((m) => (m === "draw" || m === "import" ? "radius" : m));
  }, []);
  const shrinkRadius = () => {
    setZoneMode("radius");
    setRadiusKm((r) => Math.max(MIN_RADIUS_KM, Math.round((Math.min(r, 5) / 2) * 10) / 10));
  };

  const timeHidden = filtered.length - visible.length;
  const filteredOut = companies.length - filtered.length - soleHidden;
  const loadingLabel = load.phase === "plan" ? (load.probes > 1 ? `Zone dense : découpage en secteurs (${load.probes})…` : "Interrogation de l'API…") : undefined;
  const status: string[] = error
    ? [`Erreur : ${error}`]
    : loading
      ? [loadingLabel ?? `Chargement… ${Math.round(progress * 100)} %`]
      : zone
        ? ([
            `${plural(visible.length, "établissement affiché", "établissements affichés")}${year !== null ? ` au 31/12/${year}` : ""}`,
            soleHidden ? plural(soleHidden, "entrepreneur individuel masqué", "entrepreneurs individuels masqués") : null,
            timeHidden ? (year !== null ? plural(timeHidden, "inactif à cette date", "inactifs à cette date") : plural(timeHidden, "fermé masqué", "fermés masqués")) : null,
            filteredOut ? plural(filteredOut, "masqué par les catégories", "masqués par les catégories") : null,
            load.tiled ? `Zone chargée à ${fmtPct(load.coverage)} (${fmt(load.cellCount)} secteurs)` : totalResults ? `${fmt(loadedResults)} chargés sur ${fmt(totalResults)}` : null,
            dropped ? plural(dropped, "point hors zone écarté", "points hors zone écartés") : null,
          ].filter(Boolean) as string[])
        : [message];

  const dataNote =
    [
      load.tiled && load.coverage < 1
        ? `Données partielles : ${fmtPct(load.coverage)} de la zone chargée intégralement. Densités et indicateurs sont sous-estimés.`
        : !load.tiled && hasMore
          ? `Échantillon : ${fmt(loadedResults)} entreprises chargées sur ${fmt(totalResults)}.`
          : null,
      sections ? "Seules les catégories cochées sont chargées : le quotient de localisation ne compare qu'entre elles." : null,
    ]
      .filter(Boolean)
      .join(" ") || null;

  const mode: AnalysisMode = settings.mode;
  const pinsShown = mode === "points" || mode === "poles" || showPoints;
  const analysisLayers =
    mode === "heat" ? <HeatLayer companies={visible} bandwidthM={bandwidthM} onMax={setHeatMax} />
    : (mode === "hex" || mode === "iris") && analysis.choropleth ? <ChoroplethLayer data={analysis.choropleth} metric={settings.metric} lqCategory={settings.lqCategory} onPick={(u) => focusGeometry(u.geometry)} />
    : mode === "poles" && analysis.poles ? <PoleLayer poles={analysis.poles.poles} onPick={(p) => focusGeometry(p.hull)} />
    : null;

  const analysisLabel = analysis.poles ? "Pôles" : analysis.choropleth ? (mode === "hex" ? "Hexagones" : "IRIS") : null;

  return (
    <div className="app">
      <Sidebar
        zonePanel={
          <ZonePanel
            mode={zoneMode}
            onMode={changeZoneMode}
            radiusKm={radiusKm}
            onRadius={setRadiusKm}
            iso={iso}
            onIso={setIso}
            hasAnchor={!!anchor}
            zoneLabel={zone?.label ?? null}
            areaKm2={analysis.areaKm2}
            loading={zoneLoading}
            error={zoneError}
            truncated={truncated}
            drawing={drawing}
            hasDrawn={!!drawn}
            onDraw={() => {
              setDrawing(true);
              setTool("pan");
            }}
            importedName={imported?.area ? imported.name : null}
          />
        }
        analysisPanel={
          <AnalysisPanel
            settings={settings}
            onChange={(s) => setSettings((prev) => ({ ...prev, ...s }))}
            bandwidthM={bandwidthM}
            onBandwidth={setBandwidthM}
            showPoints={showPoints}
            onShowPoints={setShowPoints}
            autoHexSize={zone ? autoHexSize(analysis.areaKm2) : null}
            irisLoading={analysis.irisLoading}
            irisError={analysis.irisError}
            stats={zone && !loading ? { count: visible.length, areaKm2: analysis.areaKm2, population: zone.kind === "area" ? zone.population : undefined, nni: analysis.nni } : null}
            poles={analysis.poles}
            onPole={(p: Pole) => focusGeometry(p.hull)}
            dataNote={dataNote}
          />
        }
        layersPanel={
          <LayersPanel
            basemap={basemap}
            onBasemap={setBasemap}
            cadastre={cadastre}
            onCadastre={setCadastre}
            details={details}
            onDetail={(k: DetailKey, v: boolean) => setDetails((prev) => ({ ...prev, [k]: v }))}
          />
        }
        exchangePanel={
          <ExchangePanel
            canExport={!!zone && visible.length > 0}
            count={visible.length}
            analysisLabel={analysisLabel}
            onExport={exportData}
            onImport={importFile}
            imported={imported ? { name: imported.name, hasArea: !!imported.area, crs: imported.crs, summary: summarize(imported) } : null}
            importError={importError}
            onUseImport={() => {
              setZoneMode("import");
              setDrawing(false);
            }}
            onClearImport={() => {
              setImported(null);
              if (zoneMode === "import") setZoneMode("radius");
            }}
            onCopyLink={() => navigator.clipboard.writeText(window.location.href)}
          />
        }
        timeFiltered={year !== null}
        onLocate={locate}
        onPlace={(p: Place) => goTo(p.position, p.label)}
        onCompany={goToCompany}
        hideSoleTraders={hideSoleTraders}
        onHideSoleTraders={setHideSoleTraders}
        hideClosed={hideClosed}
        onHideClosed={setHideClosed}
        apiFilter={apiFilter}
        onApiFilter={setApiFilter}
        visible={visible}
        onSelect={setSelected}
        status={status}
      />
      <MapView
        zone={zone}
        anchor={zoneMode === "draw" || zoneMode === "import" ? null : anchor}
        companies={visible}
        showPins={pinsShown}
        loading={loading}
        progress={progress}
        loadingLabel={loadingLabel}
        pending={load.pending}
        selected={selected}
        details={details}
        basemap={basemap}
        cadastre={cadastre}
        analysisLayers={analysisLayers}
        focus={focus}
        drawing={drawing}
        onDrawDone={onDrawDone}
        onDrawCancel={onDrawCancel}
        imported={imported}
        onPickPoint={onPickPoint}
        onSelect={setSelected}
        onDeselect={onDeselect}
        overlay={
          <>
            <MapTools
              tool={tool}
              onTool={changeTool}
              categoriesOpen={categoriesOpen}
              onCategories={() => setCategoriesOpen((o) => !o)}
              hiddenCategories={CATEGORY_KEYS.length - active.size}
              onRecenter={zone ? () => focusGeometry(zoneGeometry(zone)) : null}
            />
            <CategoryDrawer open={categoriesOpen} onClose={() => setCategoriesOpen(false)} counts={counts} total={visible.length} active={active} onToggle={toggle} onAll={setAll} />
            {(tool === "distance" || tool === "area") && <MeasureLayer kind={tool} />}
            {tool === "inspect" && <InspectLayer onStart={(p) => { onPickPoint(p); setTool("pan"); }} />}
            {mode === "heat" && zone && <AnalysisLegend kind="heat" maxDensity={heatMax} bandwidthM={bandwidthM} />}
            {(mode === "hex" || mode === "iris") && analysis.choropleth && (
              <AnalysisLegend
                kind="choropleth"
                data={analysis.choropleth}
                metric={settings.metric}
                method={settings.method}
                lqCategory={settings.lqCategory}
                unitLabel={mode === "hex" ? `Hexagones de ${analysis.choropleth.hexSize} m` : "IRIS"}
              />
            )}
            {zone && <Timeline companies={filtered} year={year} onYear={setYear} />}
            <LoadToast
              visible={!!zone && (!loading || load.loadingAll) && !toastDismissed && (hasMore || apiLimited)}
              tiled={load.tiled}
              cells={load.cellCount}
              coverage={load.coverage}
              loaded={loadedResults}
              total={totalResults}
              remaining={load.remaining}
              batch={COMPANIES_PER_LOAD}
              etaSeconds={load.etaSeconds}
              hasMore={hasMore}
              apiLimited={apiLimited}
              loadingAll={load.loadingAll}
              canShrink={zoneMode !== "radius" || radiusKm > MIN_RADIUS_KM}
              apiFilter={!!sections}
              onMore={load.loadMore}
              onAll={load.loadAll}
              onStop={load.stop}
              onShrink={shrinkRadius}
              onClose={() => setToastDismissed(true)}
            />
          </>
        }
      />
    </div>
  );
}

const round = (v: number, d: number) => Math.round(v * 10 ** d) / 10 ** d;

function summarize(l: ImportedLayer): string {
  const parts = [
    l.counts.polygons ? `${l.counts.polygons} surface(s)` : null,
    l.counts.lines ? `${l.counts.lines} ligne(s)` : null,
    l.counts.points ? `${l.counts.points} point(s)` : null,
  ].filter(Boolean);
  return parts.join(", ") || "aucune géométrie";
}
