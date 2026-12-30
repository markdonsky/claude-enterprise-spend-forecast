// Which models a group uses, or every group. It starts at the current mix. Someone can adjust that, or limit
// which models are allowed, choose when it applies, and go back to the current mix at any time.
import { EVERYONE, MODELS } from '../../model/constants.js';
import {
  clearShares,
  mixDuring,
  modelAccess,
  setModelDates,
  setModelAccess,
  setShares,
  sharesNow,
} from '../../model/mix.js';
import { groupNames, monthsOf, openSpan } from '../../model/plan.js';
import { trendsRecord } from '../../model/records.js';
import { monthLabel, rangeLabel } from '../../model/time.js';
import ChangeDates from '../changes/ChangeDates.jsx';
import ModelNote from '../shared/ModelNote.jsx';
import SplitBar from '../shared/SplitBar.jsx';

const COLORS = ['#8C4426', '#C6613F', '#E6A98F', '#F3D9CC'];
const DARK_TEXT_FROM = 2;
const LEAST_CAPABLE = MODELS.length - 1;

export default function ModelChoice({ company, plan, name, onPlan }) {
  const isAll = name === EVERYONE;
  const names = isAll ? groupNames(company, plan) : [name];
  const limits = names.map((group) => modelAccess(plan, group));
  const access = limits.every((limit) => limit === limits[0]) ? limits[0] : null; // null if they vary
  const changes = names.map((group) => plan.groups[group]?.models).filter(Boolean);
  const isChanged = changes.length > 0;
  const mix = mixDuring(company, plan, name);
  const isNew = company.isNew || (!isAll && !company.groups[name]);
  const span = openSpan(company, plan);
  const months = monthsOf(company, plan, changes[0]);
  const isSameDates = changes.every(
    ({ start, end }) => start === changes[0].start && end === changes[0].end,
  );
  // A different mix or limit keeps the dates someone chose.
  const save = (next) => onPlan(setModelDates(company, next, names, months));
  const limit = (to) => save(setModelAccess(clearShares(company, plan, name, 'models'), names, to));
  const change = (value) =>
    save(setShares(company, plan, name, 'models', value, access ? { access } : {}));
  return (
    <div className="model-choice">
      <div className="row">
        <h4>{isChanged ? 'Adjusted mix' : isNew ? 'Typical mix' : 'Current mix'}</h4>
        {isChanged && (
          <button
            type="button"
            className="link"
            onClick={() => onPlan(clearShares(company, plan, name, 'models'))}
          >
            Reset to {isNew ? 'typical' : 'current'} mix
          </button>
        )}
      </div>
      <p className="muted">
        {isChanged
          ? isSameDates
            ? `Applies to ${rangeLabel(...months)}.`
            : 'Dates vary by group.'
          : isNew
            ? 'An estimate until there’s actual usage. Drag to adjust.'
            : `${plan.growth.people ? `Based on actual usage from ${trendsRecord(company).range}, continuing that trend through ${monthLabel(plan.span[1])}` : `Based on actual usage in ${monthLabel(company.lastActual)}`}. Drag to adjust.`}
        {isAll && ' Changing this replaces any changes you’ve made to individual groups.'}
      </p>
      <ModelFields
        {...{ company, name, mix, access }}
        now={isNew ? null : sharesNow(company, name, 'models')}
        onMix={change}
        onAccess={limit}
      />
      {isChanged && <ModelNote />}
      {isChanged && isSameDates && (
        <ChangeDates
          span={span}
          from={months[0]}
          to={months[1]}
          onChange={({ from, to }) => onPlan(setModelDates(company, plan, names, [from, to]))}
        />
      )}
    </div>
  );
}

/** The mix, and the most capable model allowed. */
export function ModelFields({ company, mix, now, access, onMix, onAccess }) {
  // A limited group can only mix the models it's allowed.
  const first = access ?? 0;
  const parts = MODELS.map(({ short, tags }, i) => ({
    name: short,
    tags,
    share: mix[i],
    color: COLORS[i],
    textColor: i >= DARK_TEXT_FROM ? '#141413' : '#fff',
    note: now && `${Math.round(now[i])}% in ${monthLabel(company.lastActual)}`,
  })).slice(first);
  return (
    <>
      <SplitBar parts={parts} onChange={(shares) => onMix([...Array(first).fill(0), ...shares])} />
      <label className="stacked">
        Model access
        <select value={access ?? 'vary'} onChange={(event) => onAccess(Number(event.target.value))}>
          {access == null && <option value="vary">Varies by group</option>}
          <option value={0}>All models</option>
          {MODELS.slice(1).map(({ short }, i) => (
            <option key={short} value={i + 1}>
              {i + 1 === LEAST_CAPABLE ? `${short} only` : `${short} and below`}
            </option>
          ))}
        </select>
      </label>
      {access > 0 && (
        <p className="muted">
          Usage on other models moves to {MODELS[access].short}. This only changes the forecast. To
          restrict access, go to Organization settings &gt; Roles.
        </p>
      )}
    </>
  );
}
