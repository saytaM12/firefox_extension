# firefox_extension

This Firefox extension eases batch navigation and downloading from Gelbooru, Rule34, Lolibooru, and Yande.re.

Press `Ctrl+,` or use the toolbar popup to open the action menu.

Available actions:

- Search the current board with optional uncensored and score-sort modifiers
- Open image pages from a supported board listing
- Download currently open supported image pages
- Open and prepare a listing for batch processing
- Reload and process persistent loading or rate-limit errors
- Remove duplicate board tabs
- Open an artist on all supported boards
- Sort supported tabs by artist rendition count

## Diagnostics

Logs use the `[Image Downloader]` prefix. To inspect background logs, open
`about:debugging#/runtime/this-firefox`, find the extension, and select **Inspect**.
Injected-script logs appear in the relevant tab's web console. Image URLs and search
tags are not intentionally included in log messages.
