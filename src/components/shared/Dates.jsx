// The first and last month a forecast covers. It's whole months, because spend limits reset monthly.
import {
  FORECAST_MONTHS,
  monthLabel,
  monthsBetween,
  monthsIn,
  periodFrom,
  periodMonths,
} from '../../model/time.js';

export default function Dates({ company, period, onChange }) {
  const [from, to] = periodMonths(period);
  const earliest = Math.min(from, Math.max(0, company.lastActual + 1));
  const last = FORECAST_MONTHS - 1;
  // A later start keeps the same length, so nobody has to fix the end too.
  const start = (month) =>
    onChange(periodFrom(month, Math.min(monthsIn(period), last - month + 1)));
  const end = (month) => onChange(periodFrom(from, month - from + 1));
  const field = (label, value, months, choose) => (
    <label className="stacked">
      {label}
      <select value={value} onChange={(event) => choose(Number(event.target.value))}>
        {months.map((month) => (
          <option key={month} value={month}>
            {monthLabel(month)}
          </option>
        ))}
      </select>
    </label>
  );
  return (
    <div className="side-by-side dates">
      {field('First month', from, monthsBetween(earliest, last), start)}
      {field('Last month', to, monthsBetween(from, last), end)}
    </div>
  );
}
