---
title: "Why this blog looks the way it does"
description: "A red seal sits at the end of every post, and it is stamped only when you read down to it. Everything about this blog's appearance has a story behind it."
sourceHash: "ce4b7afe2c111055"
---

Open this blog and you may find it a little odd: thin lines run all over the page, dates and reading times are set in a different typeface, and a red seal is stamped at the end of every post.

[Hello, World](/en/posts/hello-world/) told the story of the two names, 缉熙 and Dawning. The appearance has a story too. This very page is an example: as I talk about each thing, I'll point you to where it is.

## Set like a book, measured like a drawing

This design is called "界" (bounds): thin lines drawn everywhere. The file that controls the site's appearance opens by summing it up in one sentence: a technical notebook, set like a Chinese book, dimensioned like an engineering drawing.

The book part is the way text is set. A post opens with a centered title, like a new chapter in a book; the summary and quotations are in kaiti, like the abstract of a journal paper (the kaiti is whatever your device ships with; phones without it fall back to songti); Chinese paragraphs are justified; tables are the three-line tables common in papers, built mainly from three horizontal rules. The drawing part is the way numbers are drawn: reading time is drawn as a dimension line with short vertical ticks at both ends, and the guide lines in the grid are dash-dot lines, the long-dash-and-dot lines of a drawing.

There are also only two "voices" of type. Things a person wrote, the titles and body text, are in serif faces, with strokes that vary in weight and end in small flourishes: songti for Chinese, Source Serif 4 for English. What the program measures while turning the posts into pages (dates, reading times, section numbers), and code too, is mostly set in IBM Plex Mono, a monospace face where every letter is the same width, like a typewriter.

This split makes it obvious at a glance which words are a person's and which numbers the program counted. Look back at the top of this post: the title and summary are written by a person, while the minute count at the right end of the line under the title, and the publication date, are measured by the program. Dates are always written as 2026-10-03, year, month, day from largest to smallest.

## Reading time, drawn as a line

How long a post takes to read is computed from its word count when the program builds the pages: 350 characters per minute for Chinese, 220 words per minute for English, slower for code, plus 10 seconds for each image.

The computed time is not only written as a number but also drawn as the dimension line described above. On the home page and section pages, all the posts in one list share a single ruler: a reading-notes post of about an hour gets a much longer line than a ten-minute essay.

This way of drawing is borrowed from the tools programmers use to inspect a running program: the time each step takes is drawn as a horizontal bar, each bar offset below the previous one, like steps, or a waterfall. The first version of the blog's design, at launch, was in fact called Trace. Here, a whole post is one bar, and each section is a segment of it; the table of contents on the right on wide screens (at the top of the post on phones) is drawn this way.

Open a post and the same line appears under the title, cut into segments by section, each segment as long as that section's reading time. Each section's title is centered, with its number in a square grid above it, drawn the same way as the grid around 缉熙 on the home page; below the title the line is drawn again, with only that section's segment filled in. Later sections sit further to the right, so you can see at once where in the post this section falls.

## Color is reserved for data

The interface itself has only two colors: paper, and a black ink with a hint of blue (the two swap in dark mode). Every colored mark stands for data, saying which section a post belongs to, and the section name is always written beside it.

There are six sections, five named after traditional pigments: works are ochre, reading notes are azurite, software design is Han purple (a purple pigment fired artificially in the Han dynasty), agent engineering is orpiment (darkened a little so it stays legible on paper), retrospectives are malachite. Essays can hold anything, so they get ink gray, which is why the lines on this post are gray.

One more color, cinnabar, is given to no section. It is reserved for the seal.

## The seal

On the home page, 缉熙 is written in a square grid, with its source written vertically beside it: 日就月将，学有缉熙于光明, from the Book of Songs, read right to left, and a red 缉熙 seal stamped at the end. This is the only thing on the home page that moves: once the page has loaded, the seal is stamped down.

The same seal sits at the end of every post's body. The seal is not data; it is a signature, marking that this post is finished. It is not there from the start; it is stamped only when you read down to it. If your system is set to reduce motion, it simply sits there quietly.

On unfinished drafts (visible only on my own computer), the seal is drawn as a dashed outline, and the reading-time line is dashed too. On this blog, a dashed line means "not done yet."

## How it came to look this way

At launch on October 3, the site used the second of three design drafts, the Trace described above. The next day it was replaced by 界, keeping the reading-time line and the waterfall table of contents.

At the end of November, the home page listed the ten latest posts, most of them reading notes on the same book, and everything else got pushed out. So I sorted the posts into sections, each with its own page and color. On December 8, I felt that opening a post was a little plain, much plainer than the home page, so I made three more drafts for the post page and ended up with a combination of two of them: one that dimensions everything, and one that looks like the opening of a book chapter. The square grids around section numbers and the seal at the end of the post were both added then.

All the code for this site is public on [GitHub](https://github.com/WeiGuang-2099/WeiGuang-2099.github.io). If you want to see how it is made, go and look.
