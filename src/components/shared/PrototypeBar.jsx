// The only part of the page that wouldn't be in the product: which example company to look at, and a way to start over.
import { useState } from 'react';
import { canStore } from '../../lib/storage.js';
import { MONTH_NAMES } from '../../model/time.js';
import { Dialog, FormButtons } from './ui.jsx';

export const NAME = 'Claude Enterprise Spend Forecast';
const CODE = 'https://github.com/markdonsky/claude-enterprise-spend-forecast';
/** The commit this page was built from, filled in by vite.config.js. Null outside a git checkout. */
const VERSION = typeof __VERSION__ === 'undefined' ? null : __VERSION__;
/** "December 30, 2026" from "2026-12-30". */
const dateLabel = (iso) => {
  const [year, month, day] = iso.split('-').map(Number);
  return `${MONTH_NAMES[month - 1]} ${day}, ${year}`;
};

const VIEWS = [
  { id: 'new', title: 'New to Claude', about: 'No usage yet' },
  { id: 'february', title: 'Already using Claude', about: '13 months of sample usage' },
];

export default function PrototypeBar({ openId, onView, onReset }) {
  const [isResetting, setResetting] = useState(false);
  const [isAbout, setAbout] = useState(false);
  return (
    <div className="prototype-bar" role="region" aria-label="Prototype controls">
      <button type="button" className="about-button" onClick={() => setAbout(true)}>
        {NAME}
      </button>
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
      {isAbout && <About onClose={() => setAbout(false)} />}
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

/** What this is, where its code is, and which commit it was built from. */
function About({ onClose }) {
  return (
    <Dialog title={NAME} small onClose={onClose}>
      <p>
        Plan what Claude will cost an organization, get a budget approved, and track actual spend
        against it.
      </p>
      <p>
        A working prototype built with Claude. It isn’t an Anthropic product. The example companies,
        their usage, and their spend are made up.
      </p>
      <p>
        <a href={CODE} target="_blank" rel="noreferrer">
          Code on GitHub
        </a>{' '}
        ·{' '}
        <a href={`${CODE}#readme`} target="_blank" rel="noreferrer">
          README
        </a>
      </p>
      {VERSION && (
        <p className="muted">
          Version{' '}
          <a href={`${CODE}/commit/${VERSION.commit}`} target="_blank" rel="noreferrer">
            {VERSION.commit}
          </a>{' '}
          · {dateLabel(VERSION.date)}
          {VERSION.isChanged && ', plus uncommitted changes'}
        </p>
      )}
    </Dialog>
  );
}
