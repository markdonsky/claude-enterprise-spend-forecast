// The people in a plan: how many are in each group, month by month, and groups that don't have Claude yet.
import { clamp, splitByWeight, sum } from '../lib/math.js';
import { EVERYONE } from './constants.js';
import { groupInfo, groupNames, openSpan, uniqueName } from './plan.js';
import { agentNames } from './agentPlan.js';

/** Users to add by the end of the forecast. */
export function usersAdded(company, plan, name) {
  if (name === EVERYONE)
    return sum(groupNames(company, plan).map((group) => usersAdded(company, plan, group)));
  return plan.users[name]?.add ?? 0;
}

export function usersToday(company, plan, name) {
  if (name === EVERYONE) return sum(Object.values(company.groups).map((group) => group.users));
  return groupInfo(company, plan, name).users;
}

/** Users at the end of the forecast. */
export const usersIn = (company, plan, name) =>
  usersToday(company, plan, name) + usersAdded(company, plan, name);

/** The whole number of users in a group in one month. */
export function usersInMonth(company, plan, name, month) {
  const today = usersToday(company, plan, name);
  const { add = 0, start = null, by } = plan.users[name] ?? {};
  if (start != null) return today + (month >= start ? add : 0);
  const [first, end] = openSpan(company, plan);
  const last = Math.min(by ?? end, end);
  const share =
    month >= last ? 1 : clamp((month - first + 1) / Math.max(1, last - first + 1), 0, 1);
  return today + Math.round(add * share);
}

/** Adds users, or removes them with a negative number. For everyone, they're shared by size. */
export function addUsers(company, plan, name, add, start) {
  const whole = Math.round(clamp(add, -2e6, 2e6));
  if (name === EVERYONE) {
    const names = groupNames(company, plan);
    const sizes = names.map((group) => usersToday(company, plan, group));
    const parts = splitByWeight(sizes, Math.abs(whole));
    return names.reduce(
      (next, group, i) => addUsers(company, next, group, Math.sign(whole) * parts[i], start),
      plan,
    );
  }
  const most = Math.max(whole, -usersToday(company, plan, name));
  const from = start === undefined ? (plan.users[name]?.start ?? null) : start;
  const users = { ...plan.users, [name]: { add: most, start: from } };
  if (!most && !plan.newGroups[name]) delete users[name];
  return { ...plan, users };
}

export function addNewGroup(company, plan, { name, source, users, start }) {
  const unique = uniqueName(name, [...groupNames(company, plan), ...agentNames(company, plan)]);
  const withGroup = { ...plan, newGroups: { ...plan.newGroups, [unique]: source } };
  return { plan: addUsers(company, withGroup, unique, users, start), name: unique };
}
