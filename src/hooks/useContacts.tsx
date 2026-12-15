import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { Company } from "../types";
import { parseBook, STORAGE_KEY, track, untrack, type ContactBook, type TrackedCompany } from "../lib/contacts";

interface ContactsApi {
  book: ContactBook;
  get: (id: string) => TrackedCompany | undefined;
  update: (c: Company, patch: Partial<Pick<TrackedCompany, "status" | "note">>) => void;
  remove: (id: string) => void;
}

const ContactsContext = createContext<ContactsApi | null>(null);

const read = () => {
  try {
    return parseBook(localStorage.getItem(STORAGE_KEY));
  } catch {
    return {};
  }
};

export function ContactsProvider({ children }: { children: ReactNode }) {
  const [book, setBook] = useState<ContactBook>(read);

  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY) setBook(parseBook(e.newValue));
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const commit = useCallback((next: (b: ContactBook) => ContactBook) => {
    setBook((prev) => {
      const b = next(prev);
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(b));
      } catch {
        return b;
      }
      return b;
    });
  }, []);

  const api = useMemo<ContactsApi>(
    () => ({
      book,
      get: (id) => book[id],
      update: (c, patch) => commit((b) => track(b, c, patch)),
      remove: (id) => commit((b) => untrack(b, id)),
    }),
    [book, commit],
  );

  return <ContactsContext.Provider value={api}>{children}</ContactsContext.Provider>;
}

export function useContacts(): ContactsApi {
  const api = useContext(ContactsContext);
  if (!api) throw new Error("useContacts doit être utilisé dans ContactsProvider");
  return api;
}
