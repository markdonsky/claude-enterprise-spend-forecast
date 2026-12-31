import CopyChart from '../shared/CopyChart.jsx';
import {
  USING_MORE_NOTE,
  allAtOnceParts,
  budgetSum,
  bufferAmount,
  shareShortParts,
  forecastParts,
  overPlanParts,
  overBy,
  pastPeriodsParts,
  roomParts,
  setAsideParts,
  sharePercent,
  usingMoreParts,
} from '../../model/explain.js';
import Calc from '../shared/Calc.jsx';
import { useMemo } from 'react';
import { count, dollars, dollarsAndCents, missPercent } from '../../lib/format.js';
import {
  allOverPlan,
  pastOverages,
  hasSpendLeft,
  roomIn,
  sharesShort,
  usingMore,
} from '../../model/bufferCheck.js';
import { forecast } from '../../model/forecast.js';
import { AGENT_MISS, USAGE_MISS, budgetChoices } from '../../model/range.js';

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
export default function BufferCheck({ company, plan, range, weights, amount, budget }) {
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
  if (!hasSpendLeft(range))
    return (
      <p className="muted buffer-check">
        No {range.spent > 0 ? 'more ' : ''}spend is forecast, so there’s nothing to go over plan.
      </p>
    );
  if (!bars.length && company.isNew)
    return (
      <p className="muted buffer-check">
        This forecast is only seat fees. They’re set prices, so there’s nothing to go over plan.
      </p>
    );
  if (!bars.length)
    return (
      <p className="muted buffer-check">
        This period is too long to check against past forecasts, so the buffer is an estimate.
      </p>
    );
  const room = roomIn(range, amount);
  // The buffer in dollars: how far spend can go over the forecast before it goes over the budget.
  const buffer = room * (range.estimate - range.spent);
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
            ? `Each bar is a past ${range.tests[0].months.length === 3 ? 'quarter' : range.tests[0].months.length === 1 ? 'month' : `${lengthWord(range.tests[0].months.length)}-month period`}. It shows how far spend went over a forecast made just as far ahead as this one, using the actual number of people, so it tests usage and costs, not a hiring plan. Bars past the dashed line ran over a budget this size.`
            : 'Each bar shows your total spend if one group or agent goes over plan, and everything else stays the same. Agents get more room because their costs are harder to predict.'}
        </p>
        <Bars
          {...{ bars, room, isPast, amount, buffer }}
          most={most}
          estimate={range.estimate}
          forecastCalc={
            forecastParts({ company, plan, result: forecast(company, plan), weights }).total
          }
        />
        <p aria-live="polite">
          {isPast ? (
            <>
              <PastResult bars={bars} room={room} covered={covered} />
              <SetAside {...{ bars, range, room, amount }} />
            </>
          ) : (
            <UsingMoreResult
              {...{ bars, room, buffer, budget }}
              allExtra={allOverPlan(company, plan, weights) - range.estimate}
              amount={amount}
              estimate={range.estimate}
            />
          )}
        </p>
      </section>
    </CopyChart>
  );
}

/** "This budget would have been enough in 5 of these 6 sample tests. It would have been too small for Jun to Aug 2026." */
function PastResult({ bars, room, covered }) {
  const missed = bars.filter(({ over }) => over > room + 1e-6).map(({ name }) => name);
  const all = bars.length;
  const tests = (text) => <Calc of={pastPeriodsParts(bars, room)}>{text}</Calc>;
  if (all === 1)
    return (
      <>
        This budget would have been {covered ? 'enough' : 'too small'} in{' '}
        {tests('this sample test')}.
      </>
    );
  if (!covered)
    return (
      <>
        This budget would have been too small in {tests(`all ${count(all)} of these sample tests`)}.
      </>
    );
  return (
    <>
      This budget would have been enough in{' '}
      {tests(
        covered === all
          ? `all ${count(all)} of these sample tests`
          : `${count(covered)} of these ${count(all)} sample tests`,
      )}
      .{missed.length > 0 && ` It would have been too small for ${listNames(missed)}.`}
    </>
  );
}

/**
 * Why a past period can be too small to cover when the whole buffer looks large enough: part of the buffer is for agents
 * with no history to test, and the rest is what past periods are compared with.
 */
function SetAside({ bars, range, room, amount }) {
  if (room < 0.005) return null;
  const { added, addedNew, addedModel } = range;
  // The closest period it didn't cover, if it would look the same as the room in whole percentages.
  const close = bars
    .filter(({ over }) => over > room + 1e-6 && Math.round(over * 100) <= Math.round(room * 100))
    .sort((a, b) => a.over - b.over)[0];
  if (added < 0.5 && !close) return null;
  const exact = (share) => `${(share * 100).toFixed(close ? 2 : 1)}%`;
  const agents = [
    addedNew >= 0.5 && 'new agents',
    addedModel >= 0.5 && 'agents on a new model',
  ].filter(Boolean);
  const left = <Calc of={roomParts(range, amount, exact(room))}>{exact(room)}</Calc>;
  return (
    <span className="block">
      {added >= 0.5 ? (
        <>
          <Calc of={setAsideParts(range)}>{dollars(added)}</Calc> of the buffer is for{' '}
          {listNames(agents)}, which have no history to test. That leaves room for {left} over the
          forecast
        </>
      ) : (
        <>This budget has room for {left} over the forecast</>
      )}
      {close && `, and ${close.name} went ${exact(close.over)} over`}.
    </span>
  );
}

/**
 * Whether the buffer covers each group or agent going over plan, such as "Your $8,000 buffer covers Everyone else,
 * Developers, or Claude Tag, but not Claude Ship." If it covers them all at once, it says so.
 */
function UsingMoreResult(props) {
  const { bars, buffer, budget } = props;
  const short = budget ? sharesShort(bars, budget, buffer) : [];
  return (
    <>
      <UsingMoreTotal {...props} />
      {short.length > 0 && (
        <span className="block shares-short">
          The total covers {short.length === 1 ? 'this case' : 'these cases'}, but not every share
          does. If spend limits follow each share,{' '}
          {short.map((item, i) => (
            <span key={item.name}>
              {i > 0 && (i === short.length - 1 ? (short.length > 2 ? ', and ' : ' and ') : ', ')}
              {item.name} would be <Calc of={shareShortParts(item)}>{dollars(item.short)}</Calc>{' '}
              short
            </span>
          ))}
          . Move budget between them if one runs high.
        </span>
      )}
    </>
  );
}

function UsingMoreTotal({ bars, room, buffer, allExtra, amount, estimate }) {
  const isEnough = ({ over }) => over <= room + 1e-6;
  const enough = bars.filter(isEnough).map(({ name }) => name);
  const notEnough = bars.filter((bar) => !isEnough(bar)).map(({ name }) => name);
  const names = (list) => <Calc of={usingMoreParts(bars, room)}>{listNames(list, 'or')}</Calc>;
  const yours = (
    <>
      Your <Calc of={bufferAmount(amount, estimate)}>{dollars(buffer)}</Calc> buffer
    </>
  );
  const one = bars.length === 1;
  if (room < 0.005)
    return <>With no buffer, {one ? 'this' : 'any of these'} would go over budget.</>;
  if (!enough.length)
    return (
      <>
        {yours} doesn’t cover {one ? 'it' : 'any of these'}.
      </>
    );
  if (notEnough.length)
    return (
      <>
        {yours} covers {names(enough)}, but not {listNames(notEnough, 'or')}.
      </>
    );
  if (one) return <>{yours} covers it.</>;
  if (allExtra <= buffer + 1e-6)
    return (
      <>
        {yours} covers <Calc of={allAtOnceParts(allExtra, buffer)}>all of these</Calc>, even if they
        all go over plan at the same time.
      </>
    );
  return (
    <>
      {yours} covers <Calc of={usingMoreParts(bars, room)}>any one of these</Calc>. If more than one
      goes over plan at the same time, it may not.
    </>
  );
}

/** “People: if a group uses 25% more than planned,” then its groups, and the same for agents. */
const SECTIONS = [
  ['people', 'People', `if a group uses ${sharePercent(USAGE_MISS)} more than planned`],
  ['agents', 'Agents', `if an agent costs ${sharePercent(AGENT_MISS)} more than planned`],
];

/**
 * Names on the left and bars on the right, so a long name always has room. Bars start at zero, and each forecast is
 * the same length, so the forecast and budget lines are at the same place in every row. Past tests are in one list;
 * what could happen is split into people and agents, because each gets its own amount of room.
 */
function Bars({ bars, room, most, isPast, amount, buffer, estimate, forecastCalc }) {
  const budget = 1 + room;
  const longest = Math.max(1, ...bars.map(({ over }) => 1 + over));
  // The scale doesn't depend on the budget chosen, so the bars stay still and only the budget line moves.
  // It fits the largest budget the slider offers, unless that would make the bars too small to read.
  const top = Math.max(longest, Math.min(1 + most, longest * 1.5)) * 1.02;
  const width = (value) => `${Math.min(1, Math.max(0, value) / top) * 100}%`;
  const isPastEdge = budget > top;
  const sections = isPast
    ? [{ id: 'past', bars }]
    : SECTIONS.map(([id, title, when]) => ({
        id,
        title,
        when,
        bars: bars.filter(({ kind }) => kind === id),
      })).filter((section) => section.bars.length);
  const hasBuffer = room >= 0.005;
  return (
    <div className={`buffer-bars${isPast ? '' : ' is-what-if'}`}>
      {isPast && (
        <div className="buffer-past-head" aria-hidden="true">
          Over forecast
        </div>
      )}
      <div className="buffer-key" aria-hidden="true">
        <span />
        <div>
          <span style={{ left: width(1) }} className={budget < 1 ? '' : 'to-left'}>
            Forecast
            {!isPast && (
              <>
                {' '}
                <Calc of={forecastCalc}>{dollars(estimate)}</Calc>
              </>
            )}
          </span>
          <span
            style={{ left: width(budget) }}
            className={budget < 1 || isPastEdge ? 'to-left' : ''}
          >
            Budget
            {!isPast && (
              <>
                {' '}
                <Calc of={budgetSum({ amount, forecast: estimate })}>{dollars(amount)}</Calc>
              </>
            )}
            {isPastEdge && ' →'}
            <small>{hasBuffer ? `${Math.round(room * 100)}% buffer` : 'No buffer'}</small>
          </span>
        </div>
        <span />
      </div>
      <ul>
        {sections.map(({ id, title, when, bars: rows }) => [
          title && (
            <li key={id} className="buffer-section">
              <b>{title}:</b> {when}
            </li>
          ),
          ...rows.map((bar) => {
            const { name, over, before, after } = bar;
            const isOver = over > room + 1e-6;
            // Past tests show how far spend went over; what could happen shows the whole breakdown, on the bar too.
            const parts = isPast
              ? overBy('Actual spend', after, 'Forecast', before, signed(over))
              : overPlanParts(bar, amount, buffer);
            const track = (
              <>
                <div>
                  <i style={{ width: width(Math.min(1, 1 + over)) }} />
                  <i className="extra" style={{ width: width(over) }} />
                </div>
                <i className="mark forecast" style={{ left: width(1) }} />
                <i className="mark" style={{ left: width(budget) }} />
              </>
            );
            return (
              <li key={name} className={isOver ? 'over' : ''}>
                <span>{name}</span>
                {isPast ? (
                  <div>{track}</div>
                ) : (
                  <Calc of={parts} className="buffer-track">
                    {track}
                  </Calc>
                )}
                <b>
                  <Calc of={parts}>
                    {isPast
                      ? signed(over)
                      : isOver
                        ? `${dollarsAndCents(after - before - buffer)} over budget`
                        : 'Within budget'}
                  </Calc>
                </b>
              </li>
            );
          }),
        ])}
      </ul>
    </div>
  );
}
