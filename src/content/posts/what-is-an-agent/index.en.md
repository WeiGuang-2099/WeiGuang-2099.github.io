---
title: "What exactly is an agent?"
description: "How an agent differs from the AI you chat with, when it helps, and when it doesn't. No code—just a few everyday analogies."
sourceHash: "c73492a2ef6a4072"
---

The word "agent" has been all over the news for the past couple of years. It sounds like a smarter kind of chatbot.

I recently read several articles Anthropic (the company behind Claude) has written about agents, and I wrote three long sets of notes on them, mostly about engineering details. This post takes a different approach, for people who don't write code. In one sentence, my understanding is this: the difference between an agent and other approaches isn't how smart the model is—it's who decides what happens next.

## One question, one answer

The AI you chat with day to day works like this: you ask, it answers. It can write, summarize, and offer advice, then it stops. Whether you act on it and what you ask next are up to you.

As an analogy, it's like a consultant sitting across the table: you ask, it answers, but it won't get up and do the thing itself.

The model behind a chatbot can also be equipped with the ability to look things up, use tools, and remember. Anthropic treats such a model as a basic building block, and both approaches below are built from it.

## Following a recipe: workflows

In *Building effective agents*, published in December 2024, Anthropic calls systems built this way "agentic systems" and divides them into two categories.

The first is workflows: pre-written code strings models and tools together along fixed paths. Which step comes first, which comes next, where to check, and what to do when a check fails are all largely set before the work begins.

The article gives a customer service example: first determine whether the customer is asking a general question, requesting a refund, or reporting a technical fault, then route it into the corresponding handling process. The router here can be a model, but it can only pick one of several pre-laid paths—the paths themselves are decided by the person who wrote the code.

As an analogy, a workflow is like cooking from a recipe: every step may take skill, but the recipe is written in advance, and the cook doesn't change it.

## Giving a colleague a goal: agents

The second category is what the article means by an agent: the model decides the process itself, deciding which tools to use and when.

"Tool" is a very broad word here. Searching the web is a tool; so is running a program or modifying a file. Anthropic has also done a demo where Claude operates a computer on its own.

The article says agents are often simple to build: a model, in a loop, calling tools based on feedback from the environment. A run, as it describes, goes roughly like this:

- It starts with an instruction from a person, or a discussion with one;
- once the task is clear, it plans and acts on its own, and may come back midway to ask for information or a decision;
- after each step, it looks at the actual result the environment returns—what the search found, whether the program ran—to judge its progress;
- at a checkpoint, or when stuck, it can stop and wait for a person's input;
- it usually ends when the task is done, though an upper bound is often set, such as a maximum number of steps.

Take coding as an example. Suppose an agent is asked to fix a bug in a program: it first reads the relevant files, judges where the problem is, makes a change, then runs the tests that check the program. If the tests fail, it looks at what the error says, tries a different fix, and repeats until the tests pass or it hits the step limit. What it does at each step is its own decision, made after seeing the result of the previous step.

As an analogy, it's like giving a goal to a new colleague: you make clear what you want, and the colleague figures out how to do it—looking things up, doing the work, checking the results, adjusting—and comes back to you when unsure.

The three approaches side by side (the table is my own summary):

| Approach | Who decides the next step | Analogy |
| --- | --- | --- |
| One question, one answer | You | A consultant across the table |
| Workflow | Pre-written code | Cooking from a recipe |
| Agent | The model itself | Giving a colleague a goal |

## When you don't need one

Agents sound the most impressive, but the Anthropic article's repeated advice is to keep things as simple as possible.

Its suggestion: find the simplest approach first, and add complexity only when you really need it—which sometimes means not building an agentic system at all. For many applications, a single well-crafted call (with retrieval and a few examples) is usually enough; when the task is well defined, use a workflow; use an agent only when you need flexibility and the model needs to make decisions.

Here's an example I came up with myself: if you want an email to sound more polite, one prompt is enough. Having an agent plan, look things up, and revise repeatedly only means waiting longer and paying more, with results that aren't necessarily better.

The reason is practical. The article says agentic systems (workflows included) usually trade longer waits and higher costs for better results, so you need to think carefully about when that trade is worth it. Agents suit open-ended problems: ones where you can't say in advance how many steps it will take, and can't hard-code the path. The article also warns that autonomy means higher costs and errors that can compound step by step, so you should test thoroughly in an isolated environment and add guardrails.

How errors compound—I did a rough calculation in my notes: suppose each step has a 95% chance of being right, and it takes 15 steps in a row with no checks in between. The probability that all of them are right is 0.95 to the 15th power, about 46%. This assumes each step fails independently and one wrong step fails the whole thing; a real agent looks at the environment's feedback at every step and has a chance to catch and correct its own mistakes. So the number only points in a direction: the more unchecked steps there are, the harder it is to get them all right.

The article's appendix highlights two scenarios it sees as especially promising: customer service and coding. What they share is that they require both conversation and action, success or failure is clear, you get feedback after the work is done, and there's a person nearby to keep an eye on things. Coding especially: change something, run the automated tests, and you can see whether it works. The article also says, though, that confirming it meets the requirements of the whole system still takes human review.

## An example: one lead, several researchers

In June 2025, Anthropic wrote another article about how Claude's Research feature is built. It uses several agents with divided roles:

- A lead agent receives your question and first comes up with a research plan;
- it then dispatches several helpers (the article calls them subagents), each researching a different direction in parallel;
- the helpers hand back only the key points they found, and the lead synthesizes them and decides whether another round is needed;
- finally, a separate agent matches the claims in the report to their sources.

How many helpers to dispatch depends on the size of the question. According to the rules written into the model's instructions (the prompt), a simple factual lookup uses 1 agent, a straightforward comparison uses 2 to 4, and complex research may use more than 10. Early versions made mistakes, dispatching 50 agents for simple questions. At first the lead would give only a line like "research the semiconductor shortage," and the helpers often misunderstood it, or several researched the same thing. Later, every task assignment had to spell out the goal, what kind of result to hand back, which tools and sources to use, and where to stop.

Another flaw was found by people. People testing it noticed that early systems kept favoring content farms optimized for search rankings over lower-ranked but more authoritative academic papers or personal blogs. Flaws that automated scoring easily misses only show up when people try the thing.

The article gives numbers for both the results and the costs. On Anthropic's internal research evals, this divided system (the lead using Claude Opus 4, the helpers using Claude Sonnet 4—both Claude models) scored 90.2% higher than a single Claude Opus 4. At first it searched one thing after another; after switching to several helpers working in parallel, each using several tools at once, research time on complex questions dropped by up to 90%.

The cost is tokens. Models read and write text billed by the token, and a token can be roughly understood as a small piece of text. The article says agents typically use about 4 times the tokens of a chat, and multi-agent systems about 15 times. So this approach should be used on tasks valuable enough to justify it, and not everything can be split up this way: tasks where all agents need to share the same information and are deeply interdependent—most coding tasks, for example—aren't a good fit yet.

Anthropic also has an article from October 2026 about when to pull the helpers back in. It doesn't object to division of labor; it objects to assigning one helper per team or per problem type. By team, the agents' division of labor grows to mirror the company's org chart; by problem type, handoffs between helpers become a game of telephone, losing a bit of information with each handoff.

## What it means for people who use them

The points below are my own views, not the articles' words.

First, it acts, not just talks. When a chatbot says something wrong, you just don't follow it. An agent may actually modify files or send messages. So for consequential actions—deleting things, paying, sending things out—it's best to have it stop and wait for a person's approval.

Second, be clear about what you want. In the research system example, a vague sentence made even the agents collide with each other. When you give it a task, say clearly what result you want, what it may use, and where to stop.

Third, you need to see what it's doing. One of the three principles in *Building effective agents* is transparency: explicitly show the agent's planned steps. In my view, for the person using it, seeing what it intends to do first lets you correct its course before it acts.

Fourth, grant trust little by little. An Anthropic article from June 2026 says an agent's autonomy should match the reliability it has demonstrated: track by task type, and only loosen the reins on a type of task after it has succeeded at that type repeatedly. I think this is a lot like working with a new person.

Fifth, prefer tasks where you can check the result when it's done. As I said earlier, customer service and coding are seen as promising partly because success or failure is clear and you get feedback after the work is done. Applied to yourself: if it organizes materials for you, click through and glance at the sources; if it changes something, see exactly what it changed.

## If you want the details

The sources and details for this post are in my three sets of notes: [*Building effective agents*: A close reading and engineering reflections](/en/posts/building-effective-agents/) goes through the original article paragraph by paragraph; [*Building effective agents*, revisited in depth](/en/posts/building-effective-agents-2026/) looks back at it two years later, against several of Anthropic's later articles; the third reads the research system article, [*How we built our multi-agent research system*](/en/posts/multi-agent-research-system/). All three are long, and written for people in this line of work.
