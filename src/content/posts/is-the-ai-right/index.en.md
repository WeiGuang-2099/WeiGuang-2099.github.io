---
title: "The AI says it got it right. How do you know?"
description: "Three wrong answers got full marks, and the grader didn't make a single mistake. The one good-looking result among twelve comparisons was produced by the other side replying 'too many requests' the whole time."
sourceHash: "8aa4f67031fe2f1a"
---

On September 23, I had a real large language model answer my practice questions for the first time: 64 queries, costing less than one cent. A later independent check found that the scoring itself was correct, yet [three answers that got full marks](/en/posts/dfilterforge-retro-01/) were wrong.

The project is called [DFilterForge](/en/posts/dfilterforge-retro-00/), and I worked on it for over two months. What it does is like sorting letters out of a big pile: you give the AI a request, such as "find the letters addressed to Beijing," and it writes a rule for picking letters; then you try the rule on several piles of letters prepared in advance, where every letter has already been labeled as to whether it should be picked. The rule is correct only if what it picks matches the labels exactly, letter for letter. In the real project, the letters are packets traveling across a network, the rule is a display filter in Wireshark, and the piles of letters are captures I synthesized with scripts.

The nice thing about these questions is that correctness doesn't depend on a human reading them. You can run them and see. I had assumed that a score produced by running them would be trustworthy.

## The exam can't tell them apart

Of the three wrong answers, one went wrong like this: the question asked for letters addressed to Beijing, but the answer was written as letters whose sender or recipient is in Beijing. This rule would also pick out letters sent from Beijing, and in those piles of letters, there wasn't a single one sent from Beijing. The two rules picked out exactly the same letters, so the grader could only give full marks. (In the actual question, Beijing was a port number.)

The other two were also common typos when writing this kind of rule. They got full marks only because the exam contained no letter that could separate them from the canonical answer. The audit log has a line: these three were not three accidents, but one class of problem.

To find this whole class, you have to build wrong answers in reverse: change one thing in the canonical answer, and you get an answer that looks plausible but is actually wrong. I built 182 of these and tested them; 65 still got full marks.

So I added a batch of letters to the end of each pile, each one designed to expose certain kinds of wrong answers. After the addition, only 4 could still slip through, and those 4 are genuinely equivalent ways of writing the canonical answer. Re-grading the September 23 run afterward changed exactly those three answers, from full marks to wrong.

Since then, every time the exam changes, it has to test itself against these wrong answers first. If a wrong answer passes without a documented reason, the change fails the check.

## The one good-looking result

Before the official run, I wrote down in a file which comparisons would be made and how the results would be read—12 comparisons in all. Writing down the reading before looking at the results means you can't look at the results and then pick a reading that suits you.

Of the 12, [only one](/en/posts/dfilterforge-retro-03/) showed a difference that didn't look like chance: the same model, with a checklist next to each question listing the fields that might be useful on the envelope, answered better than without the checklist.

A closer look revealed that in the run without the checklist, 20 questions never got an answer at all. Every time the program asked, the other side replied "too many requests, please try again later," three attempts in a row. By the rules written down in advance, no answer counts as wrong. Of the 11 questions the checklist side won, 10 had a counterpart on the other side where no answer came back.

The rules themselves were not wrong, and this comparison was not rerun, as the rules said. On the results page, it was marked "confounded," and the unaffected questions were read again separately, with a note that this was only to investigate the cause, not a reading registered in advance. The problem was that the failures didn't land evenly on both sides; reporting only a total hides where they landed.

## Bring in another AI to judge

The most common way to grade what an AI writes is to have another AI read it. I tried that once. For 165 answers, the program had found the letter that gives each one away, so they were certainly wrong; the judge I brought in judged 58 of them correct. Showing it the canonical answer made it judge a few more as correct.

I only tried one judge and one setup, so I can't say other judges would do the same. It's just that in this project, the answers can actually be run, so let the program run them. There's no need to bring in another model to read them.

Looking back on those two months and more, most of the pitfalls weren't in the model but on the measurement side. The check passed, but the thing being checked was wrong: I ran into that more than once.
