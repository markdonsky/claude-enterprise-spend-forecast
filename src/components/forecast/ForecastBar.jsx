import { useState } from 'react';
import { companyFor, getCompany } from '../../data/companies.js';
import { datesOf, scopeLabel, stageOf } from '../../model/forecasts.js';
import { planFor } from '../../model/plan.js';
import DeleteForecast from '../shared/DeleteForecast.jsx';
import More from '../shared/More.jsx';
import Scope from '../shared/GroupChecklist.jsx';
import { Dialog, FormButtons } from '../shared/ui.jsx';

/** Which forecast is open, what it covers, and where it stands. */
export default function ForecastBar({ company, state, active, update, updateActive }) {
  const [dialog, setDialog] = useState(null);
  const { forecasts, companyId, tab } = state;
  const stage = stageOf(company, active);
  const close = () => setDialog(null);
  const isBudget = tab === 'budget';
  const hasBudget = Boolean(active.budget || active.draft);
  const edit = ({ name, scope }) =>
    updateActive({
      name,
      scope,
      plan: companyId === 'new' ? active.plan : planFor(companyFor(companyId, scope), active.plan),
      draft: null,
    });
  const remove = () => {
    const rest = forecasts.filter((item) => item !== active);
    update({ forecasts: rest, activeId: null });
  };
  return (
    <div className="forecast-bar fields">
      <h1>{active.name}</h1>
      <span className="muted">
        {scopeLabel(active.scope)}, {datesOf(active)}
      </span>
      <span className={`status ${stage.id}`}>{stage.label}</span>
      {!active.isPast && (
        <More>
          <button type="button" onClick={() => setDialog('edit')}>
            {companyId === 'new' ? 'Rename' : 'Edit name and groups'}
          </button>
          {!isBudget && (
            <button type="button" onClick={() => setDialog('delete')}>
              Delete forecast
            </button>
          )}
          {isBudget && hasBudget && (
            <button type="button" onClick={() => setDialog('delete budget')}>
              Delete budget
            </button>
          )}
        </More>
      )}
      {dialog === 'edit' && (
        <EditForecast
          active={active}
          groupNames={companyId === 'new' ? [] : getCompany(companyId).groupNames}
          onSave={edit}
          onClose={close}
        />
      )}
      {dialog === 'delete budget' && (
        <Dialog title={`Delete the budget for ${active.name}?`} small onClose={close}>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              close();
              updateActive({
                status: 'draft',
                draft: null,
                budget: null,
                isNews: false,
                activity: [],
                limitsSetOn: null,
                limitsCarried: false,
              });
            }}
          >
            <p>
              This deletes the budget and its approval history. It doesn’t delete the forecast
              {active.limitsSetOn && ' or change the spend limits you’ve set'}.
            </p>
            <FormButtons submit="Delete budget" onCancel={close} />
          </form>
        </Dialog>
      )}
      {dialog === 'delete' && <DeleteForecast item={active} onDelete={remove} onClose={close} />}
    </div>
  );
}

/** The name, and which groups it covers until there's a budget. */
function EditForecast({ active, groupNames, onSave, onClose }) {
  const [name, setName] = useState(active.name);
  const [scope, setScope] = useState(active.scope);
  const ready = name.trim() && (!scope || scope.length > 0);
  return (
    <Dialog title="Edit forecast" small onClose={onClose}>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (!ready) return;
          onSave({ name: name.trim(), scope });
          onClose();
        }}
      >
        <label className="stacked">
          Name
          <input type="text" value={name} onChange={(event) => setName(event.target.value)} />
        </label>
        {!groupNames.length ? null : active.status === 'draft' ? (
          <Scope groupNames={groupNames} scope={scope} onChange={setScope} />
        ) : (
          <p className="muted">To change the groups, select Edit budget first.</p>
        )}
        <FormButtons submit="Save" disabled={!ready} onCancel={onClose} />
      </form>
    </Dialog>
  );
}
