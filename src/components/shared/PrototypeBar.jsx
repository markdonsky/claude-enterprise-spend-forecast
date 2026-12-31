// The only part of the page that wouldn't be in the product: which example company to look at, and a way to start over.
import { useState } from 'react';
import { canStore } from '../../lib/storage.js';
import { MONTH_NAMES } from '../../model/time.js';
import { Picture } from '../pages/ForecastList.jsx';
import Calc from './Calc.jsx';
import { Dialog, FormButtons } from './ui.jsx';
import { inlinePieces, readmeSections } from '../../lib/readme.js';
import README from '../../../README.md?raw';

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
  {
    id: 'february',
    title: 'Already using Claude',
    about: 'Today: Feb 1, 2027',
    // It's set after January, so Q1 2027 has a month of actual spend to track.
    note: 'This sample is set on February 1, 2027, so January’s actual spend is in, and Q1 2027 is one month in.',
  },
];

export default function PrototypeBar({ openId, onView, onHome, onReset, forecasts, onGo }) {
  const [isResetting, setResetting] = useState(false);
  const [isAbout, setAbout] = useState(false);
  return (
    <div className="prototype-bar" role="region" aria-label="Prototype controls">
      <button type="button" className="bar-name" onClick={onHome}>
        {NAME}
      </button>
      <div className="companies" role="group" aria-labelledby="companies-label">
        <span id="companies-label" className="companies-label">
          Sample organization
        </span>
        {VIEWS.map(({ id, title, about, note }) => (
          <button key={id} type="button" aria-pressed={id === openId} onClick={() => onView(id)}>
            {title}
            <small>
              {note ? (
                <Calc of={{ lines: [], note }} quiet>
                  {about}
                </Calc>
              ) : (
                about
              )}
            </small>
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
      {isAbout && (
        <About
          forecasts={forecasts}
          onClose={() => setAbout(false)}
          onGo={(place) => {
            setAbout(false);
            onGo(place);
          }}
        />
      )}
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

const SECTIONS = readmeSections(README);
/** The About dialog's tabs. Each one after the first shows sections of README.md, under their own headings. */
const TABS = [
  { id: 'overview', title: 'Overview' },
  { id: 'tour', title: 'Tour', sections: ['See it in five minutes'] },
  { id: 'real', title: 'What’s real', sections: ['What’s real, and what’s simulated'] },
  { id: 'next', title: 'Next', sections: ['What I’d build next', 'What I’d validate further'] },
];

/**
 * In the tour, the names of organizations, forecasts, and buttons go where they're about. A name links only while
 * its forecast exists, so a link never leads nowhere.
 */
const TOUR = {
  'Already using Claude': { org: 'february' },
  'New to Claude': { org: 'new' },
  'Q1 2027': { org: 'february', name: 'Q1 2027' },
  Track: { org: 'february', name: 'Q1 2027', tab: 'track' },
  'Q2 2027': { org: 'february', name: 'Q2 2027' },
  'Add a change': { org: 'february', name: 'Q2 2027', openAt: 'add' },
  Budget: { org: 'february', name: 'Q2 2027', tab: 'budget' },
};

/** A link in the README to one of its own files opens that file on GitHub. */
const linkTo = (href) => (/^(https?:|mailto:|#)/.test(href) ? href : `${CODE}/blob/main/${href}`);

const Pieces = ({ pieces, placeOf }) =>
  pieces.map((piece, i) => {
    const place = piece.bold?.length === 1 && placeOf?.(piece.bold[0].text);
    return place ? (
      <button key={i} type="button" className="link tour-link" onClick={place}>
        {piece.bold[0].text}
      </button>
    ) : piece.bold ? (
      <b key={i}>
        <Pieces pieces={piece.bold} />
      </b>
    ) : piece.link ? (
      <a key={i} href={linkTo(piece.href)} target="_blank" rel="noreferrer">
        {piece.link}
      </a>
    ) : piece.code ? (
      <code key={i}>{piece.code}</code>
    ) : (
      piece.text
    );
  });
const Inline = ({ text, placeOf }) => <Pieces pieces={inlinePieces(text)} placeOf={placeOf} />;

function Section({ title, placeOf }) {
  const blocks = SECTIONS[title] ?? [];
  return (
    <section className="about-section" aria-label={title}>
      <h3>{title}</h3>
      {blocks.map(({ type, items, start, rows }, i) => {
        if (type === 'h4')
          return (
            <h4 key={i}>
              <Inline text={items[0]} />
            </h4>
          );
        if (type === 'table')
          return (
            <table key={i} className="about-table">
              <thead>
                <tr>
                  {rows[0].map((cell, j) => (
                    <th key={j} scope="col">
                      <Inline text={cell} />
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.slice(1).map((row, r) => (
                  <tr key={r}>
                    {row.map((cell, j) => (
                      <td key={j}>
                        <Inline text={cell} placeOf={placeOf} />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          );
        if (type === 'p')
          return (
            <p key={i}>
              <Inline text={items[0]} placeOf={placeOf} />
            </p>
          );
        const List = type;
        return (
          <List key={i} start={start > 1 ? start : undefined}>
            {items.map((item, j) => (
              <li key={j}>
                <Inline text={item} placeOf={placeOf} />
              </li>
            ))}
          </List>
        );
      })}
    </section>
  );
}

/** What this is, who made it, where its code is, and which commit it was built from. The other tabs come from README.md. */
function About({ forecasts, onClose, onGo }) {
  const [tab, setTab] = useState('overview');
  const shown = TABS.find(({ id }) => id === tab);
  /** Where a name in the tour goes, as a click handler, or null if it goes nowhere. */
  const placeOf = (text) => {
    const place = TOUR[text];
    const isThere =
      place && (!place.name || forecasts[place.org]?.some(({ name }) => name === place.name));
    return isThere ? () => onGo(place) : null;
  };
  return (
    <Dialog title="About" small className="about-dialog" onClose={onClose}>
      <div className="about-tabs" role="tablist" aria-label="About">
        {TABS.map(({ id, title }) => (
          <button
            key={id}
            type="button"
            role="tab"
            id={`about-tab-${id}`}
            aria-selected={id === tab}
            aria-controls="about-panel"
            onClick={() => setTab(id)}
          >
            {title}
          </button>
        ))}
      </div>
      <div
        className="about-panel"
        id="about-panel"
        role="tabpanel"
        aria-labelledby={`about-tab-${tab}`}
      >
        {shown.sections ? (
          shown.sections.map((title) => (
            <Section key={title} title={title} placeOf={tab === 'tour' ? placeOf : null} />
          ))
        ) : (
          <Overview />
        )}
      </div>
    </Dialog>
  );
}

function Overview() {
  return (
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
        A working prototype built with Claude. It isn’t an Anthropic product. The example companies,
        their usage, and their spend are made up.
      </p>
    </div>
  );
}
