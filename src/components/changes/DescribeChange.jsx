// Someone describes it, checks how the page understood it, then adds it.
import { useEffect, useRef, useState } from 'react';
import { canAsk, connect, readWithClaude } from '../../claude/readWithClaude.js';
import { curlyQuotes } from '../../lib/format.js';
import { SPEND_GOAL } from '../../model/readExpected.js';
import { examplesFor, readChanges } from '../../model/readChanges.js';
import { isComplete } from '../../model/planned.js';
import ChangeForm from './ChangeForm.jsx';

const FEW = 3; // examples to show

export default function DescribeChange(props) {
  const { company, plan, onAdd, onReview } = props;
  const [text, setText] = useState('');
  const [note, setNote] = useState('');
  const [reading, setReading] = useState(null); // the request, while Claude reads a sentence
  const [drafts, setDrafts] = useState(null); // how the page understood it, until it's added
  const [asking, setAsking] = useState(null); // one quick question: { said, question, choices, problem, notes }
  const [skipped, setSkipped] = useState([]); // the parts of the sentence that weren't included
  const box = useRef(null);
  const latest = useRef(null);
  latest.current = { company, plan };
  useEffect(() => {
    connect();
  }, []);

  /** `problem` says what isn't included. It stays on the page while someone checks the rest. */
  const review = (said, items, problem) => {
    setNote(problem ? curlyQuotes(problem) : '');
    // People always join a group. Without one, ask, rather than open a form that can't hold them.
    const lost = items.find((item) => item.add != null && !item.about && !item.newGroup);
    if (lost) {
      const { groups } = latest.current.company;
      const example = Object.keys(groups)[0] ?? 'Sales';
      return setNote(
        `${problem ? `${curlyQuotes(problem)} ` : ''}Which group ${Math.abs(lost.add) === 1 ? 'is this person' : `are these ${Math.abs(lost.add)} people`} joining? For example, “${Math.abs(lost.add)} people join ${example} in April.”`,
      );
    }
    setText(said);
    setDrafts(items);
    onReview(true);
  };
  /** What the page assumed, such as a misspelled group, said next to any problem. */
  const withNotes = (problem, assumed = []) => [...assumed, problem].filter(Boolean).join(' ');
  const ask = (said, own) => {
    setAsking({ said, ...own.question, problem: withNotes(own.problem, own.assumed) });
    setNote('');
  };
  const readHere = (said) => {
    const own = readChanges(said, latest.current.company, latest.current.plan);
    setSkipped(own.skipped ?? []);
    if (own.question) return ask(said, own);
    setNote(withNotes(own.problem, own.assumed));
    if (own.items.length) review(said, own.items, withNotes(own.problem, own.assumed));
  };
  const submit = async (sentence) => {
    const said = curlyQuotes(sentence.trim());
    if (!said) return setNote('Describe a change first, such as one of these examples.');
    setNote('');
    setAsking(null);
    if (!canAsk()) return readHere(said);
    const request = new AbortController();
    setReading(request);
    const answer = await readWithClaude(said, company, plan, request.signal);
    setReading(null);
    if (answer && !answer.items.length) return setNote(curlyQuotes(answer.problem));
    // If Claude left something out that the page's own reading has, such as how many people, use the page's.
    const { company: now, plan: base } = latest.current;
    const mine = readChanges(said, now, base);
    const { items: own, problem: ownProblem } = mine;
    setSkipped(mine.skipped ?? []);
    const problem = answer?.problem ?? ownProblem;
    const isDone = (items) => items.length && items.every((item) => isComplete(now, base, item));
    if (answer && !isDone(answer.items) && isDone(own)) return review(said, own, problem);
    // When neither reading is complete, one quick question beats a form.
    if ((!answer || !isDone(answer.items)) && mine.question) return ask(said, mine);
    // The page's reader can miss what Claude understood, so only a spend target counts from it here.
    const missed = ownProblem?.includes(SPEND_GOAL) ? ownProblem : null;
    return answer ? review(said, answer.items, answer.problem ?? missed) : readHere(said);
  };
  const close = () => {
    setDrafts(null);
    setAsking(null);
    setSkipped([]);
    setText('');
    setNote('');
    onReview(false);
  };

  const said = plan.expected.map((item) => item.text);
  const examples = examplesFor(company, plan).filter((example) => !said.includes(example));
  if (drafts)
    return (
      <section className="coming-up" aria-labelledby="coming-up">
        <h3 id="coming-up">{drafts.length > 1 ? 'Check these changes' : 'Check this change'}</h3>
        <Said text={text} skipped={skipped} />
        {note && <p className="coming-note">{note}</p>}
        <ChangeForm
          key={text}
          {...props}
          base={plan}
          items={drafts}
          summaryFirst
          action="Add change"
          onSave={(items) => {
            onAdd(items);
            close();
          }}
          onCancel={close}
        />
      </section>
    );
  return (
    <section className="coming-up" aria-labelledby="coming-up">
      <h3 id="coming-up">Or describe it in your own words</h3>
      <p className="muted">
        Your description becomes a list of changes. You can check and edit each one before you add
        it.
      </p>
      <form
        className="coming-form"
        onSubmit={(event) => {
          event.preventDefault();
          submit(text);
        }}
      >
        <textarea
          ref={box}
          rows={2}
          aria-labelledby="coming-up"
          aria-describedby="coming-note"
          placeholder="What’s changing, and when?"
          maxLength={300}
          value={text}
          readOnly={Boolean(reading)}
          onKeyDown={(event) => {
            if (event.key !== 'Enter' || event.shiftKey) return;
            event.preventDefault();
            submit(text);
          }}
          onChange={(event) => {
            setText(event.target.value);
            setNote('');
          }}
        />
        {examples.length > 0 && (
          <div className="coming-examples" role="group" aria-label="Examples">
            <span>Try an example:</span>
            {examples.slice(0, FEW).map((example) => (
              <button
                key={example}
                type="button"
                aria-pressed={text === example}
                onClick={() => {
                  setText(example);
                  setNote('');
                  box.current.focus();
                }}
              >
                {example}
              </button>
            ))}
          </div>
        )}
        <p id="coming-note" className="coming-note" aria-live="polite">
          {reading ? 'Reading your description…' : note}
        </p>
        {asking && !reading && (
          <div className="coming-question" role="group" aria-label={asking.question}>
            {asking.problem && <p className="coming-note">{curlyQuotes(asking.problem)}</p>}
            <p>{asking.question}</p>
            <div className="coming-choices">
              {asking.choices.map(({ label, items }) => (
                <button
                  key={label}
                  type="button"
                  className="button"
                  onClick={() => {
                    setAsking(null);
                    review(asking.said, items, asking.problem);
                  }}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        )}
        {reading ? (
          <button key="skip" type="button" className="button" onClick={() => reading.abort()}>
            Skip
          </button>
        ) : (
          <button key="review" type="submit" className="button primary">
            Preview changes
          </button>
        )}
      </form>
    </section>
  );
}

/** The sentence as typed, with any part that wasn't included grayed out and struck through. */
function Said({ text, skipped }) {
  const pieces = [];
  let rest = text;
  for (const part of skipped) {
    const at = rest.toLowerCase().indexOf(part.toLowerCase().replace(/[.]+$/, ''));
    if (at < 0) continue;
    const length = part.replace(/[.]+$/, '').length;
    pieces.push(rest.slice(0, at), <s key={pieces.length}>{rest.slice(at, at + length)}</s>);
    rest = rest.slice(at + length);
  }
  pieces.push(rest);
  const isMarked = pieces.length > 1;
  return (
    <p className="muted said">
      “{pieces}”{isMarked && <small> Struck-through words aren’t included.</small>}
    </p>
  );
}
