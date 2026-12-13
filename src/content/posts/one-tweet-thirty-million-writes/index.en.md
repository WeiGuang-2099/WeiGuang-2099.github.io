---
title: "A celebrity's single tweet may take thirty million writes"
description: "On average, a tweet only needs to reach about 75 people. For some, one tweet means 30 million."
sourceHash: "2269df50033bbfe3"
---

In November 2012, Twitter made a few numbers public: on average, people posted 4,600 tweets per second, and over 12,000 per second at the busiest times; opening the home page to see what the people you follow had posted happened 300,000 times per second.

These numbers appear in [Chapter 1](/en/posts/ddia-01/) of *Designing Data-Intensive Applications*. The book says that 12,000 tweets per second is not hard to handle on its own. The hard part is the web of connections between people: everyone follows many people and is followed by many.

The column on your home page is the tweets of the people you follow, sorted by time. There are two ways to put it in front of you.

One is to find them when you look. The person posting simply stores the tweet in one big table. When you open your home page, the system looks up who you follow, finds each of their tweets one by one, sorts them, and shows them to you. Posting is cheap; the expensive part is reading.

The other is to deliver them when they are posted. The system keeps an inbox for every person. When someone posts a tweet, the system finds that person's followers and puts a copy into each follower's inbox. When you open your home page, you just take out your own inbox. This time, the expensive part becomes posting.

Twitter used the first approach at first. Later, as reads grew and looking everything up at read time could no longer keep up, it switched to the second. Reads outnumbered writes by more than sixty to one, so moving the work to the posting side paid off.

At the deliver-to-inbox step, each tweet had to be delivered to about 75 followers on average. At 4,600 tweets per second, that became 345,000 inbox insertions per second.

Some people have more than 30 million followers. Stir such people together with everyone else in one pot, and what comes out is 75; the 30 million can no longer be tasted in the pot. When such a person posts a tweet, the system has to put a copy into 30 million inboxes, writing 30 million times, and Twitter's own goal was to deliver within 5 seconds.

Averages are good at reassuring people. Seventy-five people sounds like no trouble at all. The book says that whether Twitter can keep up depends on how each person's follower count is distributed; the average is no help here.

At the time the book was written, Twitter was taking one more step forward: using both approaches together. Most people's tweets were still inserted into every follower's inbox as before. The few with enormous follower counts, the celebrities, were no longer delivered this way. Their tweets were posted on their own bulletin boards. When you opened your home page, the system stopped by the bulletin boards of the celebrities you follow, and merged anything newly posted there with what was in your inbox.

For celebrities, this means going back to looking things up at read time. The extra work when viewing the home page involves only this small celebrity portion.

When that person with 30 million followers hits send again, the system no longer puts a copy into 30 million inboxes; it posts once on the bulletin board. Whoever opens their home page picks it up along the way.
