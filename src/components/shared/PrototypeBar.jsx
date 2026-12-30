// The only part of the page that wouldn't be in the product: which example company to look at, and a way to start over.
import { useState } from 'react';
import { canStore } from '../../lib/storage.js';
import { MONTH_NAMES } from '../../model/time.js';
import { Picture } from '../pages/ForecastList.jsx';
import { Dialog, FormButtons } from './ui.jsx';

export const NAME = 'Claude Enterprise Spend Forecast';
const CODE = 'https://github.com/markdonsky/claude-enterprise-spend-forecast';
/** The commit this page was built from, filled in by vite.config.js. Null outside a git checkout. */
const VERSION = typeof __VERSION__ === 'undefined' ? null : __VERSION__;
/** "Dec 30, 2026" from "2026-12-30", or "December 30, 2026" in full. */
const dateLabel = (iso, isFull) => {
  const [year, month, day] = iso.split('-').map(Number);
  const name = MONTH_NAMES[month - 1];
  return `${isFull ? name : name.slice(0, 3)} ${day}, ${year}`;
};

const VIEWS = [
  { id: 'new', title: 'New to Claude', about: 'No usage yet' },
  { id: 'february', title: 'Already using Claude', about: '13 months of sample usage' },
];

export default function PrototypeBar({ openId, onView, onHome, onReset }) {
  const [isResetting, setResetting] = useState(false);
  const [isAbout, setAbout] = useState(false);
  return (
    <div className="prototype-bar" role="region" aria-label="Prototype controls">
      <button type="button" className="bar-name" onClick={onHome}>
        {NAME}
      </button>
      <div className="companies" role="group" aria-labelledby="companies-label">
        <span id="companies-label" className="companies-label">
          Sample organization:
        </span>
        {VIEWS.map(({ id, title, about }) => (
          <button key={id} type="button" aria-pressed={id === openId} onClick={() => onView(id)}>
            {title}
            <small>{about}</small>
          </button>
        ))}
      </div>
      <div className="bar-actions">
        <button type="button" className="bar-button" onClick={() => setAbout(true)}>
          <svg width="16" height="16" viewBox="0 0 20 20" aria-hidden="true">
            <circle cx="10" cy="10" r="7.5" />
            <path d="M10 9v5M10 6.5v.01" />
          </svg>
          <span className="bar-label">About</span>
        </button>
        <button type="button" className="bar-button" onClick={() => setResetting(true)}>
          <svg width="16" height="16" viewBox="0 0 20 20" aria-hidden="true">
            <path d="M4 4v4h4M4.6 8A6.5 6.5 0 1 1 3.5 11.5" />
          </svg>
          <span className="bar-label">Start over</span>
        </button>
      </div>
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

/** What this is, who made it, where its code is, and which commit it was built from. */
function About({ onClose }) {
  return (
    <Dialog title="About" small className="about-dialog" onClose={onClose}>
      <div className="about">
        <div className="about-top">
          <Picture />
          <p className="about-name">
            Claude Enterprise
            <br />
            Spend Forecast
          </p>
          <p>
            Mark Donsky · <a href="mailto:mark@donsky.org">mark@donsky.org</a>
          </p>
          {VERSION && (
            <p className="about-version">
              <a
                className="version-tag"
                href={`${CODE}/commit/${VERSION.commit}`}
                target="_blank"
                rel="noreferrer"
                aria-label={`Version ${VERSION.commit}, ${dateLabel(VERSION.date, true)}, on GitHub`}
              >
                Version {VERSION.commit} · {dateLabel(VERSION.date)}
              </a>
              {VERSION.isChanged && <span className="block">Plus uncommitted changes</span>}
            </p>
          )}
        </div>
        <p className="about-text">
          Plan what Claude will cost an organization, get a budget approved, and track actual spend
          against it.
        </p>
        <div className="about-links">
          <a className="button" href={CODE} target="_blank" rel="noreferrer">
            Code on GitHub
          </a>
          <a className="button" href={`${CODE}#readme`} target="_blank" rel="noreferrer">
            README
          </a>
        </div>
        <p className="about-note">
          A working prototype built with Claude. It isn’t an Anthropic product. The example
          companies, their usage, and their spend are made up.
        </p>
      </div>
    </Dialog>
  );
}
