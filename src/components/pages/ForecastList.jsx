// The first page: an organization's forecasts, or a way to create the first one.
import { budgetSum, difference as less, forecastParts, sumOf } from '../../model/explain.js';
import { pastRows } from '../../model/breakdown.js';
import Calc from '../shared/Calc.jsx';
import { useMemo, useState } from 'react';
import { companyFor } from '../../data/companies.js';
import { NEW_CUSTOMER } from '../../data/newCustomer.js';
import { chartData } from '../../lib/chart.js';
import { dollars } from '../../lib/format.js';
import { sum } from '../../lib/math.js';
import { forecast } from '../../model/forecast.js';
import { datesOf, nextQuarter, scopeLabel, stageOf } from '../../model/forecasts.js';
import { forecastRange } from '../../model/range.js';
import {
  monthLabel,
  monthName,
  monthsBetween,
  periodMonths,
  periodWeights,
} from '../../model/time.js';
import { spendInMonth } from '../../model/actuals.js';
import { trackBudget } from '../../model/tracking.js';
import DeleteForecast from '../shared/DeleteForecast.jsx';
import { forecastSummary } from '../forecast/Rows.jsx';
import More from '../shared/More.jsx';

const NEW = 'new'; // an organization with no usage yet
const SAMPLE = 'february';

const companyOf = (companyId, scope) =>
  companyId === NEW ? NEW_CUSTOMER : companyFor(companyId, scope);

/**
 * A row's calculation, with a note added. Some calculations are only worked out when someone looks, so this works it
 * out first: spreading one that hasn't been worked out loses its lines.
 */
export function withNote(parts, note) {
  const shown = typeof parts === 'function' ? parts() : parts;
  return { ...shown, note: [shown.note, note].filter(Boolean).join(' ') };
}

export function summarize(companyId, item) {
  const company = companyOf(companyId, item.scope);
  const result = forecast(company, item.plan);
  const amount = item.isPast
    ? trackBudget({ company, budget: item.budget, result }, 'months').total
    : forecastRange(company, result, periodWeights(item.period), item.plan).estimate;
  const parts = item.isPast
    ? sumOf(
        pastRows(company, item.budget).flatMap(({ rows }) =>
          rows.map(({ title, amount }) => ({ label: title, value: amount })),
        ),
      )
    : forecastParts({ company, plan: item.plan, result, weights: periodWeights(item.period) })
        .total;
  const summary = item.isPast ? null : forecastSummary(company, item.plan, result);
  const stage = stageOf(company, item);
  // For a forecast under way: what each finished month actually cost.
  const spent =
    stage.id === 'progress'
      ? monthsBetween(periodMonths(item.period)[0], company.lastActual).map((month) => ({
          label: `${monthLabel(month)} spend`,
          value: spendInMonth(company.past[month + 12]),
        }))
      : null;
  return { item, amount, parts, summary, stage, spent, start: startOf(item) };
}
const startOf = ({ isPast, period }) => (isPast ? -12 : periodMonths(period)[0]);

export default function ForecastList({ state, onOpen, onNew, onDelete }) {
  const { companyId, forecasts } = state;
  const rows = useMemo(
    () =>
      forecasts
        .map((item) => summarize(companyId, item))
        .sort((a, b) => b.start - a.start || b.item.id - a.item.id),
    [companyId, forecasts],
  );
  // Finished forecasts go at the bottom, in gray, until someone sorts by a column.
  const ordered = [
    ...rows.filter(({ stage }) => stage.id !== 'complete'),
    ...rows.filter(({ stage }) => stage.id === 'complete'),
  ];
  return (
    <div className="forecast-list num">
      {forecasts.length ? (
        <>
          <Next onNew={onNew} />
          <section aria-labelledby="own-title">
            <h2 id="own-title" className="list-title">
              Forecasts
            </h2>
            <List rows={ordered} {...{ onOpen, onDelete }} />
          </section>
        </>
      ) : (
        <Welcome hasUsage={companyId !== NEW} onNew={onNew} />
      )}
    </div>
  );
}

const STEPS = [
  ['Forecast', 'See what people and agents will cost each month.'],
  ['Budget', 'Turn the forecast into a budget, and set spend limits.'],
  ['Track', 'Compare actual spend with your budget as each month ends.'],
];

/** For someone with no forecasts yet: what this does, and one clear way to start. */
const Welcome = ({ hasUsage, onNew }) => (
  <section className="card welcome" aria-labelledby="welcome-title">
    <Picture />
    <h1 id="welcome-title">Create your first forecast</h1>
    <p>
      Plan what Claude will cost as more people and agents use it. Answer five questions to get
      started. {hasUsage ? 'It starts from your past usage.' : 'You don’t need any usage data.'}
    </p>
    <button type="button" className="button primary large" onClick={onNew}>
      New forecast
    </button>
    <ol>
      {STEPS.map(([title, text]) => (
        <li key={title}>
          <b>{title}</b>
          <span>{text}</span>
        </li>
      ))}
    </ol>
  </section>
);

/** For someone with forecasts: what this is for, and a way to start another. Each row below has its next step. */
const Next = ({ onNew }) => (
  <section className="card welcome next" aria-labelledby="next-title">
    <Picture />
    <h1 id="next-title">Plan what Claude will cost next</h1>
    <p>Open a forecast below, or create a new one.</p>
    <button type="button" className="button primary large" onClick={onNew}>
      New forecast
    </button>
  </section>
);

const PICTURE = { width: 320, height: 124, floor: 122 };
/** The sample organization's next quarter, drawn like the chart in every forecast, without its labels. */
export function Picture() {
  const { points, top } = useMemo(() => {
    const company = companyOf(SAMPLE);
    const { plan, period } = nextQuarter(company, 0);
    const result = forecast(company, plan);
    const range = forecastRange(company, result, periodWeights(period), plan);
    return chartData({ company, period, result, range, budgets: [] });
  }, []);
  const { width, height, floor } = PICTURE;
  const step = width / points.length;
  const tall = (value) => (value / top) * (floor - 4);
  const today = points.filter(({ isActual }) => isActual).length * step;
  return (
    <svg viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
      {[0, 1 / 3, 2 / 3, 1].map((share) => (
        <path key={share} className="line" d={`M0 ${floor - share * (floor - 4)}H${width}`} />
      ))}
      {points.map(({ month, total, agents, range, isActual }, i) => {
        const x = i * step + step * 0.2;
        const middle = (i + 0.5) * step;
        const [low, high] = [total, range?.[1]].map((value) => floor - tall(value ?? 0));
        return (
          <g key={month}>
            <g opacity={isActual ? 1 : 0.5}>
              <rect
                className="people"
                x={x}
                y={low}
                width={step * 0.6}
                height={tall(total - agents)}
              />
              <rect
                className="agents"
                x={x}
                y={floor - tall(agents)}
                width={step * 0.6}
                height={tall(agents)}
              />
            </g>
            {range && (
              <path className="high" d={`M${middle} ${low}V${high}M${middle - 4} ${high}h8`} />
            )}
          </g>
        );
      })}
      <path className="today" d={`M${today} 0V${floor}`} />
    </svg>
  );
}

/** The columns someone can sort by, and what each sorts on. Forecasts with nothing to show go last. */
const STAGE_ORDER = { draft: 0, approved: 1, progress: 2, complete: 3 };
const COLUMNS = [
  { id: 'name', label: 'Name', value: ({ item }) => item.name, isText: true },
  { id: 'status', label: 'Status', value: ({ stage }) => STAGE_ORDER[stage.id] ?? 0 },
  { id: 'forecast', label: 'Forecast', value: ({ amount }) => amount },
  {
    id: 'budget',
    label: 'Budget',
    value: ({ item }) => (item.status === 'approved' ? item.budget?.amount : null),
  },
  {
    id: 'track',
    label: 'Track',
    value: ({ item, amount, stage }) =>
      item.budget && ['progress', 'complete'].includes(stage.id)
        ? amount - item.budget.amount
        : null,
  },
];

function List({ rows, onOpen, onDelete }) {
  const [sort, setSort] = useState(null); // { id, isDown }
  const column = COLUMNS.find(({ id }) => id === sort?.id);
  const sorted = column
    ? [...rows].sort((a, b) => {
        const [x, y] = [column.value(a), column.value(b)];
        if (x == null || y == null) return (x == null) - (y == null);
        const order = column.isText
          ? String(x).localeCompare(String(y), undefined, { numeric: true })
          : x - y;
        return sort.isDown ? -order : order;
      })
    : rows;
  // The first select sorts largest first (A to Z for names), and the next reverses it.
  const choose = (id) =>
    setSort(
      sort?.id === id
        ? { id, isDown: !sort.isDown }
        : { id, isDown: !COLUMNS.find((item) => item.id === id).isText },
    );
  return (
    <div className="card list-card">
      <div className="list-row list-head">
        {COLUMNS.map(({ id, label }) => (
          <span
            key={id}
            aria-sort={sort?.id === id ? (sort.isDown ? 'descending' : 'ascending') : undefined}
          >
            <button
              type="button"
              className={`sort ${sort?.id === id ? 'is-sorted' : ''}`}
              onClick={() => choose(id)}
            >
              {label}
              <span className="sort-arrow" aria-hidden="true">
                {sort?.id === id ? (sort.isDown ? '↓' : '↑') : ''}
              </span>
            </button>
          </span>
        ))}
        <span>Next step</span>
      </div>
      {sorted.map((row) => (
        <Row
          key={row.item.id}
          {...row}
          onOpen={(part) => onOpen(row.item.id, part)}
          onDelete={() => onDelete(row.item.id)}
        />
      ))}
    </div>
  );
}

/** A forecast's months, short: “Jan to Mar 2027.” */
const shortDates = (item) =>
  datesOf(item).replace(
    /\b(January|February|March|April|May|June|July|August|September|October|November|December)\b/g,
    (month) => month.slice(0, 3),
  );

/** How many of its months are complete. */
const Progress = ({ done, total }) => (
  <span className="months-done">
    <span aria-hidden="true">
      <i style={{ width: `${(done / total) * 100}%` }} />
    </span>
    <small>
      {done} of {total} months
    </small>
  </span>
);

/** The name opens the forecast from anywhere on the row. The amounts open what they're about. */
const SHOWN_CHANGES = 3;
/** A forecast's key assumptions, shown when someone points at its name. */
function Summary({ id, item, summary }) {
  const { people, agents, changes } = summary;
  const lines = (label, list) => (
    <div className="tip-row">
      <span>{label}</span>
      <span>
        {list.map((line) => (
          <span key={line} className="block">
            {line}
          </span>
        ))}
      </span>
    </div>
  );
  const more = changes.length - SHOWN_CHANGES;
  return (
    <div className="forecast-tip num" id={id} role="tooltip">
      <b>
        {item.name} · {datesOf(item)}
      </b>
      {lines('People', people)}
      {lines('Agents', agents)}
      {lines('Changes', [
        ...(changes.length ? changes.slice(0, SHOWN_CHANGES) : ['None planned']),
        ...(more > 0 ? [`+ ${more} more`] : []),
      ])}
    </div>
  );
}

/** Each forecast's one next step, and the tab it opens. */
const NEXT_STEPS = {
  draft: { action: 'Approve budget', part: 'budget' },
  approved: { action: 'View budget', part: 'budget' },
  progress: { action: 'Track spend', part: 'track' },
  complete: { action: 'See results', part: 'track' },
};

function Row({ item, amount, parts, summary, stage, spent, onOpen, onDelete }) {
  const [isDeleting, setDeleting] = useState(false);
  const { name, isPast, budget } = item;
  const gap = budget && amount - budget.amount;
  const isTracking = budget && ['progress', 'complete'].includes(stage.id);
  const isUnderWay = stage.id === 'progress';
  const isApproved = Boolean(budget) && item.status === 'approved';
  const step = NEXT_STEPS[stage.id] ?? NEXT_STEPS.draft;
  // What used to be notes under the amounts is in their tooltips, so each row is one line.
  const spentSoFar = spent && sum(spent.map(({ value }) => value));
  const forecastNote = isPast
    ? 'Actual spend.'
    : isUnderWay
      ? `Expected by ${monthName(budget.to)}. ${dollars(spentSoFar)} spent so far.`
      : '';
  // While months are left, the gap is where spend is heading, not where it is.
  const difference =
    Math.abs(gap) < 0.5 ? 'On budget' : `${dollars(Math.abs(gap))} ${gap > 0 ? 'over' : 'under'}`;
  const Open = ({ part, label, className = '', children }) => (
    <button
      type="button"
      className={`row-link ${className}`}
      aria-label={label}
      onClick={() => onOpen(part)}
    >
      {children}
    </button>
  );
  return (
    <div className={`list-item list-row ${stage.id === 'complete' ? 'is-past' : ''}`}>
      <span>
        <button
          type="button"
          className="row-name"
          aria-describedby={summary ? `summary-${item.id}` : undefined}
          onClick={() => onOpen(item.isPast ? 'track' : 'forecast')}
        >
          <span className="name-text">{name}</span>
        </button>
        {summary && <Summary id={`summary-${item.id}`} item={item} summary={summary} />}
        <span className="row-dates">
          {' · '}
          {shortDates(item)}
          {item.scope ? `, ${scopeLabel(item.scope)}` : ''}
        </span>
      </span>
      <span>
        <span className={`status ${stage.id}`}>
          {stage.label}
          {stage.total && ` · ${stage.done} of ${stage.total}`}
        </span>
      </span>
      <span>
        <Open part="forecast" label={`${name} forecast: ${dollars(amount)}`}>
          <Calc quiet of={() => withNote(parts, forecastNote)}>
            {dollars(amount)}
          </Calc>
        </Open>
      </span>
      <span>
        {budget && isApproved ? (
          <Open part="budget" label={`${name} budget: ${dollars(budget.amount)}`}>
            <Calc quiet of={budgetSum(budget)}>
              {dollars(budget.amount)}
            </Calc>
          </Open>
        ) : null}
      </span>
      <span>
        {!isTracking ? (
          isApproved && (
            <span className="muted not-tracking">Starts in {monthName(budget.from)}</span>
          )
        ) : (
          <Open
            part="track"
            className={gap > 0.5 ? 'over' : ''}
            label={`Track ${name}: ${difference}${isUnderWay ? ' at the current pace' : ''}`}
          >
            <Calc
              quiet
              of={less(
                isPast ? 'Spend' : 'Expected spend',
                amount,
                'Budget',
                budget.amount,
                isUnderWay ? 'At the current pace.' : undefined,
              )}
            >
              {difference}
            </Calc>
          </Open>
        )}
      </span>
      <span>
        <Open part={step.part} className="next-link" label={`${step.action}: ${name}`}>
          {step.action} <span aria-hidden="true">→</span>
        </Open>
      </span>
      <More label={`More actions for ${name}`}>
        <button type="button" onClick={() => setDeleting(true)}>
          Delete forecast
        </button>
      </More>
      {isDeleting && (
        <DeleteForecast item={item} onDelete={onDelete} onClose={() => setDeleting(false)} />
      )}
    </div>
  );
}
