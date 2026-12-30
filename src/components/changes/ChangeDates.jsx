// When a change applies. Every kind of change has the same two fields, which start as the whole forecast.
import { monthLabel, monthsBetween, FORECAST_MONTHS } from '../../model/time.js';

export default function ChangeDates({ span: [first, last], from, to, onlyFirst, onChange }) {
  const months = [...new Set([...monthsBetween(first, last), from, to])]
    .filter((month) => month != null && month >= first && month < FORECAST_MONTHS)
    .sort((a, b) => a - b);
  if (months.length < 2 && from != null) return null; // there's nothing to choose
  const field = (label, value, choose) => (
    <label className="stacked">
      {label}
      <select
        className={value == null ? 'missing' : ''}
        value={value ?? ''}
        onChange={(event) => choose(Number(event.target.value))}
      >
        {value == null && <option value="">Select…</option>}
        {months.map((option) => (
          <option key={option} value={option}>
            {monthLabel(option)}
          </option>
        ))}
      </select>
    </label>
  );
  return (
    <div className="change-dates new-agent-fields">
      {field('First month', from, (next) =>
        onChange({ from: next, to: to == null || to < next ? next : to }),
      )}
      {!onlyFirst &&
        field('Last month', to, (next) =>
          onChange({ from: from == null || from > next ? next : from, to: next }),
        )}
    </div>
  );
}
