// Everything someone changed in a forecast, as one list. Each entry names the row it belongs to, and can be
// undone. The page shows them under "Planned changes."
import { TYPICAL_USE } from '../data/newCustomer.js';
import { count, dollarsAndCents, plural } from '../lib/format.js';
import { EVERYONE, MODELS } from './constants.js';
import { removeExpected } from './expected.js';
import { forecastAgent } from './forecast.js';
import { growthName, setGrowth } from './growth.js';
import {
  agentInfo,
  clearWork,
  removeNewAgent,
  setAgentCost,
  setAgentModel,
  setMaxWork,
  setStarts,
} from './agentPlan.js';
import { clearShares, mixDuring } from './mix.js';
import { groupNames, monthsOf, without } from './plan.js';
import { monthLabel, monthName, rangeLabel } from './time.js';

const percent = (value) => `${value < 0 ? '−' : ''}${count(Math.abs(value) * 100)}%`;

const growthLabel = ({ growth, rates }, kind) => {
  if (rates?.[kind]) return `${percent(rates[kind])} growth per month`;
  if (!growth[kind]) return 'no growth';
  const name = growthName(growth[kind]);
  return name ? `${name.toLowerCase()} growth` : 'custom growth';
};

/** What a change to a group's models is, in words. */
export function modelsLabel({ value, access = 0 }) {
  if (value) {
    const only = value.findIndex((share) => share > 99.5);
    if (only >= 0) return `all usage on ${MODELS[only].short}`;
    return MODELS.map(({ short }, i) => [Math.round(value[i]), short])
      .filter(([share]) => share)
      .map(([share, short]) => `${share}% ${short}`)
      .join(', ');
  }
  return access === MODELS.length - 1
    ? `${MODELS[access].short} only`
    : `${MODELS[access].short} and below`;
}

/** The most an agent can do in the forecast's last month, once the people behind it have grown. Infinity for no maximum. */
const mostAtEnd = (company, plan, name) => forecastAgent(company, plan, name).most[plan.span[1]];

/**
 * "2,000 pull requests per month", for work someone chose. If that's more than the agent can do, the forecast uses the
 * maximum, so this does too: "2,100 pull requests per month, the maximum".
 */
export function workLabel(company, plan, name) {
  const { items } = agentInfo(company, plan, name);
  const work = plan.work[name];
  const most = mostAtEnd(company, plan, name);
  return `${count(Math.min(work, most))} ${items} per month${work > most ? ', the maximum' : ''}`;
}

/** [{ id, title, row, item, undo }]. `row` is what to open, and `undo` gives the plan without the change. */
export function listEdits(company, plan) {
  const edits = [];
  const add = (id, title, row, undo, item) => edits.push({ id, title, row, undo, item });
  const people = { view: 'people' };
  const group = (name) => ({ view: 'group', name });
  const agent = (name) => ({ view: 'agent', name });
  /** ", May to June 2027", for a change that doesn't last for the whole forecast. */
  const during = (dates) =>
    dates?.start == null && dates?.end == null
      ? ''
      : `, ${rangeLabel(...monthsOf(company, plan, dates))}`;

  for (const item of plan.expected)
    add(`expected ${item.id}`, item.text, null, removeExpected(plan, item.id), item);
  for (const [name, { add: users, start, by }] of Object.entries(plan.users)) {
    if (company.isNew && TYPICAL_USE[name]) continue; // where the forecast started
    const when = start == null ? `by ${monthName(by ?? plan.span[1])}` : `in ${monthLabel(start)}`;
    const change = `${plural(Math.abs(users), 'person', 'people')} ${users < 0 ? 'removed' : 'added'} ${when}`;
    add(`users ${name}`, `${name}: ${change}`, group(name), {
      ...plan,
      users: without(plan.users, name),
      newGroups: without(plan.newGroups, name),
    });
  }
  if (plan.growth.people !== 1)
    add(
      'growth people',
      `Usage per person: ${growthLabel(plan, 'people')}`,
      people,
      setGrowth(plan, 'people', 1),
    );
  // One change to every group's models is one entry.
  const names = groupNames(company, plan);
  const forAll = names.length > 1 && names.every((name) => plan.groups[name]?.models?.everyone);
  if (forAll) {
    const { models } = plan.groups[names[0]];
    const value = models.value && mixDuring(company, plan, EVERYONE);
    const limit = modelsLabel({ ...models, value });
    add(
      'models everyone',
      `All groups: ${limit}${during(models)}`,
      people,
      clearShares(company, plan, EVERYONE, 'models'),
    );
  }
  for (const name of Object.keys(plan.groups)) {
    if (plan.groups[name].split)
      add(
        `split ${name}`,
        `${name}: usage mix`,
        group(name),
        clearShares(company, plan, name, 'split'),
      );
    if (plan.groups[name].models && !forAll) {
      const { models } = plan.groups[name];
      const limit = `${modelsLabel(models)}${during(models)}`;
      const undo = clearShares(company, plan, name, 'models');
      add(`models ${name}`, `${name}: ${limit}`, group(name), undo);
    }
  }
  if (plan.growth.agents !== 1)
    add(
      'growth agents',
      `Agent usage: ${growthLabel(plan, 'agents')}`,
      { view: 'agents' },
      setGrowth(plan, 'agents', 1),
    );
  if (plan.starts != null)
    add(
      'starts',
      `Likely agents: ${plan.starts || 'none'}`,
      { view: 'expected' },
      setStarts(plan, null),
    );
  for (const name of Object.keys(plan.newAgents))
    if (!company.isNew || (plan.firstAgents && !plan.firstAgents.includes(name)))
      add(
        `new ${name}`,
        plan.agents[name].end == null
          ? `${name} starts in ${monthLabel(plan.agents[name].start)}`
          : `${name} runs ${rangeLabel(plan.agents[name].start, plan.agents[name].end)}`,
        agent(name),
        removeNewAgent(plan, name),
      );
  const isActive = (name) => company.agents[name];
  for (const name of new Set([...Object.keys(plan.work), ...Object.keys(plan.pace ?? {})])) {
    const rate = plan.pace?.[name];
    const what =
      rate != null ? `${percent(rate)} growth per month` : workLabel(company, plan, name);
    add(`work ${name}`, `${name}: ${what}`, agent(name), clearWork(plan, [name]));
  }
  for (const [name, most] of Object.entries(plan.most).filter(([name]) => isActive(name)))
    add(
      `most ${name}`,
      `${name}: ${most == null ? 'no maximum' : `at most ${count(most)} per month`}`,
      agent(name),
      { ...setMaxWork(plan, name, 0), most: without(plan.most, name) },
    );
  for (const [name, cost] of Object.entries(plan.agentCosts).filter(([name]) => isActive(name)))
    add(
      `cost ${name}`,
      `${name}: ${dollarsAndCents(cost)} per ${agentInfo(company, plan, name).item}${during(plan.agentDates?.[name])}`,
      agent(name),
      setAgentCost(plan, name, null),
    );
  for (const [name, model] of Object.entries(plan.agentModels).filter(([name]) => isActive(name))) {
    const { model: now } = agentInfo(company, plan, name);
    add(
      `model ${name}`,
      `${name}: ${MODELS[model].short} instead of ${MODELS[now].short}${during(plan.agentDates?.[name])}`,
      agent(name),
      setAgentModel(company, plan, name, now),
    );
  }
  return edits;
}

/** Every change to one active agent, as text, with a way to undo each. */
export const agentEdits = (company, plan, name) =>
  listEdits(company, plan).filter(
    ({ id, row }) => row?.view === 'agent' && row.name === name && !id.startsWith('new '),
  );

/** The plan with one active agent back on its recent trend: every change to it undone. */
export function resetAgent(company, plan, name) {
  let reset = plan;
  for (let edits = agentEdits(company, reset, name); edits.length;) {
    reset = edits[0].undo;
    edits = agentEdits(company, reset, name);
  }
  return reset;
}
