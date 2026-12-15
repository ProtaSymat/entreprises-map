import { useMemo, type ReactNode } from "react";
import type { Company, LatLng } from "../types";
import { bandLabel, employmentSummary, SIZE_CLASSES } from "../lib/staff";
import { fmt } from "../lib/format";
import { useLabour } from "../hooks/useLabour";
import { CategoryBadge } from "./CategoryBadge";

interface Props {
  center: LatLng | null;
  companies: Company[];
  loading: boolean;
  partial: boolean;
  onSelect: (c: Company) => void;
}

const pct = (v: number | null | undefined, digits = 0) =>
  v === null || v === undefined || !Number.isFinite(v) ? "–" : `${(v * 100).toLocaleString("fr-FR", { minimumFractionDigits: digits, maximumFractionDigits: digits })} %`;

const change = (now: number, before: number | null) => {
  if (!before) return null;
  const d = now / before - 1;
  return `${d > 0 ? "+" : ""}${(d * 100).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} % sur un an`;
};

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

function Bar({ share }: { share: number }) {
  return (
    <span className="emp-bar" aria-hidden="true">
      <i style={{ width: `${Math.max(2, Math.min(100, share * 100))}%` }} />
    </span>
  );
}

export function EmploymentPanel({ center, companies, loading, partial, onSelect }: Props) {
  const { data, loading: labourLoading, error } = useLabour(center);
  const summary = useMemo(() => employmentSummary(companies), [companies]);

  if (!center) return <p className="a-note emp-empty">Choisis une zone pour voir qui recrute et qui emploie autour.</p>;

  const recruitment = data?.recruitment.data;
  const salaried = data?.salaried.data;
  const unemployment = data?.unemployment.data;
  const commune = data?.commune.name;
  const maxClass = Math.max(1, ...SIZE_CLASSES.map((k) => summary.classes[k]));

  return (
    <div className="employment">
      {error && <p className="a-note zone-error">{error}</p>}
      {labourLoading && !data && <p className="a-note">Chargement des données emploi…</p>}

      {data && (
        <Section title={recruitment ? `Projets de recrutement ${recruitment.year}` : "Projets de recrutement"} figure={recruitment ? fmt(recruitment.projects) : null} open>
          {recruitment ? (
            <>
              <p className="emp-lead">
                {recruitment.department.name} : {pct(recruitment.difficult / recruitment.projects)} jugés difficiles, {pct(recruitment.seasonal / recruitment.projects)} saisonniers.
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
              <p className="a-note">Enquête Besoins en main-d'œuvre de France Travail, à l'échelle du département. Les effectifs inférieurs à 5 sont masqués par la source.</p>
            </>
          ) : (
            <p className="a-note">{data.recruitment.error ? "Enquête BMO indisponible." : "Pas de données BMO pour ce département."}</p>
          )}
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
            {summary.known > 0 && (
              <ul className="emp-bars">
                {SIZE_CLASSES.map((k) => (
                  <li key={k}>
                    <span>{k}</span>
                    <Bar share={summary.classes[k] / maxClass} />
                    <b>{fmt(summary.classes[k])}</b>
                  </li>
                ))}
              </ul>
            )}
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
            <p className="a-note">Répertoire SIRENE, tranches d'effectif par établissement.{partial ? " La zone n'est pas entièrement chargée." : ""}</p>
          </>
        )}
      </Section>

      {data && (
        <Section title={`Emploi salarié privé${salaried ? ` ${salaried.year}` : ""}`} figure={salaried ? fmt(salaried.total) : null}>
          {salaried ? (
            <>
              <p className="emp-lead">
                {commune} : {fmt(salaried.total)} salariés{change(salaried.total, salaried.previous) ? `, ${change(salaried.total, salaried.previous)}` : ""}.
              </p>
              <ul className="emp-bars">
                {salaried.sectors.slice(0, 6).map((s) => (
                  <li key={s.label}>
                    <span title={s.label}>{s.label}</span>
                    <Bar share={s.count / salaried.sectors[0].count} />
                    <b>{fmt(s.count)}</b>
                  </li>
                ))}
              </ul>
              <p className="a-note">URSSAF, salariés du secteur privé de la commune au centre de la zone.</p>
            </>
          ) : (
            <p className="a-note">{data.salaried.error ? "URSSAF indisponible." : `Pas de données URSSAF pour ${commune}.`}</p>
          )}
        </Section>
      )}

      {data && (
        <Section title={`Chômage${unemployment ? ` ${unemployment.year}` : ""}`} figure={unemployment ? pct(unemployment.rows[0]?.rate, 1) : null}>
          {unemployment ? (
            <>
              <table className="emp-table">
                <thead>
                  <tr>
                    <th />
                    <th>{unemployment.year}</th>
                    {unemployment.previousYear && <th>{unemployment.previousYear}</th>}
                  </tr>
                </thead>
                <tbody>
                  {unemployment.rows.map((r) => (
                    <tr key={r.scope}>
                      <th scope="row" title={r.label}>{r.label}</th>
                      <td>{pct(r.rate, 1)}</td>
                      {unemployment.previousYear && <td className="muted">{pct(r.previousRate, 1)}</td>}
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="a-note">Recensement de l'INSEE, 15 à 64 ans. Ce taux est généralement plus élevé que le taux trimestriel au sens du BIT.</p>
            </>
          ) : (
            <p className="a-note">{data.unemployment.error ? "INSEE indisponible." : "Pas de données de recensement."}</p>
          )}
        </Section>
      )}
    </div>
  );
}
