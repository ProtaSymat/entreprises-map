import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Company, LatLng } from "./types";
import type { Place } from "./api/places";
import { CATEGORY_KEYS } from "./lib/categories";
import { DEFAULT_DETAILS, type DetailKey, type DetailsState } from "./lib/mapDetails";
import { bboxOf } from "./lib/geometry";
import { autoHexSize } from "./lib/hexbin";
import { download } from "./lib/export";
import { exportFile, type ExportKind } from "./lib/exportFiles";
import { describeLayer } from "./lib/importGeo";
import { decodeShare, encodeShare, type AnalysisMode, type Basemap } from "./lib/urlState";
import { zoneGeometry, zoneQuery } from "./lib/zone";
import { dataNote, loadingLabel, statusLines } from "./lib/status";
import { COMPANIES_PER_LOAD, useCompanies } from "./hooks/useCompanies";
import { useStudyZone } from "./hooks/useStudyZone";
import { useFilteredCompanies, useFilters } from "./hooks/useFilters";
import { useAnalysis, type AnalysisSettings } from "./hooks/useAnalysis";
import { MapView, type MapBounds } from "./components/MapView";
import { Sidebar } from "./components/Sidebar";
import { LoadToast } from "./components/LoadToast";
import { CategoryDrawer } from "./components/CategoryDrawer";
import { MapTools, type MapTool } from "./components/MapTools";
import { MeasureLayer } from "./components/MeasureLayer";
import { InspectLayer } from "./components/InspectLayer";
import { ZonePanel } from "./components/ZonePanel";
import { AnalysisPanel } from "./components/AnalysisPanel";
import { ExchangePanel, LayersDrawer } from "./components/DataPanel";
import { HeatLayer } from "./components/HeatLayer";
import { ChoroplethLayer } from "./components/ChoroplethLayer";
import { PoleLayer } from "./components/PoleLayer";
import { AnalysisLegend } from "./components/AnalysisLegend";
import { Timeline } from "./components/Timeline";
import { ContactsPanel } from "./components/ContactsPanel";
import { ComparePanel } from "./components/ComparePanel";
import { EmploymentPanel } from "./components/EmploymentPanel";
import { zoneProfile } from "./lib/compare";
import { Analytics } from "@vercel/analytics/react";

const initial = decodeShare(window.location.hash);
const IDLE_MESSAGE = "Cherche une ville, une adresse ou une entreprise, ou fais un clic droit sur la carte.";

const EXAMPLE = { pos: { lat: 43.6156, lng: 3.1583 }, label: "Bédarieux (34)", radiusKm: 1 };

export default function App() {
  const study = useStudyZone(initial);
  const filters = useFilters(initial);
  const { zone } = study;

  const [selected, setSelected] = useState<Company | null>(null);
  const [details, setDetails] = useState<DetailsState>(DEFAULT_DETAILS);
  const [basemap, setBasemap] = useState<Basemap>(initial.basemap);
  const [cadastre, setCadastre] = useState(initial.cadastre);
  const [message, setMessage] = useState(IDLE_MESSAGE);
  const [toastDismissed, setToastDismissed] = useState(false);
  const [focus, setFocus] = useState<{ bounds: MapBounds; key: number } | null>(null);
  const [tool, setTool] = useState<MapTool>("pan");
  const [drawer, setDrawer] = useState<"categories" | "layers" | null>(null);
  const toggleDrawer = (d: "categories" | "layers") => setDrawer((cur) => (cur === d ? null : d));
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
  const [companiesHidden, setCompaniesHidden] = useState(false);
  const toggleCompanies = () => setCompaniesHidden((h) => !h);
  const [heatMax, setHeatMax] = useState(0);

  const load = useCompanies(zone, filters.sections);
  const view = useFilteredCompanies(load.companies, filters);
  const { visible } = view;
  const analysis = useAnalysis(visible, zone, settings, load.loading);

  useEffect(() => setToastDismissed(false), [zone]);
  useEffect(() => {
    if (selected) setCompaniesHidden(false);
  }, [selected]);

  const [exampleLoading, setExampleLoading] = useState(false);
  useEffect(() => {
    if (!exampleLoading || load.loading || !load.companies.length) return;
    setExampleLoading(false);
    if (zone?.label === EXAMPLE.label && load.hasMore && !load.error) load.loadAll();
  }, [exampleLoading, load, zone]);

  const complete = load.tiled ? load.coverage >= 1 : !load.hasMore;
  const profile = useMemo(
    () =>
      zone && !load.loading && !load.error
        ? zoneProfile(visible, { label: zone.label, areaKm2: analysis.areaKm2, population: zone.kind === "area" ? zone.population : null, complete })
        : null,
    [zone, visible, analysis.areaKm2, complete, load.loading, load.error],
  );

  useEffect(() => {
    if (!selected) return;
    const loaded = load.companies.find((c) => c.id === selected.id);
    if (loaded && loaded !== selected) setSelected(loaded);
  }, [load.companies, selected]);

  const shareHash = encodeShare({
    anchor: study.anchor,
    zoneMode: study.mode,
    radiusKm: study.effectiveRadius,
    iso: study.effectiveIso,
    drawn: study.drawn,
    analysis: settings.mode,
    metric: settings.metric,
    method: settings.method,
    lqCategory: settings.lqCategory,
    hexSize: settings.hexSize,
    bandwidthM,
    poles: settings.poles,
    basemap,
    cadastre,
    year: filters.year,
    hidden: filters.hidden,
    apiFilter: filters.apiFilter,
  });
  useEffect(() => {
    window.history.replaceState(null, "", shareHash ? `#${shareHash}` : window.location.pathname);
  }, [shareHash]);

  const { goTo: studyGoTo, finishDrawing } = study;
  const goTo = useCallback(
    (pos: LatLng, label: string) => {
      setSelected(null);
      studyGoTo(pos, label);
    },
    [studyGoTo],
  );
  const onPickPoint = useCallback((pos: LatLng) => goTo(pos, `Point ${pos.lat.toFixed(4)}, ${pos.lng.toFixed(4)}`), [goTo]);
  const onDrawDone = useCallback(
    (ring: Parameters<typeof finishDrawing>[0]) => {
      finishDrawing(ring);
      setSelected(null);
    },
    [finishDrawing],
  );
  const onDeselect = useCallback((c: Company) => setSelected((prev) => (prev?.id === c.id ? null : prev)), []);

  function goToCompany(c: Company) {
    goTo({ lat: c.lat, lng: c.lng }, c.name);
    setSelected(c);
  }

  function showExample() {
    study.changeMode("radius");
    study.setRadiusKm(EXAMPLE.radiusKm);
    setSettings((s) => ({ ...s, mode: "hex", metric: "count", hexSize: 100 }));
    goTo(EXAMPLE.pos, EXAMPLE.label);
    setExampleLoading(true);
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

  function changeTool(t: MapTool) {
    setTool(t);
    if (t !== "pan") study.stopDrawing();
  }

  const lastFocus = useRef(0);
  const focusGeometry = (g: Parameters<typeof bboxOf>[0]) => {
    const b = bboxOf(g);
    setFocus({ bounds: [[b.minLat, b.minLng], [b.maxLat, b.maxLng]], key: ++lastFocus.current });
  };

  function exportData(what: ExportKind) {
    const file = exportFile(what, { zone, companies: visible, areaKm2: analysis.areaKm2, settings, poles: analysis.poles, choropleth: analysis.choropleth });
    if (file) download(file.name, file.content, file.mime);
  }

  const status = statusLines(load, { visible: visible.length, soleHidden: view.soleHidden, timeHidden: view.timeHidden, categoryHidden: view.categoryHidden }, filters.year, !!zone, message);
  const note = dataNote(load, !!filters.sections);
  const loadingText = loadingLabel(load);

  const mode: AnalysisMode = settings.mode;
  const choropleth = (mode === "hex" || mode === "iris") && analysis.choropleth ? analysis.choropleth : null;
  const analysisLayers =
    mode === "heat" ? <HeatLayer companies={visible} bandwidthM={bandwidthM} onMax={setHeatMax} />
    : choropleth ? <ChoroplethLayer data={choropleth} metric={settings.metric} lqCategory={settings.lqCategory} onPick={(u) => focusGeometry(u.geometry)} />
    : mode === "poles" && analysis.poles ? <PoleLayer poles={analysis.poles.poles} onPick={(p) => focusGeometry(p.hull)} />
    : null;
  const analysisLabel = analysis.poles ? "Pôles" : analysis.choropleth ? (mode === "hex" ? "Hexagones" : "IRIS") : null;

  return (
    <div className="app">
      <Sidebar
        initialTab={initial.analysis === "points" ? "companies" : "analysis"}
        hasZone={!!zone}
        zonePanel={
          <ZonePanel
            mode={study.mode}
            onMode={(m) => {
              study.changeMode(m);
              if (m === "draw" && !study.drawn) setTool("pan");
            }}
            radiusKm={study.radiusKm}
            onRadius={study.setRadiusKm}
            iso={study.iso}
            onIso={study.setIso}
            hasAnchor={!!study.anchor}
            zoneLabel={zone?.label ?? null}
            areaKm2={analysis.areaKm2}
            loading={study.loading}
            error={study.error}
            truncated={load.truncated}
            drawing={study.drawing}
            hasDrawn={!!study.drawn}
            onDraw={() => {
              study.startDrawing();
              setTool("pan");
            }}
            importedName={study.imported?.area ? study.imported.name : null}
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
            stats={zone && !load.loading ? { count: visible.length, areaKm2: analysis.areaKm2, population: zone.kind === "area" ? zone.population : undefined, nni: analysis.nni } : null}
            poles={analysis.poles}
            onPole={(p) => focusGeometry(p.hull)}
            dataNote={note}
          />
        }
        employmentPanel={
          <EmploymentPanel
            center={zone ? zoneQuery(zone).center : null}
            companies={visible}
            loading={load.loading}
            partial={!complete}
            onSelect={setSelected}
          />
        }
        exchangePanel={
          <ExchangePanel
            canExport={!!zone && visible.length > 0}
            count={visible.length}
            analysisLabel={analysisLabel}
            onExport={exportData}
            onImport={study.importFile}
            imported={study.imported ? { name: study.imported.name, hasArea: !!study.imported.area, crs: study.imported.crs, summary: describeLayer(study.imported) } : null}
            importError={study.importError}
            onUseImport={study.adoptImport}
            onClearImport={study.clearImport}
            onCopyLink={() => navigator.clipboard.writeText(window.location.href)}
          />
        }
        contactsPanel={<ContactsPanel onOpen={goToCompany} />}
        comparePanel={<ComparePanel current={profile} />}
        timeFiltered={filters.year !== null}
        onLocate={locate}
        onPlace={(p: Place) => goTo(p.position, p.label)}
        onCompany={goToCompany}
        hideSoleTraders={filters.hideSoleTraders}
        onHideSoleTraders={filters.setHideSoleTraders}
        hideClosed={filters.hideClosed}
        onHideClosed={filters.setHideClosed}
        apiFilter={filters.apiFilter}
        onApiFilter={filters.setApiFilter}
        visible={visible}
        onSelect={setSelected}
        status={status}
        onExample={zone || study.anchor ? null : showExample}
        idle={message === IDLE_MESSAGE}
      />
      <MapView
        zone={zone}
        anchor={study.mode === "draw" || study.mode === "import" ? null : study.anchor}
        onMoveAnchor={study.mode === "commune" || study.mode === "iris" || tool !== "pan" ? undefined : study.moveAnchor}
        companies={visible}
        showPins={mode === "points" || mode === "poles" || showPoints}
        companiesHidden={companiesHidden}
        loading={load.loading}
        progress={load.progress}
        loadingLabel={loadingText}
        pending={load.pending}
        selected={selected}
        details={details}
        basemap={basemap}
        cadastre={cadastre}
        analysisLayers={analysisLayers}
        focus={focus}
        drawing={study.drawing}
        onDrawDone={onDrawDone}
        onDrawCancel={study.cancelDrawing}
        imported={study.imported}
        onPickPoint={onPickPoint}
        onSelect={setSelected}
        onDeselect={onDeselect}
        overlay={
          <>
            <MapTools
              tool={tool}
              onTool={changeTool}
              categoriesOpen={drawer === "categories"}
              onCategories={() => toggleDrawer("categories")}
              layersOpen={drawer === "layers"}
              onLayers={() => toggleDrawer("layers")}
              hiddenCategories={CATEGORY_KEYS.length - filters.active.size}
              companiesHidden={companiesHidden}
              onToggleCompanies={toggleCompanies}
              onRecenter={zone ? () => focusGeometry(zoneGeometry(zone)) : null}
            />
            <CategoryDrawer
              open={drawer === "categories"}
              onClose={() => setDrawer(null)}
              counts={view.counts}
              total={visible.length}
              active={filters.active}
              onToggle={filters.toggle}
              onAll={filters.setAll}
            />
            <LayersDrawer
              open={drawer === "layers"}
              onClose={() => setDrawer(null)}
              basemap={basemap}
              onBasemap={setBasemap}
              cadastre={cadastre}
              onCadastre={setCadastre}
              details={details}
              onDetail={(k: DetailKey, v: boolean) => setDetails((prev) => ({ ...prev, [k]: v }))}
            />
            {(tool === "distance" || tool === "area") && <MeasureLayer kind={tool} companiesHidden={companiesHidden} onToggleCompanies={toggleCompanies} />}
            {tool === "inspect" && (
              <InspectLayer
                onStart={(p) => {
                  onPickPoint(p);
                  setTool("pan");
                }}
              />
            )}
            {mode === "heat" && zone && <AnalysisLegend kind="heat" maxDensity={heatMax} bandwidthM={bandwidthM} />}
            {choropleth && (
              <AnalysisLegend
                kind="choropleth"
                data={choropleth}
                metric={settings.metric}
                method={settings.method}
                lqCategory={settings.lqCategory}
                unitLabel={mode === "hex" ? `Hexagones de ${choropleth.hexSize} m` : "IRIS"}
              />
            )}
            {zone && <Timeline companies={view.filtered} center={zone ? zoneQuery(zone).center : null} year={filters.year} onYear={filters.setYear} />}
            <LoadToast
              visible={!!zone && (!load.loading || load.loadingAll) && !toastDismissed && (load.hasMore || load.apiLimited)}
              tiled={load.tiled}
              cells={load.cellCount}
              coverage={load.coverage}
              loaded={load.loadedResults}
              total={load.totalResults}
              remaining={load.remaining}
              batch={COMPANIES_PER_LOAD}
              etaSeconds={load.etaSeconds}
              hasMore={load.hasMore}
              apiLimited={load.apiLimited}
              loadingAll={load.loadingAll}
              canShrink={study.canShrink}
              apiFilter={!!filters.sections}
              onMore={load.loadMore}
              onAll={load.loadAll}
              onStop={load.stop}
              onShrink={study.shrinkRadius}
              onClose={() => setToastDismissed(true)}
            />
          </>
        }
      />
      {window.location.hostname.endsWith(".vercel.app") && <Analytics />}
    </div>
  );
}
