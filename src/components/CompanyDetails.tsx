import { useEffect, useState } from "react";
import type { Company, ContactInfo } from "../types";
import { CATEGORIES } from "../lib/categories";
import { CONTACT_STATUSES, STATUS_LABELS, type ContactStatus } from "../lib/contacts";
import { lookupContact } from "../api/overpass";
import { fetchAnnouncements, type Announcements } from "../api/bodacc";
import { useContacts } from "../hooks/useContacts";
import { CategoryBadge } from "./CategoryBadge";

const dateFr = (iso: string) => (iso ? new Date(iso).toLocaleDateString("fr-FR") : "");

function Tracking({ company }: { company: Company }) {
  const contacts = useContacts();
  const tracked = contacts.get(company.id);
  return (
    <div className="track">
      <label className="track-head">
        <span>Suivi</span>
        <select
          value={tracked?.status ?? ""}
          onChange={(e) => (e.target.value ? contacts.update(company, { status: e.target.value as ContactStatus }) : contacts.remove(company.id))}
        >
          <option value="">Non suivie</option>
          {CONTACT_STATUSES.map((s) => (
            <option key={s} value={s}>{STATUS_LABELS[s]}</option>
          ))}
        </select>
      </label>
      {tracked && (
        <textarea
          rows={2}
          placeholder="Note (interlocuteur, date de relance…)"
          value={tracked.note}
          onChange={(e) => contacts.update(company, { note: e.target.value })}
        />
      )}
    </div>
  );
}

function Bodacc({ siren }: { siren: string }) {
  const [data, setData] = useState<Announcements | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const ctrl = new AbortController();
    setData(null);
    setFailed(false);
    fetchAnnouncements(siren, ctrl.signal)
      .then(setData)
      .catch(() => !ctrl.signal.aborted && setFailed(true));
    return () => ctrl.abort();
  }, [siren]);

  if (failed) return <div className="meta">BODACC indisponible.</div>;
  if (!data) return <div className="meta">Annonces BODACC…</div>;
  if (!data.items.length) return <div className="meta">Aucune annonce au BODACC.</div>;
  const collective = data.items.find((a) => a.collective);
  return (
    <div className="meta bodacc">
      {collective && <div className="pop-closed">Procédure collective publiée le {dateFr(collective.date)}</div>}
      <div className="bodacc-title">Annonces BODACC{data.total > data.items.length ? ` (${data.items.length} sur ${data.total})` : ""}</div>
      <ul>
        {data.items.map((a) => (
          <li key={a.id}>
            <a href={a.url} target="_blank" rel="noopener noreferrer">{dateFr(a.date)}</a> {a.family}
            {a.detail ? `, ${a.detail.charAt(0).toLowerCase()}${a.detail.slice(1)}` : ""}
          </li>
        ))}
      </ul>
    </div>
  );
}

export function CompanyDetails({ company }: { company: Company }) {
  const [contact, setContact] = useState<ContactInfo | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function search() {
    setBusy(true);
    setError(null);
    try {
      setContact(await lookupContact(company));
    } catch {
      setError("OpenStreetMap indisponible, réessaie dans un instant.");
    } finally {
      setBusy(false);
    }
  }

  const web = `https://duckduckgo.com/?q=${encodeURIComponent(company.name + " " + company.city)}`;
  const official = `https://annuaire-entreprises.data.gouv.fr/entreprise/${company.siren}`;

  return (
    <div className="pop">
      <h3>{company.name}</h3>
      {company.isClosed && <div className="pop-closed">Fermée définitivement</div>}
      <div className="meta">
        <div className="pop-line">
          <span className="pop-cat"><CategoryBadge category={company.category} size={18} />{CATEGORIES[company.category].label}</span>
          <span className="pop-naf">NAF {company.naf}</span>
        </div>
        <div>{company.address}</div>
        {!company.isHeadOffice && company.headOfficeCity && <em>Établissement local, siège social à {company.headOfficeCity}</em>}
      </div>
      {company.directors.length > 0 && !company.isSoleTrader && (
        <div className="meta">Dirigeants : {company.directors.join(", ")}</div>
      )}
      {contact === null && <div className="meta">Aucune fiche OSM correspondante.</div>}
      {contact && (
        <div className="meta">
          {contact.phone && <div>Tél : <a href={`tel:${contact.phone.replace(/\s/g, "")}`}>{contact.phone}</a></div>}
          {contact.email && <div>Email : <a href={`mailto:${contact.email}`}>{contact.email}</a></div>}
          {contact.website && (
            <div>
              Site : <a target="_blank" rel="noopener noreferrer" href={/^https?:/.test(contact.website) ? contact.website : `https://${contact.website}`}>{contact.website}</a>
            </div>
          )}
          {contact.openingHours && <div>Horaires : {contact.openingHours}</div>}
          {!contact.phone && !contact.email && !contact.website && !contact.openingHours && <div>Fiche OSM trouvée, sans coordonnées.</div>}
        </div>
      )}
      {error && <div className="meta">{error}</div>}
      {!company.isSoleTrader && <Bodacc siren={company.siren} />}
      <Tracking company={company} />
      <div className="btns">
        <button onClick={search} disabled={busy}>{busy ? "Recherche…" : "Chercher tél./site (OSM)"}</button>
        <a href={web} target="_blank" rel="noopener noreferrer"><button>Chercher sur le web</button></a>
        <a href={official} target="_blank" rel="noopener noreferrer"><button>Fiche officielle</button></a>
      </div>
    </div>
  );
}
