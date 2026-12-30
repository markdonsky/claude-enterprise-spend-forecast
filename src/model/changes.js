// How a plan changes the forecast, as a list whose amounts add up to the whole difference. The budget page and its
// exports show it under "What's in the forecast." To undo a change instead, see edits.js.
import { count, plural } from '../lib/format.js';
import { addLists, sum } from '../lib/math.js';
import { NEW_AGENTS } from '../data/agents.js';
import { EVERYONE, MODELS, USER_TYPES } from './constants.js';
import { isReady } from './expected.js';
import { forecast, forecastAgent, forecastGroup } from './forecast.js';
import { agentInfo, agentNames, newAgentsNote } from './agentPlan.js';
import { groupInfo, groupNames } from './plan.js';
import { sharesOf, spendWeight } from './mix.js';
import { usersAdded, usersIn } from './people.js';
import { FORECAST_MONTHS, totalFor } from './time.js';

const subtract = (after, before) => after.map((value, month) => value - before[month]);

/**
 * The monthly effect of each change, applied one after another, so the effects always add up.
 * For groups: user types, models, then new users. For agents: their
 * work, model, and cost, then agents that haven't started yet.
 */
export function listEffects(company, plan) {
  const effects = [];
  const walk = (name, steps, forecastWith) => {
    const applied = [];
    let before = forecastWith(applied);
    for (const [step, type] of steps) {
      applied.push(step);
      const after = forecastWith(applied);
      if (after.total.some((value, m) => value !== before.total[m]))
        effects.push({ type, name, months: subtract(after.total, before.total) });
      before = after;
    }
  };
  for (const name of groupNames(company, plan)) {
    const steps = [
      ['split', 'split'],
      ['models', 'models'],
      ['users', 'users'], // last, so new people cost what they will by then
    ];
    walk(name, steps, (applied) => forecastGroup(company, plan, name, applied));
  }
  for (const name of agentNames(company, plan)) {
    const steps = plan.agents[name]
      ? [['agents', 'agents']]
      : name === NEW_AGENTS
        ? [['starts', 'starts']]
        : [
            ['work', 'work'],
            ['agentModels', 'agentModels'],
            ['agentCosts', 'agentCosts'],
          ];
    walk(name, steps, (applied) => forecastAgent(company, plan, name, applied));
  }
  return effects;
}

/** [{ type, title, start, amount }]: people, agents, usage, models, new agents, then planned changes. */
export function listChanges(company, plan, weights) {
  const all = listEffects(company, plan);
  const ofType = (type) => all.filter((effect) => effect.type === type);
  const entry = (type, effects, title, start = 0) => ({
    type,
    title,
    start,
    amount: totalFor(
      addLists(
        effects.map(({ months }) => months),
        FORECAST_MONTHS,
      ),
      weights,
    ),
  });
  /** One entry for every effect of a type, if there are any. */
  const together = (type, titleOf) => {
    const effects = ofType(type);
    return effects.length ? [entry(type, effects, titleOf(effects))] : [];
  };
  return [
    ...(Object.keys(plan.users).length
      ? [entry('users', ofType('users'), peopleTitle(company, plan))]
      : []),
    ...together('work', () => 'Agents: usage'),
    ...together(
      'agentModels',
      ({ length }) => `Agents: ${plural(length, 'agent')} on a different model`,
    ),
    ...together(
      'agentCosts',
      ({ length }) => `Agents: cost per run changed for ${plural(length, 'agent')}`,
    ),
    ...together('starts', () => `New agents: ${newAgentsNote(company, plan)}`),
    ...['split', 'models'].flatMap((type) => {
      const effects = ofType(type);
      const changeOf = ({ name }) => plan.groups[name]?.[type];
      const shared = effects.filter((effect) => changeOf(effect)?.everyone ?? true);
      const own = effects.filter((effect) => !shared.includes(effect));
      const title = (some, label) => sharesTitle(company, plan, type, some, label);
      const startOf = (effect) => changeOf(effect)?.start ?? plan.span[0];
      return [
        ...(shared.length
          ? [
              entry(
                type,
                shared,
                title(shared, own.length ? 'Other groups' : null),
                startOf(shared[0]),
              ),
            ]
          : []),
        ...own.map((effect) =>
          entry(type, [effect], title([effect], effect.name), startOf(effect)),
        ),
      ];
    }),
    ...ofType('agents').map((effect) => {
      const { tasks, start } = plan.agents[effect.name];
      const { items } = agentInfo(company, plan, effect.name);
      return entry(
        'agents',
        [effect],
        `Agents: ${effect.name}, ${count(tasks)} ${items} per month`,
        start,
      );
    }),
    ...listExpected(company, plan, weights),
  ];
}

/** Planned changes, oldest first. Each one's effect is on top of the ones before it. */
function listExpected(company, plan, weights) {
  const totalWith = (expected) => totalFor(forecast(company, { ...plan, expected }).total, weights);
  const ready = plan.expected.filter(isReady).toReversed();
  let before = ready.length ? totalWith([]) : null;
  return ready.map((item, i) => {
    const after = totalWith(ready.slice(0, i + 1));
    const amount = after - before;
    before = after;
    return { type: 'expected', title: item.text, start: item.from, amount };
  });
}

function peopleTitle(company, plan) {
  const added = usersAdded(company, plan, EVERYONE);
  return `People: ${added < 0 ? `${count(-added)} fewer` : `${count(added)} more`} by the end`;
}
const SHARES = {
  split: {
    title: 'Usage',
    names: USER_TYPES.map(({ name }) => name),
    today: ({ split }) => split,
    weigh: usersIn,
  },
  models: {
    title: 'Models',
    names: MODELS.map(({ short }) => short),
    today: ({ mix }) => mix,
    weigh: spendWeight,
  },
};
/** "Usage: Heavy 10% → 20%, Light 52% → 42%", averaged across the groups that changed. */
function sharesTitle(company, plan, type, effects, label) {
  const { title, names, today, weigh } = SHARES[type];
  const groups = effects.map(({ name }) => ({ name, size: weigh(company, plan, name) }));
  const average = (sharesFor) =>
    names.map(
      (_, i) =>
        sum(groups.map(({ name, size }) => sharesFor(name)[i] * size)) /
        (sum(groups.map(({ size }) => size)) || 1),
    );
  const before = average((name) => today(groupInfo(company, plan, name)));
  const after = average((name) => sharesOf(company, plan, name, type));
  const moved = names
    .map((name, i) => [name, Math.round(before[i]), Math.round(after[i])])
    .filter(([, from, to]) => from !== to)
    .map(([name, from, to]) => `${name} ${from}% → ${to}%`)
    .join(', ');
  return [label ? `${title}, ${label}` : title, moved].filter(Boolean).join(': ');
}
