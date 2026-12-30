import { monthLabel } from '../../model/time.js';

/** When users join or leave: evenly over the forecast, or all in one month. */
export default function JoinSelect({ label, span, value, onChange }) {
  const [first, last] = span;
  const months = Array.from({ length: last - first + 1 }, (_, i) => first + i);
  if (months.length === 1) return null;
  return (
    <select
      aria-label={label}
      value={value ?? 'evenly'}
      onChange={(event) =>
        onChange(event.target.value === 'evenly' ? null : Number(event.target.value))
      }
    >
      <option value="evenly">A few each month</option>
      {months.map((month) => (
        <option key={month} value={month}>
          In {monthLabel(month)}
        </option>
      ))}
    </select>
  );
}
