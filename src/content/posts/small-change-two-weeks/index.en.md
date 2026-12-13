---
title: "Why a small change takes two weeks"
description: "Change the color of a banner, and the programmer says two weeks. The actual edit might take an afternoon; the rest of the time goes into finding out what else it touches."
sourceHash: "515d34d2851be3d6"
---

"It's just a color. How can that take two weeks?"

The person asking thinks it's a matter of minutes: the banner at the top of every page on the website, from red to blue. How hard can it be? The programmer, hearing this, often can't answer right away. The answer is too long, and half of it is "I don't know either."

This banner is the example John Ousterhout uses in *A Philosophy of Software Design*, which I wrote about in detail in my [reading notes](/en/posts/aposd-02/). In the early days of the web, sites often wrote the banner color separately on every page, so changing it meant editing page after page, and on a site with thousands of pages you'd never finish. The later approach is to write the color in one place, and have every page fetch it from there; one edit is enough.

That way, changing the color should be a moment's work. The trouble hides in the book's next step: some pages also use a darker shade for emphasis, and this dark color was never centralized; it's hard-coded on those few pages. When the banner changes, the accent color has to change with it. The person making the change probably won't think of this; even if they do, they won't know which pages it's on, so they have to go through the whole site.

## Pipes in the wall

Ousterhout calls this an "unknown unknown," and ranks it as the worst kind: you don't know what needs to change, and you don't know what information you're missing. It sends no signal; usually you only find out after the change is done and something breaks. To be sure you haven't missed a single spot, you'd have to read every line of code in the system, and once a system is even a little large, that's impossible.

Anyone who has renovated a home probably knows this unease: you want to knock down a wall, but you don't know whether there are wires or water pipes inside. Until you open it up, no one can say whether this is half a day's work or a week-long stoppage.

When a programmer says "two weeks," a lot of the time they're quoting a price for this wall. The actual edit might take only an afternoon; the rest of the time goes into checking, spot by spot, what else this change will pull along.

More awkwardly, the wall is often one they built themselves. A few months after writing a piece of code, the person who wrote it has already forgotten most of what was in their head at the time; coming back to change it is not much different from reading a stranger's code.

## Built up bit by bit

How did those hard-coded dark colors get there? Most likely no one did it on purpose.

Software becoming hard to change can't be blamed on any single big mistake. It piles up in small pieces: any one piece barely gets in the way; piled into hundreds or thousands, every possible change in the system gets tripped up by a few of them.

Each piece had a defensible reason when it went in: we're rushing to ship, just make it run; it's only this one spot, we'll clean it up later. The book calls this way of writing [tactical programming](/en/posts/aposd-03/). You tell yourself that as long as the thing in front of you gets done faster, a little sloppiness doesn't matter. When the problems surface, the next feature looks more urgent than going back to clean up, so you work around it, patch it, and the patch brings new problems. Once you're on this road, it's hard to turn back.

"Clean it up later" is also unreliable. After this busy stretch, there will almost certainly be another one.

What gets owed this way is often called technical debt: the time saved now is borrowed from the future, and you pay it back with interest. And most technical debt never gets fully repaid. Sometimes a big part of those two weeks is paying interest.

## The tornado

Almost every software company has at least one person like this. Ousterhout calls them a "tactical tornado": they write code faster than anyone, but all of it in rush-job style. When a feature needs to ship, no one can beat them.

Some managers treat such people as heroes. The engineers who later inherit that code rarely see it that way. The mess is usually left for others to clean up, and those people, busy patching holes, look slower than the tornado by comparison. These people, the book says, are the real heroes.

For the same task, someone says two days is enough. The one who says two days may have only changed the banner, leaving those dark-colored pages in place, waiting for the next person to stumble on them. The one who says two weeks may well be standing where the tornado passed, picking up the pieces one by one.
