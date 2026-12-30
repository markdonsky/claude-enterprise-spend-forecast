// Percentages in a plan: each group's mix of models, and of light, typical, and heavy users. They start at the recent
// mix and carry on its trend.
import { averageSpend, mixPrice } from '../data/companies.js';
import { clamp, sum } from '../lib/math.js';
import { EVERYONE } from './constants.js';
import { usersIn } from './people.js';
import { EMPTY_PLAN, datesFrom, groupInfo, groupNames, isDuring, monthsOf } from './plan.js';

export const setModelDates = (company, plan, names, months) => ({
  ...plan,
  groups: {
    ...plan.groups,
    ...Object.fromEntries(
      names
        .filter((name) => plan.groups[name]?.models)
        .map((name) => [
          name,
          {
            ...plan.groups[name],
            models: { ...plan.groups[name].models, ...datesFrom(company, plan, months) },
          },
        ]),
    ),
  },
});

/** What a percentage split applies to: work for models, and users for user types. */
const KINDS = {
  split: {
    today: (info) => info.split,
    shift: (info) => info.splitShift,
    weigh: (company, plan, name) => usersIn(company, plan, name),
  },
  models: {
    today: (info) => info.mix,
    shift: (info) => info.mixShift,
    weigh: (company, plan, name) => spendWeight(company, plan, name),
  },
};

/** Keeps shares at zero or more, adding up to 100. */
function tidyShares(shares) {
  const inside = shares.map((share) => Math.max(0, share));
  return inside.map((share) => (share * 100) / (sum(inside) || 1));
}

/** One group's shares in one month if nobody changes them: the recent shift carries on. */
function usualShares(company, plan, name, kind, month) {
  const info = groupInfo(company, plan, name);
  const today = KINDS[kind].today(info);
  if (!plan.trending) return today;
  const months = (month + company.monthsToJanuary) * plan.growth.people;
  return tidyShares(today.map((share, i) => share + KINDS[kind].shift(info)[i] * months));
}

export const spendWeight = (company, plan, name) =>
  usersIn(company, plan, name) *
  averageSpend(sharesOf(company, plan, name, 'split'), groupInfo(company, plan, name).costs);

const monthsIn = ([first, last]) => Array.from({ length: last - first + 1 }, (_, i) => first + i);

const averageOf = (all) => all[0].map((_, i) => sum(all.map((shares) => shares[i])) / all.length);

/**
 * Moves the predicted shares so they average what someone set, and keeps their month-to-month change,
 * as long as no share would go below zero in any month.
 */
function sharesAround(target, predicted, usual) {
  const average = averageOf(predicted);
  const changes = (shares) => shares.map((share, i) => share - average[i]);
  const room = predicted.flatMap((shares) =>
    changes(shares).map((value, i) => (value < 0 ? target[i] / -value : 1)),
  );
  const size = clamp(Math.min(...room), 0, 1);
  return tidyShares(changes(usual).map((change, i) => target[i] + change * size));
}

/** The most capable model a group can use, by its place in MODELS. 0 allows them all. */
export const modelAccess = (plan, name) => plan.groups[name]?.models?.access ?? 0;

export const setModelAccess = (plan, names, access) =>
  names.reduce(
    (next, name) =>
      withGroupChange(next, name, 'models', access ? { access, everyone: true } : null),
    plan,
  );

/** Work on models a group can't use moves to the most capable one it can. */
const limitTo = (shares, access) =>
  shares.map((share, i) => {
    if (i < access) return 0;
    return i === access ? sum(shares.slice(0, access + 1)) : share;
  });

/** One group's shares in one month of the forecast. */
export function sharesInMonth(company, plan, name, kind, month) {
  const change = plan.groups[name]?.[kind];
  const usual = usualShares(company, plan, name, kind, month);
  if (!change || month < plan.span[0] || !isDuring(change, month)) return usual;
  if (!change.value) return limitTo(usual, change.access);
  if (change.start != null) return change.value;
  const predicted = monthsIn(change.over ?? plan.span).map((m) =>
    usualShares(company, plan, name, kind, m),
  );
  return sharesAround(change.value, predicted, usual);
}

/**
 * How much someone's own model changes multiply a group's usage by, in the forecast's last month. 1 means no change, so
 * anything that shows a cost per person can include them.
 */
export function modelEffect(company, plan, name) {
  const [, last] = plan.span;
  const price = (some) => mixPrice(sharesInMonth(company, some, name, 'models', last));
  const { models, ...others } = plan.groups[name] ?? {};
  if (!models) return 1;
  return price(plan) / price({ ...plan, groups: { ...plan.groups, [name]: others } });
}

/** Percentages by user type ("split") or by model ("models"), on average over the forecast. For everyone, it's the weighted average. */
export function sharesOf(company, plan, name, kind) {
  if (name !== EVERYONE) {
    return averageOf(
      monthsIn(plan.span).map((month) => sharesInMonth(company, plan, name, kind, month)),
    );
  }
  const names = groupNames(company, plan);
  const weights = names.map((group) => KINDS[kind].weigh(company, plan, group));
  const shares = names.map((group) => sharesOf(company, plan, group, kind));
  return shares[0].map(
    (_, i) => sum(shares.map((share, g) => share[i] * weights[g])) / (sum(weights) || 1),
  );
}

/** The mix of models while a change to it lasts, or over the forecast if nothing changed. */
export function mixDuring(company, plan, name) {
  const { start = null, end = null } =
    groupNames(company, plan)
      .filter((group) => name === EVERYONE || group === name)
      .map((group) => plan.groups[group]?.models)
      .find(Boolean) ?? {};
  if (start == null && end == null) return sharesOf(company, plan, name, 'models');
  // Only the months it lasts, with the change itself left in place.
  const [from, to] = monthsOf(company, plan, { start, end });
  const span = [from, Math.max(from, to)]; // it can start after the forecast ends
  return sharesOf(company, { ...plan, span }, name, 'models');
}

/** The same percentages now, before anything changes. */
export const sharesNow = (company, name, kind) => sharesOf(company, EMPTY_PLAN, name, kind);

function withGroupChange(plan, name, kind, change) {
  const group = { ...plan.groups[name] };
  if (change) group[kind] = { start: null, ...change };
  else delete group[kind];
  const groups = { ...plan.groups, [name]: group };
  if (!Object.keys(group).length) delete groups[name];
  return { ...plan, groups };
}

/** Sets percentages. `choice` remembers which menu option set a model mix; dragging makes it "custom". */
export function setShares(company, plan, name, kind, shares, options = {}) {
  if (name === EVERYONE) {
    const names = groupNames(company, plan);
    const fitted = fitShares(
      names.map((group) => sharesOf(company, plan, group, kind)),
      names.map((group) => KINDS[kind].weigh(company, plan, group)),
      shares,
    );
    return names.reduce(
      (next, group, i) =>
        setShares(company, next, group, kind, fitted[i], { ...options, everyone: true }),
      plan,
    );
  }
  const change = { everyone: false, choice: 'custom', value: shares, ...options };
  return withGroupChange(plan, name, kind, change);
}

/** Adjusts every group's shares until together they match the target, keeping each group's character. */
function fitShares(groups, weights, target) {
  const all = sum(weights) || 1;
  const fitted = groups.map((shares) => shares.map((share) => Math.max(share, 0.01)));
  for (let round = 0; round < 80; round++) {
    target.forEach((share, i) => {
      const current = sum(fitted.map((shares, g) => shares[i] * weights[g])) / all;
      for (const shares of fitted) shares[i] = current ? (shares[i] * share) / current : 0;
    });
    for (const shares of fitted) {
      const size = sum(shares) || 1;
      shares.forEach((share, i) => (shares[i] = (share * 100) / size));
    }
  }
  return fitted;
}

export function clearShares(company, plan, name, kind) {
  const names = name === EVERYONE ? groupNames(company, plan) : [name];
  return names.reduce((next, group) => withGroupChange(next, group, kind, null), plan);
}
