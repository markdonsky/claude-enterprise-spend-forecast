// Every kind of change someone can plan, with the same dates. A form or a sentence makes a list of them, and
// `addChanges` puts each one where the plan keeps it.
//   Usage, people, or an agent's volume: { times | add | work, about, from, to }, kept as they are (expected.js)
//   Models people use:  { mix: shares of each model | null, access: the most capable one allowed | null, about, from, to }
//   An agent's model:   { model: its place in MODELS, about, from, to }
//   An agent's cost:    { cost, about, from, to }
//   A new agent:        { agent: { type, name, tasks, cost }, from, to }. Without a name or cost, it has its type's.
//   A new group:        { newGroup: { name, work, perUser, like }, add, from }. Each person uses `perUser` a month, or
//                       what they do in the group that it's `like`.
import { TYPICAL, WORK } from '../data/levels.js';
import { STARTER_AGENTS } from '../data/newCustomer.js';
import { AGENT_TYPES } from '../data/agentCatalog.js';
import { count, dollarsAndCents, plural } from '../lib/format.js';
import { EVERYONE, MODELS } from './constants.js';
import { modelsLabel } from './edits.js';
import { addExpected, isReady } from './expected.js';
import {
  addNewAgent,
  agentInfo,
  setAgentCost,
  setAgentDates,
  setAgentModel,
  setNewAgent,
} from './agentPlan.js';
import { clearShares, setModelDates, setModelAccess, setShares } from './mix.js';
import { addNewGroup } from './people.js';
import { datesFrom, groupNames } from './plan.js';
import { suggestedAgent } from './rollout.js';
import { monthLabel, rangeLabel } from './time.js';

export const NOTHING = {
  times: null,
  days: null,
  work: null,
  add: null,
  every: false,
  mix: null,
  access: null,
  model: null,
  cost: null,
  agent: null,
  newGroup: null,
};

export const kindOf = ({ add, work, mix, access, model, cost, agent, newGroup }) => {
  if (newGroup) return 'newGroup';
  if (agent) return 'agent';
  if (mix || access != null) return 'models';
  if (model != null) return 'model';
  if (cost != null) return 'cost';
  if (add != null) return 'add';
  return work != null ? 'work' : 'times';
};
const isUsage = (item) => ['add', 'work', 'times'].includes(kindOf(item));
const nameOf = ({ about }) => about.name ?? EVERYONE;

/** A new group, until someone says more about it. */
export const newGroupOf = (work = WORK[0]) => ({
  name: '',
  work: work.id,
  perUser: work.levels[TYPICAL][0],
  like: null,
});

/** Whether there's enough to add it, and it would change something. */
export function isComplete(company, plan, item) {
  if (kindOf(item) === 'agent') return item.from != null && item.to != null && item.agent.tasks > 0;
  if (item.newGroup) {
    const { name, like, perUser } = item.newGroup;
    return Boolean(name.trim()) && item.add > 0 && item.from != null && (like || perUser > 0);
  }
  if (isUsage(item)) return isReady(item) && item.times !== 1;
  if (!item.about || item.from == null || item.to == null || item.to < item.from) return false;
  if (kindOf(item) === 'models') return Boolean(item.mix) || item.access > 0;
  const { model } = agentInfo(company, plan, item.about.name);
  return item.model == null || item.model !== model;
}

/** The kinds of agents that can still be planned. Claude Ship and Claude Tag can only be turned on once. */
const ONCE = ['Claude Ship', 'Claude Tag'];
export function agentTypes(company, plan) {
  const planned = Object.values(plan.newAgents);
  return (company.isNew ? STARTER_AGENTS : AGENT_TYPES).filter(
    ({ name }) => !company.agents[name] && !(ONCE.includes(name) && planned.includes(name)),
  );
}
export const typicalTasks = (company, plan, type) =>
  suggestedAgent(company, plan, AGENT_TYPES.find(({ name }) => name === type).id).tasks;

/** Adds a new agent. At a new organization, agents take as long to ramp up as people do. */
export function addAgentOfType(
  company,
  plan,
  { type, name, tasks, cost, buildUp, start, end = null },
) {
  let next = addNewAgent(company, plan, {
    name: name || type,
    benchmark: type,
    tasks: tasks ?? typicalTasks(company, plan, type),
    start,
  });
  const added = Object.keys(next.newAgents).find((id) => !plan.newAgents[id]);
  const months = plan.adoption?.months ?? 1;
  const steps = buildUp ?? (company.isNew ? months : 1);
  if (steps > 1) next = setNewAgent(next, added, { buildUp: steps });
  if (end != null) next = setNewAgent(next, added, { end });
  return cost == null ? next : setAgentCost(next, added, cost);
}

function addChange(company, plan, item) {
  const { about, from, to } = item;
  switch (kindOf(item)) {
    case 'agent':
      return addAgentOfType(company, plan, {
        ...item.agent,
        start: from,
        end: datesFrom(company, plan, [from, to]).end,
      });
    case 'newGroup': {
      const { name, like, work, perUser } = item.newGroup;
      return addNewGroup(company, plan, {
        name: name.trim(),
        source: like ?? { work, perUser },
        users: item.add,
        start: from,
      }).plan;
    }
    case 'models': {
      const name = nameOf(item);
      const names = name === EVERYONE ? groupNames(company, plan) : [name];
      const cleared = clearShares(company, plan, name, 'models');
      const { access, mix } = item;
      const changed = mix
        ? setShares(company, cleared, name, 'models', mix, access ? { access } : {})
        : setModelAccess(cleared, names, access);
      return setModelDates(company, changed, names, [from, to]);
    }
    case 'model':
      return setAgentDates(
        company,
        setAgentModel(company, plan, about.name, item.model),
        about.name,
        [from, to],
      );
    default:
      return setAgentDates(company, setAgentCost(plan, about.name, item.cost), about.name, [
        from,
        to,
      ]);
  }
}
/** Adds a list of changes, in order. */
export function addChanges(company, plan, items) {
  const others = items.filter((item) => !isUsage(item));
  return addExpected(
    others.reduce((next, item) => addChange(company, next, item), plan),
    items.filter(isUsage),
  );
}

/** What this would replace, because a group or an agent has only one change of this kind. Or null. */
export function replacedBy(plan, company, item) {
  const kind = kindOf(item);
  if (!item.about) return null;
  const name = nameOf(item);
  if (kind === 'models') {
    const names = name === EVERYONE ? groupNames(company, plan) : [name];
    if (names.some((group) => plan.groups[group]?.models))
      return `This replaces the model change you’ve already planned${name === EVERYONE ? '' : ` for ${name}`}.`;
  }
  if (kind === 'model' || kind === 'cost')
    if (plan.agentModels[name] != null || plan.agentCosts[name] != null)
      return `This replaces the model or cost change you’ve already planned for ${name}.`;
  return null;
}

/** A change in usage as a percentage, where 1.5 is 50. */
export const percentOf = (times) => Math.round((times - 1) * 100);
/** A change in the page's words, such as "Finance: usage up 200%, January 2027". */
export function describe(company, plan, item) {
  const { about, times, work, add, every, from, to } = item;
  const kind = kindOf(item);
  if (kind === 'agent') {
    if (from == null) return '';
    const { type, name = type, tasks, cost, buildUp } = item.agent;
    const { items } = agentInfo(
      company,
      { ...plan, newAgents: { [type]: type }, agents: {} },
      type,
    );
    const when =
      to == null || to >= plan.span[1]
        ? `starts in ${monthLabel(from)}`
        : `runs ${rangeLabel(from, to)}`;
    return `${name} ${when}: ${count(tasks)} ${items} per month${cost == null ? '' : ` at ${dollarsAndCents(cost)} each`}${buildUp > 1 ? `, after a ${buildUp}-month ramp-up` : ''}`;
  }
  if (kind === 'newGroup')
    return `${item.newGroup.name.trim()} starts in ${monthLabel(from)}: ${plural(add, 'person', 'people')}`;
  if (!about || from == null || to == null) return '';
  const name = about.name ?? (kind === 'models' ? 'All groups' : 'All usage');
  const when = rangeLabel(from, to);
  if (kind === 'models')
    return `${name}: ${modelsLabel({ value: item.mix, access: item.access ?? 0 })}, ${when}`;
  if (kind === 'model') {
    const now = MODELS[agentInfo(company, plan, name).model]?.short;
    return `${name}: ${MODELS[item.model].short}${now ? ` instead of ${now}` : ''}, ${when}`;
  }
  if (kind === 'cost')
    return `${name}: ${dollarsAndCents(item.cost)} per ${agentInfo(company, plan, name).item}, ${when}`;
  if (!isReady(item)) return '';
  if (add != null)
    return `${name}: ${plural(Math.abs(add), 'person', 'people')} ${add < 0 ? 'removed' : 'added'}${every ? ' every month' : ''}, ${when}`;
  if (work != null)
    return `${name}: ${count(work)} ${agentInfo(company, plan, name).items} per month, ${when}`;
  const change = (value) =>
    !value
      ? 'no usage'
      : `usage ${value < 1 ? 'down' : 'up'} ${count(Math.abs(percentOf(value)))}%`;
  const usage = item.days
    ? `${change(times)} for ${plural(Math.round(item.days), 'day')}`
    : change(times);
  return `${name}: ${usage}, ${when}`;
}
