// A panel that slides in from the right, over the page. The page behind it still works, so choosing another
// row changes what's in it. On a phone, it fills the screen.
import Calc from '../shared/Calc.jsx';
import { useEffect, useRef } from 'react';
import { IconButton } from '../shared/ui.jsx';

/**
 * `path` is [{ title, onOpen }], from the first level to this one. `onBack`, if given, is what the ✕ button does on a
 * level below the first: it returns to the level before. Escape still closes the drawer.
 */
export default function Drawer({ path, footer, onClose, onBack, children }) {
  const panel = useRef(null);
  const { title } = path.at(-1);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const before = document.activeElement;
    const press = (event) => {
      if (event.key === 'Escape' && !document.querySelector('dialog[open]')) close.current();
    };
    document.addEventListener('keydown', press);
    return () => {
      document.removeEventListener('keydown', press);
      before?.focus?.({ preventScroll: true });
    };
  }, []);
  // Each level starts at the top, with its title announced.
  const place = path.map((step) => step.title).join('/');
  useEffect(() => {
    panel.current.querySelector('h2').focus({ preventScroll: true });
    panel.current.querySelector('.drawer-body').scrollTop = 0;
  }, [place]);
  return (
    <aside className="drawer" role="dialog" aria-label={title} ref={panel}>
      <header>
        {path.length > 1 && (
          <nav className="drawer-path" aria-label="Back to">
            {path.slice(0, -1).map((step) => (
              <button key={step.title} type="button" onClick={step.onOpen}>
                {step.title}
              </button>
            ))}
          </nav>
        )}
        <div className="row nowrap">
          <h2 tabIndex={-1}>{title}</h2>
          {onBack ? (
            <IconButton
              label={`Back to ${path.at(-2)?.title ?? 'the last step'}`}
              onClick={onBack}
            />
          ) : (
            <IconButton label="Close" onClick={onClose} />
          )}
        </div>
      </header>
      <div className="drawer-body num">{children}</div>
      {footer && <footer className="num">{footer}</footer>}
    </aside>
  );
}

/** One setting in the drawer: what it is, what it's at, and why. The controls follow. */
export const Setting = ({ title, value, parts, children }) => (
  <section className="setting" aria-label={title}>
    <div className="row nowrap">
      <h3>{title}</h3>
      {value && (
        <span>
          <Calc of={parts}>{value}</Calc>
        </span>
      )}
    </div>
    {children}
  </section>
);

/** A row that opens the next level, or only shows an amount if there isn't one. */
export function DrawerRow({ title, value, parts, note, onOpen }) {
  const content = (
    <>
      <span>
        {title}
        {note && <small>{note}</small>}
      </span>
      <span>
        <Calc quiet={Boolean(onOpen)} of={parts}>
          {value}
        </Calc>
      </span>
    </>
  );
  if (!onOpen) return <div className="drawer-row">{content}</div>;
  return (
    <button type="button" className="drawer-row" onClick={onOpen}>
      {content}
      <i className="chevron" aria-hidden="true" />
    </button>
  );
}
