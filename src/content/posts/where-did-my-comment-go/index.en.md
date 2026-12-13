---
title: "Why did my comment disappear after a refresh?"
description: "Big websites keep several copies of the same data. The seconds when those copies disagree are the seconds when your comment seems to vanish."
sourceHash: "fb575aabaa329ad2"
---

You write a long reply under a post, hit send, and the page says "Published." You refresh to see where it landed in the thread, but scrolling from top to bottom, you can't find it. Refresh again, and there it is, sitting right where it should be.

In those few seconds the comment wasn't lost. It just hadn't reached the copy you were looking at yet. *Designing Data-Intensive Applications* covers this gap in [the chapter on replication](/en/posts/ddia-05/).

## The branch hasn't gotten the memo

Big websites rarely store data in only one place. They keep a copy of the same data on several machines: the one near you answers quickly, and if one machine fails, another takes over.

The most common way to keep the copies in sync works a lot like how a chain manages its price list. Only the head office can change prices; after a change, it sends the update to each branch one by one, and each branch updates the list on its own wall in order. Customers can check the price list at any branch.

Posting a comment is like changing a price at the head office. But when you refresh, the website might send a branch to answer you, and that branch hasn't gotten the memo yet.

Why doesn't the head office wait for every branch to update before telling you it succeeded? Because it can't afford to wait. If even one branch's phone line is down, nothing can be changed at all. So it usually waits for just one branch, or none at all, and considers the job done once the notification goes out.

Not waiting means some branches are faster, some slower. The notification usually arrives in under a second, so you don't notice. Nobody can guarantee it, though. A branch might be recovering from a failure, or so overloaded it's about to collapse, or its line might be having trouble; then it can fall behind by minutes or more. As long as the head office stops changing prices, every branch will eventually catch up. People in this line of work call that eventual consistency. The word "eventual" is deliberately vague: there's generally no upper bound on how far behind a copy can be.

There's an even more confusing version. You see a comment someone just posted, refresh, and it's gone. The first branch that answered you was well informed; the second one was lagging behind. If you'd missed it both times, it wouldn't matter; you'd never know the comment existed. Seeing it and then having it vanish is what really throws people off. To prevent this, a website can send you to the same branch every time. It won't always be the latest, but it won't flip between new and old.

## What you wrote, you should see

If you ask me, the one that matters most is your own comment. Nobody much cares if someone else's comment shows up a few seconds late; but if what you just posted won't appear when you refresh, you'll think it's lost.

A website can give you a guarantee: anything you've written yourself, you'll always see when you refresh. It doesn't care about other people's changes, which can arrive late; it only makes sure you know your own write has been stored. This guarantee is called read-your-writes.

The solution isn't hard to imagine. Profile data can usually only be changed by its owner, so when you view your own profile, go to the head office; when you view someone else's, a branch is fine. Comment sections don't split that cleanly, so keep a timestamp instead: for one minute after you post, your refreshes all go to the head office. Or, more finely, have your browser remember the last time you posted something, and whichever branch answers you must have received all changes up to that time. If it's not current enough, switch to another branch, or wait for it to catch up.

Switching devices makes this much harder. You post a comment on your computer, then pick up your phone and expect to see it there. But the phone has no idea what happened on the computer, so that timestamp can only be stored on the website's side. The computer goes through home broadband, the phone through cellular data, and the two paths may not even reach the same data center.

"Published" isn't a guarantee either. On some websites, the head office makes the change, doesn't wait for a single branch, and tells you it succeeded. If the head office then fails and can't be recovered, every change that hadn't been sent out yet is gone, even though it already told you it succeeded. That's different from not seeing it on refresh. This time it really is lost.

So if your comment disappears after a refresh, don't rush to post it again. Wait a bit, then refresh. It's probably still on its way; if you post it again, once every copy catches up there will be two identical replies under the post. Only if it's still missing after a good while should you post again.
