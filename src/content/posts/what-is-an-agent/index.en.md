---
title: "What an agent actually is"
description: "The kettle you bought online breaks, and you want a refund. You can go through the steps yourself, or you can hand the whole thing to an agent and let it decide what to do next."
sourceHash: "241a5ddf781ff98a"
---

The word "agent" has been all over the news these past couple of years. It sounds like a smarter chatbot. Anthropic, the company behind Claude, has written several articles about it, and after reading them, I think the question that matters most is this: who decides the next step?

Let's try it with a small example.

## A broken kettle

You bought an electric kettle online, and after ten days or so it stops heating. You want your money back.

You could ask a chat AI. It will tell you how refunds are usually requested, which photos to take, how to word your message so it's less likely to be rejected. It explains all this clearly, and then it stops. Opening the order, clicking "request refund," uploading photos, waiting for a reply: all of that is on you. It only answers the question you asked. What to do next is your call.

Or you could go straight to the merchant's customer service system. You send "my kettle is broken," and the system first decides whether you want general help, a refund, or technical support, then routes you into the corresponding flow. On the refund path, it looks up the order, checks whether you're still within the return window, generates a return label, one step after another. Anthropic's December 2024 article *Building effective agents* (my [notes](/en/posts/building-effective-agents/)) uses exactly this kind of customer service example, and it calls this approach a workflow. The thing doing the classification for you can be a very smart model, but it can only pick one of a few pre-built paths, and those paths were laid down in advance by programmers. If the kettle was a gift from a friend and the order isn't under your name, chances are none of those paths will work.

Then there's a third way. You say just one thing: the kettle is broken, take care of it for me. It starts by looking up the order and finds that the seven-day no-questions-asked return window has passed. It then checks the store's warranty terms and sees that quality problems within a year qualify for a replacement. So it comes back and asks: a refund isn't possible, but would you accept a new one? You say yes, and it fills out the replacement request and schedules a pickup. What to do at each step is something it decides on its own after seeing the result of the previous step. This is what the article means by an agent: the model decides the process itself, and which tools to use, and when, is also up to it.

What it does is simple: act, look at the result, then think about the next step. Looking up orders, checking terms and submitting requests are the tools in its hands.

The moment it stops to ask you matters a great deal. Before it moves money or things around, make it wait for a person's nod.

## When you don't need one

That last approach sounds like the least effort, but I think most of the time you don't need it.

If you just want the return address, one question is enough. If the merchant's refund process is the same steps every time, a hard-coded flow is faster and cheaper, and easier to debug when something goes wrong. Send an agent to plan, dig around and take detours, and you'll only wait longer and pay a bit more, and the result won't necessarily be better. Anthropic itself keeps making this point: start with the simplest approach, add complexity only when you actually need it, and sometimes you don't need an agent at all.

The extra cost is real. Models charge by the number of tokens they read and write. When Anthropic later wrote about how they built their deep research system, they gave some numbers: an agent reads and writes roughly four times as many tokens as a chat; [several agents each doing their own research](/en/posts/multi-agent-research-system/) run about fifteen times as much.

Errors also pile up. In [another note](/en/posts/building-effective-agents-2026/) I did some rough math: if each step has a 95% chance of being done right, then after fifteen steps with no one checking in between, the chance that all fifteen are right is only about 46%. That math is very rough. A real agent looks at the result after every step, and when something goes wrong it has a chance to correct it. Still, the more unchecked steps there are, the harder it is for every one of them to go right.

Where an agent genuinely earns its keep is in tasks where you can't say in advance how many steps there will be, and where the path can't be hard-coded. The kettle is past the return window, the order isn't under your name, and the courier lost a package once—only then does it become the agent's turn. Customer service is one of the uses the article is most optimistic about: whether the thing got done is clear, and some companies even charge only when the problem is actually solved.

So when a product says it "uses agents," I don't see that as a virtue in itself. The question to ask is whether this task is really one where you can't say in advance how many steps it takes.

## Letting go, little by little

And when you do use one, you don't have to hand everything over at once.

Anthropic published an article in June 2026 about how people and agents work together, and it makes a very practical point: how much autonomy to give an agent depends on how reliable it has already proven itself to be, and that record should be kept separately by the kind of task.

Back to the kettle. The first time, it stops and asks before requesting a replacement; you take a look and nod. After a dozen or so replacements with no mishaps, you might let it handle them directly from then on. Writing a bad review of the merchant for you is a different kind of task, though, so it starts over, asking you every time.
