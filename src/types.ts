export type CategoryKey =
  | "commerce" | "resto" | "btp" | "industrie" | "transport" | "it"
  | "finance" | "immo" | "pro" | "sante" | "edu" | "loisirs" | "agri";

export interface Company {
  id: string;
  siren: string;
  name: string;
  tradeName: string;
  naf: string;
  section: string;
  category: CategoryKey;
  address: string;
  city: string;
  isHeadOffice: boolean;
  headOfficeCity: string;
  isSoleTrader: boolean;
  isClosed: boolean;
  createdAt: string | null;
  closedAt: string | null;
  lat: number;
  lng: number;
  directors: string[];
  employer: boolean | null;
  staffBand: string | null;
}

export interface LatLng {
  lat: number;
  lng: number;
}

export interface ContactInfo {
  phone?: string;
  email?: string;
  website?: string;
  openingHours?: string;
}
