// A stand-in for the spend limit page that Claude already has, at Organization settings > Usage. Its
// parts follow Anthropic's help pages. What's new is the panel that fills it in from a budget.
import { difference, forecastDay, limitDay, listOf, sumOf } from '../../model/explain.js';
import Calc from '../shared/Calc.jsx';
import { useMemo, useState } from 'react';
import { dollars, plural } from '../../lib/format.js';
import { sum } from '../../lib/math.js';
import { NEW_AGENTS } from '../../data/agents.js';
import { NOT_STARTED, limitSchedule, stopDay, withLatest } from '../../model/budgets.js';
import { todayFor, monthLabel, monthName, monthsBetween } from '../../model/time.js';
import { MoreButton } from '../budget/ByGroupOrType.jsx';
import { NumberField, Segmented } from '../shared/ui.jsx';
import { copyText } from '../../lib/clipboard.js';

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
  const [shownAgents, setShownAgents] = useState(10);
  const [copied, setCopied] = useState(false);

  /** This month's limits as a list to paste, grouped by where each one is set. */
  const copyLimits = async () => {
    const line = ([label, value]) => `- ${label}: ${dollarsOrNone(value)}`;
    const text = [
      `Spend limits for ${monthLabel(month)}, from the ${name} budget`,
      '',
      'On Claude’s Usage page',
      ...(scope ? [] : [line(['Organization', limits.organization])]),
      ...Object.entries(limits.groups).map(line),
      ...Object.entries(limits.services).map(line),
      ...(Object.keys(limits.workspaces ?? {}).length
        ? [
            '',
            'In Claude Console, on each agent’s workspace',
            ...Object.entries(limits.workspaces).map(([label, value]) =>
              line([label === NEW_AGENTS ? NOT_STARTED : label, value]),
            ),
          ]
        : []),
    ].join('\n');
    if ((await copyText(text)) === false) return;
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const changeMonth = (part) => {
    setSaved(false);
    setDraft({ ...draft, months: { ...draft.months, [month]: { ...limits, ...part } } });
  };
  const change = (kind, key, value) => changeMonth({ [kind]: { ...limits[kind], [key]: value } });
  const save = () => {
    update({ spendLimits: draft });
    updateActive({
      limitsSetOn: todayFor(company).label,
      limitsCarried: budget.monthly.some((amount, i) => amount !== active.budget.monthly[i]),
      isNews: false,
    });
    setSaved(true);
  };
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
  const runsOut = (kind, row, from = limits) => {
    const limit = from[kind][row.name] ?? Infinity;
    const usual = stopDay(limit, row.expected);
    if (usual && usual <= EARLY)
      return { day: usual, parts: forecastDay(limit, row.expected, `day ${usual}`) };
    const busy = stopDay(limit, row.busy);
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
  // The organization's limit covers groups and services, not Claude Console, and stops all of them at once.
  const covered = [...mapped.groups, ...mapped.services];
  const organization = !scope &&
    limits.organization != null && {
      name: 'Your organization',
      expected: sum(covered.map((row) => row.expected)),
      busy: sum(covered.map((row) => row.busy)),
      isAssumed: covered.some((row) => row.isAssumed),
    };
  const orgLimits = { organization: { 'Your organization': limits.organization } };
  // The one that would run out first, whichever tab it's on. When it's a tie, the organization's limit stops
  // everyone, so it comes first.
  const first = [
    ...(organization
      ? [
          {
            row: organization,
            tab: null,
            isOrganization: true,
            ...runsOut('organization', organization, orgLimits),
          },
        ]
      : []),
    ...mapped.groups.map((row) => ({ row, tab: 'Groups', ...runsOut('groups', row) })),
    ...mapped.services.map((row) => ({ row, tab: 'Services', ...runsOut('services', row) })),
    ...mapped.inConsole.map((row) => ({ row, tab: 'Services', ...runsOut('workspaces', row) })),
  ]
    .filter(({ day }) => day)
    .sort((a, b) => a.day - b.day || b.isOrganization - a.isOrganization)[0];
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
      </div>
      <p className="stand-in-note">
        <b>A preview of Claude’s spend limits.</b> In the product, these limits would be set on
        Claude’s existing Usage page. This page shows what the approved budget would set up there.
      </p>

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
          <button type="button" className="button" onClick={copyLimits}>
            {copied ? 'Copied' : `Copy ${monthName(month)} limits`}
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
      {first?.isOrganization ? (
        <p className="runs-out num" role="status">
          <b>Your organization’s limit would stop everyone first,</b> around{' '}
          <Calc of={first.parts}>day {first.day}</Calc>
          {first.isBusy
            ? ' of a busy month'
            : `, because the usage it covers is forecast at ${dollars(first.row.expected)}`}
          . This assumes spend is even across the month. Agents in Claude Console have their own
          limits. To change it, see Organization spend limit below.
        </p>
      ) : (
        first && (
          <p className="runs-out num" role="status">
            <b>
              {first.row.name === NEW_AGENTS ? NOT_STARTED : first.row.name} would run out first,
            </b>{' '}
            around <Calc of={first.parts}>day {first.day}</Calc>
            {first.isBusy
              ? ' of a busy month'
              : `, because its forecast is ${dollars(first.row.expected)}`}
            . To change its limit, go to {first.tab} below.
          </p>
        )
      )}

      <section className="card num" aria-label="Organization spend limit">
        <div className="row">
          <div>
            <h2>Organization spend limit</h2>
            <p className="muted">
              The most your organization can spend per month. Set on Claude’s Usage page.
            </p>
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
          <div>
            <h2>Spend limits</h2>
            <p className="muted">Limits for each group and service, set on Claude’s Usage page.</p>
          </div>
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
            <Table headings={['Group', 'Monthly limit']}>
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
                </tr>
              ))}
            </Table>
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
