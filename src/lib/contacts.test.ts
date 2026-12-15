import { afterEach, describe, expect, it, vi } from "vitest";
import type { Company } from "../types";
import { contactsToCSV, parseBook, sortedContacts, statusCounts, track, untrack } from "./contacts";
import { fetchAnnouncements } from "../api/bodacc";

const company = (id: string, name = "BOULANGERIE"): Company => ({
  id, siren: id.slice(0, 9), name, tradeName: "", naf: "10.71C", section: "C", category: "industrie", address: "1 RUE X", city: "LYON",
  isHeadOffice: true, headOfficeCity: "LYON", isSoleTrader: false, isClosed: false, createdAt: null, closedAt: null, lat: 45.76, lng: 4.84, directors: [], employer: null, staffBand: null,
});

describe("suivi des contacts", () => {
  it("ajoute une entreprise, garde sa note quand le statut change, et la retire", () => {
    let book = track({}, company("12345678900011"), { note: "rappeler lundi" }, new Date("2026-01-01"));
    expect(book["12345678900011"].status).toBe("todo");
    book = track(book, company("12345678900011"), { status: "meeting" }, new Date("2026-01-02"));
    expect(book["12345678900011"]).toMatchObject({ status: "meeting", note: "rappeler lundi", updatedAt: "2026-01-02T00:00:00.000Z" });
    expect(untrack(book, "12345678900011")).toEqual({});
  });

  it("trie par avancement puis par date, et compte par statut", () => {
    let book = track({}, company("1", "A"), { status: "client" }, new Date("2026-01-01"));
    book = track(book, company("2", "B"), {}, new Date("2026-01-01"));
    book = track(book, company("3", "C"), {}, new Date("2026-02-01"));
    expect(sortedContacts(book).map((c) => c.name)).toEqual(["C", "B", "A"]);
    expect(statusCounts(book)).toMatchObject({ todo: 2, client: 1, contacted: 0 });
  });

  it("relit le stockage en écartant les entrées invalides", () => {
    const book = track({}, company("1"), { status: "contacted" });
    const raw = JSON.stringify({ ...book, bad: { name: 3 }, odd: { ...book["1"], status: "??" } });
    const parsed = parseBook(raw);
    expect(Object.keys(parsed).sort()).toEqual(["1", "odd"]);
    expect(parsed.odd.status).toBe("todo");
    expect(parseBook("pas du json")).toEqual({});
  });

  it("exporte un CSV pour Excel avec les libellés de statut", () => {
    const csv = contactsToCSV(track({}, company("1", 'SARL "LE FOURNIL"'), { status: "client", note: "a; b" }));
    expect(csv.startsWith("﻿siret;")).toBe(true);
    expect(csv).toContain("Client");
    expect(csv).toContain('"SARL ""LE FOURNIL"""');
    expect(csv).toContain('"a; b"');
  });
});

describe("BODACC", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("interroge par SIREN et repère les procédures collectives", async () => {
    const fn = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        total_count: 12,
        results: [
          { id: "A1", dateparution: "2026-03-01", familleavis: "collective", familleavis_lib: "Procédures collectives", jugement: JSON.stringify({ nature: "Jugement d'ouverture" }) },
          { id: "B2", dateparution: "2025-01-01", familleavis: "modification", familleavis_lib: "Modifications diverses", jugement: null, url_complete: "https://x" },
        ],
      }),
    });
    vi.stubGlobal("fetch", fn);
    const r = await fetchAnnouncements("552100554");
    expect(decodeURIComponent(String(fn.mock.calls[0][0]))).toContain('registre="552100554"');
    expect(r.total).toBe(12);
    expect(r.items[0]).toMatchObject({ collective: true, detail: "Jugement d'ouverture" });
    expect(r.items[1]).toMatchObject({ collective: false, detail: null, url: "https://x" });
  });

  it("n'interroge pas l'API sans SIREN valide", async () => {
    const fn = vi.fn();
    vi.stubGlobal("fetch", fn);
    expect(await fetchAnnouncements("abc")).toEqual({ total: 0, items: [] });
    expect(fn).not.toHaveBeenCalled();
  });
});
