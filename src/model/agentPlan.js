// The agents in a plan: how much each one does, what it costs, which model it uses, and new agents that will start.
import { AGENTS, AGENT_BENCHMARKS, NEW_AGENTS, STARTER_BENCHMARKS } from '../data/agents.js';
import { count } from '../lib/format.js';
import { clamp, roundCents } from '../lib/math.js';
import { MODELS } from './constants.js';
import { datesFrom, groupNames, isDuring, uniqueName, without } from './plan.js';
import { monthName } from './time.js';

export const agentNames = (company, plan) => [
  ...Object.keys(company.agents),
  ...Object.keys(plan.newAgents),
  ...(company.launches.curve.length ? [NEW_AGENTS] : []),
];

/** An agent's average cost and today's tasks. A new agent uses a benchmark, and starts with no tasks. */
export function agentInfo(company, plan, name) {
  if (company.agents[name]) return { ...AGENTS[name], ...company.agents[name] };
  if (name === NEW_AGENTS) {
    const starts = Math.max(1, expectedStarts(company, plan));
    const unsure = company.launches.spread / Math.sqrt(starts);
    const past = [Math.max(0, 1 - unsure), 1 + unsure];
    return { items: 'agents', item: 'agent', department: null, tasks: 0, past, isNew: true };
  }
  const like = plan.newAgents[name];
  const benchmark = AGENT_BENCHMARKS[like] ?? STARTER_BENCHMARKS[like];
  const { department = benchmark?.department } = plan.agents[name] ?? {};
  return { ...benchmark, department, tasks: 0, monthlyChange: 0, isNew: true };
}

/**
 * What one task costs: the cost someone entered, or the agent's own average. On a different model, the
 * average changes as much as the model's price does.
 */
export function agentCost(company, plan, name, month = null) {
  // A new cost or model can apply to only some months.
  if (month != null && !isDuring(plan.agentDates?.[name], month))
    return agentCost(company, withoutAgentChange(plan, name), name);
  if (plan.agentCosts?.[name] != null) return plan.agentCosts[name];
  const { costPerTask: own, startedWith, model } = agentInfo(company, plan, name);
  // An example cost stays until someone chooses to replace it, because replacing it changes the forecast.
  const costPerTask = startedWith && !plan.switched[name] ? startedWith : own;
  const next = plan.agentModels[name];
  if (next == null) return costPerTask;
  return (costPerTask * MODELS[next].inputPrice) / MODELS[model].inputPrice;
}

const WORTH_ASKING = 0.1; // a smaller change in cost isn't worth interrupting someone for

/** A change in an agent's cost that nobody has decided about yet, or null. */
export function costToCheck(company, plan, name) {
  const { changed, costPerTask } = agentInfo(company, plan, name);
  if (!changed || plan.confirmed[name] || plan.agentCosts[name] != null) return null;
  if (plan.agentModels[name] != null) return null; // its cost is estimated from the new model instead
  const share = costPerTask / changed.before - 1;
  return Math.abs(share) > WORTH_ASKING ? { ...changed, now: costPerTask, share } : null;
}

/** An agent whose work more than doubled in the latest month: { from, to }. One that just started doesn't count. */
export function jumpIn(company, name) {
  const work = company.past.slice(-3).map(({ agents }) => agents[name]?.tasks ?? 0);
  const [first, from, to] = work;
  return work.length === 3 && first > 0 && to >= from * 2 ? { from, to } : null;
}

/** An agent that still uses an example cost, though it has run enough to have its own. Or null. */
export function ownCostReady(company, plan, name) {
  const { startedWith, costPerTask, ranIn, ran } = agentInfo(company, plan, name);
  if (!startedWith || plan.switched[name] || plan.agentCosts[name] != null) return null;
  return { example: startedWith, own: costPerTask, ranIn, ran };
}

export const setSwitched = (plan, name, isSwitched) => ({
  ...plan,
  switched: { ...plan.switched, [name]: isSwitched },
});

export const confirmCost = (plan, name) => ({
  ...plan,
  confirmed: { ...plan.confirmed, [name]: true },
});

export function setAgentDates(company, plan, name, months) {
  const dates = datesFrom(company, plan, months);
  const others = without(plan.agentDates ?? {}, name);
  return {
    ...plan,
    agentDates: dates.start == null && dates.end == null ? others : { ...others, [name]: dates },
  };
}

const withoutAgentChange = (plan, name) => ({
  ...plan,
  agentCosts: without(plan.agentCosts, name),
  agentModels: without(plan.agentModels, name),
});

/** Replaces an agent's average cost, or goes back to it with null. */
export function setAgentCost(plan, name, cost) {
  const { [name]: _, ...others } = plan.agentCosts;
  const isChanged = cost != null || plan.agentModels[name] != null;
  return {
    ...plan,
    agentDates: isChanged ? (plan.agentDates ?? {}) : without(plan.agentDates ?? {}, name),
    agentCosts: cost == null ? others : { ...others, [name]: roundCents(clamp(cost, 0, 1e6)) },
  };
}

/** Moves an agent to a different model, or back to the one it's on now. An entered cost no longer fits. */
export function setAgentModel(company, plan, name, model) {
  const { [name]: _, ...others } = plan.agentModels;
  const isSame = model === agentInfo(company, plan, name).model;
  return {
    ...setAgentCost(plan, name, null),
    agentDates: isSame ? without(plan.agentDates ?? {}, name) : (plan.agentDates ?? {}),
    agentModels: isSame ? others : { ...others, [name]: model },
  };
}

/** Months from the latest actual month to the end of the forecast. */
const monthsAhead = (company, plan) => plan.span[1] + company.monthsToJanuary;

/** How far along a month is: 0 for the latest actual month, and 1 at the end of the forecast. */
export const progress = (company, plan, month) =>
  (month + company.monthsToJanuary) / monthsAhead(company, plan);

/** An agent's predicted work in one month, compared with now. 1 is the same. */
export function paceOf(company, plan, name, month) {
  const own = plan.pace?.[name];
  if (own != null) return (1 + own) ** (month + company.monthsToJanuary);
  if (!plan.trending) return 1;
  const { monthlyChange } = agentInfo(company, plan, name);
  const months = month + company.monthsToJanuary;
  const entered = (1 + (plan.rates?.agents ?? 0)) ** months;
  return Math.max(0, 1 + monthlyChange * plan.growth.agents * months) * entered;
}

/**
 * The most an agent will run in a month, or null for no max. One that someone set stays the same. One the
 * page knows, such as the pull requests there are to review, grows with the users behind it.
 */
export function maxWork(company, plan, name, growth = 1) {
  if (name in plan.most) return plan.most[name];
  const most = company.most[name];
  return most ? Math.round(most * company.agents[name].users * growth) : null;
}

export const setMaxWork = (plan, name, tasks) => ({
  ...plan,
  most: { ...plan.most, [name]: tasks == null ? null : Math.round(clamp(tasks, 0, 1e9)) },
});

/**
 * How many agents nobody has named yet will start by the end of the forecast. Unless someone says, it's
 * the recent pace. Agents they've planned are extra.
 */
export function expectedStarts(company, plan) {
  if (plan.starts != null) return plan.starts;
  if (!plan.trending) return 0;
  const { recent, months } = company.launches;
  return Math.round((recent / months) * monthsAhead(company, plan));
}

export const setStarts = (plan, starts) => ({
  ...plan,
  starts: starts == null ? null : Math.round(clamp(starts, 0, 1e6)),
  startsBy: null,
});

/** What the forecast assumes about agents nobody has started, in a sentence. */
export function newAgentsNote(company, plan) {
  const starts = count(expectedStarts(company, plan));
  const by = monthName(plan.startsBy ?? plan.span[1]);
  return plan.starts == null
    ? `About ${starts} by ${by}, based on recent trends`
    : `${starts} by ${by}`;
}

/**
 * Agents nobody has named yet, by month: how many have started, and what they cost. They start evenly,
 * and each one costs what a typical one of the company's own agents did at the same age.
 */
export function newAgentsInMonth(company, plan, month) {
  const { curve } = company.launches;
  const until = plan.startsBy ?? plan.span[1];
  const each = expectedStarts(company, plan) / Math.max(1, until + company.monthsToJanuary);
  let [started, cost] = [0, 0];
  for (let start = 1 - company.monthsToJanuary; start <= Math.min(until, month); start++) {
    started += each;
    cost += each * (curve[Math.min(month - start, curve.length - 1)] ?? 0);
  }
  return { started, cost };
}

// a short list doesn't need anything put away
/** Sets how much work an agent does a month, on average over the forecast. */
export const setWork = (plan, name, tasks) => ({
  ...plan,
  pace: without(plan.pace ?? {}, name),
  work: { ...plan.work, [name]: Math.round(clamp(tasks, 0, 1e9)) },
  workOver: without(plan.workOver ?? {}, name),
});

/** Sets how much an agent's work grows each month, from its latest actual month. 0.05 is 5%. */
export const setPace = (plan, name, rate) => ({
  ...plan,
  work: without(plan.work, name),
  pace: { ...plan.pace, [name]: clamp(rate, -1, 1) },
});

export const clearWork = (plan, names) => ({
  ...plan,
  pace: Object.fromEntries(
    Object.entries(plan.pace ?? {}).filter(([name]) => !names.includes(name)),
  ),
  work: Object.fromEntries(Object.entries(plan.work).filter(([name]) => !names.includes(name))),
});

export const setNewAgent = (plan, name, change) => ({
  ...plan,
  agents: {
    ...plan.agents,
    [name]: {
      start: plan.span[0],
      ...plan.agents[name],
      ...change,
      ...(change.tasks != null && { tasks: Math.round(clamp(change.tasks, 0, 1e9)) }),
    },
  },
});

export function addNewAgent(company, plan, agent) {
  const { name, benchmark, tasks, start = plan.span[0], department } = agent;
  const unique = uniqueName(name, [...agentNames(company, plan), ...groupNames(company, plan)]);
  const withAgent = { ...plan, newAgents: { ...plan.newAgents, [unique]: benchmark } };
  // Without a team, it goes to the one that usually has this kind of agent.
  const team = department === undefined ? {} : { department };
  return setNewAgent(withAgent, unique, { tasks, start, ...team });
}

export const removeNewAgent = (plan, name) => ({
  ...plan,
  agents: without(plan.agents, name),
  newAgents: without(plan.newAgents, name),
  firstAgents: plan.firstAgents?.filter((first) => first !== name) ?? null,
  agentCosts: without(plan.agentCosts, name),
  agentModels: without(plan.agentModels, name),
  agentDates: without(plan.agentDates ?? {}, name),
  most: without(plan.most, name),
  expected: plan.expected.filter(({ about }) => about?.name !== name),
});

/** Renames an agent someone added. Everything they set for it comes along. */
export function renameNewAgent(company, plan, from, to) {
  const wanted = to.trim();
  if (!wanted || wanted === from) return { plan, name: from };
  const others = [...agentNames(company, plan), ...groupNames(company, plan)];
  const name = uniqueName(
    wanted,
    others.filter((other) => other !== from),
  );
  const move = (byName) =>
    Object.fromEntries(
      Object.entries(byName).map(([key, value]) => [key === from ? name : key, value]),
    );
  return {
    name,
    plan: {
      ...plan,
      newAgents: move(plan.newAgents),
      firstAgents: plan.firstAgents?.map((first) => (first === from ? name : first)) ?? null,
      agents: move(plan.agents),
      agentCosts: move(plan.agentCosts),
      agentModels: move(plan.agentModels),
      agentDates: move(plan.agentDates ?? {}),
      most: move(plan.most),
      expected: plan.expected.map((item) =>
        item.about?.name === from ? { ...item, about: { ...item.about, name } } : item,
      ),
    },
  };
}
