# How the forecast is calculated

This covers the math, the sources, and the tests behind the prototype. To run it, see the [README](README.md).

Everything here describes what the prototype calculates today, except the last section, [What production would add](#what-production-would-add).

## Your own usage

| Part              | How it’s calculated                                                                                                     |
| ----------------- | ----------------------------------------------------------------------------------------------------------------------- |
| **Seats**         | People × $20 per month                                                                                                  |
| **Usage**         | People × what each one spent last month, continuing recent trends in how much they use Claude and which models they use |
| **Active agents** | How much work each agent does, continuing its recent trend, × its average cost for each run                             |
| **New agents**    | Agents you’ve planned, plus likely ones, based on how many started in the last six months                               |

- **Seats** are shown by month, so they’re easy to add to usage. Anthropic [bills them for the year upfront](https://support.claude.com/en/articles/11526368-how-am-i-billed-for-my-enterprise-plan), so each month’s amount is a share of that bill, not an invoice.
- **Trends** use the last six months. A trend adds about the same amount each month, so the percentage falls the further ahead you look. The page shows the average from the latest actual month to the forecast’s last one, so a longer forecast shows a lower rate. You can enter your own rate instead, up to 1,000% per month. It applies to every agent, so it can add up differently from the trend, where an agent at its maximum has stopped growing.
- **Agent forecasts** come from each agent’s history: the trend in how much work it does, × its average cost for each run. They don’t predict what makes one run cost more than another.
- **A sudden jump** is pointed out when an agent’s work at least doubles in the latest month. The forecast still assumes it will last, because the page can’t know whether it will.
- **A new agent** ramps up to its typical usage, then stays there unless you enter how much it will grow. That starts at 0%, because it has no history.
- **The number of people is never predicted.** It stays the same unless you change it.
- **Agents are separate from people,** because an agent can run without anyone asking it to. The one exception is Claude Ship, which can’t review more pull requests than Engineering opens.
- **Planned changes** apply on top of the trends. Every kind has a first and last month: people, usage, models, an agent’s cost or model, and new agents. A change shorter than a month counts for part of it. A one-week shutdown in February, which has 28 days, is 25% less usage for that month. Every day counts the same, including weekends.
- **A different model** changes the cost by as much as Anthropic’s list prices differ. That assumes the same amount of usage, but a model can use more or fewer tokens. It also doesn’t show whether the results would be as good. Haiku is priced at its rate for prompts up to 100,000 tokens, $0.10 per million input tokens. Longer prompts cost $0.50.
- **If you extend the dates,** you choose whether changes that ran to the old last month continue or end there. What you planned for earlier months stays the same.
- **When a month ends,** its actual spend replaces its forecast. An approved budget doesn’t change by itself.
- **If spend is over or under budget partway through,** you can move the difference into the months left. The total doesn’t change. The running total then uses the adjusted months, and the approved amounts stay beside them.
- **A budget below its forecast** can still be approved. The page first shows the shortfall, and which groups and agents could reach a spend limit, and about when. It assumes each one spends evenly through the month, and you have to confirm that the budget doesn’t cover the forecast.
- **The forecast can’t aim for a spend target.** If you describe one, such as “keep spend below $4,000,” the page says so and adds only the other changes. Set the target as the budget instead.

## How sure it is

To see how far off a forecast can be, the page forecasts past periods using usage from the months before each one, then compares that with what was really spent.

The sample’s usage data runs from January 2026 to January 2027. A forecast needs at least three months of data to start from, so the first period it can check is June to August 2026, forecast from January to March. The last is November 2026 to January 2027, which ends with the latest month of data. That leaves six periods. The table shows how far actual spend was over each forecast:

| Period                               | Over the forecast made two months ahead | Over the forecast made just before |
| ------------------------------------ | --------------------------------------- | ---------------------------------- |
| June to August 2026                  | 29% over                                | 14% over                           |
| July to September 2026               | 22% over                                | 5% over                            |
| August to October 2026               | 21% over                                | 3% over                            |
| September to November 2026           | 12% over                                | 4% over                            |
| October to December 2026             | 8% over                                 | Less than 1% over                  |
| November 2026 to January 2027        | 14% over                                | 9% over                            |
| **Spend within 15% of the forecast** | **3 of 6**                              | **6 of 6**                         |

The sample’s next quarter is two months ahead, so its buffer comes from the first column. The data is made up, so this shows that the check works, not how accurate a real forecast would be.

**What this test measures.** Each past forecast uses the number of people each group really had in the months being tested (`forecastFromPast()` in [src/model/actuals.js](src/model/actuals.js)). Claude Ship’s limit, which depends on how many people are in Engineering, uses that number too. So the test measures how well usage is forecast when the number of people is known. It isn’t a fully prospective test of a budget, which would also be off by however much the hiring plan was wrong.

A stricter test would use only what was known on the date of the original forecast: usage data, deployment plans, and assumptions. That’s the test proposed in the two-pager’s validation plan, and it isn’t built yet.

**Agents with no history.** Past forecasts can’t say how far off a new agent’s cost could be, because it has no history to test. So each new agent widens the range by 45% of its own cost, in both directions, the same allowance used for agents when an organization has no history at all (see the SWE-bench check above). An agent moved to a different model adds 45% of its cost too. An agent that’s both new and on a different model counts once. Entering an agent’s own cost per task removes its allowance, and an agent that does no work adds nothing. The forecast itself doesn’t change.

To check that an average is a fair way to forecast agents, I looked at the published cost of 5,700 coding tasks from [SWE-bench](https://github.com/SWE-bench/experiments), across nine Claude models. A benchmark from the same agent and model was typically off by 11%. One from a different or older model was off by 45%, but 20 of a team’s own tasks brought that down to 13%. These are coding tasks only, so other agents could vary more.

## A new organization

- **You choose a level, not an amount.** Nobody knows the number on day one, so a slider for each group and each agent runs from light to heavy, and describes what each level looks like. The cost is worked out from there. You can enter your own estimate instead.
- **People:** typical is $200 a month for developers, the middle of the [$150 to $250](https://code.claude.com/docs/en/costs) Anthropic publishes for each developer, and $70 for everyone else, which fits the [less than $75](https://www.sec.gov/Archives/edgar/data/2130357/000162828026073040/anthropicpbc-fwpxeeaprospea.htm) Anthropic publishes for people who don’t use Claude Code. Anthropic doesn’t publish light or heavy amounts. Those, and the amounts for everyone else, come from Anthropic planning estimates for July 2026, as [reported by LeanOps](https://leanopstech.com/blog/claude-code-cost-per-developer/). Anthropic no longer lists them, so I couldn’t check them at the source.
- **What the benchmarks cover:** Chat, Cowork, and Claude Code. When you add a group, you choose everyday work, coding, or both. I found no separate amounts for other tools, such as Claude in Chrome.
- **Claude Ship:** 3, 5, or 10 pull requests a month for each developer, based on published ranges from [LinearB](https://linearb.io/library/engineering-benchmarks-and-research) and [DX](https://getdx.com/blog/how-to-measure-ai-impact-engineering-team/).
- **Other agents:** no benchmark exists, so the levels are placeholders.
- **The descriptions are mine,** and so are the two levels between light, typical, and heavy.
- **Heavy users** are an estimate, using the share of heavy users in the made-up sample organization. The forecast doesn’t depend on it, because the cost comes from the level you chose.
- **Usage ramps up** over three months, in equal steps: 33%, 67%, and 100%. That’s a placeholder assumption. You can choose right away, 3, 6, or 12 months.
- **The range** is 25% higher or lower for people, and 45% for agents. These are planning assumptions, not measured error rates. The range assumes people’s usage and each agent don’t all go up at once, so it’s the square root of the sum of their squares, not their total. If everything ran high at once, spend could go above it, and the page shows that amount too. Seat fees are set prices and don’t vary.
- **The recommended budget** is the high end of that range. With no history to show how likely a smaller buffer is to be enough, that’s my assumption. The page shows what it would add if one group used 25% more than planned, or one agent 45% more, and whether the buffer covers it. The recommended budget covers each of these on its own, because it allows for the same amounts.

## Where each number comes from

| Label           | What it means                                                                                        |
| --------------- | ---------------------------------------------------------------------------------------------------- |
| **Actual**      | From past usage. “View data” opens the monthly figures behind it.                                    |
| **Estimate**    | Worked out from something else, such as Anthropic’s published prices. It says what, and links to it. |
| **Benchmark**   | A starting point from other organizations, for when you have no usage of your own.                   |
| **You entered** | Someone typed it in.                                                                                 |

- **Published by Anthropic:** model prices, the $20 seat fee, typical use for developers, which is the middle of Anthropic’s published range, and the current averages above
- **Published by others:** the other levels for people, and the levels for Claude Ship
- **Made up:** everything else, including the sample organization, its agents and spend, and the starting costs for new agents. I found no published average for agents like these.

Claude counts an agent’s sessions, but not what each one was for. In the product, the name for a run, such as “issue,” would come from the description an organization gives its agent. An admin would choose which group pays for an agent.

## Tests

`npm test` runs 5,000 questions someone might ask when planning Claude spend. A separate calculation, which shares none of the forecast’s code, checks every answer in every month. [CASES.md](CASES.md) lists the results:

- **79%** can be answered, **12%** need a workaround, and **10%** aren’t possible yet.
- All 4,519 cases with an answer match, to within 0.2%.
- The description box, using the page’s own reader, reads 60% of the questions correctly. For the rest, it says what it couldn’t read or asks for more. It misreads none of them.
- **Every combination for a new organization** matches too: 25,920 mixes of people, usage, ramp-up, growth, and dates, 2,800 for agents, 720 for new groups, and 144 changes of dates.

The questions come from published advice and my own judgment, not from customers. They show that the math is right, and where the gaps are. They don’t show how close a forecast would be to a real organization’s spend.

When the page is open in Claude, Claude reads what you describe. The page checks the answer against its own list of groups, agents, and months, and does all the math.

## What production would add

These are proposed, not built:

- **Validated benchmarks.** Replace the published estimates and placeholders for new organizations with usage benchmarks for people and agents, validated against real deployments.
- **Calibration against actual usage.** Start a new organization from benchmarks, then adjust its forecast and narrow its range as each month of its own usage comes in.
- **Agent changes, caught early.** Detect when an agent’s workload or cost for each run changes, and update its forecast before it uses up the budget.
- **Calibrated ranges.** With enough past quarters across customers, measure how often spend lands inside the forecast range, and state that, such as “in 8 of 10 past quarters, spend landed in this range.” Until then, the page shows how past tests went, not a probability.
- **A strict backtest.** Test forecasts using only the usage data, deployment plans, and assumptions available on the original forecast date, as described above.
