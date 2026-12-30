// A budget is a draft until someone marks it as approved. Approval happens somewhere else, such as in email, so
// this only records it.
import { useState } from 'react';
import { cleanHtml, plainText, withLinks } from '../../lib/richText.js';
import { stageOf } from '../../model/forecasts.js';
import { FormButtons } from '../shared/ui.jsx';

const HOW =
  'Get approval the way you usually do, such as by email. Then mark the budget as approved here.';
const STAGES = [
  {
    id: 'draft',
    title: 'Draft',
    text: ({ draft }) =>
      draft?.amount == null
        ? `If the forecast changes, so does the budget. ${HOW}`
        : `You set this budget’s amount, so it stays the same if the forecast changes. ${HOW}`,
  },
  {
    id: 'approved',
    title: 'Approved',
    text: () => 'The budget is locked. You can still change the forecast.',
  },
  {
    id: 'progress',
    title: 'In progress',
    text: () => 'As each month ends, its actual spend appears next to its budget.',
  },
  {
    id: 'complete',
    title: 'Complete',
    text: () => 'Every month has ended, so you can see the final result.',
  },
];

export default function BudgetStatus({ company, active, today, draft, updateActive, onLimits }) {
  const { status, budget, activity, limitsSetOn } = active;
  const [isWriting, setWriting] = useState(false);
  const stage = stageOf(company, active);
  const isApproved = status === 'approved';
  const log = (event) => [{ date: today.label, event }, ...activity];
  const approve = () =>
    updateActive({
      status: 'approved',
      draft: null,
      budget: { ...draft, approval: { date: today.label, notes: '' } },
      limitsSetOn: null,
      limitsCarried: false,
      isNews: true,
      activity: log('Approved'),
    });
  const reopen = () =>
    updateActive({
      status: 'draft',
      isNews: false,
      draft: { amount: budget.amount, split: budget.split, monthly: budget.monthly },
      activity: log('Reopened for editing'),
    });
  // The newest entry is the approval, for as long as the budget is approved.
  const saveNotes = (text) => {
    const notes = withLinks(text);
    updateActive({
      budget: { ...budget, approval: { ...budget.approval, notes } },
      activity: activity.map((entry, i) => (i ? entry : { ...entry, notes })),
    });
    setWriting(false);
  };
  return (
    <section className="card" aria-label="Status">
      <div className="row">
        <h2>Status</h2>
        {isApproved ? (
          !active.isPast && (
            <div className="fields">
              <button type="button" className="button" onClick={reopen}>
                Edit budget
              </button>
              <button type="button" className="button primary" onClick={onLimits}>
                {limitsSetOn ? 'Update spend limits' : 'Set spend limits'}
              </button>
            </div>
          )
        ) : (
          <button type="button" className="button primary" onClick={approve}>
            Mark as approved
          </button>
        )}
      </div>
      <ol className="budget-stages">
        {STAGES.map(({ id, title }) => (
          <li key={id} aria-current={id === stage.id ? 'step' : undefined}>
            {title}
          </li>
        ))}
      </ol>
      <p>{STAGES.find(({ id }) => id === stage.id).text(active)}</p>
      {activity.length > 0 && (
        <ol className="activity">
          {activity.map(({ date, event, notes }, i) => {
            const canEdit = i === 0 && isApproved && !active.isPast;
            return (
              <li key={activity.length - i}>
                <div className="row">
                  <b>{event}</b>
                  <span className="muted">{date}</span>
                </div>
                {canEdit && isWriting ? (
                  <Notes notes={notes} onSave={saveNotes} onClose={() => setWriting(false)} />
                ) : (
                  <>
                    {notes && (
                      <div
                        className="rich-view"
                        dangerouslySetInnerHTML={{ __html: cleanHtml(notes) }}
                      />
                    )}
                    {canEdit && (
                      <button type="button" className="link" onClick={() => setWriting(true)}>
                        {notes ? 'Edit notes' : 'Add notes'}
                      </button>
                    )}
                  </>
                )}
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}

function Notes({ notes, onSave, onClose }) {
  const [text, setText] = useState(plainText(notes));
  return (
    <form
      className="notes-form"
      onSubmit={(event) => {
        event.preventDefault();
        onSave(text);
      }}
    >
      <textarea
        autoFocus
        rows={3}
        aria-label="Notes"
        placeholder="Who approved it, or a link to the request"
        value={text}
        onChange={(event) => setText(event.target.value)}
      />
      <FormButtons submit="Save notes" onCancel={onClose} />
    </form>
  );
}
