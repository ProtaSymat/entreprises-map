const ENDPOINT = "https://bodacc-datadila.opendatasoft.com/api/explore/v2.1/catalog/datasets/annonces-commerciales/records";

export interface Announcement {
  id: string;
  date: string;
  family: string;
  collective: boolean;
  detail: string | null;
  url: string;
}

export interface Announcements {
  total: number;
  items: Announcement[];
}

interface RawRecord {
  id: string;
  dateparution?: string;
  familleavis?: string;
  familleavis_lib?: string;
  jugement?: string | null;
  url_complete?: string;
}

function judgmentNature(raw: string | null | undefined): string | null {
  if (!raw) return null;
  try {
    const j = JSON.parse(raw) as { nature?: string };
    return j.nature ?? null;
  } catch {
    return null;
  }
}

export async function fetchAnnouncements(siren: string, signal?: AbortSignal, limit = 5): Promise<Announcements> {
  if (!/^\d{9}$/.test(siren)) return { total: 0, items: [] };
  const params = new URLSearchParams({
    select: "id,dateparution,familleavis,familleavis_lib,jugement,url_complete",
    where: `registre="${siren}"`,
    order_by: "dateparution desc",
    limit: String(limit),
  });
  const res = await fetch(`${ENDPOINT}?${params}`, { signal });
  if (!res.ok) throw new Error(`BODACC : ${res.status}`);
  const json = (await res.json()) as { total_count?: number; results?: RawRecord[] };
  const items = (json.results ?? []).map((r) => ({
    id: r.id,
    date: r.dateparution ?? "",
    family: r.familleavis_lib ?? "Annonce",
    collective: r.familleavis === "collective",
    detail: judgmentNature(r.jugement),
    url: r.url_complete ?? `https://www.bodacc.fr/pages/annonces-commerciales-detail/?q.id=id:${r.id}`,
  }));
  return { total: json.total_count ?? items.length, items };
}
