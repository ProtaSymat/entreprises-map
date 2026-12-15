import { describe, expect, it } from "vitest";
import { classifyQuery } from "./query";

describe("classifyQuery", () => {
  it("reconnaît un SIRET (avec espaces ou points) et ne cherche alors que des entreprises", () => {
    expect(classifyQuery("356 000 000 00048")).toEqual({ id: "35600000000048", places: false, companies: true });
    expect(classifyQuery("356.000.000")).toEqual({ id: "356000000", places: false, companies: true });
  });
  it("traite un code postal comme un lieu", () => {
    expect(classifyQuery("47230")).toEqual({ id: null, places: true, companies: false });
  });
  it("cherche lieux ET entreprises pour un texte", () => {
    expect(classifyQuery("La Poste")).toEqual({ id: null, places: true, companies: true });
  });
  it("ne cherche pas d'entreprise sur 2 lettres", () => {
    expect(classifyQuery("la")).toEqual({ id: null, places: true, companies: false });
  });
});
