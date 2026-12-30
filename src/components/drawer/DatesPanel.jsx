// The forecast's dates. If they end later, some changes ran to the old last month, so it asks about those.
import { forecastParts } from '../../model/explain.js';
import Calc from '../shared/Calc.jsx';
import { useMemo } from 'react';
import { dollars } from '../../lib/format.js';
import { forecast } from '../../model/forecast.js';
import { withPeriod } from '../../model/forecasts.js';
import { lastingChanges } from '../../model/lengthen.js';
import { monthLabel, periodMonths, periodName, periodWeights, totalFor } from '../../model/time.js';
import { Choose } from '../shared/Choose.jsx';
import Dates from '../shared/Dates.jsx';

export default function DatesPanel({ company, active, dates, continues, onDates, onContinues }) {
  const { plan, period } = active;
  const next = dates ?? period;
  const [before, after] = [period, next].map((some) => periodMonths(some)[1]);
  const lasting = useMemo(() => lastingChanges(company, plan), [company, plan]);
  const { total, parts } = useMemo(() => {
    const { plan } = withPeriod(company, active, next, continues);
    const result = forecast(company, plan);
    const weights = periodWeights(next);
    return {
      total: totalFor(result.total, weights),
      parts: forecastParts({ company, plan, result, weights }).total,
    };
  }, [company, active, next, continues]);
  return (
    <>
      <div className="drawer-amount">
        <p aria-live="polite">
          <b>
            <Calc of={parts}>{dollars(total)}</Calc>
          </b>{' '}
          <span className="muted">for {periodName(next)}</span>
        </p>
      </div>
      <Dates company={company} period={next} onChange={onDates} />
      {after > before && lasting.length > 0 && (
        <Choose
          label={
            lasting.length === 1
              ? `This change runs through ${monthLabel(before)}. What should it do next?`
              : `These changes run through ${monthLabel(before)}. What should they do next?`
          }
          options={[
            { id: 'true', title: `Continue through ${monthLabel(after)}` },
            { id: 'false', title: `End in ${monthLabel(before)}` },
          ]}
          value={continues}
          onChange={(id) => onContinues(id === 'true')}
        >
          <ul className="lasting">
            {lasting.map(({ id, title }) => (
              <li key={id}>{title}</li>
            ))}
          </ul>
        </Choose>
      )}
      {dates && active.draft && (
        <p className="muted">
          Your budget is a draft, so it’s recalculated for the new dates. Any amounts you entered
          are cleared.
        </p>
      )}
    </>
  );
}
