import { levelsFor } from '../../data/levels.js';
import { aboutDollars, dollars, exactDollars, plural } from '../../lib/format.js';
import { setUse } from '../../model/rollout.js';
import LevelSlider from './LevelSlider.jsx';

/** How much each person in a new group will use Claude, and what that costs. */
export default function UsePerPerson({ plan, name, people, onPlan }) {
  const { perUser } = plan.newGroups[name];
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
    </LevelSlider>
  );
}
