import { useEffect, useState } from 'react';

/** A small menu for what people do with a forecast now and then. */
export default function More({ label = 'More actions', children }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return undefined;
    const close = (event) => event.key === 'Escape' && setOpen(false);
    document.addEventListener('keydown', close);
    return () => {
      document.removeEventListener('keydown', close);
    };
  }, [open]);
  return (
    <div className={`copy-page manage ${open ? 'is-open' : ''}`}>
      <button
        type="button"
        className="more-button"
        aria-label={label}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
          <circle cx="4" cy="9" r="1.4" />
          <circle cx="9" cy="9" r="1.4" />
          <circle cx="14" cy="9" r="1.4" />
        </svg>
      </button>
      {/* Catches a click outside the menu, so it only closes the menu. */}
      {open && <div className="menu-backdrop" aria-hidden="true" onClick={() => setOpen(false)} />}
      {open && (
        <div className="copy-menu" onClick={() => setOpen(false)}>
          {children}
        </div>
      )}
    </div>
  );
}
