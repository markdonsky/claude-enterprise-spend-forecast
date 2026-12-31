// How sure the forecast is. It goes back to past months, makes the forecast it would have made then for
// the same distance ahead, and compares it with actual spend. Those misses set the range and the budget.
import { sum } from '../lib/math.js';
import { longestTest, missesAhead, pastTests } from './actuals.js';
import { agentInfo } from './agentPlan.js';
import { groupInfo, isDuring } from './plan.js';
import { totalFor } from './time.js';

/** Fewer past tests than this can't support a percentage. */
const ENOUGH_TESTS = 5;
/** How far off a cost per task was after moving to a different model, from the check in METHOD.md. */
export const NEW_MODEL_MISS = 0.45;

/** New agents, which start from a benchmark, unless someone entered what they'll cost. */
const newOnBenchmark = ({ newAgents = {}, agentCosts = {} }) =>
  Object.keys(newAgents).filter((name) => agentCosts[name] == null);

/** Agents on a different model, unless someone entered what they'll cost. A new agent counts once, as new. */
const newToModel = ({ agentModels = {}, agentCosts = {}, newAgents = {} }) =>
  Object.keys(agentModels).filter((name) => agentCosts[name] == null && !newAgents[name]);

/** The steady rise that best fits the furthest misses, by how many months ahead they were. */
function riseWithDistance(company, furthest) {
  const months = Array.from({ length: longestTest(company) }, (_, i) => i + 1);
  const products = months.map((ahead) => ahead * furthest(0, ...missesAhead(company, ahead)));
  return sum(products) / sum(months.map((ahead) => ahead ** 2));
}

const BARELY = 0.02; // less than this below the forecast isn't worth showing
/** Whether the range is really only about spending more, because past forecasts were rarely too high. */
export const isUpward = (estimate, low) => estimate - low < BARELY * estimate;

export function forecastRange(company, result, weights, plan = {}) {
  const inPeriod = weights.flatMap((weight, month) => (weight ? [month] : []));
  const estimate = totalFor(result.total, weights);
  if (company.isNew) return untestedRange(result, inPeriod, estimate);
  // Finished months are certain, so only the ones left can miss.
  const { lastActual } = company;
  const left = inPeriod.filter((month) => month > lastActual);
  const finished = inPeriod.length - left.length;
  const spent = sum(inPeriod.filter((month) => month <= lastActual).map((m) => result.total[m]));
  if (!left.length)
    return {
      tests: [],
      estimate,
      spent,
      added: 0,
      addedModel: 0,
      addedNew: 0,
      low: estimate,
      high: estimate,
      months: result.total.map((amount) => [amount, amount]),
    };
  const open = weights.map((weight, month) => (month > lastActual ? weight : 0));
  const tests = pastTests(company, left[0] - lastActual, left.length);
  const isTested = tests.length >= ENOUGH_TESTS;

  // An agent on a different model has no history there, and a new agent has none at all, so their own spend
  // could be further off than past forecasts were.
  const onNewModel = result.total.map(
    (_, month) =>
      NEW_MODEL_MISS *
      sum(
        newToModel(plan)
          .filter((name) => isDuring(plan.agentDates?.[name], month))
          .map((name) => result.agents[name].total[month]),
      ),
  );
  const onBenchmark = result.total.map(
    (_, month) =>
      AGENT_MISS * sum(newOnBenchmark(plan).map((name) => result.agents[name]?.total[month] ?? 0)),
  );
  const unsure = onNewModel.map((amount, month) => amount + onBenchmark[month]);
  const addedModel = totalFor(onNewModel, open);
  const addedNew = totalFor(onBenchmark, open);
  const added = addedModel + addedNew;

  // The range widens with distance. When there are enough tests, it adds up to their furthest misses.
  const edge = (furthest) => {
    const rise = riseWithDistance(company, furthest);
    const shape = result.total.map((amount, month) => amount * rise * (month - lastActual));
    const widest = totalFor(shape, open);
    if (!isTested) return shape;
    const target = (estimate - spent) * furthest(0, ...tests.map(({ miss }) => miss));
    return shape.map((value, month) =>
      widest ? (value * target) / widest : (result.total[month] * target) / (estimate - spent || 1),
    );
  };
  const [below, above] = [edge(Math.min), edge(Math.max)];
  const months = result.total.map((amount, month) =>
    month <= lastActual
      ? [amount, amount]
      : [Math.max(0, amount + below[month] - unsure[month]), amount + above[month] + unsure[month]],
  );
  return {
    tests: isTested ? tests : [],
    isEstimated: !isTested, // too long to compare with past forecasts
    estimate,
    spent,
    finished,
    added,
    addedModel,
    addedNew,
    low: sum(inPeriod.map((month) => months[month][0])),
    high: sum(inPeriod.map((month) => months[month][1])),
    months,
  };
}

/**
 * With no history, the range comes from how far published costs vary. Usage per person can be 25% higher or
 * lower, the width of Anthropic's $150 to $250 a month for developers. An agent's cost can be 45% higher or lower, the
 * typical miss when another team's agent stands in for your own (see METHOD.md). Seats cost what they cost.
 */
export const USAGE_MISS = 0.25;
export const AGENT_MISS = 0.45;
function untestedRange(result, inPeriod, estimate) {
  const months = result.total.map((amount, month) => {
    // People's usage and each agent can miss on their own, so it's unlikely they all miss in one direction.
    const misses = [
      result.userSpend[month] * USAGE_MISS,
      ...Object.values(result.agents).map(({ total }) => total[month] * AGENT_MISS),
    ];
    const miss = Math.sqrt(sum(misses.map((value) => value ** 2)));
    return [amount - miss, amount + miss];
  });
  const [low, high] = [0, 1].map((end) => sum(inPeriod.map((month) => months[month][end])));
  // If people's usage and every agent all ran high in the same months, which the range doesn't cover.
  const people = sum(inPeriod.map((month) => result.userSpend[month])) * USAGE_MISS;
  const agents =
    sum(Object.values(result.agents).flatMap(({ total }) => inPeriod.map((m) => total[m]))) *
    AGENT_MISS;
  // With only one kind of cost, running high at once is the range's own high end, so there's nothing to add.
  const isMixed = estimate + people + agents > high + 1;
  const together = isMixed ? { people, agents, high: estimate + people + agents } : null;
  return {
    tests: [],
    isUntested: true,
    estimate,
    spent: 0,
    added: 0,
    low,
    high,
    months,
    together,
    hasUsage: people >= 0.5,
    hasAgents: agents >= 0.5,
  };
}

/** Three figures, rounded up, so a budget still covers what it says it does. */
function roundUp(amount) {
  const step = 10 ** Math.max(0, Math.floor(Math.log10(Math.max(1, amount))) - 2);
  return Math.ceil(amount / step - 1e-6) * step;
}

/** Past misses, smallest first. The 4th of 5 was enough for 4 of them, so it stands for 80%. */
const missesInOrder = (tests) => tests.map(({ miss }) => miss).sort((a, b) => a - b);

const STEP = 0.05;
const LEAST = 0.5; // a budget that's more likely to run out than not isn't worth offering
/**
 * Budgets for a forecast too long to test, from the forecast up to its upper estimate. The usual choice is
 * halfway. That's an assumption, so the page doesn't say how likely any of them is to be enough.
 */
function estimatedChoices({ estimate, high }, round) {
  const choices = [];
  for (let step = Math.round(LEAST / STEP); step * STEP <= 1 + 1e-9; step++) {
    const share = Math.min(1, step * STEP);
    const way =
      share <= USUAL_CONFIDENCE
        ? (0.5 * (share - LEAST)) / (USUAL_CONFIDENCE - LEAST)
        : 0.5 + (0.5 * (share - USUAL_CONFIDENCE)) / (1 - USUAL_CONFIDENCE);
    const amount = round(estimate + (high - estimate) * way);
    if (choices.at(-1)?.amount === amount) choices.pop();
    choices.push({ share, amount });
  }
  return choices;
}

const RECOMMENDED = 5; // the step in the middle
/**
 * Budgets for an organization with no history. The recommended one is the high estimate, because there's nothing
 * yet to say how likely a smaller one is to be enough. That's an assumption. The largest has twice the buffer. The
 * share only marks each one's place, so that the recommended one has the usual share.
 */
function untestedChoices({ estimate, high }, round) {
  return Array.from({ length: RECOMMENDED * 2 + 1 }, (_, step) => ({
    share: LEAST + ((USUAL_CONFIDENCE - LEAST) * step) / RECOMMENDED,
    amount: step
      ? round(estimate + ((high - estimate) * step) / RECOMMENDED)
      : Math.round(estimate),
  })).filter(({ amount }, i, all) => !i || amount > all[i - 1].amount);
}

/** Budgets someone can choose, from 50% likely to be enough, in steps of 5%. */
export function budgetChoices(range, round = roundUp) {
  const { tests, estimate, spent, added } = range;
  if (range.isUntested) return untestedChoices(range, round);
  if (range.isEstimated) return estimatedChoices(range, round);
  if (!tests.length) return [];
  const misses = missesInOrder(tests);
  /** Between two past misses, the steps are spaced evenly. */
  const missAt = (share) => {
    const place = Math.max(0, share * misses.length - 1);
    const below = Math.floor(place + 1e-9);
    const above = Math.min(below + 1, misses.length - 1);
    return misses[below] + (misses[above] - misses[below]) * (place - below);
  };
  const choices = [];
  for (let step = Math.round(LEAST / STEP); step * STEP <= 1 + 1e-9; step++) {
    const share = Math.min(1, step * STEP);
    const amount = round(estimate + (estimate - spent) * Math.max(0, missAt(share)) + added);
    if (choices.at(-1)?.amount === amount) choices.pop(); // keep the higher share
    choices.push({ share, amount });
  }
  return choices;
}

const USUAL_CONFIDENCE = 0.8;
/** The choice closest to a level of confidence. Null if there isn't enough history to offer any. */
export function closestChoice(choices, confidence = USUAL_CONFIDENCE) {
  const distance = ({ share }) => Math.abs(share - confidence);
  return choices.reduce(
    (best, choice) => (best && distance(best) <= distance(choice) ? best : choice),
    null,
  );
}

/** What a group's users, or an agent, would spend in a month like their busiest one so far. */
export const busyGroupSpend = (company, plan, name, spend) =>
  spend * Math.max(1, ...groupInfo(company, plan, name).past);
export const busyAgentSpend = (company, plan, name, spend) =>
  spend * Math.max(1, ...agentInfo(company, plan, name).past);

const ENOUGH_MONTHS = 3;
/**
 * What an agent might spend, from its quietest month so far to its busiest, compared with a steady
 * trend. Null if it's too new to say.
 */
export function agentSpendRange(company, plan, name, spend) {
  const { past, monthsKnown = Infinity } = agentInfo(company, plan, name);
  if (monthsKnown < ENOUGH_MONTHS) return null;
  const more = newToModel(plan).includes(name) ? NEW_MODEL_MISS : 0;
  return [spend * Math.max(0, Math.min(1, ...past) - more), spend * (Math.max(1, ...past) + more)];
}
