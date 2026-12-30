// A number that shows how it was worked out, on hover or tap. The panel is drawn on top of the page, so a
// table or a drawer never cuts it off.
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { dollars } from '../../lib/format.js';
import { looksOff } from '../../model/explain.js';

const GAP = 8; // from the number, and from the edges of the window

/**
 * `of` is an explanation from explain.js, or a function that makes one when it's needed. With `quiet`, the number is
 * already part of a button or a field, so it only responds to a pointer.
 */
export default function Calc({ of, quiet, canTab, className, children }) {
  const [shown, setShown] = useState(null);
  const number = useRef(null);
  const id = useId();
  const open = () => setShown((typeof of === 'function' ? of() : of) ?? null);
  const close = () => setShown(null);
  if (!of) return children;
  const pointer = {
    onPointerEnter: (event) => event.pointerType === 'mouse' && open(),
    onPointerLeave: (event) => event.pointerType === 'mouse' && close(),
  };
  const focus = !quiet && {
    tabIndex: canTab ? 0 : -1, // so Tab goes from field to field, not to every number
    onFocus: open,
    onClick: open,
    onBlur: close,
    onKeyDown: (event) => {
      if (event.key !== 'Escape' || !shown) return;
      event.stopPropagation();
      close();
    },
  };
  return (
    <span
      ref={number}
      className={className ?? (quiet ? 'calc quiet' : 'calc')}
      aria-describedby={shown ? id : undefined}
      {...pointer}
      {...focus}
    >
      {children}
      {shown && <Panel id={id} number={number} explanation={shown} onClose={close} />}
    </span>
  );
}

function Panel({ id, number, explanation, onClose }) {
  const panel = useRef(null);
  const [place, setPlace] = useState({ left: 0, top: 0, visibility: 'hidden' });
  useLayoutEffect(() => {
    const at = number.current.getBoundingClientRect();
    const { width, height } = panel.current.getBoundingClientRect();
    const middle = at.left + at.width / 2 - width / 2;
    const above = at.top - height - GAP;
    setPlace({
      left: Math.max(GAP, Math.min(middle, document.documentElement.clientWidth - width - GAP)),
      top: above >= GAP ? above : Math.min(at.bottom + GAP, window.innerHeight - height - GAP),
    });
  }, [number, explanation]);
  // It doesn't follow the number, so it closes when the page moves.
  useEffect(() => {
    window.addEventListener('scroll', onClose, true);
    return () => window.removeEventListener('scroll', onClose, true);
  });
  const { lines, total, label = 'Total', result, note } = explanation;
  const answer = result ?? (total == null ? null : dollars(total));
  return createPortal(
    <span role="tooltip" id={id} ref={panel} className="calc-panel num" style={place}>
      {lines.map(({ label: name, value }) => (
        <span key={name} className="calc-line">
          <span>{name}</span>
          <span>{typeof value === 'number' ? dollars(value) : value}</span>
        </span>
      ))}
      {answer != null && (
        <span className={lines.length ? 'calc-line calc-total' : 'calc-line'}>
          <span>{label}</span>
          <span>{answer}</span>
        </span>
      )}
      {(note || looksOff(explanation)) && (
        <small>
          {note}
          {looksOff(explanation) && `${note ? ' ' : ''}Amounts are rounded to the nearest dollar.`}
        </small>
      )}
    </span>,
    document.body,
  );
}
