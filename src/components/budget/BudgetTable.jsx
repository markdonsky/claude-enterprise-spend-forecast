import { budgetParts, budgetSum, difference, monthRows } from '../../model/explain.js';
import Calc from '../shared/Calc.jsx';
import { useState } from 'react';
import { dollars } from '../../lib/format.js';
import { sum } from '../../lib/math.js';
import { forecastInMonth } from '../../model/tracking.js';
import { monthLabel, monthsBetween } from '../../model/time.js';
import { SHARED, arrangeParts, typeOf } from '../../model/budgets.js';
import { MoreButton, SectionButton, useMore, useSections } from './ByGroupOrType.jsx';
import { Info, NumberField, Segmented } from '../shared/ui.jsx';

/**
 * Below the forecast, the gap is a shortfall, shown as a positive amount. Otherwise it's the buffer. A group with
 * room in a short budget shows as a negative shortfall.
 */
const gapLabel = (isShort) => (isShort ? 'Shortfall' : 'Buffer');
const gap = (isShort, budget, forecast) => dollars(isShort ? forecast - budget : budget - forecast);

const VIEWS = [
  { id: 'month', label: 'By month' },
  { id: 'group', label: 'By group' },
  { id: 'type', label: 'By type' },
];

/** A budget by month, group, or type. Without `onPart` and `onMonth`, it's read-only. */
export default function BudgetTable({
  budget,
  limits,
  variances,
  overageOf,
  onPart,
  onMonth,
  onReset,
  onOwner,
}) {
  const { parts, split, from, to } = budget;
  const isShort = budget.amount < budget.forecast;
  const months = monthsBetween(from, to);
  const [view, setView] = useState('group');
  const isMonths = view === 'month';
  const [search, setSearch] = useState('');
  const query = search.trim().toLowerCase();
  const { isLong, isOpen, toggle } = useSections(parts.length, Boolean(query), true);
  const { take, left, more } = useMore();

  const explain = budgetParts(budget);
  const totalsOf = (items) => ({
    explain,
    names: items.map(({ name }) => name),
    estimate: sum(items.map((item) => item.forecast)),
    budget: sum(items.map((item) => split[item.name] ?? 0)),
    limits: items.reduce(
      (total, { name }) => (limits[name] ?? []).map((value, i) => value + (total[i] ?? 0)),
      [],
    ),
  });
  const sections = arrangeParts(parts, isMonths ? 'group' : view)
    .map((section) => ({
      ...section,
      found: section.items.filter(
        ({ name }) =>
          name.toLowerCase().includes(query) || section.title.toLowerCase().includes(query),
      ),
    }))
    .filter(({ found }) => found.length);
  // Only rows inside a section have one, so the column waits for them.
  const hasVariances = variances && sections.some(({ title }) => isOpen(title));
  const owners = arrangeParts(parts, 'group')
    .filter(({ items }) => items.some((item) => item.kind === 'group'))
    .map(({ title }) => title);
  return (
    <section className="card" aria-label="Budget breakdown">
      <div className="row">
        <div>
          <h2>Budget breakdown</h2>
          <p className="muted small breakdown-note">
            {onPart
              ? `Split from the ${dollars(budget.amount)} budget, so it changes with your ${isShort ? 'budget' : 'buffer'}. ${
                  isMonths
                    ? `Change any month’s budget, and its ${isShort ? 'shortfall' : 'buffer'} updates to match.`
                    : `Open a section to change a group’s or agent’s budget. Its ${isShort ? 'shortfall' : 'buffer'} updates to match.`
                }`
              : `Split from the approved ${dollars(budget.amount)} budget.`}
          </p>
        </div>
        <div className="fields">
          {onReset && (
            <button type="button" className="link" onClick={onReset}>
              Reset
            </button>
          )}
          {isLong && !isMonths && (
            <input
              type="text"
              className="search"
              placeholder="Search groups and agents"
              aria-label="Search groups and agents"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          )}
          <Segmented
            label="Organize"
            options={months.length > 1 ? VIEWS : VIEWS.slice(1)}
            value={view}
            onChange={setView}
          />
        </div>
      </div>
      {isMonths && (
        <Months budget={budget} months={months} limits={totalsOf(parts).limits} onMonth={onMonth} />
      )}
      <div className="table-scroll" hidden={isMonths}>
        <table className="num sections breakdown-table">
          <thead>
            <tr>
              <th>Name</th>
              <th>{onMonth ? 'Forecast' : 'Original forecast'}</th>
              {hasVariances && (
                <th className="overage">
                  Highest overage{' '}
                  <Info
                    label="Highest overage"
                    text="The most that spend went over the forecast in any of the last 6 months."
                  />
                </th>
              )}
              <th>{gapLabel(isShort)}</th>
              <th>Budget</th>
            </tr>
          </thead>
          <tbody>
            <tr className="everyone">
              <td>Total</td>
              <Totals {...totalsOf(parts)} {...{ hasVariances, isShort }} />
            </tr>
          </tbody>
          {sections.map(({ title, items, found }) => (
            <tbody key={title}>
              <tr className="heading">
                <td>
                  <SectionButton
                    title={title}
                    open={isOpen(title)}
                    onToggle={() => toggle(title)}
                  />
                </td>
                <Totals {...totalsOf(items)} {...{ hasVariances, isShort }} />
              </tr>
              {isOpen(title) &&
                take(title, found).map((item) => (
                  <tr key={item.name}>
                    <td>
                      {item.label}
                      {view === 'group' && item.kind === 'custom' && <small>{typeOf(item)}</small>}
                      {view === 'type' && item.kind !== 'group' && (
                        <Owner {...item} owners={owners} onOwner={onOwner} />
                      )}
                    </td>
                    <td>
                      <Calc of={() => explain.forecast([item.name])}>{dollars(item.forecast)}</Calc>
                    </td>
                    {hasVariances && (
                      <td className="muted overage">
                        <Calc of={variances[item.name] != null && (() => overageOf(item.name))}>
                          {varianceText(variances[item.name])}
                        </Calc>
                      </td>
                    )}
                    <td>
                      <Calc of={() => explain.buffer([item.name])}>
                        {gap(isShort, split[item.name] ?? 0, item.forecast)}
                      </Calc>
                    </td>
                    <td>
                      <Calc quiet={Boolean(onPart)} of={() => explain.budget([item.name])}>
                        {onPart ? (
                          <NumberField
                            waitUntilDone
                            aria-label={`Budget for ${item.name}`}
                            value={split[item.name] ?? 0}
                            format={dollars}
                            onChange={(value) => onPart(item.name, value)}
                          />
                        ) : (
                          dollars(split[item.name] ?? 0)
                        )}
                      </Calc>
                    </td>
                  </tr>
                ))}
              {isOpen(title) && left(title, found) > 0 && (
                <tr>
                  <td colSpan={5}>
                    <MoreButton left={left(title, found)} onClick={() => more(title)} />
                  </td>
                </tr>
              )}
            </tbody>
          ))}
        </table>
      </div>
      {!sections.length && <p className="muted">No matches</p>}
    </section>
  );
}

/** Every month's budget, which someone can raise for a busy one. Its limit follows. */
function Months({ budget, months, limits, onMonth }) {
  const explain = budgetParts(budget);
  const isShort = budget.amount < budget.forecast;
  return (
    <div className="table-scroll">
      <table className="num month-table">
        <thead>
          <tr>
            <th>Month</th>
            <th>{onMonth ? 'Forecast' : 'Original forecast'}</th>
            <th>{gapLabel(isShort)}</th>
            <th>Budget</th>
            <th>
              Spend limit{' '}
              <Info
                label="Spend limit"
                text="The cap to set in Claude: the month’s budget, minus seat fees."
              />
            </th>
          </tr>
        </thead>
        <tbody>
          {months.map((month, i) => (
            <tr key={month}>
              <td>{monthLabel(month)}</td>
              <td>
                <Calc of={() => explain.monthForecast(i)}>
                  {dollars(forecastInMonth(budget, month))}
                </Calc>
              </td>
              <td>
                <Calc
                  of={() =>
                    isShort
                      ? difference(
                          'Forecast',
                          forecastInMonth(budget, month),
                          'Budget',
                          budget.monthly[i],
                        )
                      : difference(
                          'Budget',
                          budget.monthly[i],
                          'Forecast',
                          forecastInMonth(budget, month),
                        )
                  }
                >
                  {gap(isShort, budget.monthly[i], forecastInMonth(budget, month))}
                </Calc>
              </td>
              <td>
                <Calc quiet={Boolean(onMonth)} of={() => explain.monthBudget(i)}>
                  {onMonth ? (
                    <NumberField
                      waitUntilDone
                      aria-label={`Budget for ${monthLabel(month)}`}
                      value={budget.monthly[i]}
                      format={dollars}
                      onChange={(value) => onMonth(i, value)}
                    />
                  ) : (
                    dollars(budget.monthly[i])
                  )}
                </Calc>
              </td>
              <td>
                <Calc of={() => explain.monthLimit(i, limits[i])}>{dollars(limits[i])}</Calc>
              </td>
            </tr>
          ))}
          <tr className="total">
            <td>Total</td>
            <td>
              <Calc
                of={() =>
                  monthRows(months.map((id) => ({ id, spend: forecastInMonth(budget, id) })))
                }
              >
                {dollars(budget.forecast)}
              </Calc>
            </td>
            <td>
              <Calc of={difference('Budget', budget.amount, 'Forecast', budget.forecast)}>
                {dollars(budget.amount - budget.forecast)}
              </Calc>
            </td>
            <td>
              <Calc of={budgetSum(budget)}>{dollars(budget.amount)}</Calc>
            </td>
            <td />
          </tr>
        </tbody>
      </table>
    </div>
  );
}

const Totals = ({ estimate, budget, hasVariances, isShort, explain, names }) => (
  <>
    <td>
      <Calc of={() => explain.forecast(names)}>{dollars(estimate)}</Calc>
    </td>
    {hasVariances && <td className="overage" />}
    <td>
      <Calc of={() => explain.buffer(names)}>{gap(isShort, budget, estimate)}</Calc>
    </td>
    <td>
      <Calc of={() => explain.budget(names)}>{dollars(budget)}</Calc>
    </td>
  </>
);

const varianceText = (share) => {
  if (share == null) return 'New';
  return share > 0.005 ? `+${Math.round(share * 100)}%` : 'None';
};

function Owner({ name, kind, owner, owners, onOwner }) {
  if (!onOwner) return <small>{owner}</small>;
  return (
    <select
      className="owner"
      aria-label={`Group for ${name}`}
      value={owner}
      onChange={(event) => onOwner(name, event.target.value)}
    >
      {[...owners, SHARED].map((option) => (
        <option key={option} value={option}>
          {kind === 'new' && option === SHARED ? 'No group' : option}
        </option>
      ))}
    </select>
  );
}
