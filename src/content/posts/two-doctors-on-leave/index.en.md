---
title: "Two doctors called in sick at the same time"
description: "The system checked the headcount before approving each leave request. Two requests landed at the same moment, and the shift was left empty."
sourceHash: "4faa7b3479bb86a7"
---

The hospital has a rule: a shift can be short-staffed, but never empty. So when the scheduling system receives a leave request, it first checks how many people remain on that shift, and approves only if there are at least two.

Alice and Bob were both scheduled for the shift. That day both felt unwell and clicked "request leave" one after the other, barely a blink apart.

The system handled Alice's first: checked the headcount, two people, approved.

Almost simultaneously it handled Bob's: checked the headcount, still two people, approved as well.

That shift was left with no doctor at all.

This is an example from Chapter 7 of *Designing Data-Intensive Applications* (DDIA), and I drew a timeline for it in my [reading notes](/en/posts/ddia-07/). I think it is the most unsettling example in that chapter, because nobody did anything wrong. Two people requested leave according to the rules, and the system checked the headcount according to the rules, twice over. Both times, the "two people" it saw was true; it was only the other request landing right after that made it no longer true.

## Every step was correct

Imagine someone comes to investigate the next day.

Each doctor has a record in the system saying whether they are on duty for that shift. The investigator will look at the two leave requests. Alice's: checked the headcount, two people, met the rule, changed Alice's record to off duty. Bob's: checked the headcount, two people, met the rule, changed Bob's record to off duty. Each changed its own record; neither touched the other's, and neither overwrote the other.

It is also hard to make it happen again. Get two people to try: wait until one request is fully processed before the other clicks, and the second one will see only one person left, the request will be rejected, and everything works normally. It only appears when the two land at the same moment.

One person clicking a hundred times will never trigger it.

## An absence can't be locked

Once you recognize this shape, you see it everywhere: take a look, decide it's fine, then act, and the act itself changes the very thing you just saw. Two housemates agree that at least one of them will stay home on the weekend to feed the cat; on Friday each glances at the other, sees they're still around, and both go home. The book gives examples like booking a meeting room, registering a username, and several payments checking the same balance at once. Two people check the same time slot, both see it free, and both may book it.

The doctors' case is relatively easy to patch. When checking the headcount, also stick a "processing" note on the two records it read. When Bob's request comes in and sees "processing", it has to wait until Alice's finishes, and by then only one person is left. In databases this is called locking.

A meeting room is much harder. Two people check "is this time slot booked", find nothing, not a single record. Where do you stick the "processing" note?

## Each holding a photograph

To prevent this, it is best to let the database enforce the rule itself. It can be strict: no matter how many things run at once, the result is the same as if they were queued up and processed one by one. Alice's finishes first, then Bob's turn comes, it sees only one person left, and rejects.

But such strictness costs performance, so many databases default to something looser. When the book discusses the doctors' example, it uses one such looser approach: at the moment each operation begins, the database takes a snapshot for it, showing the data as committed at that instant; later changes by others are invisible to it. Alice and Bob each hold a photograph, and both photographs show two people.

Snapshots prevent plenty of trouble. If two people modify the same thing, say both add one to the same number, one person's change would clobber the other's, and some databases can detect that and block one of them. But Alice and Bob each modified their own record; neither clobbered the other, and the database could not find a single conflict.

Databases like to hang up a sign with four letters: ACID. Roughly, it means the data you entrust to them won't get messed up, whether there's a fault or many people modifying at once. Plenty of databases with that sign still default to loose behavior. The book has a line aimed squarely at that sign: unfortunately, ACID has become little more than a marketing term.

I don't think that's unfair. A database with that sign, under its default settings, could perfectly well approve both leave requests.

## Please retry

There is more than one way to achieve the strictest behavior. One approach is to let everyone proceed as usual, then re-check at the final step: is what you originally saw still valid? Alice's request finishes first. When Bob's turn comes to re-check, the "two people" it originally saw is no longer valid, so it gets rejected.

On Bob's screen, that rejection may show up as a line you and I have seen many times: Operation failed, please retry.

He clicks again. The system re-checks: only one person left. This time it rejects.

Bob is still sick, so he has to drag himself through the shift. He won't like that "please retry". But if an emergency comes in during that shift, at least there is a doctor there.
