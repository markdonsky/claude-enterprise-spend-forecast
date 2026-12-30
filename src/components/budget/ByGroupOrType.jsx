import { useState } from 'react';
import { Segmented } from '../shared/ui.jsx';

const VIEWS = [
  { id: 'group', label: 'By group' },
  { id: 'type', label: 'By type' },
];
export const ViewSwitch = ({ view, onView }) => (
  <Segmented label="Organize" options={VIEWS} value={view} onChange={onView} />
);

const COLLAPSE_ABOVE = 20;
/** Remembers which headings are open. They start closed in a long list, or with `closed`. */
export function useSections(size, openAll = false, closed = false) {
  const isLong = size > COLLAPSE_ABOVE;
  const startsOpen = !isLong && !closed;
  const [toggled, setToggled] = useState([]);
  return {
    isLong,
    isOpen: (title) => openAll || startsOpen !== toggled.includes(title),
    toggle: (title) =>
      setToggled(
        toggled.includes(title) ? toggled.filter((item) => item !== title) : [...toggled, title],
      ),
  };
}

export const SectionButton = ({ title, open, onToggle }) => (
  <button type="button" aria-expanded={open} onClick={onToggle}>
    <i className={`chevron ${open ? 'open' : ''}`} />
    <span>{title}</span>
  </button>
);

const STEP = 10;
/** Long sections show their first rows, then more on request. */
export function useMore(first = STEP) {
  const [counts, setCounts] = useState({});
  const countOf = (title) => counts[title] ?? first;
  return {
    take: (title, items) => items.slice(0, countOf(title)),
    left: (title, items) => Math.max(0, items.length - countOf(title)),
    more: (title) => setCounts({ ...counts, [title]: countOf(title) + STEP * 5 }),
  };
}
export const MoreButton = ({ left, onClick }) => (
  <button type="button" className="link" onClick={onClick}>
    Show {left > STEP * 5 ? `${STEP * 5} more of ${left.toLocaleString('en-US')}` : `${left} more`}
  </button>
);
