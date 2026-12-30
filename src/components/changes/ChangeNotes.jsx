// What a planned change does that its total doesn’t say: how it adds up, where its cost comes from, and what it replaces.
import { costSource, personSource } from '../../data/costSources.js';
import { aboutDollars, count, dollars, dollarsAndCents, plural } from '../../lib/format.js';
import { agentCost, agentInfo } from '../../model/agentPlan.js';
import { SEAT_FEE } from '../../model/constants.js';
import { kindOf, replacedBy } from '../../model/planned.js';
import {
  FORECAST_MONTHS,
  monthLabel,
  monthsBetween,
  periodName,
  totalFor,
} from '../../model/time.js';
import ModelNote from '../shared/ModelNote.jsx';
import { SourceNote } from '../shared/Source.jsx';

/** How a headcount change adds up: people, times what each one costs, times months. */
function HeadcountMath({ item: { about, add, every, from, to }, result, before, weights }) {
  const [now, usual] = [result, before].map(({ groups }) => groups[about.name]);
  // People who join every month stay after the last one.
  const months = monthsBetween(from, every ? FORECAST_MONTHS - 1 : to).filter((m) => weights[m]);
  const people = Math.abs(add);
  const added = (month) => people * (every ? Math.min(month, to) - from + 1 : 1);
  if (
    months.some(
      (month) => Math.round(Math.abs(now.users[month] - usual.users[month])) !== added(month),
    )
  )
    return null; // more people than the group has, so the simple version isn't true
  const effect = Math.abs(totalFor(now.total, weights) - totalFor(usual.total, weights));
  const personMonths = months.reduce((total, month) => total + added(month), 0);
  const each = effect / personMonths;
  const latest = months.at(-1);
  const others = Object.keys(result.agents)
    .map((name) => ({
      name,
      amount:
        totalFor(result.agents[name].total, weights) -
        totalFor(before.agents[name]?.total ?? [], weights),
    }))
    .filter(({ amount }) => Math.abs(amount) >= 0.5);
  return (
    <>
      <p>
        {every ? (
          <>
            {count(added(latest))} {add < 0 ? 'fewer' : 'more'} people by{' '}
            {monthLabel(Math.min(latest, to))}. That’s {count(personMonths)} people’s worth of
            monthly spend × {aboutDollars(each)} = {dollars(effect)}
          </>
        ) : (
          <>
            {plural(people, 'person', 'people')} × {aboutDollars(each)} each ×{' '}
            {plural(months.length, 'month')} = {dollars(effect)}
          </>
        )}
      </p>
      <p>
        {dollarsAndCents(each)} per month is {dollarsAndCents(each - SEAT_FEE)} of usage plus the $
        {SEAT_FEE} seat fee.
      </p>
      {others.map(({ name, amount }) => (
        <p key={name}>
          Also {amount < 0 ? 'reduces' : 'adds'} {dollars(Math.abs(amount))}{' '}
          {amount < 0 ? 'from' : 'to'} {name}, because it does more work when this group has more
          people.
        </p>
      ))}
    </>
  );
}

/** Anything about a change that its total doesn't say. */
export function Notes(props) {
  const { company, plan, item, period, result, before, next, weights, isOnly, onPeriod } = props;
  const kind = kindOf(item);

  const [first, last] = [Math.max(plan.span[0], company.lastActual + 1), plan.span[1]];
  if (item.from > last) {
    const isThisYear = period.type === 'quarter' && item.from <= 11;
    const longer = isThisYear ? { type: 'year' } : { type: 'custom', from: first, to: item.to };
    return (
      <p>
        This starts after {periodName(period)}, so it doesn’t change this forecast.{' '}
        <button type="button" className="link" onClick={() => onPeriod(longer)}>
          {isThisYear ? 'View the full year' : `Extend to ${monthLabel(item.to)}`}
        </button>
      </p>
    );
  }
  if (kind === 'agent') return null;
  if (kind === 'newGroup') {
    const name = Object.keys(next.newGroups).find((id) => !plan.newGroups[id]);
    const { total, users } = result.groups[name];
    const each = total[last] / users[last];
    return (
      <>
        <p>
          {plural(item.add, 'person', 'people')} × {aboutDollars(each)} each ={' '}
          {dollars(total[last])} in {monthLabel(last)}
        </p>
        <p>
          {dollarsAndCents(each)} is {dollarsAndCents(each - SEAT_FEE)} of usage plus the $
          {SEAT_FEE} seat fee.
        </p>
        {isOnly && <SourceNote {...personSource(company, next, name)} />}
      </>
    );
  }
  const { about, add, times, to } = item;
  if (kind === 'model' || kind === 'cost') {
    const [now, then] = [plan, next].map((some) => agentCost(company, some, about.name, item.from));
    const { item: one } = agentInfo(company, plan, about.name);
    return (
      <>
        {then !== now && (
          <p>
            Cost per {one} goes from {dollarsAndCents(now)} to {dollarsAndCents(then)}.
          </p>
        )}
        {isOnly && <SourceNote {...costSource(company, next, about.name)} />}
        {kind === 'model' && <ModelNote />}
        <Replaces {...{ company, plan, item }} />
      </>
    );
  }
  if (kind === 'models')
    return (
      <>
        <ModelNote />
        <Replaces {...{ company, plan, item }} />
      </>
    );
  const agent = about.kind === 'agent' && result.agents[about.name];
  const isLimited =
    agent &&
    times !== 0 &&
    monthsBetween(item.from, Math.min(to, last)).some(
      (month) => agent.most?.[month] <= agent.tasks[month],
    );
  const group = add != null && result.groups[about.name];
  return (
    <>
      {group && (
        <>
          {isOnly && (
            <>
              <HeadcountMath {...{ item, result, before, weights }} />
              <SourceNote {...personSource(company, plan, about.name)} />
            </>
          )}
        </>
      )}
      {isLimited && (
        <p>
          This reaches the agent’s monthly maximum. To allow more, raise the maximum in the agent’s
          settings.
        </p>
      )}
      {to > last && <p>Continues after {monthLabel(last)}.</p>}
    </>
  );
}

const Replaces = ({ company, plan, item }) => {
  const note = replacedBy(plan, company, item);
  return note && <p>{note}</p>;
};
