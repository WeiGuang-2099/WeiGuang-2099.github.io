---
title: "Why a small change takes two weeks"
description: "Why do programmers sometimes estimate two weeks for a change that sounds tiny? This post explains the first three chapters of A Philosophy of Software Design without assuming you write code: what software complexity is, how it accumulates bit by bit, and why the author suggests spending roughly 10 to 20 percent of your time improving design."
sourceHash: "f370438739aafba7"
---

Suppose you work at a company and want to change the color of the banner at the top of every page on the website. You ask a programmer how long it will take. They think for a moment and say, "About two weeks."

Changing a color sounds like a few minutes of work. "Two weeks" sounds like stalling.

I am reading John Ousterhout's *A Philosophy of Software Design*, and I have written a note on each of the first three chapters. Those three chapters answer this question. Below I will avoid jargon as much as possible and explain it for people who do not write code. Where an idea comes from the book, I will say so; the analogies and the final suggestions are my own.

## The time goes into understanding

The book opens by saying that software is not constrained by physical laws the way the real world is, so the greatest limitation in writing software is our ability to understand the systems we build. Good tools can help people cope with complexity, but the author believes tools alone can only do so much; to make software easier to write, the software itself has to be simpler.

The author then gives a very practical definition of complexity: anything related to the structure of the software that makes the system hard to understand and modify counts as complexity. In a complex system, even a small improvement takes a lot of work; in a simple system, you can make bigger improvements with less effort.

The author also says complexity is more obvious to the person reading the code than to the person who wrote it: if code you wrote feels simple to you but complex to others, then it is complex.

The book also mentions something else: a few months after code is written, the person who wrote it has forgotten most of what was in their head at the time.

My understanding is that, of the "two weeks," the time actually spent making the change may be small. More of it goes into figuring out what else this change will affect. Even if you wrote the code yourself, when you come back to it months later, you have to understand it all over again. The book does not give a number like "two weeks"; the opening scenario is mine.

## What complexity looks like

The author divides the symptoms of complexity into three kinds.

The first is change amplification: a seemingly simple change requires modifications in many places. The banner at the beginning is the book's example. Years ago, many websites wrote the banner color separately into every page, so changing the color might mean editing page after page; with thousands of pages, it was nearly impossible. Today's websites put the color in one place, and every page reads it from there, so one change is enough. As an analogy, it is like a friend changing their phone number: you have to update it in your contacts, in several group chats, and in a few spreadsheets.

The second is cognitive load: how much you need to know to get something done. The more you need to know, the more time goes into understanding, and the easier it is to miss something and make a mistake. It is like filling out an expense form where you have to remember a dozen exception rules before you can fill it in correctly.

The third is "unknown unknowns," which the author considers the worst of the three: you do not know where to make the change, and you do not know what else you need to know. The book goes on to imagine this: some pages also use a darker color for emphasis, and that darker color is also written separately into each page. When the banner color changes, the emphasis color has to change too, but the person making the change will most likely never think of it; even if they do, they do not know which pages use it, and they may have to search the entire website. Some things you must know, but there is no way to discover them until after the change is made and something breaks. As an analogy, it is like wanting to knock down a wall during a renovation without knowing whether there are wires or water pipes inside it.

## Where it comes from

The book says complexity has two causes.

One is dependency: a piece of code cannot be understood or modified on its own; when you change it, you have to take other code into account, or even change it at the same time. Dependencies are inherent to software and cannot be eliminated entirely; what you can do is make them fewer, simpler, and more obvious.

The other is obscurity: important information is not obvious. The book's example is a name that is just "time," which says almost nothing; or a number with no unit, so you have to search everywhere it is used to figure it out. As an analogy, a recipe that says "salt 5" — is that five grams or five spoonfuls? You have to ask whoever made the dish.

Dependencies make one change ripple into more places and increase how much you have to learn; obscurity makes you unaware of what you are missing and makes what you do need to understand harder to figure out. The three symptoms above arise from these two causes.

## It piles up bit by bit

The author says complexity is not caused by one big mistake but accumulates from many small pieces. A single dependency or a single bit of obscurity, by itself, is unlikely to make a system noticeably harder to change; but hundreds or thousands of them piled together mean that every possible change to the system will be tripped up by a few of them.

Each time one is added, it is easy to convince yourself: it is just this one little thing, no big deal. But if everyone thinks that every time, complexity piles up quickly. And once it has piled up, it is hard to remove, because fixing one spot does not make the system visibly better.

As an analogy, it is like clutter at home: each item is small, and you set it down as you walk in; once the house is full, tidying one drawer does not make the room look any less messy.

The author's conclusion is that, to slow this growth, you need "zero tolerance" for complexity. How to achieve that is what he goes on to explain in Chapter 3.

## The rush way and the investment way of writing code

Chapter 3 is about mindset. The author calls the common approach tactical programming: the main goal is to get something working, and to finish the task at hand faster, you tell yourself that adding a little complexity is fine. Every task leaves a few pieces behind, and each piece most likely looks like a reasonable compromise, but they accumulate fast, especially when everyone does it. Once problems start to surface, the next feature feels more urgent than going back and cleaning up, so you patch around the problem, and the patch brings new complexity of its own. The author's judgment is that once you are on this path, it is hard to turn back.

The other approach is strategic programming. The author's reasoning is this: most of the code in a system is built by extending existing code, so the most important thing is to make future extensions easier; working code alone is not enough. This requires an investment mindset: slower in the short term, faster in the long term. For example, when writing something new, try several approaches and pick the cleanest one, and write good documentation; when you find a design problem, take the time to fix it rather than working around it. As an analogy, it is like cleaning up as you cook: each step takes a little more effort, but you avoid facing a sink full of dishes at the end.

How much to invest? The author suggests roughly 10 to 20 percent of total development time. According to him, at first it costs 10 to 20 percent more time than pure rushing, but within a few months the benefits start to show, and before long development will be at least 10 to 20 percent faster than the rush approach. As for how long it takes to pay back, the author's view is 6 to 18 months, and he is explicit that this is only his opinion, with no data to back it up.

The problems left behind by rushing are often called technical debt: the time you save now is borrowed from the future. The book says that, as with borrowing money, you pay back more than you borrowed; unlike borrowing money, most technical debt is never fully repaid.

The book also describes a kind of person the author calls a "tactical tornado": someone who writes code faster than anyone, but entirely in the rush style. The author says almost every software organization has at least one. In some organizations, management treats them as heroes, but the engineers who later have to take over their code rarely see them that way; it is usually other engineers who clean up the mess, which makes those engineers look slower than the tornado.

## Startups are no exception

The book says many startups feel they cannot afford even that 10 to 20 percent: ship the product first, and if it succeeds, hire people to clean up. The author disagrees, for three reasons:

- Once code becomes a mess, it is almost impossible to fix, and the company will likely pay high development costs for the entire life of the product;
- The payoff from good design (or the cost of bad design) arrives fairly quickly, so there is a good chance rushing won't even make the first version faster;
- The best engineers care deeply about design, and once word gets around that the codebase is a mess, hiring becomes harder.

He gives the example of Facebook: for years its motto was "Move fast and break things," meaning act quickly even if it breaks some things. The company was enormously successful, but its code suffered from the rush approach; later the company realized this culture was unsustainable and changed its motto, encouraging engineers to invest more in good design. In contrast, Google and the software company VMware, which grew up around the same time, both placed great emphasis on code quality and design, and both succeeded. The author's conclusion: both approaches can make a company successful, but working at a company that cares about design and has clean code is far more enjoyable.

## What non-programmers can do

The following are my own thoughts.

When you hear "two weeks," ask where the time goes: how much is spent figuring out what the change will affect, and how much is actually making the change. If the former dominates, it most likely means the code has accumulated a fair amount of complexity, which is itself worth knowing.

Time saved by the fastest possible change will most likely have to be paid back with interest later. "We'll clean up after this busy period" is also unreliable; as the book says, after this busy period, there will almost certainly be another one.

Leave some time for tidying up — for example, set aside a day or two regularly, specifically for cleanup. Ten to twenty percent may not suit every team, but a plan that leaves no time for cleanup is, by default, accepting that every future change will be a little harder.

Do not just look at who is fastest. The person who delivers fastest is not necessarily the one who makes things easiest for those who come after.

## If you want to read in more detail

The book's own words, the sources I checked, and my own additions are in three reading notes (APOSD in the titles is the abbreviation of the book's title): [APOSD Reading Notes 01: It's All About Complexity](/en/posts/aposd-01/) explains that the greatest limitation in writing software is our ability to understand it; [APOSD Reading Notes 02: The Nature of Complexity](/en/posts/aposd-02/) covers the three symptoms of complexity, its two causes, and how it accumulates bit by bit; [APOSD Reading Notes 03: Working Code Isn't Enough](/en/posts/aposd-03/) covers the rush and investment mindsets, the 10 to 20 percent investment, and whether startups should be an exception.
