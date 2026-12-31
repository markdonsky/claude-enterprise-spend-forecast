import { SOURCES } from '../../data/costSources.js';
import { count, dollars, dollarsAndCents } from '../../lib/format.js';
import { sum } from '../../lib/math.js';
import { spendInMonth } from '../../model/actuals.js';
import { agentSpendInMonth } from '../../model/forecast.js';
import { monthName, rangeLabel, yearOf } from '../../model/time.js';

const Link = ({ source, link }) =>
  link && (
    <a href={link} target="_blank" rel="noreferrer">
      {source}
    </a>
  );

const shortMonth = (month) => `${monthName(month).slice(0, 3)} ${yearOf(month)}`;

/** Actual usage, one month to a row, closed until someone wants to check it. */
function DataTable({ title = 'View data', range, columns, rows, total, note }) {
  return (
    <details className="monthly-data num">
      <summary>
        {title}: {range}
      </summary>
      <table>
        <thead>
          <tr>
            {['Month', ...columns].map((title) => (
              <th key={title} scope="col">
                {title}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map(([label, ...cells]) => (
            <tr key={label}>
              <th scope="row">{label}</th>
              {cells.map((cell, i) => (
                <td key={i}>{cell}</td>
              ))}
            </tr>
          ))}
        </tbody>
        {total && (
          <tfoot>
            <tr>
              <th scope="row">Total</th>
              {total.map((cell, i) => (
                <td key={i}>{cell}</td>
              ))}
            </tr>
          </tfoot>
        )}
      </table>
      {note && <p>{note}</p>}
    </details>
  );
}

/** What one agent or one group used each month. */
function MonthlyData({ rows, total, items, range }) {
  const isPeople = items === 'people';
  const cells = ({ amount, cost }) => [
    count(amount),
    dollars(cost),
    amount ? dollarsAndCents(cost / amount) : '–',
  ];
  return (
    <DataTable
      range={range}
      columns={[
        isPeople ? 'People' : `${items[0].toUpperCase()}${items.slice(1)}`,
        isPeople ? 'Usage' : 'Cost',
        isPeople ? 'Per person' : 'Average',
      ]}
      rows={rows.map((row) => [shortMonth(row.month), ...cells(row)])}
      total={total && rows.length > 1 && cells(total)}
      note={isPeople && 'Doesn’t include seat fees.'}
    />
  );
}

/** Everything an organization spent, month by month. */
export function PastUsage({ company }) {
  const { past, lastActual } = company;
  const first = lastActual - past.length + 1;
  return (
    <DataTable
      title="View past usage"
      range={rangeLabel(first, lastActual)}
      columns={['People', 'Agents', 'People spend', 'Agent spend', 'Total']}
      rows={past.map((month, i) => {
        const [total, agents] = [spendInMonth(month), agentSpendInMonth(month)];
        return [
          shortMonth(first + i),
          count(sum(Object.values(month.groups).map(({ users }) => users))),
          count(Object.values(month.agents).filter(({ cost }) => cost > 0).length),
          dollars(total - agents),
          dollars(agents),
          dollars(total),
        ];
      })}
      note="People spend includes seat fees."
    />
  );
}

/** What the recent trends are measured from. */
export const TrendData = ({ rows, range }) => (
  <DataTable
    range={range}
    columns={['Usage per person']}
    rows={rows.map(({ month, perPerson }) => [shortMonth(month), dollarsAndCents(perPerson)])}
    note="Doesn’t include seat fees."
  />
);

/** Each active agent's cost when the recent trend starts, or when it started, and now. */
export const AgentTrendData = ({ rows, range, first }) => (
  <details className="monthly-data num">
    <summary>View data: {range}</summary>
    <table>
      <thead>
        <tr>
          <th scope="col">Agent</th>
          <th scope="col">First month</th>
          <th scope="col">Cost then</th>
          <th scope="col">Cost now</th>
        </tr>
      </thead>
      <tbody>
        {rows.map(({ name, from, first: then, last }) => (
          <tr key={name}>
            <th scope="row">{name}</th>
            <td>{from === first ? shortMonth(from) : `Started ${shortMonth(from)}`}</td>
            <td>{dollars(then)}</td>
            <td>{dollars(last)}</td>
          </tr>
        ))}
      </tbody>
      <tfoot>
        <tr>
          <th scope="row">Total</th>
          <td />
          <td>{dollars(sum(rows.map(({ first: then }) => then)))}</td>
          <td>{dollars(sum(rows.map(({ last }) => last)))}</td>
        </tr>
      </tfoot>
    </table>
  </details>
);

/** Where a number comes from, in a line under it: "Estimate: $13 per day × 15 days of use a month." */
export const SourceNote = ({ kind, text, source, link, data, children }) => (
  <div className="source-note">
    <b>
      {SOURCES[kind]}
      {text && ':'}
    </b>{' '}
    {text} <Link {...{ source, link }} /> {children}
    {data && <MonthlyData {...data} />}
  </div>
);
