// Where the forecast comes from: every group and agent, as two views of the same numbers.
import { forecastParts, listOf, sharePercent } from '../../model/explain.js';
import Calc from '../shared/Calc.jsx';
import { useMemo, useState } from 'react';
import { NEW_AGENTS } from '../../data/agents.js';
import { count, dollars, signedDollars } from '../../lib/format.js';
import { sum } from '../../lib/math.js';
import { arrangeParts, typeOf } from '../../model/budgets.js';
import { sharesOf } from '../../model/mix.js';
import { latestSpend } from '../../model/breakdown.js';
import { monthLabel, periodMonths } from '../../model/time.js';
import {
  MoreButton,
  SectionButton,
  ViewSwitch,
  useMore,
  useSections,
} from '../budget/ByGroupOrType.jsx';

const SEARCH_ABOVE = 20;
const HEAVY = 2; // the third type of user
const COLUMNS = [
  { id: 'label', label: 'Name' },
  { id: 'users', label: 'People' },
  { id: 'power', label: 'Heavy users' },
  { id: 'spend', label: 'Forecast' },
  { id: 'change', label: '' }, // compared with the latest month
];

export default function SpendTable({
  company,
  plan,
  period,
  result,
  weights,
  parts,
  group,
  onOpen,
}) {
  const [view, setView] = useState('group');
  const [sort, setSort] = useState({ by: 'spend', down: true });
  const [search, setSearch] = useState('');
  const query = search.trim().toLowerCase();
  const { isOpen, toggle } = useSections(parts.length, Boolean(query));
  const { take, left, more } = useMore();
  const [first, last] = periodMonths(period);
  const months = last - first + 1;
  // With no history, there's no earlier usage to compare with.
  const changeLabel = `Compared with ${monthLabel(company.lastActual)}’s level`;
  const columns = COLUMNS.filter(({ id }) => id !== 'change' || !company.isNew);

  const rows = useMemo(
    () =>
      parts.map((part) => {
        const isGroup = part.kind === 'group';
        const users = isGroup ? result.groups[part.name].users[last] : 0;
        return {
          ...part,
          users,
          power: isGroup
            ? Math.round((users * sharesOf(company, plan, part.name, 'split')[HEAVY]) / 100)
            : 0,
          spend: part.forecast,
          change: part.forecast - (company.isNew ? 0 : latestSpend(company, part.name)) * months,
        };
      }),
    [company, plan, result, parts, last, months],
  );
  const explain = forecastParts({ company, plan, result, weights });
  const everyone = sum(rows.map(({ users }) => users));
  const heavy = sum(rows.map(({ power }) => power));
  /** What a total, a heading, or a row is made of. */
  const partsOf = (items) => ({
    spend:
      items.length > 1
        ? listOf(
            items.map(({ name, spend }) => ({
              label: name === NEW_AGENTS ? 'Likely agents' : name,
              value: spend,
            })),
          )
        : () => explain.part(items[0].name),
    change: () =>
      explain.change(
        items.map(({ name }) => name),
        sum(items.map(({ change }) => change)),
      ),
  });
  const addUp = (items) =>
    Object.fromEntries(
      ['users', 'power', 'spend', 'change'].map((id) => [id, sum(items.map((item) => item[id]))]),
    );
  const compare = (a, b) =>
    (sort.down ? -1 : 1) *
    (sort.by === 'label' ? a.label.localeCompare(b.label) : a[sort.by] - b[sort.by]);
  const sections = arrangeParts(rows, view)
    .map(({ title, items }) => ({
      title,
      label: title,
      ...addUp(items),
      parts: partsOf(items),
      items: items
        .filter(
          ({ name }) => name.toLowerCase().includes(query) || title.toLowerCase().includes(query),
        )
        .sort(compare),
    }))
    .filter(({ items }) => items.length)
    .sort(view === 'group' ? compare : () => 0);
  const sortBy = (id) => setSort({ by: id, down: sort.by === id ? !sort.down : id !== 'label' });

  return (
    <section className="card" aria-label="Spend by group and agent">
      <div className="row">
        <h2>Spend by group and agent</h2>
        <div className="fields">
          {parts.length > SEARCH_ABOVE && (
            <input
              type="text"
              className="search"
              placeholder="Search groups and agents"
              aria-label="Search groups and agents"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          )}
          <ViewSwitch view={view} onView={setView} />
        </div>
      </div>
      <p className="muted">Select a group or agent to edit it.</p>
      {company.isNew && heavy > 0 && (
        <p className="muted">
          There’s no usage yet, so heavy users are estimated. This assumes about{' '}
          <Calc of={heavyUsers({ users: everyone, power: heavy }, true)}>
            {sharePercent(heavy / everyone)}
          </Calc>{' '}
          of people will use Claude heavily, like the sample organization. The forecast doesn’t
          depend on this number.
        </p>
      )}
      <div className="table-scroll">
        <table className="num sections">
          <thead>
            <tr>
              {columns.map(({ id, label }) => (
                <th
                  key={id}
                  aria-sort={sort.by === id ? (sort.down ? 'descending' : 'ascending') : undefined}
                >
                  <button
                    type="button"
                    className={id === 'power' && company.isNew ? 'wraps' : undefined}
                    onClick={() => sortBy(id)}
                  >
                    {id === 'change'
                      ? changeLabel
                      : id === 'power' && company.isNew
                        ? 'Heavy users (estimated)'
                        : label}
                    {sort.by === id && (sort.down ? ' ↓' : ' ↑')}
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          {!query && (
            <tbody>
              <tr className="everyone">
                <td>Total forecast</td>
                <Numbers row={{ ...addUp(rows), parts: partsOf(rows) }} isNew={company.isNew} />
              </tr>
            </tbody>
          )}
          {sections.map((section) => (
            <tbody key={section.title}>
              <tr className="heading">
                <td>
                  <SectionButton
                    title={section.title}
                    open={isOpen(section.title)}
                    onToggle={() => toggle(section.title)}
                  />
                </td>
                <Numbers row={section} isNew={company.isNew} />
              </tr>
              {isOpen(section.title) &&
                take(section.title, section.items).map((row) => (
                  <tr key={row.name} className={row.name === group ? 'chosen' : ''}>
                    <td>
                      <button
                        type="button"
                        className="link"
                        onClick={() =>
                          onOpen(
                            row.kind === 'group' ? 'group' : row.kind === 'new' ? 'new' : 'agent',
                            row.name,
                          )
                        }
                      >
                        {row.label}
                      </button>
                      {row.kind === 'custom' && view === 'group' && <small>{typeOf(row)}</small>}
                      {!['group', 'new'].includes(row.kind) && view === 'type' && (
                        <small>{row.owner}</small>
                      )}
                    </td>
                    <Numbers row={{ ...row, parts: partsOf([row]) }} isNew={company.isNew} />
                  </tr>
                ))}
              {isOpen(section.title) && left(section.title, section.items) > 0 && (
                <tr>
                  <td colSpan={columns.length}>
                    <MoreButton
                      left={left(section.title, section.items)}
                      onClick={() => more(section.title)}
                    />
                  </td>
                </tr>
              )}
            </tbody>
          ))}
          {!sections.length && (
            <tbody>
              <tr>
                <td colSpan={columns.length} className="muted">
                  No matches
                </td>
              </tr>
            </tbody>
          )}
        </table>
      </div>
    </section>
  );
}

const heavyUsers = ({ users, power }, isNew) => ({
  lines: [
    { label: 'People', value: count(users) },
    { label: 'Share who are heavy users', value: sharePercent(power / users) },
  ],
  result: count(power),
  label: isNew ? 'Heavy users (estimated)' : 'Heavy users',
  note: isNew
    ? 'An estimate, because there’s no usage yet. The share comes from the made-up sample organization.'
    : undefined,
});

function Numbers({ row, isNew }) {
  const same = Math.abs(row.change) < 0.5;
  return (
    <>
      <td>{row.users ? count(row.users) : ''}</td>
      <td>{row.users ? <Calc of={heavyUsers(row, isNew)}>{count(row.power)}</Calc> : ''}</td>
      <td>
        <Calc of={row.parts.spend}>{dollars(row.spend)}</Calc>
      </td>
      {!isNew && (
        <td className={same ? 'muted' : ''}>
          {same ? 'No change' : <Calc of={row.parts.change}>{signedDollars(row.change)}</Calc>}
        </td>
      )}
    </>
  );
}
