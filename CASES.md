# 5,000 forecasting cases

These are questions someone might ask when planning Claude spend. They come from published advice and my own judgment, not from customers, so the counts show where the gaps are, not how common they are. `npm test` runs them and writes this file.

| Can the page answer it? | Cases | Share |
| --- | --- | --- |
| Yes | 3,932 | 78.6% |
| With a workaround | 587 | 11.7% |
| No | 481 | 9.6% |

All 4,519 cases with an answer match a separate calculation, to within 0.2% in every month. That shows the math is right. It doesn’t show how close a forecast would be to a real organization’s spend.

## Gaps

| What’s missing | Cases | Today |
| --- | --- | --- |
| Changes that might not happen | 173 | Reduce the change by its chance of happening, by hand. |
| Volume tied to a business number | 104 | Work out the volume by hand. |
| Spend by client, project, or cost center | 103 | Not possible. |
| Prices and discounts | 69 | Change all usage by the same percentage. |
| One-time or fixed dollar amounts | 69 | Add an agent with one run at that price, and stop it after a month. |
| Some people in a group | 69 | Work out the group’s average by hand. |
| Comparing plans | 69 | Make a forecast for each, and compare them by hand. |
| Working back from a target | 69 | Not possible. |
| Seats | 69 | Not possible. |
| Leaving out unusual past months | 69 | Not possible. |
| Seasons learned from past years | 69 | Not possible. |
| Days of the week, or more than two years | 68 | Not possible. |
| Usage outside Claude Enterprise | 34 | Add it as a custom agent. |
| Other currencies | 34 | Not possible. |

## Describing a change

Each of the 4,500 questions for the sample organization was also typed into the description box, using the page’s own reader. Claude reads the sentence when the page is open in Claude, and that isn’t tested here.

| Result | Cases |
| --- | --- |
| Read correctly | 2,701 |
| Said what it couldn’t read, or asked for more | 1,799 |
| Misread | 0 |

## By area

### Growth in headcount

| Question | Cases | Answered | Example |
| --- | --- | --- | --- |
| A group hires, and they stay | 108 | Yes | 25 people join Finance from August on [the fiscal year from July] |
| People join for a while | 108 | Yes | 10 consultants join Marketing only in May [February to June 2027] |
| A new department gets Claude | 69 | Yes | Research gets Claude in March, with 30 people at about $180 each [2027 and 2028] |
| An acquisition or new office adds people to several groups | 69 | Yes | We merge with a partner from October on: 6 in Engineering, 63 in Sales [2027] |
| Hiring in several waves | 69 | Yes | Marketing hires in waves: 23 in January 2028, 3 in March 2028 [the fiscal year from July] |
| People move from one group to another | 34 | Yes | 11 people move from Sales to Finance from June on [February to June 2027] |
| Steady hiring every month | 108 | Yes | Operations hires 8 people every month in February to June 2027 |

### Reductions in headcount

| Question | Cases | Answered | Example |
| --- | --- | --- | --- |
| People leave a group | 108 | Yes | 5 people leave Operations from June on [Q2 2027] |
| A layoff across several groups | 69 | Yes | A 5% layoff in Operations, Marketing, Sales from March on [Q1 2027] |
| A group stops using Claude | 34 | Yes | Finance stops using Claude from February on, because of a reorganization, but keeps its seats [2027] |
| A group closes or is sold | 34 | Yes | We close Customer Support from February on, so all 180 people leave [2027] |
| Attrition every month | 69 | Yes | Marketing loses 3 people a month and doesn’t replace them in February to June 2027 |

### How much people use Claude

| Question | Cases | Answered | Example |
| --- | --- | --- | --- |
| A group is busier for a while | 108 | Yes | Customer Support usage triples from April to June for the website redesign [February to June 2027] |
| A group is quieter for a while | 69 | Yes | Operations usage falls 15% only in December because of a vendor switch [the fiscal year from July] |
| The whole company is busier or quieter | 69 | Yes | Company-wide usage falls 60% from April to June because of a policy review [February to June 2027] |
| Training or a new feature raises usage for good | 69 | Yes | After a Claude Code rollout, Sales uses 50% more from May on [Q2 2027] |
| Two busy seasons | 34 | Yes | Contract review usage rises 25% in February, and rises 10% in June [2027] |
| Usage per person stops growing | 32 | Yes | Assume no more growth in usage per person, for Q1 2027 |

### New projects and agents

| Question | Cases | Answered | Example |
| --- | --- | --- | --- |
| A new agent starts | 108 | Yes | A price quotes agent starts in May: 10,000 runs a month at $0.25 [Q2 2027] |
| A pilot that ends | 69 | Yes | A onboarding help pilot from May 2027 to April 2028: 1,000 runs a month at $1.80 [2027 and 2028] |
| A pilot that grows into a rollout | 69 | Yes | A training content agent starts with 50 runs a month in May at $0.08, then 2 times as many from June [February to June 2027] |
| A program with several new agents | 69 | Yes | The digital team adds price quotes in November (200 at $0.25), renewal reminders in November (1,500 at $1.25), policy checks in April (200 at $1.25), training content in July (750 at $6.5), survey analysis in November (25,000 at $1.8) [2027] |
| A project with new people and a new agent | 108 | Yes | For annual planning, 26 people join Customer Support and a price quotes agent starts from May 2028 on (1,500 runs at $20) [2027 and 2028] |
| More or fewer new agents than usual | 69 | Yes | 16 new agents by the end of December, not at the recent pace, per the roadmap [2027] |
| A new agent takes over from an old one | 69 | Yes | A new customer outreach agent replaces Lead research from February on (1,000 runs at $0.25) [Q1 2027] |
| An agent does work people used to do | 34 | Yes | A vendor reviews agent (10,000 runs at $20) lets Marketing shrink by 16 people from December on [the fiscal year from February] |
| A new agent ramps up over several months | 108 | Yes | A customer outreach agent ramps up to 1,000 runs a month over four months from March, at $45 [the fiscal year from February] |

### Active agents

| Question | Cases | Answered | Example |
| --- | --- | --- | --- |
| An agent is busier for a while | 108 | Yes | Content drafts rises 75% in September for a compliance deadline [Q3 2027] |
| An agent is quieter for a while | 69 | Yes | Claude Tag falls 40% from April to May because of a hiring freeze [2027] |
| An exact number of runs in some months | 69 | Yes | Contract review does 70 runs a month in June [Q2 2027] |
| An average volume for the whole forecast | 69 | Yes | Plan on 296 contracts a month for Contract review in 2027 |
| An agent stops for good | 69 | Yes | Claude Tag stops in May, and we use another vendor [Q2 2027] |
| An agent pauses, then restarts | 34 | Yes | Claude Tag pauses from July 2027 to March 2028 for a security check [2027 and 2028] |
| An agent has only so much work to do | 69 | Yes | Invoice processing will never do more than 3,464 invoices a month (the fiscal year from July) |
| Agents stop growing | 24 | Yes | Agent activity stays at January’s level in Q2 2027 |
| One agent grows a set percentage a month | 108 | Yes | Call notes grows 3% every month in 2027 |

### A whole plan at once

| Question | Cases | Answered | Example |
| --- | --- | --- | --- |
| Two or three changes together | 108 | Yes | Incident reports moves to Opus from July to November; Invoice processing moves to Haiku from August to November; survey analysis starts in March (200 runs at $6.5) [2027] |
| Four to six changes together | 108 | Yes | 17 people leave Sales from February to April; 35 people leave Engineering in June; Ticket triage moves to Opus from May to June; Contract review rises 25% from May to June [February to June 2027] |
| A best case, expected case, or worst case | 34 | Yes | Best case for 2027 and 2028: everything falls 30% and 16 people leave Finance from June on |

### Prices and contracts

| Question | Cases | Answered | Example |
| --- | --- | --- | --- |
| Model prices or a discount change | 69 | With a workaround | We get a 5% discount on usage from March on, after a volume commitment [the fiscal year from February] |
| A one-time dollar amount | 69 | With a workaround | A archive cleanup costs $8,000 once, in February [2027] |
| Seat prices, unused seats, or shared seats | 69 | No | 26 people in Marketing share seats across shifts in Q3 2027 |
| Another currency | 34 | No | the fiscal year from July in euros, for Marketing, at last month’s rate |

### Tied to the business

| Question | Cases | Answered | Example |
| --- | --- | --- | --- |
| Agent work follows a business number | 104 | With a workaround | Expense review needs 1.5 runs for each of our employees, and we’ll have 787 employees from October on [2027] |

### Part of a group

| Question | Cases | Answered | Example |
| --- | --- | --- | --- |
| Only some people in a group change | 69 | With a workaround | 40% of Customer Support uses half as much from May to June [February to June 2027] |

### Compare and decide

| Question | Cases | Answered | Example |
| --- | --- | --- | --- |
| Compare two plans side by side | 69 | With a workaround | Is it cheaper to add 38 people to Sales or start a vendor reviews agent from May on? [February to June 2027] |
| Work back from a target | 69 | No | How many job applicant screening runs a month fit in $1,150,000 for Q3 2027? |

### Uncertain plans

| Question | Cases | Answered | Example |
| --- | --- | --- | --- |
| A change that might not happen | 104 | With a workaround | There’s a 25% chance that 40 people join Sales from April on, if the budget is approved [Q2 2027] |
| A start date nobody is sure of | 69 | With a workaround | A travel requests agent (200 runs at $0.9) starts any time from April to June [the fiscal year from February] |

### Outside Claude Enterprise

| Question | Cases | Answered | Example |
| --- | --- | --- | --- |
| Claude inside a product the company sells | 34 | With a workaround | Our product’s onboarding assistant goes live in June, with 10,000 requests a month at $0.1 [February to June 2027] |

### Who pays

| Question | Cases | Answered | Example |
| --- | --- | --- | --- |
| Spend by client, project, or cost center | 69 | No | How much of the fiscal year from July is for year-end close, across Engineering and Marketing, by client? |
| Someone else pays for part of it | 34 | No | A client pays 25% of Content drafts in the fiscal year from July |

### Shorter or longer periods

| Question | Cases | Answered | Example |
| --- | --- | --- | --- |
| More than two years out | 34 | No | A 5-year plan with Engineering growing 15% a year [February to June 2027] |
| A change that lasts days or weeks | 107 | Yes | Incident reports usage halves for two weeks in September [2027] |
| Certain days of the week | 34 | No | Call notes triples on weekends in June [Q2 2027] |

### Past data

| Question | Cases | Answered | Example |
| --- | --- | --- | --- |
| Leave an unusual month out of the trend | 69 | No | Ignore August 2026 for Content drafts in February to June 2027, because of an outage |
| Repeat last year’s seasons | 69 | No | Give Incident reports the same spring rise as last year in Q1 2027 |

### Cost and models

| Question | Cases | Answered | Example |
| --- | --- | --- | --- |
| An agent’s cost per run changes | 107 | Yes | Contract review costs $5.30 each for Q3 2027, after new tools |
| An agent moves to another model | 107 | Yes | Incident reports moves to Haiku for February to June 2027 |
| Several agents move to another model | 34 | Yes | Call notes and Incident reports move to Haiku only in April 2028 [2027 and 2028] |
| A group moves to one model | 69 | Yes | Sales moves to Opus for Q1 2027 |
| A group or everyone is limited to certain models | 107 | Yes | Customer Support is limited to Haiku from March on [Q1 2027] |
| Part of a group’s usage moves to another model | 69 | Yes | 30% of Sales usage moves from Opus to Sonnet from March to April [February to June 2027] |

### New organizations

| Question | Cases | Answered | Example |
| --- | --- | --- | --- |
| A first forecast, with no usage | 500 | Yes | 1,055 people and 25 developers |
