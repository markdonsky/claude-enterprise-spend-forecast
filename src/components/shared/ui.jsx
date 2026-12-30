// Small building blocks shared across pages.
import Calc from './Calc.jsx';
import { useEffect, useRef, useState } from 'react';
import { count, parseNumber } from '../../lib/format.js';

export function Segmented({ label, options, value, onChange }) {
  return (
    <div className="segmented" role="group" aria-label={label}>
      {options.map((option) => (
        <button
          key={option.id}
          type="button"
          aria-pressed={option.id === value}
          onClick={() => onChange(option.id)}
        >
          {option.label}
          {option.note && <small className="num">{option.note}</small>}
        </button>
      ))}
    </div>
  );
}

/**
 * A number that updates as you type, and tidies itself when you leave.
 * With `onEmpty`, clearing it means something. With `waitUntilDone`, it updates only when you press Enter or leave. `signed` allows a minus sign.
 */
export function NumberField({
  value,
  onChange,
  onEmpty,
  format = count,
  waitUntilDone = false,
  signed = false,
  ...props
}) {
  const [draft, setDraft] = useState(null);
  const send = (text) => {
    if (onEmpty && !text.trim()) return onEmpty();
    const size = parseNumber(text);
    const number = signed && /^\s*[-−]/.test(text) ? -size : size;
    if (!Number.isNaN(number)) onChange(number);
  };
  return (
    <input
      type="text"
      inputMode={signed ? 'text' : 'decimal'} // phones leave the minus sign off a number pad
      {...props}
      value={draft ?? format(value)}
      onChange={(event) => {
        setDraft(event.target.value);
        if (!waitUntilDone) send(event.target.value);
      }}
      onKeyDown={(event) => {
        if (waitUntilDone && event.key === 'Enter') event.currentTarget.blur();
      }}
      onBlur={() => {
        if (waitUntilDone && draft !== null) send(draft);
        setDraft(null);
      }}
    />
  );
}

/** A slider with a mark at today's value. It settles on that mark when you get close. */
export function Slider({ label, value, today, min = 0, max, step = 1, text, onChange }) {
  const share = (amount) => (Math.min(amount, max) - min) / (max - min || 1);
  const position = (amount) => `calc(9px + (100% - 18px) * ${share(amount)})`;
  const settle = (amount) => (Math.abs(amount - today) < (max - min) * 0.008 ? today : amount);
  return (
    <input
      type="range"
      min={min}
      max={max}
      step={step}
      value={value}
      aria-label={label}
      aria-valuetext={text}
      style={{ '--value': position(value), '--today': position(today) }}
      onChange={(event) => onChange(settle(Number(event.target.value)))}
    />
  );
}

export function Dialog({ title, onClose, small = false, className = '', children }) {
  const ref = useRef(null);
  useEffect(() => {
    ref.current.showModal();
  }, []);
  return (
    <dialog
      ref={ref}
      className={[small && 'small', className].filter(Boolean).join(' ')}
      aria-label={title}
      onClose={onClose}
      onClick={(event) => event.target === ref.current && onClose()}
    >
      <div className="row nowrap">
        <h2>{title}</h2>
        <IconButton label="Close" onClick={onClose} />
      </div>
      {children}
    </dialog>
  );
}

/** The buttons at the end of a dialog's form. */
export const FormButtons = ({ submit, onCancel, disabled = false }) => (
  <div className="fields">
    <button type="submit" className="button primary" disabled={disabled}>
      {submit}
    </button>
    <button type="button" className="button" onClick={onCancel}>
      Cancel
    </button>
  </div>
);

/** Stands in for a feature that only exists in the full product. */
export function PrototypeNote({ text, onClose }) {
  return (
    <Dialog title="Not part of this prototype" small onClose={onClose}>
      <p>{text}</p>
    </Dialog>
  );
}

export function IconButton({ label, onClick }) {
  return (
    <button
      type="button"
      className="icon-button"
      aria-label={label}
      title={label}
      onClick={onClick}
    >
      <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
        <path d="m2.5 2.5 9 9m0-9-9 9" />
      </svg>
    </button>
  );
}

/** A small “i” that explains something when it's pointed at, tapped, or reached by keyboard. */
export const Info = ({ label, text }) => (
  <span role="note" aria-label={`${label}: ${text}`}>
    <Calc of={{ lines: [], note: text }} className="info" canTab>
      i
    </Calc>
  </span>
);

/** Copies when clicked, and says so. `onCopy` resolves to false if the browser refused. */
export function CopyButton({ children, onCopy, className = 'button small-button' }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    if ((await onCopy()) === false) return;
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };
  return (
    <button type="button" className={className} onClick={copy}>
      {copied ? 'Copied' : children}
    </button>
  );
}

export function LegendItem({ kind, children }) {
  return (
    <span>
      <i className={`key ${kind}`} />
      {children}
    </span>
  );
}
