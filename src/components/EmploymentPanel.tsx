import { useMemo, type ReactNode } from "react";
import type { Company, LatLng } from "../types";
import { bandLabel, employmentSummary, SIZE_CLASSES } from "../lib/staff";
import { fmt } from "../lib/format";
import { pct, signedPct, signedPoints } from "../lib/labourFormat";
import { useLabour } from "../hooks/useLabour";
import { latest, quarterLabel, yearAgo, yearOnYear } from "../api/labour";
import { CategoryBadge } from "./CategoryBadge";

interface Props {
  center: LatLng | null;
  companies: Company[];
  loading: boolean;
  partial: boolean;
  onSelect: (c: Company) => void;
}

function Section({ title, figure, open, children }: { title: string; figure?: string | null; open?: boolean; children: ReactNode }) {
  return (
    <details className="emp" open={open}>
      <summary>
        <span>{title}</span>
        {figure && <b>{figure}</b>}
      </summary>
      <div className="emp-body">{children}</div>
    </details>
  );
}

function Bars({ items }: { items: { label: string; count: number }[] }) {
  const max = Math.max(1, ...items.map((i) => i.count));
  return (
    <ul className="emp-bars">
      {items.map((s) => (
        <li key={s.label}>
          <span title={s.label}>{s.label}</span>
          <span className="emp-bar" aria-hidden="true">
            <i style={{ width: `${Math.max(2, (s.count / max) * 100)}%` }} />
          </span>
          <b>{fmt(s.count)}</b>
        </li>
      ))}
    </ul>
  );
}

const Unavailable = ({ error, what }: { error: boolean; what: string }) => <p className="a-note">{error ? `${what} indisponible pour le moment.` : `Pas de données ${what} ici.`}</p>;

export function EmploymentPanel({ center, companies, loading, partial, onSelect }: Props) {
  const { data, loading: labourLoading, error } = useLabour(center);
  const summary = useMemo(() => employmentSummary(companies), [companies]);

  if (!center) return <p className="a-note emp-empty">Choisis une zone pour voir qui recrute et qui emploie autour.</p>;

  const recruitment = data?.recruitment.data;
  const hires = data?.hires.data;
  const rates = data?.rates.data;
  const census = data?.census.data;
  const communeSalaried = data?.communeSalaried.data;
  const zoneSalaried = data?.zoneSalaried.data ?? null;
  const lastHires = hires ? latest(hires.total) : null;
  const lastCdi = hires ? latest(hires.byContract.CDI) : null;
  const lastLongCdd = hires ? latest(hires.byContract["CDD de plus d'un mois"]) : null;
  const lastRate = rates ? latest(rates.department.points) : null;
  const lastFrance = rates ? latest(rates.france.points) : null;
  const lastZone = zoneSalaried ? latest(zoneSalaried) : null;
  const hiresChange = hires ? signedPct(yearOnYear(hires.total)) : null;
  const zoneChange = zoneSalaried ? signedPct(yearOnYear(zoneSalaried)) : null;

  return (
    <div className="employment">
      {error && <p className="a-note zone-error">{error}</p>}
      {labourLoading && !data && <p className="a-note">Chargement des données emploi…</p>}

      {data && (
        <Section title={recruitment ? `Recrutements prévus en ${recruitment.year}` : "Recrutements prévus"} figure={recruitment ? fmt(recruitment.projects) : null} open>
          {recruitment ? (
            <>
              <p className="emp-lead">
                {recruitment.scope === "bassin" ? `Bassin ${recruitment.name}` : recruitment.name} : {pct(recruitment.difficult / recruitment.projects)} des projets jugés difficiles, {pct(recruitment.seasonal / recruitment.projects)} saisonniers.
              </p>
              <table className="emp-table">
                <thead>
                  <tr>
                    <th>Métier</th>
                    <th>Projets</th>
                    <th title="Part des projets jugés difficiles par les employeurs">Difficiles</th>
                  </tr>
                </thead>
                <tbody>
                  {recruitment.jobs.slice(0, 8).map((j) => (
                    <tr key={j.label}>
                      <th scope="row" title={j.label}>{j.label}</th>
                      <td>{fmt(j.projects)}</td>
                      <td>{pct(j.difficult / j.projects)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="a-note">
                Enquête Besoins en main-d'œuvre {recruitment.year} de France Travail, menée fin {recruitment.year - 1} auprès des employeurs, {recruitment.scope === "bassin" ? "à l'échelle du bassin d'emploi" : "à l'échelle du département"}.
                {recruitment.masked > 0 && ` ${fmt(recruitment.masked)} métiers couverts par le secret statistique ne sont pas comptés : le total est un minimum.`}
              </p>
            </>
          ) : (
            <Unavailable error={data.recruitment.error} what="BMO" />
          )}
        </Section>
      )}

      {data && (
        <Section title={lastHires ? `Embauches ${quarterLabel(lastHires.date)}` : "Embauches"} figure={lastHires ? fmt(lastHires.value) : null}>
          {hires && lastHires ? (
            <>
              <p className="emp-lead">
                Département {hires.department} : {fmt(lastHires.value)} déclarations d'embauche{hiresChange ? `, ${hiresChange} sur un an` : ""}. {pct(((lastCdi?.value ?? 0) + (lastLongCdd?.value ?? 0)) / lastHires.value)} pour plus d'un mois, dont {pct((lastCdi?.value ?? 0) / lastHires.value)} en CDI.
              </p>
              <Bars items={hires.sectors} />
              <p className="a-note">URSSAF, déclarations préalables à l'embauche du trimestre, secteur privé hors intérim, corrigées des variations saisonnières.</p>
            </>
          ) : (
            <Unavailable error={data.hires.error} what="URSSAF" />
          )}
        </Section>
      )}

      {data && (
        <Section title={lastRate ? `Chômage ${quarterLabel(lastRate.date)}` : "Chômage"} figure={lastRate ? pct(lastRate.value, 1) : null}>
          {rates && lastRate ? (
            <>
              <table className="emp-table">
                <thead>
                  <tr>
                    <th />
                    <th>{quarterLabel(lastRate.date)}</th>
                    <th>Sur un an</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <th scope="row">{rates.department.name}</th>
                    <td>{pct(lastRate.value, 1)}</td>
                    <td className="muted">{signedPoints(lastRate, yearAgo(rates.department.points, lastRate.date)) ?? "–"}</td>
                  </tr>
                  {lastFrance && (
                    <tr>
                      <th scope="row">{rates.france.name}</th>
                      <td>{pct(lastFrance.value, 1)}</td>
                      <td className="muted">{signedPoints(lastFrance, yearAgo(rates.france.points, lastFrance.date)) ?? "–"}</td>
                    </tr>
                  )}
                </tbody>
              </table>
              <p className="a-note">INSEE, taux de chômage localisés au sens du BIT, corrigés des variations saisonnières.</p>
            </>
          ) : (
            <Unavailable error={data.rates.error} what="INSEE" />
          )}
          {census && (
            <>
              <table className="emp-table">
                <thead>
                  <tr>
                    <th>Recensement</th>
                    <th>{census.year}</th>
                    {census.previousYear && <th>{census.previousYear}</th>}
                  </tr>
                </thead>
                <tbody>
                  {census.rows.map((r) => (
                    <tr key={r.scope}>
                      <th scope="row" title={r.label}>{r.label}</th>
                      <td>{pct(r.rate, 1)}</td>
                      {census.previousYear && <td className="muted">{pct(r.previousRate, 1)}</td>}
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="a-note">Le recensement descend jusqu'à la commune mais date de {census.year}. Son taux, déclaré par les habitants de 15 à 64 ans, est plus élevé que celui du BIT : à comparer entre lignes, pas avec le tableau du dessus.</p>
            </>
          )}
        </Section>
      )}

      {data && (
        <Section title={lastZone ? `Salariés du privé ${quarterLabel(lastZone.date)}` : "Salariés du privé"} figure={lastZone ? fmt(lastZone.value) : null}>
          {lastZone && data.zone && (
            <p className="emp-lead">
              Zone d'emploi de {data.zone.name} : {fmt(lastZone.value)} salariés{zoneChange ? `, ${zoneChange} sur un an` : ""}.
            </p>
          )}
          {communeSalaried ? (
            <>
              <p className="emp-lead">
                {data.commune.name} au 31/12/{communeSalaried.year} : {fmt(communeSalaried.total)} salariés
                {communeSalaried.previous ? `, ${signedPct(communeSalaried.total / communeSalaried.previous - 1)} sur un an` : ""}.
              </p>
              <Bars items={communeSalaried.sectors.slice(0, 6)} />
            </>
          ) : (
            <Unavailable error={data.communeSalaried.error} what="URSSAF" />
          )}
          <p className="a-note">URSSAF, secteur privé du régime général. Zone d'emploi en fin de trimestre, corrigée des variations saisonnières, intérim compris. Commune en fin d'année.</p>
        </Section>
      )}

      <Section title="Employeurs dans la zone" figure={loading ? null : fmt(summary.employers)}>
        {loading ? (
          <p className="a-note">Chargement des établissements…</p>
        ) : (
          <>
            <p className="emp-lead">
              {fmt(summary.employers)} établissements employeurs sur {fmt(summary.total)}. Taille connue pour {fmt(summary.known)} d'entre eux ({pct(summary.total ? summary.known / summary.total : null)}).
            </p>
            {summary.known > 0 && <Bars items={SIZE_CLASSES.map((k) => ({ label: k, count: summary.classes[k] }))} />}
            {summary.largest.length > 0 && (
              <ul className="emp-list">
                {summary.largest.map((c) => (
                  <li key={c.id}>
                    <button type="button" onClick={() => onSelect(c)}>
                      <CategoryBadge category={c.category} size={20} />
                      <span>
                        <b>{c.name}</b>
                        <em>{bandLabel(c.staffBand)}</em>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <p className="a-note">Répertoire SIRENE, mis à jour chaque jour, tranches d'effectif par établissement.{partial ? " La zone n'est pas entièrement chargée." : ""}</p>
          </>
        )}
      </Section>
    </div>
  );
}
