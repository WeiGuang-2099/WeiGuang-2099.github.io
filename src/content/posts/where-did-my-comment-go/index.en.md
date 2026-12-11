---
title: "Why did my comment vanish when I refreshed?"
description: "A comment you posted disappears when you refresh; a comment you just saw is gone when you refresh again. This post is not about code: it explains why the same data is stored in several copies, why those copies can briefly disagree, and what guarantees a website can offer."
sourceHash: "54fd2192cbc3cb3c"
---

You may have seen this: you post a comment under a discussion thread, and the page says it was published. You refresh to take a look, and the comment is gone.

There is an even stranger version: you see a comment someone else just posted, refresh again, and it is gone, as if time had stepped backward.

Martin Kleppmann wrote a book on the principles of data systems, *Designing Data-Intensive Applications* (DDIA). I read the first edition chapter by chapter and wrote a note on each chapter. Chapter 5, on replication, happens to explain both of these oddities. Below I will use as little jargon as possible, explain every term I do use, and write for people who do not code. Where something comes from the book, I will say so; the analogies and the final observations are my own.

## The same data, stored several times

Why store the same data several times? The book gives three reasons: to put the data geographically closer to users so it responds faster; to keep the whole system working when some machines fail; and to have more machines answer read requests together, so the system can withstand more traffic. Each machine holding a copy of the data is called a replica in the book.

The most common way to keep several copies the same is this: designate one of them as the leader, and send every change to the data—posting a comment, say—to it. The leader sends each change, one after another, to the remaining copies, which the book calls followers; the followers apply those changes to their own copy in the same order. When reading data, you can go to the leader or to any follower.

As an analogy, think of the price list at a chain of stores: only the head office may change prices. The head office makes a change, then notifies each branch of the changes one by one, and each branch updates the list on its own wall in that order. Customers may look at the price list at any store.

The book says that on the web, the common case is many reads and few writes. For such sites, a tempting approach is to create more followers and spread read requests across them: the leader's load is lighter, and followers close to the user can answer nearby.

## To wait, or not to wait

After the leader makes a change, should it wait for a follower to reply "received" before telling you "success"? Waiting is called synchronous, not waiting asynchronous. The book's example is a user changing their profile picture: the leader waits for follower 1 to confirm receipt before reporting success to the user, so follower 1 is synchronous; the leader sends the change to follower 2 and does not wait, so follower 2 is asynchronous.

Waiting for all of them sounds the safest, but the book says it is unrealistic: if any one copy fails and does not respond, the whole system can no longer accept writes. Where synchronous replication is switched on, the leader usually waits for just one copy and not the others; and many setups don't wait for any copy at all. When many followers are meant to share the read load, in practice not waiting is the only option.

Not waiting means some copies are faster, some slower. The book says that under normal conditions replication is quite fast—most databases can apply a change to followers in under a second—but there is no guarantee: a follower may be recovering from a failure, the system may be near full load, or the network between machines may be having trouble, in which case it may fall behind by several minutes or more. The time from when a change reaches the leader to when it appears on a follower is called replication lag.

This disagreement is only temporary: if no new changes come in and you wait a while, the followers will eventually catch up and match the leader. This is called eventual consistency. The book says the word "eventually" is deliberately vague: in general, there is no upper bound on how far behind a copy can be.

Back to the chain-store analogy: the head office announces a price change. Some branches swap the price tags that same day; others take a few days. As long as the head office makes no further changes, every store will be the same sooner or later, but no one can guarantee how long "sooner or later" is.

## What it looks like from the outside

Under normal conditions, replication lag may be a fraction of a second and imperceptible. But the book says that when the system is near full load or the network is having trouble, the lag easily grows to seconds or even minutes, and the disagreement becomes a real problem. The book gives three examples.

The first is the incident at the start. You post a comment, and the change goes to the leader; you refresh immediately to look, but this read may go to a follower that has not yet received your comment. To you, it looks as if what you just posted was lost.

The second is time going backward. The book's example: user 2345 runs the same query twice. The first time it goes to a follower with little lag, and they see a comment user 1234 just added; the second time it goes to a follower with more lag, which has not received that comment, so there is nothing. When a user refreshes a page and each request is randomly assigned to some server, this is quite likely to happen. The book says that if the first attempt had also shown nothing, it would not matter much—user 2345 would probably never know the comment existed. But for a comment to appear and then vanish is deeply confusing.

The third is the answer before the question. The book uses a conversation between Mr. Poons and Mrs. Cake. Mr. Poons asks, "How far into the future can you see, Mrs. Cake?" Mrs. Cake replies, "About ten seconds usually, Mr. Poons." Suppose a third person is listening in through a follower: Mrs. Cake's words pass through a follower with little lag, while Mr. Poons's words pass through a follower with more lag. The eavesdropper hears the answer before the question, as if Mrs. Cake had replied before Mr. Poons spoke.

The book says this is especially a problem in databases that split data into several parts stored separately: in many such databases, each part runs independently, changes have no single ordering, and a read may see some parts old and some parts new.

## Three guarantees a website can offer

Each of these three oddities has a guarantee that prevents it. The book also explains how a website can achieve them.

The first is called read-after-write consistency, or read-your-writes: when you reload the page, you always see what you submitted. It does not care about other people—their changes may take a while to appear—but it assures you that your own input has been saved. There are several ways to do it:

- Read from the leader for things you might have changed, and from followers for everything else. For example, on a social network a profile is usually editable only by its owner, so let each person read their own profile from the leader and other people's profiles from followers.
- For one minute after you make a change, route all your reads to the leader; or simply do not let followers that are more than one minute behind the leader answer.
- Have your browser or phone app remember the time of your last change, and have the website guarantee that the copy answering you has at least received all changes up to that time. If it is not current enough, switch to another copy, or wait for it to catch up.

It is harder when one person uses several devices: a comment you post on your computer should also be visible on your phone. The book says that remembering the time of your last change becomes harder here: one device does not know what changes happened on another, so these times must be stored centrally. If the replicas are spread across several data centers (buildings full of servers), there is another layer of trouble: the computer goes through home broadband, the phone through the cellular network, the two paths may be completely different, and they may not end up at the same data center.

The second is called monotonic reads: you may read stale content, but after reading something newer you will not read something older again—time does not run backward. One way is to have each person always read from the same copy, for example by computing which copy to use from the user's ID, rather than picking one at random each time; different people may each use their own copy. If that copy fails, switch to another. As an analogy, it is like always going to the same branch to check the price list: it may not be the latest, but you will not see the new price today and the old price tomorrow.

The third is called consistent prefix reads: whatever order a sequence of changes happened in, everyone who reads sees them in that order—the question first, then the answer. One way is to write causally related changes into the same part, but the book says some applications cannot do this efficiently; there are also algorithms that specifically record which change depends on which.

## What this means for people using websites

The following points are my own views, not the book's words.

First, when something you just posted disappears on refresh, it is not necessarily lost—it may just be that the copy you read this time has not received it yet. Do not rush to post it again; wait a moment and refresh. If the original was in fact not lost, posting it again may leave you with the comment posted twice once all the copies catch up.

Second, "not necessarily lost" does not mean "definitely not lost." The book says that this leader-and-followers arrangement is often configured to wait for no one, and in that case, if the leader breaks and cannot be repaired, all changes the followers have not yet received are lost—even if the website already told you "success." This is not the same as the temporary invisibility above, but it does exist.

Third, if you are responsible for a website or a product, you can take these scenarios to the developers and ask: after a user posts something and refreshes immediately, can they see it? What about on another device? If they refresh several times in a row, will it flicker in and out? The book's advice is that when using such eventually consistent systems, it is worth asking: what will the application do if replication lag grows to minutes or even hours? If the answer is "no problem," great; if the user experience would be terrible, provide stronger guarantees, such as read-your-writes. The book has a blunt line, roughly: pretending replication is synchronous when it is actually asynchronous is asking for trouble down the line.

## For the details

The sources and details for this post are in [DDIA Reading Notes 05: Replication](/en/posts/ddia-05/). That post is long and written for people in the field: besides the leader and followers covered here, it also discusses two approaches that let several copies accept changes at once, and, when several people edit the same thing, how to tell whether one change came after the other, or whether neither knew about the other, so that neither came first.
