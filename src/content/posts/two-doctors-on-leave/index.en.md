---
title: "Two doctors asked for leave at the same time"
description: "Hospital rules require at least one doctor on duty per shift, but two doctors ask for leave almost simultaneously, and the shift ends up with no one. This post is not about code; it is about why this kind of \"check first, then act\" error happens, how databases prevent it, and why the default settings may not stop it."
sourceHash: "751056f5ff23f915"
---

Hospital rules require at least one doctor on duty per shift. Alice and Bob are the two doctors on duty for this shift. One day both feel unwell and click "request leave" at almost the same moment.

The system handles Alice's request: first it checks, how many doctors are on duty for this shift? Two. If one leaves, one remains, so it is fine. The system handles Bob's request, and it also checks first: two. Fine.

Both requests are approved. No one is on duty for the shift.

This is an example from Chapter 7 of the first edition of *Designing Data-Intensive Applications*. That chapter is about transactions in databases, and I have written reading notes on it. This post tells the same story differently, for people who do not write code. In one sentence: neither person did anything wrong; the problem is that both sides "checked first, then acted" at almost the same time.

## Neither person did anything wrong

Slow the whole thing down:

- Alice's side checks first: two people are on duty;
- Almost simultaneously, Bob's side also checks, and still sees two, because Alice's side has not made its change yet;
- Alice's side changes her own record to off duty;
- Bob's side changes his own record to off duty.

Each step is correct on its own. The problem is that both sides based their decision on "there are still two people," and each side's change overturned the basis for the other side's decision.

There is something else subtle here: the two people each changed their own record—Alice changed Alice's, Bob changed Bob's—and neither changed the other's record. No one overwrote anyone else; no single record looks wrong, but together they violate the "at least one person" rule.

As an analogy, imagine a household with a cat, where the roommates agree that at least one person stays home on weekends to feed it. Both roommates want to go home, and each takes a look: the other is here, so I can go. In the end, both leave.

This kind of error is hard to catch in advance. It only appears when the timing of two things happens to collide. Test one thing at a time, and no matter how you try, you will never hit it.

## This shape is everywhere

The book says this situation is everywhere, and the structure is always three steps: first check whether some condition holds; decide whether to proceed based on the result; if so, write it in—and that write happens to change the very condition checked in the first step. Other examples the book gives:

- Booking a meeting room: check whether anyone else has booked that time slot, and if not, book it;
- A multiplayer game: two players move two different pieces onto the same square;
- Registering a username: check whether anyone has taken that name, and if not, register it;
- Spending money: several expenses check the balance at the same time.

When two people do this at the same time, a meeting room may be booked twice, and the same name may be registered by two people; each expense sees a sufficient balance when checked, but together they may overdraw.

There is an even simpler version: two people add one to a counter at the same time. Both read 42, both write back 43—two increments, but only one takes effect. Anything that involves "read it, change it, write it back" has this problem, such as changing an account balance, or two people editing the same wiki page at once, where one person's changes may clobber the other's.

Compared with the doctors' example, the counter case is two sides changing the same thing, one clobbering the other; the doctors' case is each side changing its own thing, with no one clobbering anyone, which makes it more subtle.

## What transactions promise

The question this chapter sets out to answer is: when one operation needs to read and write several things, may fail partway through, and has other people reading and writing alongside it, how do you keep the data from getting messed up? The book's answer is transactions.

A transaction packages several read and write steps into a whole, with only two possible outcomes: either all of them take effect, called a commit; or all of them are undone, called an abort. When something goes wrong, the whole thing aborts, and the program can redo the entire operation from scratch instead of cleaning up a half-finished mess. Take a money transfer as an analogy: one side deducts, the other side adds; either both steps happen or neither does, so you never get money deducted without it arriving.

Transactions guard against two kinds of trouble: one is faults, such as the machine crashing halfway through; the other is concurrency, meaning several people reading and writing the same data at the same time. The doctors' case belongs to the latter.

For concurrency, the strongest guarantee is called serializability: no matter how many operations are actually in flight at once, the database guarantees the result is exactly the same as if they had been run one after another. That way, if each operation is correct on its own, they are also correct together. As an analogy, it is like having only one service window: one person finishes, then the next person goes up. In the doctors' example, the first leave request is approved, and when the second one checks again, only one doctor remains on duty, so the second request is denied.

## Weaker levels

If serializability blocks all the cases above, why not always use it? Because it has a performance cost. Databases defend against these things at several levels of strength, which the book calls isolation levels, and many databases default to a weaker one.

The book says errors caused by weaker levels have led to real financial losses. Databases often summarize transaction guarantees with the four letters ACID, yet many databases that claim to be ACID still default to a weaker level, so "just use a database that claims to be ACID" does not solve the problem. The book's assessment of those four letters is: unfortunately, it has largely become a marketing term.

The book presents the doctors' example under a level that works like this: when each transaction begins, the database gives it a snapshot, like taking a photograph. The photo shows the data that was settled at that moment, and later changes by others are invisible to it. Alice and Bob each hold their own photo, and both photos show two doctors on duty. This level blocks many problems, and some databases at this level can even automatically detect the counter-style clobbering, but the doctors' style of each changing their own record is invisible to it; weaker levels fare no better.

## "Does not exist" is hard to lock

Even without the strongest level, the doctors' example has a ready-made remedy: the records the two people check are exactly the records they later change, so they can lock those records at check time. The other side, when it checks, also has to lock, so it must wait for this side to finish, and the two sides can no longer "check first, then act" at the same time.

Meeting rooms and usernames are trickier. What they check is "nothing": no overlapping booking, no one using that name. The query returns nothing, so there is no record to lock in this way. As an analogy, you can stick a "processing" note on an existing form, but you cannot stick one on a form that does not exist yet.

There is not much that can be done. For a "must be unique" rule like usernames, you can hand it to the database to enforce, allowing only one record per name. Failing that, you can lay out "which meeting room, which time slot" cell by cell into a table in advance, used purely for locking, turning "does not exist" into concrete cells that can actually be locked. The book says this is a last resort, because it leaks the details of concurrency control into the design of the data itself. The fundamental solution is still serializability.

## How the strongest level is done

To achieve serializability, the book describes three approaches, each with its own costs:

- Actually run things one at a time: handle only one operation at a time. The frequently used portion of the data must all fit in memory (the fastest storage in a computer, not the disk), and each operation must be handed to the database to complete in one go. Total throughput is limited by a single processor core—like having only one "worker" in the computer do the job.
- Locking and queues: readers take a lock they can share with other readers, and writers take an exclusive lock, both held until the operation finishes. To block the meeting-room style of "nothing," the lock must also be placed on the query's condition, such as "this meeting room, this time slot," locking even records that do not exist yet. Of two operations that might collide, one always has to wait; one slow operation can cause a long queue behind it; and deadlocks become more likely, where neither side can proceed, at which point one must be aborted and restarted from scratch. This is the pessimistic approach: if something might go wrong, wait first.
- Act first, check later: everyone proceeds normally on their own, and at commit time the database checks again: is what you read earlier still valid? If not, abort and retry. This approach was only proposed in 2008. Back in the doctors' example, both sides discover that the other changed data they had read; the one that commits first succeeds, and the one that commits second is aborted. This is the optimistic approach. As long as conflicts are not too frequent, it is usually faster than locking; when conflicts are frequent, aborts and retries add further load, so operations that change data should be kept short.

## What non-programmers can watch for

The following points are my own views, not the book's words.

First, watch for rules like "at least one," "at most one," "must be unique," and "must not overspend." These rules do not go wrong when things are handled one at a time; when they do go wrong, it is when several things are handled at once.

Second, "I tried it, and it worked" does not prove much. This kind of error only appears when the timing happens to collide. One person trying it over and over, a hundred times, will never hit it. When you write the requirements for a system or sign it off, you can ask: what happens if two people do this at the same time, or if the same person double-clicks?

Third, "our database supports transactions" does not mean all these cases are covered. The default level may not stop the doctors' case; to stop it, someone has to think of it specifically.

Fourth, if you occasionally see "operation failed, please retry," there can be many reasons. My understanding is that one possible reason is the system acting as a gatekeeper: two things collided, and it made one of them start over rather than letting both count.

## For the details

The source and details for this post are in my [DDIA Reading Notes 07: Transactions](/en/posts/ddia-07/) (the DDIA in the title refers to this book). The doctors' example is in the section "Write skew and phantoms"; the notes include a diagram that draws Alice's and Bob's queries and changes on a timeline. For which situations each isolation level blocks, there is a table earlier in the notes, in the section "The shapes of concurrency errors." That post is written for people in this field, with more terminology.
