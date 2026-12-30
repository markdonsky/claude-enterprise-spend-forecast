// The only part of the page that wouldn't be in the product: which example company to look at, and a way to start over.
import { useState } from 'react';
import { canStore } from '../../lib/storage.js';
import { Dialog, FormButtons } from './ui.jsx';

const VIEWS = [
  { id: 'new', title: 'New to Claude', about: 'No usage yet' },
  { id: 'february', title: 'Already using Claude', about: '13 months of sample usage' },
];

export default function PrototypeBar({ openId, onView, onReset }) {
  const [isResetting, setResetting] = useState(false);
  return (
    <div className="prototype-bar" role="region" aria-label="Prototype controls">
      <b>Prototype</b>
      <div className="companies" role="group" aria-label="Example company">
        {VIEWS.map(({ id, title, about }) => (
          <button key={id} type="button" aria-pressed={id === openId} onClick={() => onView(id)}>
            {title}
            <small>{about}</small>
          </button>
        ))}
      </div>
      <button type="button" className="start-over" onClick={() => setResetting(true)}>
        <svg width="16" height="16" viewBox="0 0 20 20" aria-hidden="true">
          <path d="M4 4v4h4M4.6 8A6.5 6.5 0 1 1 3.5 11.5" />
        </svg>
        Start over
      </button>
      {isResetting && (
        <Dialog title="Start over?" small onClose={() => setResetting(false)}>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              setResetting(false);
              onReset();
            }}
          >
            <p>
              {canStore
                ? 'Your changes are saved in this browser.'
                : 'Your changes are kept until you close this page.'}{' '}
              Starting over deletes them for both organizations. You can’t undo this.
            </p>
            <FormButtons submit="Start over" onCancel={() => setResetting(false)} />
          </form>
        </Dialog>
      )}
    </div>
  );
}
