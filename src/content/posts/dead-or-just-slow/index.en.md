---
title: "No reply: is the other side down, or just slow?"
description: "A request goes out and no reply comes back. You can't tell whether the other side is down or just slow. The other side may not know either: it was paused for fifteen seconds, then woke up and went on acting as the leader."
sourceHash: "4e3c1f0be146e796"
---

One machine sends a request to another and waits a long time for a reply.

The request may have been lost on the way, or it may still be sitting in some queue. The other side may have crashed, or it may have finished long ago, with only the reply lost on the way back, or still slowly making its way. From the sender's side, all of these look exactly the same: silence. Sending a friend a message and hearing nothing for an hour feels the same.

Behind a large website, this happens between many machines every day. [Chapter 8](/en/posts/ddia-08/) of *Designing Data-Intensive Applications* lists these possibilities one by one, and in the end leaves only one conclusion: if you send a request and get no response, you have no way of knowing why.

## How long to wait

The machine has no choice but to wait. If no reply comes by some point, it treats the other side as gone. When a web page spins for a while and finally tells you "request timed out," that is what it means. The message only says it has stopped waiting; it does not say whether the thing got done.

How long to wait is a dilemma. Wait too long, and if the other side really has crashed, you find out late. Wait too short, and a machine that was merely slow for a moment gets treated as dead. The cost of a false accusation is high: its work gets handed to someone else to redo, and the same email may go out twice.

This time cannot be calculated, either. The network makes no promise about how quickly a message arrives; along the way it may wait in several queues. On a shared cloud, one big job from a neighbor can stretch your wait. You can only measure again and again, and then choose between "finding out quickly" and "accusing fewer innocent machines."

## Paused for fifteen seconds

In a group of machines, one of them often has to act as the leader. Its identity rests on a lease with an expiry time, granted to only one machine at a time, and it must be renewed before it expires. Before doing anything, the leader checks how much time is left on the lease; if it is not enough, it renews, and if it is enough, it proceeds.

Imagine it has just checked, the time is enough, and it is about to act, when the whole program is paused.

Fifteen seconds.

It will not feel those fifteen seconds pass. For it, one moment it checked the lease, the next moment it carries on with the work, with nothing in between. Outside, time keeps moving: the lease expires, other machines may have declared it dead and granted the lease to another. It wakes up, does not know it is no longer the leader, and goes ahead with the work in its hands.

A pause this long is not unusual. The "machine" it runs on may be a virtual machine carved out of a larger one, suspended, or moved wholesale to another host. It may be short on memory, with the system busy swapping between memory and disk. On a laptop, closing the lid pauses it too. When a suspended virtual machine is resumed, from the program's point of view the clock suddenly jumps forward. If it looked at the clock again upon waking, it would find fifteen seconds missing from nowhere. It has just looked, and will not look again.

The book mentions a real system that suffered from this: the side that woke up believed its lease was still valid, and wrote to a file at the same time as the side that had newly received the lease, corrupting the file.

So every machine has to remind itself of this: you may be paused at any moment, even in the middle of something; when you wake up, others may have declared you dead.

## Who decides

A machine that does not even know whether it has been asleep cannot be fully trusted in its judgment of the situation. So important matters go to a vote: more than half the machines must agree for a decision to count. If the majority says it is dead, then it is dead—even if it feels alive, it must step down. In a room full of people, two groups cannot both be a majority at the same time, so there cannot be two decisions that fight each other.

A vote can choose a new leader, but it cannot stop a machine still in the dark from coming to write data with an old lease. The fix is to number the leases: each time one is granted, the number is larger than the last—say 33 last time, 34 this time. Anyone coming to write data must bring the number, and the side storing the data remembers the largest number it has seen and rejects anything smaller. The new leader has already written with number 34; the machine that woke up comes with 33 and is turned away at the door.

The book sets the tone for this chapter: among a group of machines, suspicion, pessimism, and paranoia pay off. The side storing the data is quite paranoid. From beginning to end it never guesses whether that machine is dead or alive; it only looks at the number.

That machine comes with 33 and is turned away. At what moment it stopped being the leader, no one ever told it.
