---
title: "Using chat, images, and files"
summary: "A step-by-step guide to chatting, attaching documents, creating images, previewing code, and exporting answers."
locale: "en"
published: true
order: 2
---

# Using chat, images, and files

You do not need any AI experience to get started. Think of the chat as a colleague who can receive instructions and documents.

## Your first request in three steps

1. Pick a model from the menu below the message box. If you are unsure, keep the suggested model.
2. Describe the result you want in your own words.
3. Click **Send**. You can refine or correct the result with another message.

Example:

```text
Explain this contract in simple terms.
Then list the three points I should pay attention to.
```

A useful request states the expected result, relevant context, and important constraints. You do not need technical vocabulary.

## Adding files

Click the paperclip button or drop files directly onto the message box. You can attach up to 8 files, with a limit of 20 MB per file and 40 MB in total.

TokRouter can read, among others:

- PNG, JPEG, WEBP, GIF, AVIF, and BMP images with a vision-capable model;
- PDFs, including the first pages of scans with a vision-capable model;
- DOCX documents, PPTX presentations, and XLSX workbooks;
- ODT, ODS, and ODP OpenDocument files;
- source code, Markdown, CSV, JSON, XML, YAML, SQL, HTML, CSS, and many text formats;
- ZIP archives, for which TokRouter lists the contents and reads a selection of text files.

Older binary formats such as DOC, XLS, or PPT cannot always be read correctly. Convert them to DOCX, XLSX, PPTX, or PDF for better results. For an unknown format, TokRouter keeps the name, type, and size and clearly tells you that its contents were not extracted.

## Sending an image

Choose a model that accepts images, then attach your image. For example:

```text
Describe this screenshot as if I were discovering the app.
Then tell me where to click to edit my profile.
```

If the selected model cannot read images, TokRouter keeps your other documents and asks you to switch models for the image.

## Creating an image

Below the model selector, enable **Create an image**, then describe the visual you want. This tool is available for models routed through OpenRouter.

```text
Create a square illustration of a small Swiss robot in a bright workshop.
Style: screen-printed poster, blue and red, no text.
```

The image appears directly in the answer. Use the button below it to open the full-size version.

## Using and previewing code

Code produced by the model appears in a block with its language and three actions:

- **Preview** for HTML, CSS, JavaScript, and SVG;
- **Copy** to put the code on your clipboard;
- **Download** to create a file with the matching extension.

The preview is isolated from the rest of TokRouter and has no network access. It is useful for quickly checking a page, a style, or a small script. It is not a full development environment for a large application.

For a precise filename, ask the model to start the block with `// filename: app.js` or `<!-- filename: index.html -->`.

## Creating a PDF, Word document, or another file

Open **Export** below any answer. You can download the answer as PDF, DOCX, Markdown, plain text, or HTML.

For a code file, use the **Download** button on the relevant code block instead. Its name and extension will be more suitable.

## Continuing or switching models

The conversation keeps the context of previous messages. You can switch models before every request. A simple workflow is to use a fast model for a draft, then a reasoning model to review it.

Create a **New chat** when you completely change topics or no longer want to use the previous context.

## Privacy and verification

Do not send passwords, private keys, trade secrets, or data you are not authorized to share. Always review important results, especially for legal, medical, financial, or production code decisions.
