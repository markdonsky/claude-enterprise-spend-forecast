// What a forecast is made of. The rows are the same for every company. Selecting a row opens it in the drawer.
import {
  difference,
  forecastParts,
  growth,
  likelyStarts,
  perPerson as perPersonParts,
} from '../../model/explain.js';
import Calc from '../shared/Calc.jsx';
import { percent } from '../shared/Choose.jsx';
import { count, dollarsAndCents, plural, signedDollars } from '../../lib/format.js';
import { changesByRow } from '../../model/drivers.js';
import { sum } from '../../lib/math.js';
import { expectedStarts, jumpIn, ownCostReady } from '../../model/agentPlan.js';
import { agentRows, rate, typicalUse } from '../../model/breakdown.js';
import { EVERYONE, SEAT_FEE } from '../../model/constants.js';
import { growthRate } from '../../model/growth.js';
import { listEdits } from '../../model/edits.js';
import { usersToday } from '../../model/people.js';
import { plannedAgents } from '../../model/rollout.js';
import { monthName, monthsBetween, totalFor } from '../../model/time.js';
import { SpendRows } from './SpendRows.jsx';

/** "1,000 people, growing to 1,100 by June, at $20 per month" */
export function seatWords(company, plan, result) {
  const [first, last] = plan.span;
  // People can join over the forecast, so the number of seats isn't always the same.
  const seats = monthsBetween(first, last).map((month) =>
    Math.round(result.seatFees[month] / SEAT_FEE),
  );
  const before = company.isNew ? seats[0] : usersToday(company, plan, EVERYONE);
  const after = seats.at(-1);
  if (seats.every((value) => value === after))
    return `${plural(after, 'person', 'people')} × $${SEAT_FEE} per month`;
  if (before === after)
    return `${count(Math.min(...seats))} to ${count(Math.max(...seats))} people, at $${SEAT_FEE} per month`;
  return `${count(before)} people, ${after > before ? 'growing' : 'falling'} to ${count(after)} by ${monthName(last)}, at $${SEAT_FEE} per month`;
}

/**
 * A forecast's key assumptions in a few short lines, for the tooltip on its name in the list:
 * { people: [line], agents: [line], changes: [title] }.
 */
export function forecastSummary(company, plan, result) {
  const active = Object.keys(company.agents);
  const planned = plannedAgents(plan);
  const starts = company.isNew ? 0 : expectedStarts(company, plan);
  const until = monthName(plan.span[1]);
  const seats = seatWords(company, plan, result).replace(/, at \$\d+ per month$|\s×.*$/, '');
  const people = [
    seats,
    company.isNew
      ? typicalUse(company, plan).replace(/^Estimate: /, 'About ')
      : `Usage per person ${rate(growthRate(company, plan, 'people'))}`,
  ];
  const later = planned.length
    ? `${count(planned.length)} planned${starts ? `, and about ${count(starts)} more likely by ${until}` : ''}`
    : starts
      ? `About ${count(starts)} likely by ${until}`
      : null;
  const agents = [
    active.length
      ? `${plural(active.length, 'agent')} active, usage ${rate(growthRate(company, plan, 'agents'))}`
      : null,
    later && `New: ${later}`,
  ].filter(Boolean);
  return {
    people,
    agents: agents.length ? agents : ['None yet'],
    changes: listEdits(company, plan).map(({ title }) => title),
  };
}

export default function Rows({ company, plan, result, weights, place, onOpen, changes }) {
  const byRow =
    changes?.rows.length > 0 ? changesByRow(company, result, changes.beforeResult, weights) : null;
  const spend = (list) => totalFor(list, weights);
  const explain = forecastParts({ company, plan, result, weights });
  const seats = spend(result.seatFees);
  const usage = spend(result.userSpend);
  const agents = spend(result.agentSpend);
  const expected = agentRows(company).expected(result, weights);
  const active = Object.keys(company.agents);
  const planned = plannedAgents(plan);
  const latest = company.isNew ? null : company.past.at(-1).groups;
  const latestUsage =
    latest && sum(Object.values(latest).map(({ users, perUser }) => users * perUser));
  const latestPeople = latest && sum(Object.values(latest).map(({ users }) => users));
  const perPerson = latest && latestUsage / latestPeople;
  const growing = (kind) => {
    const value = growthRate(company, plan, kind);
    if (Math.abs(value) < 0.0005) return rate(value);
    return (
      <Calc quiet of={() => growth(company, plan, kind, `${percent(value)} per month`)}>
        {rate(value)}
      </Calc>
    );
  };
  const starts = expectedStarts(company, plan);
  const ready = active.filter((name) => ownCostReady(company, plan, name));
  const jumped = active.filter(
    (name) => plan.work[name] == null && plan.pace?.[name] == null && jumpIn(company, name),
  );
  const until = monthName(plan.span[1]);
  const about = planned.length ? `${count(planned.length)} planned, and about` : 'About';
  const expectedNote = starts ? (
    <>
      {about}{' '}
      <Calc quiet of={() => likelyStarts(company, plan)}>
        {count(starts)}
      </Calc>{' '}
      {planned.length ? 'more ' : ''}likely by {until}
    </>
  ) : planned.length ? (
    `${count(planned.length)} planned`
  ) : (
    'None'
  );

  const sections = [
    {
      title: 'People',
      parts: explain.people,
      rows: [
        {
          id: 'seats',
          title: 'Seats',
          amount: seats,
          parts: explain.seats,
          note: seatWords(company, plan, result),
          to: { view: 'people' },
        },
        {
          id: 'usage',
          title: 'Usage',
          amount: usage,
          parts: explain.usage,
          note: latest ? (
            <>
              <Calc
                quiet
                of={() => perPersonParts(latestUsage, latestPeople, monthName(company.lastActual))}
              >
                {dollarsAndCents(perPerson)}
              </Calc>{' '}
              per person in {monthName(company.lastActual)}, {growing('people')}
            </>
          ) : (
            typicalUse(company, plan)
          ),
          to: { view: 'people' },
        },
      ],
    },
    {
      title: 'Agents',
      parts: explain.allAgents,
      rows: [
        active.length > 0 && {
          id: 'active',
          title: 'Active agents',
          amount: agents - expected,
          parts: explain.active,
          note: (
            <>
              {plural(active.length, 'agent')}, usage {growing('agents')}
            </>
          ),
          attention: [
            ready.length > 0 &&
              (ready.length === 1
                ? '1 agent has an actual cost you can use'
                : `${ready.length} agents have actual costs you can use`),
            jumped.length > 0 &&
              `${jumped.length === 1 ? jumped[0] : `${jumped.length} agents`} jumped in ${monthName(company.lastActual)}. Check whether it will last`,
          ]
            .filter(Boolean)
            .join('. ')
            .replace(/last$/, 'last.'),
          to: { view: 'agents' },
        },
        {
          id: 'expected',
          title: 'New agents',
          amount: expected,
          parts: explain.expected,
          note: company.isNew
            ? planned.length
              ? planned.join(', ')
              : 'None yet. Select to plan one.'
            : expectedNote,
          to: { view: 'expected' },
        },
      ].filter(Boolean),
    },
  ];
  // For a new customer: how much of each row comes from their changes, so the rows tie to “Your changes.”
  for (const row of sections.flatMap(({ rows }) => rows)) {
    const effect = byRow?.[row.id];
    if (!effect || Math.abs(effect.change) < 0.5) continue;
    row.includes = (
      <>
        Includes your changes:{' '}
        <Calc
          quiet
          of={difference(
            `${row.title} with your changes`,
            effect.after,
            `${row.title} before your changes`,
            effect.before,
          )}
        >
          {signedDollars(effect.change)}
        </Calc>
      </>
    );
  }
  return <SpendRows sections={sections} open={place} onOpen={(row) => onOpen(row.to, row.id)} />;
}
