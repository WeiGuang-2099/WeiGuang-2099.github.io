---
title: "No reply: is the other side down, or just slow?"
description: "You send a request and hear nothing back. Is the other side down, or just slow? This post explains Chapter 8 of the first edition of Designing Data-Intensive Applications in plain language for non-programmers: why a group of networked computers cannot even tell these apart, why their clocks never quite agree, and what they ultimately rely on to make decisions."
sourceHash: "71a6c60ac5e7227a"
---

You send a friend a message asking whether they want to have dinner together over the weekend. An hour passes. No reply.

Did they not see it? Is their phone dead? Did they reply and you never got it? Or are they just busy? From your end, all of these look identical: no reply. You can only wait, and there is no standard answer for how long.

Behind a large website are many computers connected by a network, and this sort of thing often happens between them. When I read *Designing Data-Intensive Applications* (DDIA), first edition, I wrote a set of notes, and Chapter 8 is about exactly which things cannot be relied on in such a group of machines. This post retells it for people who do not write code. Where something is from the book, I will say so; the analogies and the closing reflections are my own.

## One machine, and a group of machines

When the hardware of a single computer fails, usually the whole machine dies rather than giving you a wrong result. The book says this is deliberate: better to die than to return an incorrect answer.

A group of machines that send messages to one another over a network and work together is what the book calls a distributed system, and each machine in it is a node. They are not nearly so clean-cut: quite possibly one part is broken while the rest are fine, which is called a partial failure. A task that requires several machines working together may sometimes succeed and sometimes not, and you may not even know whether it succeeded at all.

The book says that internet services must be available around the clock, run on ordinary machines that fail more easily, and operate at a scale where something is always broken, so the only option is to tolerate these faults in software. The book sums up the attitude of this chapter in one sentence: in a distributed system, suspicion, pessimism, and paranoia pay off.

## Silence proves nothing

The only connection between these machines is the network, and the network does not guarantee when a message will arrive, or whether it will arrive at all.

Hence the opening scene. One machine sends a request to another, and no reply comes for a long time. The book lists these possibilities: the request was lost on the way; it is still queued somewhere; the other machine has crashed; the other machine is stuck in a long garbage collection pause (many programs periodically reclaim memory they no longer use, and sometimes the whole program has to stop to do it); the other machine finished, but the reply was lost on the way back; or the reply is merely slow. The book's own words: if you send a request to another node and don't receive a response, it is impossible to tell why.

Network faults are also more common than one might imagine. The book cites a study: a medium-sized data center (a large building full of servers) experiences roughly 12 network faults per month. And there are stranger ones: sharks have bitten and damaged undersea fiber-optic cables.

## How long to wait has no right answer

So how do you tell whether the other side is down? The book says that in the end you can hardly do better than a timeout: wait for a while, and if no reply comes, treat it as if it never will.

How long to wait is a dilemma. Wait too long, and if the other side really is down, it takes a long time to find out. Wait too short, and a node that was merely slow for a moment gets wrongly declared dead. The cost of a wrong verdict is not small: its work may be redone by another node, so that, for example, the same email gets sent twice; its work is handed to others, and if everyone is already overloaded, one machine after another may be crushed under the load.

Nor can this duration be calculated to a perfect value: there is no guarantee on how quickly the network delivers or how long the other side takes to process, and network latency has no upper bound. Latency fluctuates mainly because of queueing along the way; on a shared cloud, one big job run by a neighboring user can scramble your latency. So the only option is to measure in practice and strike a balance between detecting failures quickly and not wrongly accusing the innocent.

A landline telephone does not queue, because a fixed channel is reserved along the route for the duration of the call. Internet traffic comes in bursts; reserving too little makes it slow, too much wastes capacity. Letting everyone contend for the line is what keeps it fully used and cheap. The book has a line about this: variable network latency is not a law of nature, but the result of a cost/benefit trade-off.

## Every machine has its own time

Computers use clocks for two kinds of things: measuring a duration, such as whether a request has timed out, and marking a point in time, such as when this article was published. In a group of machines, both are harder than they look.

Each machine synchronizes its clock with dedicated time servers over the network, but this is far less reliable than one might expect. The book lists several reasons, for example:

- The clock inside a computer is a quartz clock, which runs fast or slow; this is called drift. Google assumes a drift of 200 ppm (parts per million) for its servers, which means synchronizing every 30 seconds leaves an error of 6 milliseconds; once a day, 17 seconds.
- Leap seconds (an occasional extra or missing second, inserted so that clock time does not drift too far from the Earth's rotation) can make a minute last 59 or 61 seconds, and this has crashed quite a few large systems.
- Many machines in the cloud are virtual machines, "machines" carved out of one big machine. When one has been paused, upon waking its clock appears to the program to jump forward suddenly.
- The time on phones and computers can be changed by the user however they like.

The most dangerous use is to decide which of two events happened first based on clock time. The book has an example from a database that several machines can all modify: one person sets a number to 1 on machine A, and this update propagates to machine B; another person reads the 1 on machine B and increments it to 2. Both updates eventually reach machine C, whose rule is "the one with the later timestamp wins." As it happens, B's clock is less than 3 milliseconds behind A's, so the update that happened later gets the earlier timestamp. The result is that the 1 is kept, and the increment is silently lost, with no error reported. The book says that to order events, one should use counters that only go up, not clock time.

## Asleep without knowing it

There is another kind of trouble that even the affected machine cannot detect, and the book's example goes like this. A group of machines needs one of them to act as the "leader," and it confirms its identity with a lease. As an analogy, a lease is like a permit with an expiry date, issued to only one machine at a time, and it must be renewed before it expires. Before processing each request, this machine checks how much time is left on its permit, renews it if necessary, and then processes the request. But if it has just checked and not yet processed when it gets paused for 15 seconds, by the time it wakes the permit has long expired, other machines may have already taken over as leader, and it has no idea—it goes ahead and processes the request anyway.

Can a program really pause for that long? The book says yes, and there are many reasons, for example: garbage collection sometimes has to stop the whole program, and a long pause can last minutes; its virtual machine gets suspended, or moved wholesale to another host; a laptop lid is closed; memory runs out and the system is busy shuttling data between memory and disk. A footnote in my notes adds: the book was written in 2017, and since then garbage collectors with much shorter pauses have appeared, but pauses are still not zero, and the other causes all remain.

So the book says a machine must assume that it may be paused for a long time at any moment, even in the middle of doing something; during that time the world goes on, and other machines may have already declared it dead.

## Who has the final say

Since every machine can be confused, whom should you believe? The book says that all a machine can know is what it has received and what it has not. It may believe it is fine while other machines have already declared it dead—for example, if the network has failed in only one direction, so it can receive messages but everything it sends is lost. A machine therefore cannot fully trust its own judgment of the situation.

A common approach is voting: a decision requires enough machines to agree, usually more than half. If a majority of machines declare that a certain machine is dead, then it is dead—even if it believes it is still alive, it must comply and step down. Two majorities cannot exist at the same time, so there cannot be two conflicting decisions. As an analogy, think of a vote in a meeting: in a room full of people, two groups cannot each hold more than half the votes at once.

What about that leader that woke up still believing it is in charge—how do you stop it? The book mentions a real system that suffered exactly this: the lease expired and was taken by someone else, the paused party woke up still believing the lease was valid, and both sides wrote to the same file at once, corrupting it. The book's solution is called a fencing token: every time a lease is issued, it comes with a number larger than the last one—say 33 last time, 34 this time. When writing data, the number must be included, and the side storing the data remembers the largest number it has seen and rejects anything smaller. The new lease holder has already written with number 34, so when the one that just woke up comes to write with 33, it gets turned away. The key point is that this check must be done by the side storing the data; you cannot count on the other party to behave.

## What this means for us

The following are my own reflections, not the book's words.

First, a spinner or a timeout does not mean the thing did not happen. The page spins for ages and finally says it timed out; your request may never have arrived, or it may have succeeded and only the reply was lost on the way back. So before clicking again—especially for payments, orders, and the like—first check whether it already went through.

Second, do not trust the time on devices too much. Every machine's clock can drift, and the time on a phone can be changed at will; a tiny difference between the times recorded by two devices does not necessarily tell you which happened first.

Third, when there is no reply, the most honest answer is "I don't know." We usually feel that a big website is always there, but behind the scenes some machine is always broken, and software is covering for it. The book's line about suspicion, pessimism, and paranoia, as I understand it, is about the people who build systems: assume everything will go wrong, then make it so that when it does, it does not matter.

## For the details

The source for this post, and more details, are in my notes, [DDIA Reading Notes 08: The Trouble with Distributed Systems](/en/posts/ddia-08/). How a group of machines reaches agreement on a single matter in such an environment is the subject of the next chapter, in [DDIA Reading Notes 09: Consistency and Consensus](/en/posts/ddia-09/). Both are long, and written for people who work in this field.
