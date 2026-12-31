// Where the difference from the budget comes from: by department, or with people's groups and agents in separate
// tables. Each table sorts by any column, and selecting a row says what's behind it.
import { useMemo, useState } from 'react';
import { dollars } from '../../lib/format.js';
import { sum } from '../../lib/math.js';
import { budgetParts, difference, membersOf, trackedMonths } from '../../model/explain.js';
import { monthLabel } from '../../model/time.js';
import { trackParts } from '../../model/tracking.js';
import Calc from '../shared/Calc.jsx';

const VIEWS = [
  ['department', 'Department'],
  ['part', 'Group and agent'],
];

/** “$4,010 under,” “$54,508 over,” or “On budget.” */
const gapText = (gap) =>
  Math.abs(gap) < 0.5 ? 'On budget' : `${dollars(Math.abs(gap))} ${gap > 0 ? 'over' : 'under'}`;
const article = (word) => (/^[aeiou]/.test(word) ? 'an' : 'a');

/** Where the difference from the budget comes from: each department, or people's groups and agents apart. */
export default function TrackTable({ company, budget, result, isPartway, periods }) {
  const [view, setView] = useState('department');
  const parts = useMemo(() => trackParts({ company, budget, result }), [company, budget, result]);
  const explain = useMemo(() => budgetParts(budget), [budget]);
  // The word for where each row ends up: what was spent, or, partway, what it's heading for.
  const amountWord = isPartway ? 'Projected' : 'Actual';
  const departments = Object.entries(Object.groupBy(parts, ({ department }) => department)).map(
    ([name, members]) => ({
      key: name,
      name,
      budget: sum(members.map((row) => row.budget)),
      actual: sum(members.map((row) => row.actual)),
      projected: sum(members.map((row) => row.projected)),
      members,
      budgetCalc: () =>
        explain.budget(members.filter((row) => row.hasBudget).map((row) => row.name)),
      actualCalc: () => membersOf(members, 'actual'),
      projectedCalc: () => membersOf(members, isPartway ? 'projected' : 'actual'),
    }),
  );
  const rowsOf = (kind) =>
    parts
      .filter((row) => row.kind === kind)
      .map((row) => ({
        key: row.name,
        ...row,
        note: row.hasBudget ? null : 'Started after the budget was made',
        budgetCalc: row.hasBudget ? () => explain.budget([row.name]) : null,
        actualCalc: () => trackedMonths(row.byMonth, true),
        projectedCalc: () => trackedMonths(row.byMonth, !isPartway),
      }));
  const shared = { isPartway, amountWord, periods };
  return (
    <section className="card track-table" aria-label="Where the difference comes from">
      <div className="track-table-head">
        <h2>Where the difference comes from</h2>
        <div className="track-view">
          <span className="muted" id="track-view-label">
            View by
          </span>
          <div className="segmented" role="group" aria-labelledby="track-view-label">
            {VIEWS.map(([id, title]) => (
              <button key={id} type="button" aria-pressed={view === id} onClick={() => setView(id)}>
                {title}
              </button>
            ))}
          </div>
        </div>
      </div>
      {view === 'department' ? (
        <Sortable
          key="department"
          rows={departments}
          title="Department"
          item="department"
          {...shared}
        />
      ) : (
        <>
          <h3 className="track-part-title">People, by group</h3>
          <Sortable key="groups" rows={rowsOf('group')} title="Group" item="group" {...shared} />
          <h3 className="track-part-title">Agents</h3>
          <Sortable key="agents" rows={rowsOf('agent')} title="Agent" item="agent" {...shared} />
        </>
      )}
    </section>
  );
}

/** A table that sorts by any column. It starts with the largest difference over budget. */
function Sortable({ rows, title, item, isPartway, amountWord, periods }) {
  const [sort, setSort] = useState({ key: 'gap', isUp: false });
  const [chosen, setChosen] = useState(null);
  const valueOf = (row, key) =>
    key === 'name' ? row.name : key === 'gap' ? row.projected - row.budget : (row[key] ?? 0);
  const sorted = rows.toSorted((a, b) => {
    const [x, y] = [valueOf(a, sort.key), valueOf(b, sort.key)];
    const order = typeof x === 'string' ? x.localeCompare(y) : x - y;
    return sort.isUp ? order : -order;
  });
  const columns = [
    ['name', title],
    ['budget', 'Budget'],
    ...(isPartway ? [['actual', 'Actual so far']] : []),
    ['projected', amountWord],
    ['gap', 'Difference'],
  ];
  const head = (key, title) => {
    const isSorted = sort.key === key;
    return (
      <th
        key={key}
        className={key === 'actual' ? 'so-far' : undefined}
        aria-sort={isSorted ? (sort.isUp ? 'ascending' : 'descending') : 'none'}
      >
        <button
          type="button"
          className={`sort${isSorted ? ' is-sorted' : ''}`}
          onClick={() => setSort({ key, isUp: isSorted ? !sort.isUp : key === 'name' })}
        >
          {title}
          <span className="sort-arrow" aria-hidden="true">
            {isSorted ? (sort.isUp ? '↑' : '↓') : ''}
          </span>
        </button>
      </th>
    );
  };
  const shown = sorted.find(({ key }) => key === chosen);
  const total = {
    budget: sum(rows.map((row) => row.budget)),
    actual: sum(rows.map((row) => row.actual ?? 0)),
    projected: sum(rows.map((row) => row.projected)),
  };
  return (
    <>
      <div className="partway track-sortable num">
        <table>
          <thead>
            <tr>{columns.map(([key, title]) => head(key, title))}</tr>
          </thead>
          <tbody>
            {sorted.map((row) => {
              const gap = row.projected - row.budget;
              const isChosen = row.key === chosen;
              return (
                <tr key={row.key} className={isChosen ? 'is-chosen' : ''}>
                  <td>
                    <button
                      type="button"
                      className="link"
                      aria-expanded={isChosen}
                      onClick={() => setChosen(isChosen ? null : row.key)}
                    >
                      {row.name}
                    </button>
                    {row.note && <small>{row.note}</small>}
                  </td>
                  <td>
                    {row.budget ? <Calc of={row.budgetCalc}>{dollars(row.budget)}</Calc> : 'None'}
                  </td>
                  {isPartway && (
                    <td className="so-far">
                      <Calc of={row.actualCalc}>{dollars(row.actual)}</Calc>
                    </td>
                  )}
                  <td>
                    <Calc of={row.projectedCalc}>{dollars(row.projected)}</Calc>
                  </td>
                  <td className={gap > 0.5 ? 'over' : ''}>
                    <Calc of={difference(amountWord, row.projected, 'Budget', row.budget)}>
                      {gapText(gap)}
                    </Calc>
                  </td>
                </tr>
              );
            })}
            <tr className="total">
              <td>Total</td>
              <td>
                <Calc of={() => membersOf(rows, 'budget')}>{dollars(total.budget)}</Calc>
              </td>
              {isPartway && (
                <td className="so-far">
                  <Calc of={() => membersOf(rows, 'actual')}>{dollars(total.actual)}</Calc>
                </td>
              )}
              <td>
                <Calc of={() => membersOf(rows, 'projected')}>{dollars(total.projected)}</Calc>
              </td>
              <td className={total.projected - total.budget > 0.5 ? 'over' : ''}>
                <Calc of={difference(amountWord, total.projected, 'Budget', total.budget)}>
                  {gapText(total.projected - total.budget)}
                </Calc>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      {!shown && (
        <p className="muted track-hint">
          Select {article(item)} {item} to see{' '}
          {item === 'department' ? 'what’s behind it' : 'why it differed'}.
        </p>
      )}
      {shown && <Behind row={shown} {...{ amountWord, periods }} />}
    </>
  );
}

/**
 * What's behind one row: a department's groups and agents, each against its budget, or a group's or agent's months,
 * each against what the forecast expected, with the reason it differed.
 */
function Behind({ row, amountWord, periods }) {
  if (row.members)
    return (
      <div className="reasons num" aria-live="polite">
        <h3>{row.name}: its groups and agents</h3>
        {row.members
          .toSorted((a, b) => b.projected - b.budget - (a.projected - a.budget))
          .map((member) => (
            <div key={member.name} className="input-row">
              <div>
                <span>{member.name}</span>
                <small>
                  {member.kind === 'group' ? 'Group' : 'Agent'}, {amountWord.toLowerCase()}{' '}
                  {dollars(member.projected)} of a {dollars(member.budget)} budget
                </small>
              </div>
              <span className={member.projected - member.budget > 0.5 ? 'over' : ''}>
                <Calc of={difference(amountWord, member.projected, 'Budget', member.budget)}>
                  {gapText(member.projected - member.budget)}
                </Calc>
              </span>
            </div>
          ))}
      </div>
    );
  return (
    <div className="reasons num" aria-live="polite">
      <h3>Why {row.name} differed from its forecast</h3>
      {row.byMonth.map(({ month, isActual, amount }) => {
        const reason = periods
          .find(({ id }) => id === month)
          ?.comparison?.reasons.find(({ name }) => name === row.name);
        return (
          <div key={month} className="input-row">
            <div>
              <span>{monthLabel(month)}</span>
              <small>
                {!isActual
                  ? 'This month hasn’t ended, so this is its forecast.'
                  : reason
                    ? reason.plain
                    : row.hasBudget
                      ? 'No forecast to compare, because the budget was made after this month.'
                      : 'Started after the budget was made.'}
              </small>
            </div>
            <span>
              {isActual && reason && Math.abs(reason.effect) >= 1 ? (
                <Calc of={difference('Actual', reason.actual, 'Forecast', reason.forecast)}>
                  {dollars(Math.abs(reason.effect))} {reason.effect > 0 ? 'more' : 'less'}
                </Calc>
              ) : (
                <Calc of={trackedMonths([{ month, isActual, amount }])}>{dollars(amount)}</Calc>
              )}
            </span>
          </div>
        );
      })}
    </div>
  );
}
