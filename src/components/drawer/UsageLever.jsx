import { plural, dollars } from '../../lib/format.js';
import { splitByWeight, sum } from '../../lib/math.js';
import { EVERYONE, USER_TYPES } from '../../model/constants.js';
import { clearShares, modelEffect, setShares, sharesNow, sharesOf } from '../../model/mix.js';
import { groupInfo, groupNames } from '../../model/plan.js';
import { usersIn, usersToday } from '../../model/people.js';
import { monthName, periodLabel } from '../../model/time.js';
import SplitBar from '../shared/SplitBar.jsx';

const COLORS = ['#CFE0F5', '#86ADDD', '#2F5F9E'];

/** How much people use Claude: the mix of light, typical, and heavy users over the forecast. */
export default function UsageLever({ company, plan, period, group, onPlan }) {
  const names = group === EVERYONE ? groupNames(company, plan) : [group];
  const split = sharesOf(company, plan, group, 'split');
  const isNew = company.isNew || (!company.groups[group] && group !== EVERYONE);
  const now = isNew ? null : sharesNow(company, group, 'split');
  const users = splitByWeight(split, usersIn(company, plan, group));
  // The counts are at the end of the forecast. Say so when that isn't how many there are today.
  const byEnd =
    !isNew && usersIn(company, plan, group) !== usersToday(company, plan, group)
      ? ` by ${monthName(plan.span[1])}`
      : '';

  /** What each type of user spends now, weighted by where those users are. */
  const costOf = (type) => {
    const sizes = names.map(
      (name) =>
        usersIn(company, plan, name) * sharesOf(company, plan, name, 'split')[type] || 0.001,
    );
    return (
      sum(
        names.map(
          (name, i) =>
            groupInfo(company, plan, name).costs[type] *
            modelEffect(company, plan, name) *
            sizes[i],
        ),
      ) / sum(sizes)
    );
  };
  const parts = USER_TYPES.map(({ name, tags }, i) => ({
    name,
    tags,
    share: split[i],
    color: COLORS[i],
    textColor: i === 2 ? '#fff' : '#141413',
    note: `${now ? `${Math.round(now[i])}% now. ` : ''}${plural(users[i], 'person', 'people')}${byEnd}, about ${dollars(costOf(i))} per person per month`,
  }));
  return (
    <div className="split-control">
      <div className="row">
        <h4>Usage mix</h4>
        {names.some((name) => plan.groups[name]?.split) && (
          <button
            type="button"
            className="link"
            onClick={() => onPlan(clearShares(company, plan, group, 'split'))}
          >
            Reset
          </button>
        )}
      </div>
      <p className="muted">
        {isNew
          ? 'A typical mix. Drag to adjust.'
          : `Average for ${periodLabel(period)}, continuing the recent trend. Drag to adjust.`}
      </p>
      <SplitBar
        parts={parts}
        onChange={(shares) => onPlan(setShares(company, plan, group, 'split', shares))}
      />
    </div>
  );
}
