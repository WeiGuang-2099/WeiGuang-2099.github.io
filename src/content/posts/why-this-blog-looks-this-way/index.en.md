---
title: "Why this blog looks the way it does"
description: "Thin lines everywhere, a different typeface for dates, reading time drawn as a line, and a red seal at the end of every post. This post is not about code but about the blog's appearance: what each detail is saying."
sourceHash: "cb8293b445294047"
---

Open this blog and you may find it a little odd: thin lines everywhere, a different typeface for dates and reading times, and a red seal stamped at the end of every post.

[Hello, World](/en/posts/hello-world/) told the story behind the two names, 缉熙 and Dawning; this post is about its appearance. None of these details are decoration added on a whim—each one says something specific. This very page is the example: as I mention something, I will ask you to look at it.

## Typeset like a book, measured like a drawing

This look has a name: 界 (jiè), ruled lines, drawn one by one. The file that governs the site's appearance opens with a one-sentence summary: a technical notebook, set like a Chinese book and measured like an engineering drawing.

Like a Chinese book refers to how the text is arranged: the start of a post is centered, like a new chapter in a book; the abstract is set in kai, the brush-like regular script, like the abstract of a Chinese journal paper (the English pages, this one included, use italic instead; and kai comes from your device's own fonts, so a phone without it shows a Song face); Chinese paragraphs are justified; tables use the three-line style common in papers, built mainly from three horizontal rules.

Like an engineering drawing refers to how numbers are drawn: reading time is drawn as a dimension line with short vertical ticks at both ends, and the guide lines inside the grid cells are drawn as the dash-dot centre lines of an engineering drawing, long dashes alternating with dots. Let me go through them one by one.

## Two typefaces: written by a person, measured by a program

The text here has only two "voices." Things written by a person—headings and body text—use a serif face, the kind whose strokes vary in weight and end in small flourishes: a Song-style face for Chinese, Source Serif 4 for English. Things the program measures when it turns a post into a page—dates, reading times, section numbers, and also code—mostly use the monospace face IBM Plex Mono: every letter the same width, like a typewriter. Quotations and abstracts are written by a person too, and are set in kai (in italic on the English pages).

This split lets you tell at a glance which words are a person speaking and which numbers a program counted. Look up at the top of this post: the title and the italic abstract were written by a person; the minute count at the right end of the line under the title, and the publication date, are measured by the program, in the monospace face. Dates on the page are always written as 2026-10-03, year, month, day, from largest to smallest.

## Reading time, drawn as a line

How long a post takes to read is computed by the program from the word count when it builds the page: 350 Chinese characters per minute, 220 English words per minute, code read more slowly, and an extra 10 seconds per image.

The computed time is not only written as a number but also drawn as a line: a short vertical tick at each end, a horizontal line between, like the dimension line that marks a length on an engineering drawing. The longer the line, the longer the post. On the home page and the category pages, all the posts in a list share one ruler, so their lengths can be compared at a glance: a reading note of about an hour has a much longer line than a ten-minute essay.

This way of drawing is borrowed from a class of tools programmers use to inspect how a program runs: they draw the time each step takes as a horizontal segment, one segment after another, each offset downward, like steps, or a waterfall. Here, a whole post is one segment, and each of its sections is a smaller segment within it; the table of contents on the right on wide screens (at the top of the post on phones) is drawn this way. The blog's first look, at launch, was called Trace, and it borrowed the look of those tools.

## Color is reserved for data

The interface itself has only two colors: paper and ink, the ink a black with a hint of blue (the two swap in dark mode). Any colored mark represents data (the only exception is the seal, which I will come to), and says which category a post belongs to.

There are six categories, and five of them are colored in traditional pigments: Projects is ochre, Reading notes is azurite, Software design is Han purple (a purple pigment made by firing in the Han dynasty), Agent engineering is orpiment (darkened a little so it reads on the paper color), Retrospectives is malachite. Essays can hold anything, so they use ink gray. This post is in Essays, so its lines are all gray.

In the post lists, wherever a color appears, the category name is written next to it, saying what the color means. There is one more red, cinnabar, assigned to no category, reserved for one thing alone: the seal.

## A post page: like a chapter of a book

Open a post, and its opening is centered, like a new chapter in a printed book: first the category name, then the title and the abstract, then a line. This line is the whole post, cut into segments by section, each segment's length being how long that section takes to read, with the section number marked on it; point at a segment and the section name appears, click it and you jump there. At the end come the date and tags.

Each section's heading is also centered, with the section number written in a practice grid above the heading (a tianzige: the square divided into four that Chinese children learn to write characters in), drawn the same way as the two characters 缉熙 on the home page, and the guide lines inside it are again the dash-dot centre lines of an engineering drawing. Under each heading, the opening line is drawn once more, but with only that section's segment filled in. The later the section, the further right the filled segment, so you can see at a glance where the section sits in the whole post.

## The seal

On the home page, the two characters 缉熙 are written in practice grids, and beside them, vertically, is their source: the line from the Book of Songs, 日就月将，学有缉熙于光明 ("Gain a little each day and more each month; keep learning, and it gathers into light"), read from right to left, with a red 缉熙 seal stamped at the end. Only one thing on the home page moves: once the page has loaded, the seal stamps down.

At the end of every post's body, there is the same seal. It is not there from the start: it stamps down when you read to that point. If your system is set to reduce motion, it simply sits there quietly.

The seal is not data; it is a signature, saying this post is finished. For a draft not yet finished (visible only on my own computer), the seal is drawn as a dashed outline, and the reading-time line is dashed too. On this blog, a dashed line means "not done yet."

## How it came to look this way

It did not look like this from the start. At launch on October 3, it used the second of three mockups, the Trace look I mentioned. The next day it changed to 界: typeset like a Chinese book, dimensioned like an engineering drawing, with the reading-time line and the waterfall table of contents kept from before.

At the end of November, the home page listed the latest ten posts, most of them reading notes on the same book, crowding everything else out. So posts were divided into categories, each with its own page and color. On December 8, I felt that opening a post was a little flat, much plainer than the home page, so three mockups of the post page were made, and in the end two of them were combined: one that dimensioned everything, one like the opening of a book chapter. The square grid for section numbers and the seal at the end of the post were both added then.

## Closing

All of this says the same thing: let the page make clear on its own which words a person wrote, which numbers were measured, how long this post is, which section it belongs to, and whether it is finished. All the code for this site is public on [GitHub](https://github.com/WeiGuang-2099/WeiGuang-2099.github.io); if you want to see how it is made, go take a look.
