import { useRef } from 'react';
import { count } from '../../lib/format.js';
import { clamp, sum } from '../../lib/math.js';
import { Info, NumberField } from './ui.jsx';

const LABEL_FROM = 14; // percent; narrower parts have no room for a label

/**
 * A bar split into parts that add up to 100%. Drag a handle, use the arrow keys, or type a percentage.
 * Typing one percentage takes from, or gives to, the others in proportion.
 */
export default function SplitBar({ parts, onChange }) {
  const bar = useRef(null);
  const shares = parts.map((part) => part.share);
  const edgeAfter = (i) => sum(shares.slice(0, i + 1));

  const moveEdge = (i, position) => {
    const start = edgeAfter(i) - shares[i];
    const end = edgeAfter(i + 1);
    const edge = clamp(position, start, end);
    onChange(shares.map((share, p) => (p === i ? edge - start : p === i + 1 ? end - edge : share)));
  };
  const drag = (i) => (event) => {
    if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
    const box = bar.current.getBoundingClientRect();
    moveEdge(i, Math.round(((event.clientX - box.left) / box.width) * 100));
  };
  const press = (i) => (event) => {
    const step = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[event.key];
    if (!step) return;
    event.preventDefault();
    moveEdge(i, Math.round(edgeAfter(i)) + step);
  };
  const setShare = (i, value) => {
    const next = clamp(value, 0, 100);
    const others = 100 - shares[i];
    onChange(
      shares.map((share, p) => {
        if (p === i) return next;
        return others ? (share * (100 - next)) / others : (100 - next) / (shares.length - 1);
      }),
    );
  };

  return (
    <div className="split">
      <div className="split-bar" ref={bar}>
        {parts.map(({ name, share, color, textColor }) => (
          <span key={name} style={{ width: `${share}%`, background: color, color: textColor }}>
            {share >= LABEL_FROM && `${name} ${Math.round(share)}%`}
          </span>
        ))}
        {parts.slice(0, -1).map(({ name }, i) => (
          <i
            key={name}
            role="slider"
            tabIndex={0}
            aria-label={`${name} and ${parts[i + 1].name}`}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(edgeAfter(i))}
            style={{
              left: `${edgeAfter(i)}%`,
              zIndex: edgeAfter(i) > 50 ? parts.length - i : i + 1,
            }}
            onPointerDown={(event) => event.currentTarget.setPointerCapture(event.pointerId)}
            onPointerMove={drag(i)}
            onKeyDown={press(i)}
          />
        ))}
      </div>
      <div className="split-parts" style={{ '--parts': parts.length }}>
        {parts.map(({ name, share, color, note, tags }, i) => (
          <div key={name}>
            <label className="field">
              <span>
                <i className="key" style={{ background: color }} />
                <b>{name}</b>
                <Info label={`About ${name}`} text={tags.join(', ')} />
              </span>
              <span className="percent">
                <NumberField
                  waitUntilDone
                  aria-label={`${name}, percent`}
                  value={Math.round(share)}
                  format={(v) => `${count(v)}%`}
                  onChange={(value) => setShare(i, value)}
                />
              </span>
            </label>
            {note && <small className="num">{note}</small>}
          </div>
        ))}
      </div>
    </div>
  );
}
