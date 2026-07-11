# Notion Markdown Preview

A Chrome (Manifest V3) extension that renders **code blocks in Notion in place**.
Every Notion code block gets a **Preview** button in its corner — click it to toggle
between the raw text and a rendered, sanitized HTML preview of its Markdown, right where
the block sits.

> **Why every block?** Notion does not expose a code block's selected language anywhere in
> the page DOM (it lives only in Notion's internal state), so the extension can't reliably
> tell which blocks are "Markdown". Instead it adds an opt-in Preview button to all code
> blocks; you click it on the ones that hold Markdown.

## Features

- Toggle-in-place preview per code block (no panels, no popups).
- Renders GFM via [marked](https://github.com/markedjs/marked).
- Output sanitized with [DOMPurify](https://github.com/cure53/DOMPurify) — no script injection.
- Light & dark theme aware.
- Global on/off switch in the toolbar popup.
- Works on `notion.so`, `notion.com`, and `notion.site`. No data leaves your browser.

## Install in Chrome (unpacked)

Since this isn't published to the Chrome Web Store, you load it as an unpacked
extension in developer mode:

1. Clone or download this repository to a folder on your machine:
   ```sh
   git clone https://github.com/neilteng/notionMarkdown.git
   ```
2. Open Chrome and navigate to `chrome://extensions` (type it in the address bar).
3. Toggle **Developer mode** on — it's the switch in the **top-right** corner.
4. Click **Load unpacked** (top-left) and select the cloned `notionMarkdown` folder
   (the one containing `manifest.json`).
5. The **Notion Markdown Preview** card now appears in your extensions list. Click the
   puzzle-piece icon in Chrome's toolbar and **pin** it if you want quick access to the
   on/off popup.

### Using it

1. Open a Notion page (`notion.so`, `notion.com`, or `notion.site`) that has a code block
   containing Markdown.
2. Hover the code block and click the **Preview** button in its top-right corner to
   toggle between raw text and the rendered Markdown. Click again to switch back.
3. Use the toolbar popup (the extension icon) as a **global on/off switch** for the
   Preview buttons across all Notion tabs.

### Updating after a `git pull`

After pulling new changes, return to `chrome://extensions` and click the **reload**
(↻) icon on the extension's card to pick up the update.

### Troubleshooting

- **No Preview button appears:** reload the Notion tab after installing. Notion
  re-renders heavily, so a fresh load ensures the content script attaches.
- **Nothing happens on click:** confirm the global switch in the toolbar popup is on.
- **Extension errored:** open `chrome://extensions`, click **Errors** on the card, and
  check the console — detection anchors on Notion's DOM, which changes over time.

## Project layout

```
manifest.json        MV3 manifest
src/notion-md.js     pure detection + render helpers (testable; window.NotionMD)
src/content.js       toggle UI, MutationObserver scan loop, storage wiring
src/content.css      injected styles for the button + preview
popup/               toolbar popup (global enable/disable)
vendor/              marked + DOMPurify (pinned, vendored)
icons/               generated PNG icons
tools/gen_icons.py   stdlib icon generator (no deps)
test/                node:test + jsdom unit tests
```

## Updating vendored libraries

```sh
curl -sL https://cdn.jsdelivr.net/npm/marked@12.0.2/marked.min.js -o vendor/marked.min.js
curl -sL https://cdn.jsdelivr.net/npm/dompurify@3.1.6/dist/purify.min.js -o vendor/purify.min.js
```

## Regenerating icons

```sh
python3 tools/gen_icons.py
```

## Tests

Detection and rendering logic lives in `src/notion-md.js` (loaded as
`window.NotionMD` in the extension, and `require`d in tests). Unit tests use
Node's built-in test runner with jsdom fixtures that mimic Notion's code-block
DOM.

```sh
npm install   # installs jsdom (dev only)
npm test
```

## Publishing to the Chrome Web Store

1. Bump `version` in `manifest.json`.
2. Zip the contents (excluding `tools/`, `.git/`, dev files):
   ```sh
   zip -r notion-markdown-preview.zip manifest.json src popup vendor icons -x '*.DS_Store'
   ```
3. Upload at the [Chrome Web Store Developer Dashboard](https://chrome.google.com/webstore/devconsole).
4. Provide store listing assets (screenshots, description) and submit for review.

## Notes on Notion's DOM

Notion's markup is undocumented and changes frequently. Detection in `src/content.js`
anchors on `<pre>` elements and the `notion-code-block` wrapper, with fallbacks, and a
debounced `MutationObserver` re-scans as Notion re-renders. If a future Notion update
breaks detection, `detectLanguage()` and `isNotionCodeBlock()` are the places to adjust.

## License

**PolyForm Noncommercial License 1.0.0** — see [LICENSE](LICENSE). You may use, modify,
and share this software for any **noncommercial** purpose (personal, hobby, research,
education, nonprofits, government). **Commercial use is not permitted.** For a commercial
license, contact the author.

Vendored libraries retain their own permissive licenses (marked: MIT,
DOMPurify: Apache-2.0 / MPL-2.0).
