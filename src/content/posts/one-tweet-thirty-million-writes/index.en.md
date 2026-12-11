---
title: "One tweet from a celebrity can mean thirty million writes"
description: "When someone with over 30 million followers tweets, how much work does the system do? This post skips the code and uses Twitter's example from Designing Data-Intensive Applications to explain why averages aren't enough, and why Twitter treats celebrities differently."
sourceHash: "c07ff11244ceb6f3"
---

Someone with over 30 million followers sends a tweet. For the person tweeting, it's just hitting send; for Twitter, under one approach described in the book, that single press means 30 million writes, and the target Twitter sets for itself is to deliver it within 5 seconds.

This example comes from *Designing Data-Intensive Applications* (DDIA for short) by Martin Kleppmann, a book about the principles of data systems. I read the 2017 first edition and wrote notes chapter by chapter; this example is in Chapter 1. This post tells it differently, for people who don't write code, and makes a single point: why, when estimating how much work a system has to handle, you can't just look at the average.

## The feed you see when you open your home page

A message posted on Twitter is called a tweet. The book picks two of Twitter's main operations to discuss: one is posting a tweet; the other is opening your home page to see what the people you follow have posted. That feed on your home page, which arranges the tweets of people you follow by time, is called the home timeline.

The book uses figures Twitter made public in November 2012: posting tweets, 4,600 per second on average, over 12,000 per second at peak; viewing home timelines, 300,000 per second.

The book says that handling 12,000 tweets per second is not itself hard. What's hard is something else: everyone follows many people, and is followed by many people.

## Look it up on the spot, or deliver it in advance

There are two ways to build a home timeline.

The first is to look it up when you view it. Posting a tweet is simple: just put the tweet into one big table holding everyone's tweets. When you open your home page, the system then looks up who you follow, pulls out all those people's tweets, and sorts them by time for you. As an analogy, it's like wanting to know what your friends have been up to every day, so you go door to door asking each one, then come back and sort it all by time. Easy when you're speaking, a hassle when you're listening.

The second is to deliver it when it's posted. The system keeps a ready-made home timeline for each person, which the book compares to giving everyone an inbox. When someone tweets, the system first finds out who follows them, then puts the new tweet into each of those people's inboxes. When you open your home page, you just take out your own inbox. It's like making copies when you send out a notice and stuffing one into each person's mailbox: a hassle when you're sending, easy when you're reading.

## Why Twitter changed its approach

Twitter started with the first approach. Later, the lookup-at-view-time queries couldn't handle the volume, so it switched to the second.

The switch paid off because home page views far outnumber tweets: 300,000 per second on one side, 4,600 per second on average on the other. Rather than doing a fresh lookup every time someone views, it's better to do a bit more work at post time so that viewing takes less work.

The cost of the second approach falls on the "deliver" step. On average, each tweet has to be delivered to about 75 followers, so 4,600 tweets per second becomes 345,000 inbox insertions per second.

But that average hides something.

## What the average hides

Follower counts are distributed extremely unevenly from person to person. On average, a tweet is delivered to about 75 people; but some people have over 30 million followers. When such a person tweets, the system has to put a copy into 30 million inboxes—that is, 30 million writes. And Twitter's target for itself is to deliver a tweet to followers' timelines within 5 seconds.

That average of 75 is calculated by spreading these people out together with everyone else. Once it's all averaged out, the people who cause the most trouble disappear from view.

So the book says that, for Twitter, when discussing whether it can handle a growing workload, the key figure is how follower counts are distributed. Earlier in the same chapter there's another line: sometimes you care about the average case, but sometimes the bottleneck is determined by a few extreme cases. Twitter's follower counts belong to the latter kind.

## A separate path for celebrities

Twitter ended up using a combination of the two approaches. Most people's tweets are still delivered into each follower's inbox at post time, but the tweets of a small number of people with enormous follower counts—celebrities—are no longer delivered that way. Their tweets are looked up separately when you open your home page, and merged with the ready-made ones in your inbox. For celebrities, this means falling back to the first approach.

Continuing the analogy: ordinary people's tweets are still copied and stuffed into mailboxes; celebrities' tweets are posted on a bulletin board, and when you open your mailbox, the system also takes a look at the bulletin boards of the celebrities you follow and merges in anything new. Viewing your home page takes a bit more work, but the extra work is only for the celebrity part; and at post time, one person hitting send no longer means suddenly sending out 30 million copies.

The book's figures are from 2012; how today's Twitter does it, the book doesn't say.

## Speed can't be judged by the average alone

The same chapter has a similar lesson, this time about speed.

How fast a website is is commonly reported as an average response time—that is, how long you wait on average from sending a request to getting a result. The book says the average doesn't tell you how many people actually waited that long, so it's usually better to take all the requests over a period of time, sort their durations from fastest to slowest, and look at how fast the one in the middle is, and also how slow the ones at the tail are.

The book gives Amazon as an example. Amazon sets response-time requirements for its internal systems by the slow end: out of 1,000 requests, 999 must return within the time limit, even though the slow end accounts for only one request in a thousand. It does this because the slowest requests tend to come from the customers with the most data in their accounts—that is, the customers who buy the most and are the most valuable. Amazon also observed that every 100 milliseconds of extra response time reduces sales by 1%. But Amazon judged that going a step further, to the slowest one request in ten thousand, would cost too much for too little benefit.

As with follower counts, the average looks fine here, but what matters is that thin slice at the very edge.

## In everyday terms

The points below are my own thoughts, not the book's words.

When you hear an average, ask one more question: what's the most, and what's the slowest. "Each tweet is delivered to about 75 followers on average" is true, but it won't tell you that for some people, one post means 30 million. When you hear things like "the average wait" or "delivered in so many days on average," it's worth thinking about how long the people who waited the longest waited.

When asking "can it handle the load," be clear about what load. The book says it's meaningless to say in general terms that a system "scales" or "doesn't scale"; what you should ask is, if it gets busier in some particular way, what options are there to cope. "Scalability" here means whether the system still has ways to cope as the workload grows. What Twitter struggles with isn't "more people" in general, but how many people each tweet has to be delivered to; a celebrity tweeting is the most extreme case of that.

A few special cases can be handled separately. Twitter didn't tear down its whole approach for a handful of celebrities, nor did it ignore them; it opened a separate path for them.

Don't over-invest for an imagined scale ahead of time. The book says a scalable system is built around a judgment of which things are common and which are rare; if that judgment is wrong, the effort spent preparing for a bigger load is wasted at best, and counterproductive at worst. So for a company just starting out, or a product not yet validated, being able to improve features quickly usually matters more than preparing for a hypothetical future load.

## For the details

The figures from this example and a comparison table of the two approaches are in my notes, [DDIA Reading Notes 01: Reliable, Scalable, and Maintainable Applications](/en/posts/ddia-01/). That chapter also covers the difference between faults and failures, how to use the distribution of response times to talk about speed, and what makes software maintainable. The notes are fairly detailed, written for people in the field.
