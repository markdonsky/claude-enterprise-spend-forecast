// The first forecast for a company with no usage: 200 people, a quarter of them developers, and no agents.
// Every number is a starting point. After that, it's a forecast like any other.
import { AGENT_BENCHMARKS, STARTER_BENCHMARKS } from '../data/agents.js';
import { AGENT_LEVELS, PULL_REQUESTS } from '../data/levels.js';
import {
  NEW_CUSTOMER,
  STARTER_AGENTS,
  TYPICAL_USE,
  starterTasks,
  tidy,
} from '../data/newCustomer.js';
import { count } from '../lib/format.js';
import { sum } from '../lib/math.js';
import { STARTING_PLAN } from './forecasts.js';
import { addNewGroup, usersIn } from './people.js';
import { groupNames } from './plan.js';
import { agentInfo } from './agentPlan.js';
import { periodMonths } from './time.js';

/** Sets what each person in a new group uses per month, in dollars. */
export const setUse = (plan, name, perUser) => ({
  ...plan,
  newGroups: { ...plan.newGroups, [name]: { ...plan.newGroups[name], perUser } },
});

/**
 * People don't use a new tool fully on day one. Three months is an assumption, informed by Microsoft's finding
 * that it took about 11 weeks for most people to see improvements from Copilot. Growth after that varies too much
 * between companies to assume, so it starts at none.
 */
export const ADOPTION = { months: 3, growth: 0 };

/** The new agents in a plan, always in the order they're offered, however they were chosen. */
export function plannedAgents(plan) {
  const order = (name) => STARTER_AGENTS.findIndex((type) => type.name === plan.newAgents[name]);
  return Object.keys(plan.newAgents).sort((a, b) => order(a) - order(b));
}

export function firstPlan(period, people = { Developers: 50, 'Everyone else': 150 }) {
  let plan = { ...STARTING_PLAN, span: periodMonths(period), adoption: ADOPTION };
  for (const [name, users] of Object.entries(people))
    plan = addNewGroup(NEW_CUSTOMER, plan, {
      name,
      source: { perUser: TYPICAL_USE[name] },
      users,
      start: plan.span[0],
    }).plan;
  return plan;
}

const TYPICAL = 1000; // a placeholder, for work the sample company has no volume for
/** Where a new agent starts: a volume that suits the headcount, and a typical cost. */
export function suggestedAgent(company, plan, id) {
  const starter = STARTER_AGENTS.find((item) => item.id === id);
  const people = sum(groupNames(company, plan).map((name) => usersIn(company, plan, name)));
  const developers = plan.newGroups.Developers
    ? usersIn(company, plan, 'Developers')
    : company.groups.Engineering?.users;
  const { costPerTask } = AGENT_BENCHMARKS[starter.name] ?? STARTER_BENCHMARKS[starter.name];
  const isSized = company.isNew && starter.sampled;
  const tasks = isSized ? starterTasks(starter, people, developers ?? 0) || TYPICAL : TYPICAL;
  return { tasks, cost: costPerTask, isSized, people: starter.forDevelopers ? developers : people };
}

/** An agent at one of the slider's levels stays at that level when the headcount changes. A typed amount stays as it is. */
export function resizeAgents(company, before, after) {
  const agents = { ...after.agents };
  for (const name of Object.keys(after.newAgents)) {
    if (!before.agents[name]) continue;
    const amounts = [before, after].map((plan) =>
      agentLevels(company, plan, name).levels.map(([amount]) => amount),
    );
    const level = amounts[0].indexOf(before.agents[name].tasks);
    if (level >= 0) agents[name] = { ...agents[name], tasks: amounts[1][level] };
  }
  return { ...after, agents };
}

/** How many jobs a month comes to, in the longest period that still makes a number people can picture. */
function howOften(tasks, one, many) {
  const [each, period] =
    tasks / 20 >= 2
      ? [tasks / 20, 'workday']
      : tasks / 4 >= 2
        ? [tasks / 4, 'week']
        : [tasks, 'month'];
  const about = Math.round(each);
  return `About ${count(about)} ${about === 1 ? one : many} each ${period}.`;
}

/** The slider's levels for a new agent, as [jobs a month, what that looks like], and where they come from. */
export function agentLevels(company, plan, name) {
  const type = STARTER_AGENTS.find((starter) => starter.name === plan.newAgents[name]);
  const { items, item } = agentInfo(company, plan, name);
  const { tasks: typical, isSized, people } = suggestedAgent(company, plan, type?.id ?? 'other');
  if (isSized && type.forDevelopers && people)
    return {
      levels: PULL_REQUESTS.map((each) => [
        tidy(each * people),
        `Each developer opens ${each % 1 ? `${Math.floor(each)} or ${Math.ceil(each)}` : `about ${each}`} pull requests a month.`,
      ]),
      isPublished: true,
    };
  return {
    levels: AGENT_LEVELS.map(([times, text]) => {
      const tasks = times === 1 ? typical : tidy(typical * times);
      return [tasks, `${text} ${howOften(tasks, item, items)}`];
    }),
    isPublished: false,
  };
}
