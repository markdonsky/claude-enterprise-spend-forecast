// How quickly people at a new organization get to typical use, and what happens after that.
import { useMemo, useState } from 'react';
import { perPerson } from '../../model/explain.js';
import { forecast } from '../../model/forecast.js';
import { NEW_CUSTOMER } from '../../data/newCustomer.js';
import { dollars } from '../../lib/format.js';
import { ADOPTION } from '../../model/rollout.js';
import { monthLabel, monthName, monthsBetween } from '../../model/time.js';
import { limitRate } from '../../model/growth.js';
import Calc from './Calc.jsx';
import { RateNote, percent } from './Choose.jsx';
import { SourceNote } from './Source.jsx';
import { NumberField } from './ui.jsx';

const BUILD_UPS = [1, 3, 6, 12]; // months
/** The choices, with any other length someone already has. */
export const buildUpsWith = (months) => [...new Set([...BUILD_UPS, months])].sort((a, b) => a - b);
export const buildUpLabel = (months) => (months === 1 ? 'Right away' : `${months} months`);

/** Where usage gets to when it's still ramping up at the end of the forecast. Null if it gets there in time. */
export function beyondForecast({ start, months, last }) {
  const reached = start + months - 1;
  if (reached <= last) return null;
  const share = Math.round((Math.max(0, last - start + 1) / months) * 100);
  return `Reaches ${share}% of typical usage by ${monthLabel(last)}, and 100% in ${monthLabel(reached)}, after this forecast ends.`;
}
const SOURCE = {
  source: 'Microsoft’s research',
  link: 'https://www.microsoft.com/en-us/worklab/ai-data-drop-the-11-by-11-tipping-point',
};

/** The question comes from the heading above, so this starts with its answers. */
export default function Adoption({ plan, onPlan }) {
  const { months, growth } = plan.adoption ?? { months: 1, growth: 0 };
  const [isTooHigh, setTooHigh] = useState(false); // or too low
  const set = (change) => onPlan({ ...plan, adoption: { months, growth, ...change } });
  const isSuggested = months === ADOPTION.months && growth === ADOPTION.growth;
  const [start, last] = plan.span;
  const reached = start + months - 1;
  const canGrow = reached < last; // otherwise the forecast ends before growth would start
  const { users, userSpend } = useMemo(() => forecast(NEW_CUSTOMER, plan), [plan]);
  const averages = monthsBetween(start, last).map((month) => ({
    month,
    people: users[month],
    spend: userSpend[month],
    average: users[month] ? userSpend[month] / users[month] : 0,
  }));
  const most = Math.max(1, ...averages.map(({ average }) => average));
  return (
    <div className="adoption">
      <div className="choices" role="group" aria-label="Time to typical usage">
        {buildUpsWith(months).map((option) => (
          <button
            key={option}
            type="button"
            aria-pressed={option === months}
            onClick={() => set({ months: option })}
          >
            {buildUpLabel(option)}
          </button>
        ))}
      </div>
      {canGrow && (
        <label className="stacked">
          How much will usage grow each month after that?
          <NumberField
            waitUntilDone
            signed
            value={growth}
            format={percent}
            onChange={(value) => {
              setTooHigh(limitRate(value / 100) !== value / 100);
              set({ growth: limitRate(value / 100) });
            }}
          />
        </label>
      )}
      {canGrow && <RateNote rate={growth} {...{ isTooHigh }} />}
      <div className="adoption-chart num" role="group" aria-label="Average usage per person">
        {averages.map(({ month, people, spend, average }, i) => (
          <span key={month}>
            {averages.length <= 12 && (
              <small>
                <Calc of={people > 0 && perPerson(spend, people, monthName(month))}>
                  {dollars(average)}
                </Calc>
              </small>
            )}
            <i style={{ height: `${(average / most) * 56}px` }} />
            {(averages.length <= 12 || i % 3 === 0) && (
              <small>{monthName(month).slice(0, 3)}</small>
            )}
          </span>
        ))}
      </div>
      <p>
        Average usage per person. Typical usage is reached in {monthLabel(reached)}
        {reached > last && ', after this forecast ends'}.
      </p>
      {isSuggested ? (
        <SourceNote
          kind="estimate"
          text={`Three months is an assumption. In Microsoft’s research on Copilot, people saw improvements after about 11 weeks.${canGrow ? ' Growth varies by organization, so it starts at 0%.' : ''}`}
          {...SOURCE}
        />
      ) : (
        <div className="entered">
          <span className="muted">You changed this estimate.</span>
          <button
            type="button"
            className="link"
            onClick={() => {
              setTooHigh(false);
              onPlan({ ...plan, adoption: ADOPTION });
            }}
          >
            Reset to estimate
          </button>
        </div>
      )}
    </div>
  );
}
