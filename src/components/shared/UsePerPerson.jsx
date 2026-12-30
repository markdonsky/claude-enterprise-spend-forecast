import { levelsFor } from '../../data/levels.js';
import { aboutDollars, dollars, exactDollars, plural } from '../../lib/format.js';
import { modelEffect } from '../../model/mix.js';
import { setUse } from '../../model/rollout.js';
import LevelSlider from './LevelSlider.jsx';

/** How much each person in a new group will use Claude, and what that costs. */
export default function UsePerPerson({ company, plan, name, people, onPlan }) {
  const { perUser } = plan.newGroups[name];
  const effect = company ? modelEffect(company, plan, name) : 1;
  const isRemixed = Math.abs(effect - 1) >= 0.005;
  return (
    <LevelSlider
      label={`${name}: how much they’ll use Claude`}
      levels={levelsFor(name, plan.newGroups[name])}
      value={perUser}
      exact="Usage per person per month"
      format={exactDollars}
      onChange={(value) => value > 0 && onPlan(setUse(plan, name, Math.round(value * 100) / 100))}
    >
      {plural(people, 'person', 'people')} × {aboutDollars(perUser)} each ={' '}
      <b>{dollars(people * perUser)} per month</b>
      {isRemixed && (
        <>
          {' '}
          on the typical mix of models. With the mix below, it’s {aboutDollars(
            perUser * effect,
          )}{' '}
          each, or <b>{dollars(people * perUser * effect)} per month</b>.
        </>
      )}
    </LevelSlider>
  );
}
