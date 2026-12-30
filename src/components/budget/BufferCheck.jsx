import { overBy, pastPeriodsParts } from '../../model/explain.js';
import Calc from '../shared/Calc.jsx';
import { useMemo } from 'react';
import { count } from '../../lib/format.js';
import { pastOverages, roomIn, stepsUp } from '../../model/bufferCheck.js';

const LENGTHS = [
  'one',
  'two',
  'three',
  'four',
  'five',
  'six',
  'seven',
  'eight',
  'nine',
  'ten',
  'eleven',
  'twelve',
];
const lengthWord = (months) => LENGTHS[months - 1] ?? count(months);
/** "Jun to Aug 2026", "Jun to Aug 2026 and Jul to Sep 2026", or three or more with commas. */
const listNames = (names) =>
  names.length < 3 ? names.join(' and ') : `${names.slice(0, -1).join(', ')}, and ${names.at(-1)}`;

const signed = (share) => {
  const whole = Math.round(share * 100);
  return `${whole < 0 ? '−' : whole > 0 ? '+' : ''}${count(Math.abs(whole))}%`;
};

/** Whether the buffer is enough: a bar for each past forecast, or each way to go over, and a line for the budget. */
export default function BufferCheck({ company, plan, range, weights, amount }) {
  const isPast = range.tests.length > 0;
  const bars = useMemo(
    () =>
      isPast
        ? pastOverages(range)
        : company.isNew
          ? stepsUp(company, plan, weights, range.estimate)
          : [],
    [company, plan, range, weights, isPast],
  );
  if (!bars.length)
    return (
      <p className="muted buffer-check">
        This period is too long to check against past forecasts, so the buffer is an estimate.
      </p>
    );
  const room = roomIn(range, amount);
  const covered = bars.filter(({ over }) => over <= room + 1e-6).length;
  return (
    <section className="buffer-check num" aria-labelledby="buffer-check">
      <h3 id="buffer-check">
        {isPast
          ? 'Past forecasts compared with actual spend'
          : 'What if usage is higher than your forecast?'}
      </h3>
      <p className="muted">
        {isPast
          ? `Each bar is a past ${lengthWord(range.tests[0].months.length)}-month period. Its forecast was worked out from the months before it, then checked against what was really spent.`
          : 'You don’t have actual usage to check against yet. Each bar is your spend if one group or agent used one level more than you planned. The part past the forecast line goes over.'}
      </p>
      <Bars {...{ bars, room, isPast }} />
      <p aria-live="polite">
        {isPast ? (
          <PastResult bars={bars} room={room} covered={covered} />
        ) : covered === bars.length ? (
          `This budget covers ${bars.length > 1 ? 'any one of these, but maybe not several at once' : 'this'}.`
        ) : covered ? (
          `This budget covers ${count(covered)} of these ${count(bars.length)}, if they happen one at a time.`
        ) : (
          `This budget doesn’t cover ${bars.length > 1 ? 'any of these' : 'this'}.`
        )}
      </p>
    </section>
  );
}

/** "This budget would have been enough for 5 of these 6 periods. It would have been too small for Jun to Aug 2026." */
function PastResult({ bars, room, covered }) {
  const missed = bars.filter(({ over }) => over > room + 1e-6).map(({ name }) => name);
  const all = bars.length;
  const periods = all === 1 ? 'this period' : `${count(covered)} of these ${count(all)} periods`;
  const amount = (
    <Calc of={pastPeriodsParts(bars, room)}>
      {covered === all && all > 1 ? `all ${count(all)} of these periods` : periods}
    </Calc>
  );
  if (!covered)
    return (
      <>
        This budget would have been too small for{' '}
        <Calc of={pastPeriodsParts(bars, room)}>
          {all === 1 ? 'this period' : `all ${count(all)} of these periods`}
        </Calc>
        .
      </>
    );
  return (
    <>
      This budget would have been enough for {amount}.
      {missed.length > 0 && ` It would have been too small for ${listNames(missed)}.`}
    </>
  );
}

/**
 * Names on the left and bars on the right, so a long name always has room. Bars start at zero, and each forecast is
 * the same length, so one line can show the budget for all of them.
 */
function Bars({ bars, room, isPast }) {
  const budget = 1 + room;
  const longest = Math.max(1, ...bars.map(({ over }) => 1 + over));
  // A very large buffer goes to the edge, so the bars stay readable.
  const top = Math.max(longest, Math.min(budget, longest * 1.5)) * 1.02;
  const width = (value) => `${Math.min(1, Math.max(0, value) / top) * 100}%`;
  return (
    <div className="buffer-bars">
      <div className="buffer-key" aria-hidden="true">
        <span style={{ left: width(1) }} className="to-left">
          Forecast
        </span>
        <span style={{ left: width(budget) }}>Budget</span>
      </div>
      <ul>
        {bars.map(({ name, over, before, after }) => (
          <li key={name} className={over > room + 1e-6 ? 'over' : ''}>
            <span>{name}</span>
            <div>
              <i style={{ width: width(Math.min(1, 1 + over)) }} />
              <i className="extra" style={{ width: width(over) }} />
            </div>
            <b>
              <Calc
                of={overBy(
                  isPast ? 'Actual spend' : 'One level higher',
                  after,
                  'Forecast',
                  before,
                  signed(over),
                )}
              >
                {signed(over)}
              </Calc>
            </b>
          </li>
        ))}
      </ul>
      <div className="buffer-line" aria-hidden="true">
        <i className="forecast" style={{ left: width(1) }} />
        <i style={{ left: width(budget) }} />
      </div>
    </div>
  );
}
