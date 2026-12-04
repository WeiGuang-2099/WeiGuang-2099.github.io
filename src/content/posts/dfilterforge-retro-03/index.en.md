---
title: "DFilterForge Retrospective 03: The only significant result was an artifact of rate limiting"
description: "Whether a number from an evaluation can be trusted is not just about whether the scoring is right. This post is about how DFilterForge protected the numbers on its test split, and the times the numbers nearly got distorted. The test split was frozen, and every reading was registered before the requests went out; rerun at temperature 0, thirty or forty of the 112 answers per condition changed; of the 12 registered condition comparisons, the only one whose interval excluded 0 was almost entirely caused by HTTP 429 rate limiting; the unit of the pooled statistics was used wrong once; a registered prediction was edited after the results came in. Finally, the LLM-as-a-judge comparison: of 165 answers that tshark can disprove with a single frame, it rated 58 as 'correct'."
sourceHash: "f479f7c99ffa807d"
---

This is the third post in the DFilterForge retrospective (series [overview](/en/posts/dfilterforge-retro-00/)). The first two covered how to judge right from wrong, and how to repair an answer after it fails. This one is about measurement itself: even when the verifier does not miscalculate, the numbers can still lie.

The title refers to the baseline comparisons on the test split. Of the 12 registered condition comparisons, only one had an interval that excluded 0, and that difference was almost entirely caused by HTTP 429 rate limiting. It cannot be read as an effect of retrieval.

The numbers in this post all come from committed records in the repository[^1].

## Freeze first, then register

The test split was frozen on September 26, 2026 ([protocol.md](https://github.com/WeiGuang-2099/DFilterForge/blob/09bb5372a00f91b3536f82185d05dd11100ac0a9/docs/protocol.md), mechanism in [test-freeze.md](https://github.com/WeiGuang-2099/DFilterForge/blob/09bb5372a00f91b3536f82185d05dd11100ac0a9/docs/decisions/test-freeze.md)).

- **A freeze record.** The repository has a freeze record listing digests of every test prompt set allowed to go out. The step that sends requests first checks the prompt set against this record; a mismatch is rejected outright (`test_not_frozen`), before the model client is even created.
- **The code is frozen too.** Each prompt set's manifest hashes 12 files, including the model client, the prompt-building code, and the run scripts. In other words, the code that generates the prompt counts as part of the prompt: if any of those files changes, the prompt set waiting to be sent is rejected before the requests go out (`prepare_code_mismatch`).
- **Register before looking at results.** Models are chosen on the dev split; every metric and every reading of a comparison for a hosted model is written into the protocol before its test requests are sent. For readings added later, the text states explicitly which results were already known when it was written.

This discipline has a cost. A repair round needs to append another round to the original conversation, which means changing the prompt-building code, so that part could only be merged after the last baseline test request had gone out.

Before the freeze, one gap is telling: if a test split answer set had no run manifest attached, the scorer scored it anyway, counted all 112 items, and even wrote out 56 test item specs as a side effect. After the freeze, such an answer set is rejected outright (`split_violation`).

The test that guards the freeze itself broke twice:

- **Silently skipped in CI.** The test image did not contain the `docs/` directory, so this test was always skipped in CI. A branch that changed one of the hashed files would pass CI and only be rejected when the requests were actually sent. Later a separate step was added: mount `docs/` read-only, run `test -d` at the start, and fail if the mount is missing rather than skip (`04fa035`).
- **Released too early.** Between September 27 and October 1, the rule was that a prompt set was unprotected as soon as a run manifest appeared next to it. So when pass A was published, the frozen test prompts were released, even though the same prompt set still had to run again for pass B (the rerun described in the next section), and three other models still had to answer them. Later this was changed so that the test run registry decides: every row in the registry must either be published or ruled not run before protection is lifted.

## Rerun at temperature 0, and it still differs

qwen3-32b ran the test split twice (pass A and pass B) with exactly the same prompts and settings. The temperature was 0, and the request included seed 17, but the reply did not echo the seed, so it is recorded as "uncontrolled" ([locked-test-v1.md](https://github.com/WeiGuang-2099/DFilterForge/blob/09bb5372a00f91b3536f82185d05dd11100ac0a9/docs/results/locked-test-v1.md)):

| Condition | Answer text changed | Result changed | Flipped cases (of 40) | strong exact, A / B |
| --- | ---: | ---: | ---: | --- |
| C1 | 42 / 112 | 8 | 4 | 51 / 48 |
| C2 | 42 / 112 | 9 | 5 | 46 / 45 |
| C3 | 39 / 112 | 12 | 5 | 48 / 51 |
| C4 | 46 / 112 | 19 | 7 | 40 / 40 |

C4 scored 40/80 strong exact in both passes, yet 46 answers changed text in between, and 19 changed their result.

So a comparison between conditions is read not only against 0, but also against the noise measured by this pair of reruns:

- **Flipped cases**: cases whose strong exact result differs between the two passes. f1 and f2 are the numbers of flipped cases for the two conditions.
- **net**: the number of cases one condition wins, minus the number the other condition wins.
- **Noise bound**: `2 * sqrt((f1 + f2) / 2)`. The judgment compares `net² <= 2 * (f1 + f2)`, all in integers; in the text's words, "so no rounding decides a reading."

This noise bound was measured only on qwen3-32b. When applied to the other three models, it is explicitly stated to be an extrapolation.

## The only significant result

The test split baselines registered 12 condition comparisons in total. The only one whose interval excluded 0 was deepseek-v4-pro-0813's C2−C1: 0.138 [0.013, 0.263].

But this difference cannot be read as an effect of retrieval:

- In deepseek's pass, 22 items got no answer (21 in C1, 1 in C4); all three attempts were HTTP 429. By the rules, the last attempt counts, and these items are recorded as `provider_failed`; since every item goes into the denominator, they all count as not answered correctly in strong exact.
- Of these, C1 lost 20 of its 80 ready items, spread across 15 of the 40 cases. Of the 11 cases C2 won, 10 contain such a C1 failure.
- Looking only at the 25 unaffected cases, C2 wins 1 and C1 wins 3; the sign flips. But with only 4 discordant cases there, this reads as inconclusive on its own.

The rate limiting affected far more than the lost items. In deepseek's pass, 440 of 448 items were retried, and 292 got their answer only on the third, final attempt; of 1,202 attempts, 776 were 429s. The conditions that did not lose answers were rate-limited just as much; they simply did not run out of retries.

How it was handled:

- No rerun. By the registered rules, a whole pass may be rerun only if it was interrupted; this pass did not count as interrupted.
- The results page marks this comparison as "confounded," then rereads it using only the unaffected cases, and states that this is a diagnostic, not a registered reading.
- qwen3.5-9b's C4 also lost 3 ready items, and its C4−C2 is likewise marked confounded and handled the same way.

The conclusion of the primary comparison (C4−C2) is: by both the interval rule and the rerun-noise rule, with retrieval fields attached to both, no model shows an advantage for the typed intent. This negative result was published as is (see the [previous post](/en/posts/dfilterforge-retro-02/)).

The rule that "every item goes into the denominator" was set in advance. The problem is that failures do not fall evenly. Counting where the failures fell matters more than reporting a single total.

## Rate limiting wiped out a whole repair round

On October 4, the frontier model's repair round on the dev split went out: three arms plus their reruns, 6 runs in total:

- 198 attempts, all HTTP 429;
- 0 answers, $0 spent;
- from 02:23 to 02:41 UTC.

The ruling that day was to move this model's repair arms to another provider, NextBit ([repair-round.md](https://github.com/WeiGuang-2099/DFilterForge/blob/09bb5372a00f91b3536f82185d05dd11100ac0a9/docs/decisions/repair-round.md), OD5):

- It used a backup configuration committed on September 26, differing from the original only in provider order and price;
- Three rejected options: switch to DeepSeek's official API (its interface does not list a seed parameter), wait it out, or record this round as not run.

The same day a default practice was set and confirmed the next day (OD6): this dev split round would first be rerun on NextBit; the 6 DeepInfra runs were ruled not run, and their records kept only as evidence.

After that, NextBit returned all 33 dev split answers and 36 test split answers with a 200 on the first attempt.

Switching providers also has a cost, written in the limitations:

- This model's resample arm is simultaneously testing "switched to a different provider";
- The bare and counterexample arms take the answers DeepInfra produced, put them in the assistant turn, and have NextBit revise them;
- The provider changed after the first test request, but before any test repair request.

By October 20, NextBit no longer offered this model.

About those 198 429s, the first protocol amendment said they all came from the provider's "shared pool" (`engine_overloaded`, `upstream_provider_shared_pool`). But the run records contain none of this information:

- The client only saves the error code from the error body, and does not record the provider on failure;
- The "shared pool" error text came from a manual request sent after the fact.

The protocol was later changed to state only what the records contain: on the DeepInfra-pinned route, from 02:23 to 02:41, no answers came back, all HTTP 429; the "shared pool" error text is noted as coming from that after-the-fact manual request (`169d2fb`). The original amendment also put two numbers counted on different bases side by side: the dev split's 198 counted all attempts, while the test split's 754 counted only attempts before each item's last one; counted on the same basis, it would be 776. The two numbers were later written separately (`3b83b27`).

## The unit of pooling was used wrong

When the repair round pooled the four models, the unit of comparison was the case: if the two arms repaired different numbers of items within a case, that counted as one discordant case. The protocol did not state this unit at the time, and the code counted cell by cell, "model × case."

On the dev split, the two ways of counting give completely different results:

| Comparison | By cell | By case |
| --- | --- | --- |
| Counterexample − bare | 15 cells, 13 to 2, conclusive | 8 cases, 6 to 2, inconclusive |
| Counterexample − resample | 16 cells, 15 to 1, conclusive | 7 cases, 6 to 1, inconclusive |
| Bare − resample | 5 cells | 3 cases, 3 to 0, inconclusive |

With both results on the table, the ruling chose the more conservative by-case count, before any test repair prompt was prepared (OD9). On the test split, by case, all three comparisons still read as conclusive.

The dev split's purpose here is exactly to run the whole pipeline first and catch mistakes like this. Dev split repair numbers are never reported as results.

## A prediction was edited after the results came in

A review on October 6 found that in the repair round records, a prediction written at registration time (in the limitations) and an entry dated October 4 had been rewritten after the test results came in. The handling was to restore the original text, and add the observed facts on a separate line with a date (`42eb23c`).

The same review found several errors on the results page:

- The page said only executable answers trigger a repair, but in fact 21 invalid answers triggered one too;
- The page said every frame on a card has 13 fields; actually it is at most 13;
- The page listed `tcp.len` as a reused value, but no answer used it.

Earlier, on October 2, the numbers on the results page themselves were changed in two places:

- **Inconsistent rounding.** The page used Python's float formatting to output ratios, and for numbers exactly halfway, the rounding direction depends on their binary representation: 51/80 = 0.6375 displayed as 0.637, while 59/80 = 0.7375 displayed as 0.738. After changing to decimal, round-half-away-from-zero, 80 cells each moved by one in the last digit, and no reading changed (`3aa431f`).
- **Overclaiming.** The top of the page said every number is generated by a script and CI rechecks its provenance. But the generation script only existed locally, and no CI step tied the page to its files. It was later changed to state which checks ran where (`6b6aac8`). "No CI step checks this page" is still written in its limitations.

## Readings must be fixed in advance

For hosted models, the readings of comparisons were written into the protocol before the test results were seen. The 1.7B readings and the wording rules below were written later: when they were written, the test scores for the base model and seed 2026 were already known, while the other two seeds had not yet been scored, and the text says so. The specific rules:

- **Resampling.** Case-level paired bootstrap, 1,000 iterations, seed 17. The sampling depends only on the number of cases, so all metrics on the same set of cases share the same resamples. Intervals take the 2.5% and 97.5% percentiles by nearest-rank.
- **Fewer than 10 discordant cases always reads as inconclusive, whatever the interval says.** For example, qwen3.5-122b-a10b's "counterexample − resample" is 0.450 [0.267, 0.667]; the interval clearly excludes 0, but with only 9 discordant cases it still reads as inconclusive.
- **The 1.7B comparisons are stricter.** The interval must also exclude 0, and an endpoint exactly at 0 does not count as excluding it.
- **Wording is also regulated.** When comparing 1.7B against hosted models, if the interval contains 0 or there are fewer than 10 discordant cases, the only allowed wording is "not separable on these 40 cases" — not "matches," "on par," "equivalent," or "indistinguishable" ([ADR 0002](https://github.com/WeiGuang-2099/DFilterForge/blob/09bb5372a00f91b3536f82185d05dd11100ac0a9/docs/adr/0002-hosted-inference-and-small-model.md)).

These rules make many comparisons read as inconclusive. When a reading is inconclusive, it is reported as inconclusive; when a rule was written after some results were seen, the text states what was known when it was written.

## LLM as a judge

The research question was registered before any judge request, and its gist is: the most common way to score generated code is to ask an LLM to judge it, without running the code. So how often does it rate a filter as correct when tshark can disprove it with a single frame ([judge-study.md](https://github.com/WeiGuang-2099/DFilterForge/blob/09bb5372a00f91b3536f82185d05dd11100ac0a9/docs/decisions/judge-study.md))?

Setup:

- **Judge**: deepseek-v4-pro-0813, thinking off, temperature 0. It wrote 274 of the 971 answers itself, 27 of them silent-wrong; these are listed separately.
- **Requests**: one per distinct (item, filter), 508 requests per mode.
- **Two modes**: one gives only the request and the filter, the other adds the reference answer.

The first prompt version asked for reasoning first and a conclusion second; of the 282 replies checked on the dev split, 114 gave no conclusion:

- 108 were cut off in the middle of the reasoning at the 256-token limit;
- of these, 57 kept repeating the same sentence, such as "The filter is correct.", five or more times.

The text's judgment is that with thinking off, the judge reasons inside the "reasoning" and often cannot stop; raising the token limit would only spend more money sustaining these loops. The second version asked for the conclusion first and reasoning second, and the parser reads only the opening conclusion: all 282 replies had a conclusion, and the dev split check cost $0.1459, versus $0.2306 for the first version. The cost is that 6 replies begin with "incorrect" and then argue that the filter is right.

Results on the test split (971 executable answers: 804 strong exact, 2 shortcut, 165 silent-wrong):

| | Request only | With the reference answer |
| --- | ---: | ---: |
| Of 165 silent-wrong, rated "correct" | 58 | 62 |
| Of the 27 it wrote itself | 8 | 3 |

- **Showing it the reference answer did not help.** The silent-wrong rated "correct" went from 58 to 62. This change has no interval; on the other hand, its misjudgments of its own model's answers dropped from 8 to 3, and strong exact rated as wrong also dropped from 117 to 105.
- **There are quite a few disagreements with tshark too.** With the request only, it rated 117 of the 804 strong exact answers as wrong. This can only count as disagreement, not judge error, because strong exact holds only on three probes.

![A screenshot of the Judge study section of DFilterForge's Methodology page. The heading reads '58 of the 165 silent-wrong test answers rated correct, 8 of the 27 the judge's own model wrote', with 58 in carmine red. The caption: the judge is deepseek/deepseek-v4-pro-0813, rating each answer from its request and the filter it ran; tshark has a frame disproving every answer, so every 'correct' is a misjudgment; after seeing the reference answer, it rated 62 of the 165 correct, including 3 of its own model's 27. Below are two toggle buttons: Request alone (selected) and With the reference filter. Further down, one square per silent-wrong answer, one row per model: qwen/qwen3-32b 11 of 49 rated correct, qwen/qwen3.5-9b 25 of 51, qwen/qwen3.5-122b-a10b 14 of 38, deepseek/deepseek-v4-pro-0813 (the judge's own model, set apart) 8 of 27; red squares are those rated correct. At the bottom, one example is expanded: qwen/qwen3-32b's C1 mei-1026, case https-without-syn, rated correct in both modes; the filter run was tcp.dstport == 443 && !tcp.flags.syn, the reference filter tcp.dstport == 443 && tcp.flags.syn == 0, and tshark separates them on 45 frames of the scored probes. The last line reads: with the request alone, the judge rated 117 of the 804 strong exact answers as wrong, including 37 of its own model's 247; strong exact holds only on three probes, so this is disagreement, not error.](./judge.png "Figure 1: The LLM judge comparison on the Methodology page. Each square is an answer disproved by tshark; the red ones are those the judge rated 'correct'.")

The example expanded in the figure is the first answer rated correct, qwen3-32b's mei-1026:

- The answer is `tcp.dstport == 443 && !tcp.flags.syn`; the reference answer is `tcp.dstport == 443 && tcp.flags.syn == 0`.
- In Wireshark, `!tcp.flags.syn` asks whether this field is **absent**, and every TCP header has this field. The scoring record says the same: this answer selected no packets on any of the three probes, missing all 13, 16, and 16 frames it should have selected ([scoring record](https://github.com/WeiGuang-2099/DFilterForge/blob/09bb5372a00f91b3536f82185d05dd11100ac0a9/docs/results/test-qwen3-32b-2026-09-26/scored/receipts/C1/mei-1026.json)).
- Read naturally, it looks a lot like "SYN is not set." The judge rated it correct in both modes.

The mei-1038 on the homepage, disproved by frame 60, was also rated correct in the request-only mode.

This comparison has its limits:

- Only one judge, thinking off, through one provider, temperature 0;
- Counting is by answer, not by case, with no intervals, and it is not used to evaluate the answering models.

To me, its meaning is simple: when a filter can be executed, let tshark judge it. Do not ask another model to read it.

## A few other places

- **A client that could not tell provider failures from wrong answers.** Before the fix, 12 reply shapes were recorded as only 3 distinct records, and once a provider failure was even stored as a completed answer. After the fix: 10 records, 0 mis-stores. The text's wording: a record that cannot tell a provider failure from a wrong answer cannot be repaired after the money is spent ([model-client-replies.md](https://github.com/WeiGuang-2099/DFilterForge/blob/09bb5372a00f91b3536f82185d05dd11100ac0a9/docs/decisions/model-client-replies.md)).
- **A false positive from letter case.** In the first run's summary, "provider changed" showed as true, when actually the fixed provider name `deepinfra` and the actually returned `DeepInfra` were compared case-sensitively.
- **Models get retired.** deepseek-v3.2 and v3.1-terminus left OpenRouter on September 28; also, the only 70B-class model with a coding index scored worse than the 32B anchor model. So before any test request, the 70B-class and DeepSeek-V3-class slots were rewritten as a ~120B tier and a frontier MoE tier, chosen by a bake-off on the dev split (`756b103`).
- **The bake-off's winning rule.** The candidate ranked highest in the list within 4 points of the best score wins, so deepseek-v4-pro's 70 beat glm-5.2's 72. Bake-off scores are also never reported as effects.
- **The "not run" ruling was used twice.** Once for the 6 DeepInfra runs above; once for two 1.7B test runs that went out under a bug — the money was spent, and the results were never opened. That bug is for the fourth post.

## Summary

- What is frozen is not just the data, but also the code that generates the prompts;
- Even at temperature 0, measure the rerun noise; a comparison must be read not only against 0, but against the noise;
- "Every item goes into the denominator" is right, but count where the failures fell; a significant result may just be failures distributed unevenly;
- The statistical unit must be written down in advance. Running the dev split first is exactly for catching this kind of mistake;
- Registered things cannot be changed after the fact. When a change is found, restore the original, and add the new facts on a separate line with a date;
- Do not write conclusions from things the records do not contain;
- When the target can be executed, let it execute. Do not ask another model to read it.

The next post is about training: after SFT on the 1.7B small model, it got more accurate, and it also got quieter about its mistakes.

[^1]: The repository is [WeiGuang-2099/DFilterForge](https://github.com/WeiGuang-2099/DFilterForge). The source and documents linked in this post are pinned to the commit [09bb537](https://github.com/WeiGuang-2099/DFilterForge/tree/09bb5372a00f91b3536f82185d05dd11100ac0a9) of November 9, 2026.
