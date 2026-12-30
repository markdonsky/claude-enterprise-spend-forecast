// A stand-in for the spend limit page that Claude already has, at Organization settings > Usage. Its
// parts follow Anthropic's help pages. What's new is the panel that fills it in from a budget.
import { difference, forecastDay, limitDay, listOf, sumOf } from '../../model/explain.js';
import Calc from '../shared/Calc.jsx';
import { useMemo, useState } from 'react';
import { count, dollars, plural } from '../../lib/format.js';
import { sum } from '../../lib/math.js';
import { NEW_AGENTS } from '../../data/agents.js';
import {
  NOT_STARTED,
  limitSchedule,
  stopDay,
  withLatest,
  usersStopped,
} from '../../model/budgets.js';
import { todayFor, monthLabel, monthsBetween } from '../../model/time.js';
import { MoreButton } from '../budget/ByGroupOrType.jsx';
import { NumberField, Segmented } from '../shared/ui.jsx';

// Claude's limits reset each month, so each month has its own. Member limits are the same all year.
export const NO_LIMITS = { months: {}, members: {} };
const EMPTY_MONTH = { organization: null, groups: {}, services: {} };
const TABS = [
  { id: 'groups', label: 'Groups' },
  { id: 'services', label: 'Services' },
];
const SEARCH_ABOVE = 20;
const EARLY = 25; // a limit that runs out later than this day is close enough to the end of the month

export default function SpendLimitsPage({
  company,
  state,
  active,
  view,
  budget: approved,
  update,
  updateActive,
  onBack,
}) {
  const { spendLimits } = state;
  const { plan, scope, name } = active;
  const budget = useMemo(() => withLatest(approved, view.parts), [approved, view.parts]);
  const { result } = view;
  // A finished month's limits can't change.
  const months = monthsBetween(budget.from, budget.to).filter((m) => m > company.lastActual);
  const [month, setMonth] = useState(months[0]);
  const schedule = useMemo(() => limitSchedule({ budget, scope }), [budget, scope]);
  const mapped = schedule[month];
  // How this month's budget differs from the one that was approved.
  const moved = budget.monthly[month - budget.from] - active.budget.monthly[month - budget.from];
  const [draft, setDraft] = useState(() => fillIn(spendLimits, schedule));
  const limits = draft.months[month];
  const before = spendLimits.months[month] ?? EMPTY_MONTH;
  const [tab, setTab] = useState('groups');
  const [search, setSearch] = useState('');
  const [saved, setSaved] = useState(false);
  const [hasMembers, setHasMembers] = useState(Object.values(spendLimits.members).some(Boolean));
  const [shownAgents, setShownAgents] = useState(10);

  const changeMonth = (part) => {
    setSaved(false);
    setDraft({ ...draft, months: { ...draft.months, [month]: { ...limits, ...part } } });
  };
  const change = (kind, key, value) => changeMonth({ [kind]: { ...limits[kind], [key]: value } });
  const changeMember = (group, value) => {
    setSaved(false);
    setDraft({ ...draft, members: { ...draft.members, [group]: value } });
  };
  const save = () => {
    update({ spendLimits: draft });
    updateActive({
      limitsSetOn: todayFor(company).label,
      limitsCarried: budget.monthly.some((amount, i) => amount !== active.budget.monthly[i]),
      isNews: false,
    });
    setSaved(true);
  };
  const members = (group) =>
    usersStopped(company, plan, group, result.groups[group], month, draft.members[group]);
  const reached = (kind, row) => stopDay(limits[kind][row.name] ?? Infinity, row.busy);
  const groups = mapped.groups.filter((row) =>
    row.name.toLowerCase().includes(search.trim().toLowerCase()),
  );

  /** Everything this page can limit, in one month. */
  const limitParts = () =>
    listOf(
      Object.entries({ ...limits.groups, ...limits.services }).map(([label, value]) => ({
        label,
        value,
      })),
    );
  const total = sum(Object.values(limits.groups)) + sum(Object.values(limits.services));
  const isTooLow = !scope && limits.organization != null && limits.organization < total;
  /** When a limit would run out, if that's early enough to matter: at the forecast, or only in a busy month. */
  const runsOut = (kind, row) => {
    const limit = limits[kind][row.name] ?? Infinity;
    const usual = stopDay(limit, row.expected);
    if (usual && usual <= EARLY)
      return { day: usual, parts: forecastDay(limit, row.expected, `day ${usual}`) };
    const busy = reached(kind, row);
    if (!busy || busy > EARLY) return null;
    return {
      day: busy,
      isBusy: true,
      parts: limitDay(limit, row.busy, `day ${busy}`, row.isAssumed),
    };
  };
  const busyNote = (kind, row) => {
    const found = runsOut(kind, row);
    return (
      found && (
        <small className="block">
          {found.isBusy ? 'In a busy month' : `At its ${dollars(row.expected)} forecast`}, this
          would run out around <Calc of={found.parts}>day {found.day}</Calc>
        </small>
      )
    );
  };
  // The one that would run out first, whichever tab it's on.
  const first = [
    ...mapped.groups.map((row) => ({ row, tab: 'Groups', ...runsOut('groups', row) })),
    ...mapped.services.map((row) => ({ row, tab: 'Services', ...runsOut('services', row) })),
    ...mapped.inConsole.map((row) => ({ row, tab: 'Services', ...runsOut('workspaces', row) })),
  ]
    .filter(({ day }) => day)
    .sort((a, b) => a.day - b.day)[0];
  const nowNote = (kind, row) =>
    before[kind]?.[row.name] != null &&
    before[kind][row.name] !== limits[kind][row.name] && (
      <small className="block">Now {dollars(before[kind][row.name])}</small>
    );
  return (
    <>
      <div className="row">
        <button type="button" className="link" onClick={onBack}>
          ← Back to {name}
        </button>
        <p className="muted small stand-in">This stands in for Claude’s existing Usage page.</p>
      </div>

      <section className="card import num" aria-label="From the approved budget">
        <div>
          <b>{saved ? 'Limits saved' : `Suggested limits for ${name}`}</b>
          <p>
            {saved
              ? `Claude stops when a limit is reached, and starts again the next month.`
              : `These come from the approved budget. Change any you like, then save. When a limit is reached, Claude stops until the next month.`}
          </p>
        </div>
        <div className="fields">
          <button type="button" className="button primary" disabled={saved} onClick={save}>
            {saved ? 'Saved' : 'Save limits'}
          </button>
          {!saved && (
            <button type="button" className="button" onClick={onBack}>
              Cancel
            </button>
          )}
        </div>
      </section>

      <div className="row">
        <label className="field">
          Limits for
          <select value={month} onChange={(event) => setMonth(Number(event.target.value))}>
            {months.map((option) => (
              <option key={option} value={option}>
                {monthLabel(option)}
              </option>
            ))}
          </select>
        </label>
        {Math.abs(moved) >= 1 && (
          <p className="num">
            <Calc
              of={difference(
                'Suggested for this month',
                budget.monthly[month - budget.from],
                'Approved for this month',
                active.budget.monthly[month - budget.from],
              )}
            >
              {moved > 0 ? 'Raised' : 'Lowered'} by {dollars(Math.abs(moved))}
            </Calc>
            {moved > 0
              ? ', using budget that wasn’t spent in earlier months.'
              : ', because spend is over budget so far.'}
          </p>
        )}
      </div>
      {first && (
        <p className="runs-out num" role="status">
          <b>{first.row.name === NEW_AGENTS ? NOT_STARTED : first.row.name} would run out first,</b>{' '}
          around <Calc of={first.parts}>day {first.day}</Calc>
          {first.isBusy
            ? ' of a busy month'
            : `, because its forecast is ${dollars(first.row.expected)}`}
          . To change its limit, go to {first.tab} below.
        </p>
      )}

      <section className="card num" aria-label="Organization spend limit">
        <div className="row">
          <div>
            <h2>Organization spend limit</h2>
            <p className="muted">The most your organization can spend per month.</p>
          </div>
          {scope ? (
            <span>
              {dollarsOrNone(limits.organization)}
              <small className="block">
                Not changed, because this budget covers {plural(scope.length, 'group')}
              </small>
            </span>
          ) : (
            <div>
              <NumberField
                waitUntilDone
                aria-label="Organization spend limit"
                className="limit"
                value={limits.organization ?? 0}
                format={dollars}
                onChange={(value) => changeMonth({ organization: Math.round(value) })}
              />
              <ResetLimit
                label="Organization spend limit"
                value={limits.organization}
                suggested={mapped.organization}
                onReset={(organization) => changeMonth({ organization })}
              />
            </div>
          )}
        </div>
        {isTooLow && (
          <p className="limit-warning" role="status">
            <span>
              This is less than the group and service limits below, which total{' '}
              <Calc of={limitParts}>{dollars(total)}</Calc>. Everyone would stop at{' '}
              {dollars(limits.organization)}, even if their own limit is higher.
            </span>
            <button
              type="button"
              className="link"
              onClick={() => changeMonth({ organization: total })}
            >
              Raise to {dollars(total)}
            </button>
          </p>
        )}
      </section>

      <section className="card" aria-label="Spend limits">
        <div className="row">
          <h2>Spend limits</h2>
          <Segmented label="Kind of limit" options={TABS} value={tab} onChange={setTab} />
        </div>
        {tab === 'groups' ? (
          <>
            {mapped.groups.length > SEARCH_ABOVE && (
              <input
                type="text"
                className="search"
                placeholder="Search groups"
                aria-label="Search groups"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
            )}
            <Table
              headings={[
                'Group',
                'Monthly limit',
                ...(hasMembers ? ['Limit for each person'] : []),
              ]}
            >
              {groups.map((row) => (
                <tr key={row.name}>
                  <td>
                    {row.name}
                    {busyNote('groups', row)}
                  </td>
                  <td>
                    <Limit
                      label={`Monthly limit for ${row.name}`}
                      row={row}
                      value={limits.groups[row.name]}
                      onChange={(value) => change('groups', row.name, value)}
                    />
                    {nowNote('groups', row)}
                  </td>
                  {hasMembers && (
                    <td>
                      <OptionalAmount
                        label={`Limit for each person in ${row.name}`}
                        value={draft.members[row.name]}
                        onChange={(value) => changeMember(row.name, value)}
                      />
                      {draft.members[row.name] && (
                        <small className="block">
                          Would stop {count(members(row.name))} of{' '}
                          {plural(row.users, 'person', 'people')}
                        </small>
                      )}
                    </td>
                  )}
                </tr>
              ))}
            </Table>
            {!hasMembers && (
              <button type="button" className="link" onClick={() => setHasMembers(true)}>
                Add a limit for each person
              </button>
            )}
          </>
        ) : (
          <>
            {mapped.services.length > 0 && (
              <Table headings={['Service', 'Monthly limit']}>
                {mapped.services.map((row) => (
                  <tr key={row.name}>
                    <td>
                      {row.name}
                      {row.agent !== row.name && (
                        <small className="block">Part of {row.agent}</small>
                      )}
                      {busyNote('services', row)}
                    </td>
                    <td>
                      <Limit
                        label={`Limit for ${row.name}`}
                        row={row}
                        value={limits.services[row.name]}
                        onChange={(value) => change('services', row.name, value)}
                      />
                      {nowNote('services', row)}
                    </td>
                  </tr>
                ))}
              </Table>
            )}
            {mapped.inConsole.length > 0 && (
              <>
                <h3>Set in Claude Console</h3>
                <p className="muted">
                  Agents your organization built have their limits in Claude Console. Set these
                  amounts on each agent’s workspace.
                </p>
                <Table headings={['Agent', 'Monthly limit']}>
                  {mapped.inConsole.slice(0, shownAgents).map((row) => (
                    <tr key={row.name}>
                      <td>
                        {row.name === NEW_AGENTS ? NOT_STARTED : row.name}
                        {busyNote('workspaces', row)}
                      </td>
                      <td>
                        <Limit
                          label={`Workspace limit for ${row.name}`}
                          row={row}
                          value={limits.workspaces[row.name]}
                          onChange={(value) => change('workspaces', row.name, value)}
                        />
                      </td>
                    </tr>
                  ))}
                </Table>
                {mapped.inConsole.length > shownAgents && (
                  <MoreButton
                    left={mapped.inConsole.length - shownAgents}
                    onClick={() => setShownAgents(shownAgents + 50)}
                  />
                )}
              </>
            )}
          </>
        )}
      </section>
    </>
  );
}

/** Limits already saved, with the budget's amounts in place. Others stay the same. */
function fillIn({ months, members }, schedule) {
  const amounts = (rows) => Object.fromEntries(rows.map((row) => [row.name, row.suggested]));
  const filled = Object.entries(schedule).map(
    ([month, { organization, groups, services, inConsole }]) => {
      const now = months[month] ?? EMPTY_MONTH;
      return [
        month,
        {
          organization: organization ?? now.organization,
          groups: { ...now.groups, ...amounts(groups) },
          services: { ...now.services, ...amounts(services) },
          workspaces: { ...now.workspaces, ...amounts(inConsole) },
        },
      ];
    },
  );
  return { months: { ...months, ...Object.fromEntries(filled) }, members };
}

/** Where a suggested limit comes from. Once someone changes it, only the suggestion is left to show. */
function suggestedLimit({ expected, suggested }, value) {
  const parts = sumOf([
    { label: 'Forecast for this month', value: expected },
    {
      label: suggested < expected ? 'Less than the forecast' : 'Buffer',
      value: suggested - expected,
    },
  ]);
  if (value === suggested) return { ...parts, label: 'Limit' };
  return { ...parts, label: 'Suggested limit', note: 'You changed this limit.' };
}

/** One limit, with a way back to the budget's amount after someone changes it. */
const Limit = ({ label, row, value, onChange }) => (
  <>
    <Calc quiet of={() => suggestedLimit(row, value)}>
      <NumberField
        waitUntilDone
        aria-label={label}
        value={value}
        format={dollars}
        onChange={(amount) => onChange(Math.round(amount))}
      />
    </Calc>
    <ResetLimit {...{ label, value }} suggested={row.suggested} onReset={onChange} />
  </>
);
const ResetLimit = ({ label, value, suggested, onReset }) =>
  suggested != null &&
  value !== suggested && (
    <button
      type="button"
      className="link reset-limit"
      aria-label={`Reset to ${dollars(suggested)}: ${label}`}
      onClick={() => onReset(suggested)}
    >
      Reset to {dollars(suggested)}
    </button>
  );

const dollarsOrNone = (value) => (value == null ? 'No limit' : dollars(value));

const Table = ({ headings, children }) => (
  <div className="table-scroll">
    <table className="num limits">
      <thead>
        <tr>
          {headings.map((heading) => (
            <th key={heading}>{heading}</th>
          ))}
        </tr>
      </thead>
      <tbody>{children}</tbody>
    </table>
  </div>
);

/** Empty means no limit. */
function OptionalAmount({ label, value, onChange }) {
  const [draft, setDraft] = useState(null);
  const save = () => {
    if (draft !== null) onChange(parseInt(draft.replace(/[^\d]/g, ''), 10) || null);
    setDraft(null);
  };
  return (
    <input
      type="text"
      inputMode="numeric"
      aria-label={label}
      placeholder="No limit"
      value={draft ?? (value ? dollars(value) : '')}
      onChange={(event) => setDraft(event.target.value)}
      onKeyDown={(event) => event.key === 'Enter' && event.currentTarget.blur()}
      onBlur={save}
    />
  );
}
