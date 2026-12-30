// What someone says is coming up: a busy season, a project, people who join for a while, or something that
// stops. Each one applies only to its own months, on top of everything else in the plan.
//   { id, text: what they said, about: { kind: 'everything' | 'group' | 'agent', name },
//     times: how busy it is, where 2 is twice as busy, or
//     work:  how many runs a month an agent does instead, or
//     add:   how many people join, or leave with a negative number,
//     every: with `add`, true if that many join or leave every month, and stay that way afterward,
//     from, to: its first and last month }
//     days: how many days it lasts in each month, or null for all of them
// Anything still missing is null, and it changes nothing until someone fills it in.

import { sum } from '../lib/math.js';
import { daysIn, monthsBetween } from './time.js';

const hasAmount = ({ times, work, add }) => [times, work, add].some((value) => value != null);
export const isReady = (item) =>
  Boolean(item.about) &&
  hasAmount(item) &&
  item.from != null &&
  item.to != null &&
  item.to >= item.from;

const inMonth = (plan, month) =>
  plan.expected.filter((item) => isReady(item) && month >= item.from && month <= item.to);
const covers = ({ about }, kind, name) =>
  about.kind === 'everything' || (about.kind === kind && about.name === name);

/** How many people join a group, or leave it, in one month. */
export const expectedPeople = (plan, name, month) =>
  plan.expected
    .filter((item) => isReady(item) && item.add != null && month >= item.from)
    .filter(({ about }) => about.kind === 'group' && about.name === name)
    .reduce((total, { add, every, from, to }) => {
      if (every) return total + add * (Math.min(month, to) - from + 1);
      return month <= to ? total + add : total;
    }, 0);

/** Applies what's coming up to one month of an agent's work, or of a group's spend per user. */
export const withExpected = (plan, kind, name, month, value) =>
  inMonth(plan, month)
    .filter((item) => item.add == null && covers(item, kind, name))
    .reduce((now, item) => (item.work != null ? item.work : now * timesIn(item, month)), value);

/** How busy a month is, on average. Doubling for 7 of February's 28 days is 1.25. */
const timesIn = ({ times, days }, month) => {
  const share = days ? Math.min(1, days / daysIn(month)) : 1;
  return 1 + (times - 1) * share;
};

export const withoutExpected = (plan) => (plan.expected.length ? { ...plan, expected: [] } : plan);

const nextId = ({ expected }) => Math.max(0, ...expected.map(({ id }) => id)) + 1;
/** Adds what someone said, newest first. */
export const addExpected = (plan, items) => ({
  ...plan,
  expected: [...items.map((item, i) => ({ ...item, id: nextId(plan) + i })), ...plan.expected],
});
export const changeExpected = (plan, id, change) => ({
  ...plan,
  expected: plan.expected.map((item) => (item.id === id ? { ...item, ...change } : item)),
});
export const removeExpected = (plan, id) => ({
  ...plan,
  expected: plan.expected.filter((item) => item.id !== id),
});

// ----- changes shorter than a month
// The forecast works in months, so a change that lasts a week counts for part of one: 7 of its days.
export const DAYS = { day: 1, week: 7 };

/** The most days a change can last in each of its months, which is all of the shortest one. */
export const mostDays = ({ from, to }) =>
  from == null ? 31 : Math.min(...monthsBetween(from, Math.max(from, to ?? from)).map(daysIn));

/**
 * How many days something lasts in each of its months, or null if it's all of them. A week named for two months, such
 * as December and July, is a week in each, but six weeks over two months is split between them.
 */
export function daysEach(days, from, to) {
  if (!days) return null;
  const item = { from, to };
  const months = from == null ? 1 : Math.max(1, (to ?? from) - from + 1);
  const each = days > mostDays(item) ? days / months : days;
  return each >= mostDays(item) ? null : each;
}

/** The change in usage for its months as a whole, where 1.16 is 16% more. */
export const averageTimes = (item) => {
  const months = monthsBetween(item.from, item.to);
  return sum(months.map((month) => timesIn(item, month))) / months.length;
};
