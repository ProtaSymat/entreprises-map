import { CONTACT_STATUSES, STATUS_LABELS, asCompany, contactsToCSV, sortedContacts, statusCounts, type ContactStatus } from "../lib/contacts";
import { download } from "../lib/export";
import { useContacts } from "../hooks/useContacts";
import type { Company } from "../types";
import { useState } from "react";
import { CategoryBadge } from "./CategoryBadge";

export function ContactsPanel({ onOpen }: { onOpen: (c: Company) => void }) {
  const { book } = useContacts();
  const [only, setOnly] = useState<ContactStatus | null>(null);
  const list = sortedContacts(book).filter((c) => !only || c.status === only);
  const counts = statusCounts(book);
  const total = Object.keys(book).length;

  if (!total) return <p className="a-note">Ouvre la fiche d'une entreprise et choisis un statut de suivi pour la retrouver ici. Les données restent dans ce navigateur.</p>;

  return (
    <div className="contacts">
      <div className="chips">
        <button type="button" className={only === null ? "on" : undefined} onClick={() => setOnly(null)}>Tous statuts ({total})</button>
        {CONTACT_STATUSES.filter((s) => counts[s]).map((s) => (
          <button key={s} type="button" className={only === s ? "on" : undefined} onClick={() => setOnly(only === s ? null : s)}>
            {STATUS_LABELS[s]} ({counts[s]})
          </button>
        ))}
      </div>
      <ul className="contact-list">
        {list.map((c) => (
          <li key={c.id}>
            <button type="button" onClick={() => onOpen(asCompany(c))}>
              <CategoryBadge category={c.category} size={20} />
              <span className="contact-txt">
                <b>{c.name}</b>
                <span>{STATUS_LABELS[c.status]}, {c.city}</span>
                {c.note && <em>{c.note}</em>}
              </span>
            </button>
          </li>
        ))}
      </ul>
      <button type="button" onClick={() => download(`suivi-contacts-${new Date().toISOString().slice(0, 10)}.csv`, contactsToCSV(book), "text/csv;charset=utf-8")}>
        Exporter le suivi (CSV)
      </button>
    </div>
  );
}
