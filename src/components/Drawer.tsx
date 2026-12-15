import { useEffect, useRef, type ReactNode } from "react";
import L from "leaflet";

interface Props {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: ReactNode;
  label: string;
  children: ReactNode;
}

export function Drawer({ open, onClose, title, subtitle, label, children }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!ref.current) return;
    L.DomEvent.disableClickPropagation(ref.current);
    L.DomEvent.disableScrollPropagation(ref.current);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onCloseRef.current();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <div className={"drawer" + (open ? " open" : "")} ref={ref} aria-hidden={!open} role="dialog" aria-label={label}>
      <div className="drawer-head">
        <div>
          <div className="drawer-title">{title}</div>
          {subtitle && <div className="drawer-sub">{subtitle}</div>}
        </div>
        <button type="button" className="drawer-x" aria-label="Fermer" onClick={onClose}>×</button>
      </div>
      {children}
    </div>
  );
}
