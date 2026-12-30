import { Dialog, FormButtons } from './ui.jsx';

/** Asks before deleting a forecast, and says what goes with it. */
export default function DeleteForecast({ item, onDelete, onClose }) {
  const hasBudget = Boolean(item.budget);
  return (
    <Dialog title={`Delete the ${item.name} forecast?`} small onClose={onClose}>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          onClose();
          onDelete();
        }}
      >
        <p>
          {hasBudget && 'This also deletes its budget. '}
          {item.limitsSetOn && 'The spend limits you’ve set don’t change. '}
          You can’t undo this.
        </p>
        <FormButtons
          submit={hasBudget ? 'Delete forecast and budget' : 'Delete forecast'}
          onCancel={onClose}
        />
      </form>
    </Dialog>
  );
}
