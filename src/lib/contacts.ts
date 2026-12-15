import type { CategoryKey, Company } from "../types";
import { csvCell } from "./export";

export const CONTACT_STATUSES = ["todo", "contacted", "meeting", "client", "declined"] as const;
export type ContactStatus = (typeof CONTACT_STATUSES)[number];

export const STATUS_LABELS: Record<ContactStatus, string> = {
  todo: "À contacter",
  contacted: "Contacté",
  meeting: "Rendez-vous",
  client: "Client",
  declined: "Pas intéressé",
};

export interface TrackedCompany {
  id: string;
  siren: string;
  name: string;
  address: string;
  city: string;
  naf: string;
  category: CategoryKey;
  lat: number;
  lng: number;
  status: ContactStatus;
  note: string;
  updatedAt: string;
}

export type ContactBook = Record<string, TrackedCompany>;

export const STORAGE_KEY = "entreprises-map:contacts:v1";

export function track(book: ContactBook, c: Company, patch: Partial<Pick<TrackedCompany, "status" | "note">>, now = new Date()): ContactBook {
  const prev = book[c.id];
  const entry: TrackedCompany = {
    id: c.id,
    siren: c.siren,
    name: c.name,
    address: c.address,
    city: c.city,
    naf: c.naf,
    category: c.category,
    lat: c.lat,
    lng: c.lng,
    status: prev?.status ?? "todo",
    note: prev?.note ?? "",
    ...patch,
    updatedAt: now.toISOString(),
  };
  return { ...book, [c.id]: entry };
}

export function untrack(book: ContactBook, id: string): ContactBook {
  const next = { ...book };
  delete next[id];
  return next;
}

export function parseBook(raw: string | null): ContactBook {
  if (!raw) return {};
  try {
    const data = JSON.parse(raw) as unknown;
    if (!data || typeof data !== "object") return {};
    const out: ContactBook = {};
    for (const [id, v] of Object.entries(data as Record<string, Partial<TrackedCompany>>)) {
      if (!v || typeof v.name !== "string" || typeof v.lat !== "number" || typeof v.lng !== "number") continue;
      const status = CONTACT_STATUSES.includes(v.status as ContactStatus) ? (v.status as ContactStatus) : "todo";
      out[id] = { ...(v as TrackedCompany), id, status, note: typeof v.note === "string" ? v.note : "" };
    }
    return out;
  } catch {
    return {};
  }
}

export function sortedContacts(book: ContactBook): TrackedCompany[] {
  const rank = (s: ContactStatus) => CONTACT_STATUSES.indexOf(s);
  return Object.values(book).sort((a, b) => rank(a.status) - rank(b.status) || b.updatedAt.localeCompare(a.updatedAt));
}

export function statusCounts(book: ContactBook): Record<ContactStatus, number> {
  const counts = Object.fromEntries(CONTACT_STATUSES.map((s) => [s, 0])) as Record<ContactStatus, number>;
  for (const c of Object.values(book)) counts[c.status]++;
  return counts;
}

const CONTACT_COLUMNS = ["siret", "siren", "nom", "adresse", "commune", "naf", "statut", "note", "mis_a_jour", "latitude", "longitude"];

export function contactsToCSV(book: ContactBook): string {
  const rows = sortedContacts(book).map((c) => [c.id, c.siren, c.name, c.address, c.city, c.naf, STATUS_LABELS[c.status], c.note, c.updatedAt.slice(0, 10), c.lat, c.lng]);
  return "﻿" + [CONTACT_COLUMNS.join(";"), ...rows.map((r) => r.map(csvCell).join(";"))].join("\r\n");
}

export function asCompany(t: TrackedCompany): Company {
  return {
    id: t.id,
    siren: t.siren,
    name: t.name,
    tradeName: "",
    naf: t.naf,
    section: "",
    category: t.category,
    address: t.address,
    city: t.city,
    isHeadOffice: false,
    headOfficeCity: "",
    isSoleTrader: false,
    isClosed: false,
    createdAt: null,
    closedAt: null,
    lat: t.lat,
    lng: t.lng,
    directors: [],
    employer: null,
    staffBand: null,
  };
}
