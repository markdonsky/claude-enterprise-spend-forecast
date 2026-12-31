import CopyChart from '../shared/CopyChart.jsx';
import { USING_MORE_NOTE, overBy, pastPeriodsParts, usingMoreParts } from '../../model/explain.js';
import Calc from '../shared/Calc.jsx';
import { useMemo } from 'react';
import { count, missPercent } from '../../lib/format.js';
import { pastOverages, roomIn, usingMore } from '../../model/bufferCheck.js';
import { budgetChoices } from '../../model/range.js';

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
/** "Sales", "Sales and Marketing", or three or more with commas: "Sales, Marketing, and Support". */
const listNames = (names, joiner = 'and') =>
  names.length < 3
    ? names.join(` ${joiner} `)
    : `${names.slice(0, -1).join(', ')}, ${joiner} ${names.at(-1)}`;

const signed = (share) => {
  const text = missPercent(share);
  return text.startsWith('less') ? 'Less than 1%' : `${share < 0 ? '−' : '+'}${text}`;
};

/** Whether the buffer is enough: a bar for each past forecast, or each way to go over, and a line for the budget. */
export default function BufferCheck({ company, plan, range, weights, amount }) {
  const isPast = range.tests.length > 0;
  const bars = useMemo(
    () =>
      isPast
        ? pastOverages(range)
        : company.isNew
          ? usingMore(company, plan, weights, range.estimate)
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
  // The largest budget the slider offers, so the chart's scale stays the same as someone moves it.
  const most = Math.max(
    room,
    ...budgetChoices(range).map((choice) => roomIn(range, choice.amount)),
  );
  const covered = bars.filter(({ over }) => over <= room + 1e-6).length;
  return (
    <CopyChart name="forecast accuracy" className="on-section">
      <section className="buffer-check num" aria-labelledby="buffer-check">
        <h3 id="buffer-check">
          {isPast
            ? 'How accurate has this forecast been?'
            : 'What if some people or agents use Claude more than you planned?'}
        </h3>
        <p className="muted">
          {isPast
            ? `Each bar is a past ${range.tests[0].months.length === 3 ? 'quarter' : range.tests[0].months.length === 1 ? 'month' : `${lengthWord(range.tests[0].months.length)}-month period`}. It shows how far spend went over a forecast made just as far ahead as this one. Bars past the dashed line ran over a budget this size.`
            : 'Each bar shows your total spend if one group used 25% more than you planned, or one agent 45% more, while everything else stayed the same. Agents get more room because their costs are harder to predict.'}
        </p>
        <Bars {...{ bars, room, isPast }} most={most} />
        <p aria-live="polite">
          {isPast ? (
            <PastResult bars={bars} room={room} covered={covered} />
          ) : (
            <UsingMoreResult bars={bars} room={room} />
          )}
        </p>
      </section>
    </CopyChart>
  );
}

/** "This budget would have been enough in 5 of these 6 tests. It would have been too small for Jun to Aug 2026." */
function PastResult({ bars, room, covered }) {
  const missed = bars.filter(({ over }) => over > room + 1e-6).map(({ name }) => name);
  const all = bars.length;
  const tests = (text) => <Calc of={pastPeriodsParts(bars, room)}>{text}</Calc>;
  if (all === 1)
    return (
      <>
        This budget would have been {covered ? 'enough' : 'too small'} in {tests('this test')}.
      </>
    );
  if (!covered)
    return (
      <>This budget would have been too small in {tests(`all ${count(all)} of these tests`)}.</>
    );
  return (
    <>
      This budget would have been enough in{' '}
      {tests(
        covered === all
          ? `all ${count(all)} of these tests`
          : `${count(covered)} of these ${count(all)} tests`,
      )}
      .{missed.length > 0 && ` It would have been too small for ${listNames(missed)}.`}
    </>
  );
}

/**
 * "Your budget is big enough if Sales or Marketing uses more than planned. It isn’t big enough if Developers does. If
 * more than one uses more at the same time, your budget may not be enough."
 */
function UsingMoreResult({ bars, room }) {
  const isEnough = ({ over }) => over <= room + 1e-6;
  const enough = bars.filter(isEnough).map(({ name }) => name);
  const notEnough = bars.filter((bar) => !isEnough(bar)).map(({ name }) => name);
  const names = (list) => <Calc of={usingMoreParts(bars, room)}>{listNames(list, 'or')}</Calc>;
  if (!enough.length)
    return <>Your budget isn’t big enough if {names(notEnough)} uses more than planned.</>;
  return (
    <>
      Your budget is big enough if {names(enough)} uses more than planned.
      {notEnough.length > 0 && ` It isn’t big enough if ${listNames(notEnough, 'or')} does.`}
      {bars.length > 1 &&
        ' If more than one uses more at the same time, your budget may not be enough.'}
    </>
  );
}

/**
 * Names on the left and bars on the right, so a long name always has room. Bars start at zero, and each forecast is
 * the same length, so one line can show the budget for all of them.
 */
function Bars({ bars, room, most, isPast }) {
  const budget = 1 + room;
  const longest = Math.max(1, ...bars.map(({ over }) => 1 + over));
  // The scale doesn't depend on the budget chosen, so the bars stay still and only the budget line moves.
  // It fits the largest budget the slider offers, unless that would make the bars too small to read.
  const top = Math.max(longest, Math.min(1 + most, longest * 1.5)) * 1.02;
  const width = (value) => `${Math.min(1, Math.max(0, value) / top) * 100}%`;
  const isPastEdge = budget > top;
  return (
    <div className="buffer-bars">
      <div className="buffer-values-head" aria-hidden="true">
        Over forecast
      </div>
      <div className="buffer-key" aria-hidden="true">
        <span style={{ left: width(1) }} className={budget < 1 ? '' : 'to-left'}>
          Forecast
        </span>
        <span style={{ left: width(budget) }} className={budget < 1 || isPastEdge ? 'to-left' : ''}>
          Budget{room >= 0.005 && ` ${signed(room)}`}
          {isPastEdge && ' →'}
        </span>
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
                  isPast ? 'Actual spend' : 'Using more than planned',
                  after,
                  'Forecast',
                  before,
                  signed(over),
                  isPast ? undefined : USING_MORE_NOTE,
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
