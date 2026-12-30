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
  const readHere = (said) => {
    const { items, problem } = readChanges(said, latest.current.company, latest.current.plan);
    setNote(problem ?? '');
    if (items.length) review(said, items, problem);
  };
  const submit = async (sentence) => {
    const said = curlyQuotes(sentence.trim());
    if (!said) return setNote('Describe a change first, such as one of these examples.');
    setNote('');
    if (!canAsk()) return readHere(said);
    const request = new AbortController();
    setReading(request);
    const answer = await readWithClaude(said, company, plan, request.signal);
    setReading(null);
    if (answer && !answer.items.length) return setNote(curlyQuotes(answer.problem));
    // If Claude left something out that the page's own reading has, such as how many people, use the page's.
    const { company: now, plan: base } = latest.current;
    const { items: own, problem: ownProblem } = readChanges(said, now, base);
    const problem = answer?.problem ?? ownProblem;
    const isDone = (items) => items.length && items.every((item) => isComplete(now, base, item));
    if (answer && !isDone(answer.items) && isDone(own)) return review(said, own, problem);
    // The page's reader can miss what Claude understood, so only a spend target counts from it here.
    const missed = ownProblem?.includes(SPEND_GOAL) ? ownProblem : null;
    return answer ? review(said, answer.items, answer.problem ?? missed) : readHere(said);
  };
  const close = () => {
    setDrafts(null);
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
        <p className="muted">“{text}”</p>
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
