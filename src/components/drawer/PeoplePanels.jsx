// In the drawer: everyone, and one group.
import { forecastParts } from '../../model/explain.js';
import Calc from '../shared/Calc.jsx';
import { personSource } from '../../data/costSources.js';
import { count, dollars, plural } from '../../lib/format.js';
import { EVERYONE } from '../../model/constants.js';
import { addUsers, usersIn, usersToday } from '../../model/people.js';
import { newGroupOf } from '../../model/planned.js';
import { groupNames } from '../../model/plan.js';
import { resizeAgents } from '../../model/rollout.js';
import { monthLabel, monthName, totalFor } from '../../model/time.js';
import Adoption from '../shared/Adoption.jsx';
import { PlanFor, changePlace } from '../changes/ChangePanels.jsx';
import { AboutPeople } from '../shared/AboutBenchmarks.jsx';
import UsePerPerson from '../shared/UsePerPerson.jsx';
import { DrawerRow, Setting } from './Drawer.jsx';
import JoinSelect from './JoinSelect.jsx';
import ModelChoice from './ModelChoice.jsx';
import { BudgetNote } from '../forecast/SpendRows.jsx';
import { SourceNote } from '../shared/Source.jsx';
import { seatWords } from '../forecast/Rows.jsx';
import Trend from './Trend.jsx';
import UsageLever from './UsageLever.jsx';
import { NumberField } from '../shared/ui.jsx';

export function People(props) {
  const { company, plan, result, weights, tracked, go, onPlace } = props;
  const names = groupNames(company, plan);
  const explain = forecastParts({ company, plan, result, weights });
  return (
    <>
      <dl className="drawer-facts">
        <div>
          <dt>Seats</dt>
          <dd>
            <Calc of={explain.seats}>{dollars(totalFor(result.seatFees, weights))}</Calc>
          </dd>
        </div>
        <div>
          <dt>Usage</dt>
          <dd>
            <Calc of={explain.usage}>{dollars(totalFor(result.userSpend, weights))}</Calc>
          </dd>
        </div>
      </dl>
      <p className="muted">
        {seatWords(company, plan, result)}. Usage is billed separately. Select a group to change its
        people, usage, or models.
      </p>
      {company.isNew ? (
        <Setting title="Time to typical usage">
          <Adoption {...props} />
        </Setting>
      ) : (
        <Setting title="Usage per person">
          <Trend {...props} kind="people" />
        </Setting>
      )}
      <Setting title="Models for all groups">
        <ModelChoice {...props} name={EVERYONE} />
      </Setting>
      <Setting title="Groups">
        {names.map((name) => {
          const amount = totalFor(result.groups[name].total, weights);
          return (
            <DrawerRow
              key={name}
              title={name}
              value={dollars(amount)}
              parts={() => explain.group(name)}
              note={
                tracked ? (
                  <BudgetNote amount={amount} {...tracked.of(name)} months={tracked.months} />
                ) : (
                  plural(usersIn(company, plan, name), 'person', 'people')
                )
              }
              onOpen={go('group', name)}
            />
          );
        })}
        <button
          type="button"
          className="link"
          onClick={() =>
            onPlace({
              ...changePlace('add', null, 'Add a group'),
              newGroup: newGroupOf(),
            })
          }
        >
          Add a group
        </button>
      </Setting>
    </>
  );
}

export function Group(props) {
  const { company, plan, name, onPlan } = props;
  const isNew = !company.groups[name];
  const about = { kind: 'group', name };
  const { start } = plan.users[name] ?? {};
  const use = plan.newGroups[name];
  const source = personSource(company, plan, name);
  const now = usersToday(company, plan, name);
  const planned = props.result.groups[name].users[plan.span[1]];
  return (
    <>
      <Setting
        title="People"
        value={
          !isNew &&
          (planned === now
            ? plural(now, 'person', 'people')
            : `${count(now)} now, ${count(planned)} by ${monthName(plan.span[1])}`)
        }
      >
        {isNew ? (
          <div className="side-by-side">
            <label className="stacked">
              {' '}
              People
              <NumberField
                value={usersIn(company, plan, name)}
                onChange={(value) =>
                  onPlan(resizeAgents(company, plan, addUsers(company, plan, name, value)))
                }
              />
            </label>
            {plan.span[0] !== plan.span[1] && (
              <label className="stacked">
                Start
                <JoinSelect
                  label="Start"
                  span={plan.span}
                  value={start}
                  onChange={(month) =>
                    onPlan(addUsers(company, plan, name, usersIn(company, plan, name), month))
                  }
                />
              </label>
            )}
          </div>
        ) : (
          <SourceNote
            kind="actual"
            text={`${monthLabel(company.lastActual)}. ${
              planned === now
                ? 'This stays the same unless you plan a change.'
                : `Your changes ${planned > now ? 'add' : 'remove'} ${plural(Math.abs(planned - now), 'person', 'people')}, for ${count(planned)} by ${monthName(plan.span[1])}.`
            }`}
          />
        )}
        <PlanFor {...props} about={about} title="Add or remove people" kind="add" />
      </Setting>
      <Setting title="Usage per person">
        {use?.perUser != null ? (
          <>
            <UsePerPerson {...props} people={usersIn(company, plan, name)} />
            <AboutPeople />
          </>
        ) : (
          <SourceNote {...source} />
        )}
        {(use?.perUser == null || plan.groups[name]?.split) && (
          <UsageLever {...props} group={name} />
        )}
        <PlanFor {...props} about={about} title="Plan a busy or quiet period" kind="times" />
      </Setting>
      <Setting title="Models">
        <ModelChoice {...props} name={name} />
      </Setting>
    </>
  );
}
