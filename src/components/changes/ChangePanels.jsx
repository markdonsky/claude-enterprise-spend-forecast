// In the drawer: adding a change, and editing one.
import { useState } from 'react';
import { NEW_AGENTS } from '../../data/agents.js';
import { agentNames } from '../../model/agentPlan.js';
import { changeExpected } from '../../model/expected.js';
import { groupNames, openSpan } from '../../model/plan.js';
import { NOTHING, addChanges, kindOf } from '../../model/planned.js';
import { monthLabel } from '../../model/time.js';
import ChangeForm from './ChangeForm.jsx';
import DescribeChange from './DescribeChange.jsx';
import { DrawerRow, Setting } from '../drawer/Drawer.jsx';

/** Opens a form for a change in chosen months, already filled in for this group or agent. */
export const PlanFor = ({ about, title, kind, onPlace }) => (
  <button
    type="button"
    className="link"
    onClick={() =>
      onPlace({
        view: 'change',
        kind,
        about,
        title,
        key: `${kind} ${about.name}`,
      })
    }
  >
    {title}
  </button>
);

/** The place for a form that starts with nothing chosen but the kind of change. */
export const changePlace = (kind, about, title) => ({
  view: 'change',
  kind,
  about,
  title,
  key: kind,
});

export function Add(props) {
  const { company, plan, onPlace, go, onSaveNow } = props;
  const [isReviewing, setReviewing] = useState(false);
  const [first, last] = openSpan(company, plan);
  const group = { kind: 'group', name: groupNames(company, plan)[0] };
  const agents = agentNames(company, plan).filter((name) => name !== NEW_AGENTS);
  return (
    <>
      {!isReviewing && (
        <>
          <p className="muted">
            Changes apply to {monthLabel(first)}
            {last > first && ` to ${monthLabel(last)}`} unless you choose other months.
            {first > plan.span[0] && ' Earlier months are complete.'}
          </p>
          <Setting title="What’s changing?">
            <DrawerRow
              title="People"
              note="Add or remove people"
              onOpen={() => onPlace(changePlace('add', group, 'Add or remove people'))}
            />
            <DrawerRow
              title="Usage"
              note="Plan a busy or quiet period, such as a launch or a holiday"
              onOpen={() =>
                onPlace(changePlace('times', { kind: 'everything', name: null }, 'Change usage'))
              }
            />
            <DrawerRow
              title="New agent"
              note="Plan an agent that hasn’t started yet"
              onOpen={go('expected')}
            />
            {agents.length > 0 && (
              <DrawerRow
                title="Active agent"
                note="Change an agent’s usage, cost, or model"
                onOpen={go('agents')}
              />
            )}
            <DrawerRow
              title="Models"
              note="Change which models people use"
              onOpen={() =>
                onPlace(changePlace('models', { kind: 'everything', name: null }, 'Change models'))
              }
            />
          </Setting>
        </>
      )}
      <DescribeChange
        {...props}
        onReview={setReviewing}
        onAdd={(items) => onSaveNow(addChanges(company, plan, items))}
      />
    </>
  );
}

/** A change in chosen months: a new one, or one someone is editing. */
export function Change({ place, ...props }) {
  const { company, plan, onReturn, onSaveNow, onClose } = props;
  const { kind, about, item, newGroup } = place;
  const [first, last] = openSpan(company, plan);
  const start =
    kind === 'add'
      ? { add: newGroup ? 50 : 10, newGroup, from: first, to: last }
      : kind === 'models'
        ? { access: 0, from: first, to: last }
        : { times: 1, from: last, to: last };
  const base = item
    ? { ...plan, expected: plan.expected.filter(({ id }) => id !== item.id) }
    : plan;
  return (
    <ChangeForm
      {...props}
      base={base}
      items={[item ?? { ...NOTHING, about, ...start }]}
      only={kind}
      action={item ? 'Save' : 'Add change'}
      onSave={(items) =>
        onSaveNow(
          // Editing can turn a change into a different kind, which the plan keeps somewhere else.
          item && ['times', 'add', 'work'].includes(kindOf(items[0]))
            ? changeExpected(plan, item.id, items[0])
            : addChanges(company, base, items),
        )
      }
      onCancel={() => (place.back ? onReturn(place.back) : onClose())}
    />
  );
}
