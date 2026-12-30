// Where the sliders' amounts come from, closed until someone wants to check.
import { ANTHROPIC_AVERAGES } from '../../data/benchmarks.js';
import { PEOPLE_SOURCE, PULL_REQUEST_SOURCES } from '../../data/levels.js';
import { agentLevels } from '../../model/rollout.js';
import { costSource } from '../../data/costSources.js';

const Link = ({ source, link }) => (
  <a href={link} target="_blank" rel="noreferrer">
    {source}
  </a>
);
const { Developers: developers, 'Everyone else': others } = ANTHROPIC_AVERAGES;
const NEXT = 'In the product, Anthropic would publish and approve these benchmarks.';

export const AboutPeople = () => (
  <details className="about-benchmarks">
    <summary>About these benchmarks</summary>
    <p>
      These are starting points until you have your own usage. They cover Chat, Cowork, and Claude
      Code. There are no separate amounts for other tools, such as Claude in Chrome. {NEXT}
    </p>
    <p>
      Typical for developers is the middle of the {developers.amount} that Anthropic publishes for
      each developer (<Link {...developers} />
      ). Anthropic doesn’t publish light or heavy amounts, so those, and the amounts for everyone
      else, come from Anthropic planning estimates for July 2026, as reported by{' '}
      <Link {...PEOPLE_SOURCE} />. Anthropic no longer lists them. Typical for everyone else fits
      the {others.amount} that Anthropic publishes for people who don’t use Claude Code (
      <Link {...others} />
      ). The descriptions were written for this prototype.
    </p>
  </details>
);

export function AboutAgent({ company, plan, name }) {
  const cost = costSource(company, plan, name);
  const { isPublished } = agentLevels(company, plan, name);
  const [linearB, dx] = PULL_REQUEST_SOURCES;
  return (
    <details className="about-benchmarks">
      <summary>
        {isPublished
          ? 'About these benchmarks'
          : 'There’s no benchmark for this agent yet, so these amounts are placeholders.'}
      </summary>
      <p>
        <b>How much it does:</b>{' '}
        {isPublished ? (
          <>
            Light and typical are based on <Link {...linearB} />
            ’s ranges for pull requests. Heavy is what <Link {...dx} /> found for developers who use
            AI every day.
          </>
        ) : (
          'These amounts are only a way to get started. If you know how much work there is, enter it.'
        )}
      </p>
      <p>
        <b>What it costs:</b> {cost.text} {cost.link && <Link {...cost} />}
      </p>
      <p>{NEXT}</p>
    </details>
  );
}
