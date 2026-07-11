/*
 * Notion Markdown Preview — content script (UI + lifecycle glue).
 *
 * Pure detection/render logic lives in src/notion-md.js (window.NotionMD) so it
 * can be unit-tested. This file owns the browser-only concerns.
 *
 * IMPORTANT — Notion's DOMLock:
 * Notion guards every code block (a ContentEditableVoid region) with a
 * MutationObserver that REVERTS any DOM change inside .notion-code-block —
 * injected children, attribute changes, everything. So we must never mutate the
 * block's subtree. Instead we attach our button + preview to document.body and
 * position them as an absolute overlay over the block, and we track per-block
 * state in a Map keyed by data-block-id rather than via a DOM attribute.
 */
(function () {
  "use strict";

  const STATE_KEY = "nmp:enabled";

  const marked = window.marked;
  const DOMPurify = window.DOMPurify;
  const NMP = window.NotionMD;

  if (!marked || !DOMPurify || !NMP) {
    console.warn("[NotionMarkdownPreview] dependencies missing; aborting.");
    return;
  }

  marked.setOptions({ gfm: true, breaks: false });

  const { findCodeBlocks, codeSurface, extractMarkdown, renderPreview } = NMP;

  let enabled = true;

  // blockId -> { block, btn, preview, showing }. The overlay nodes live in
  // document.body (outside the DOMLock), so Notion leaves them alone.
  const entries = new Map();

  /* ---------- positioning ---------- */

  // Place the button in the block's top-right and (when shown) the preview over
  // the block. We use position:fixed with raw getBoundingClientRect() coords
  // (already viewport-relative) so we don't have to know which element actually
  // scrolls — Notion scrolls an inner container, not the window. We reposition
  // on every scroll/resize to keep the overlay glued to the block.
  function positionEntry(entry) {
    const rect = entry.block.getBoundingClientRect();

    // Hide overlay UI when the block scrolls out of the viewport.
    const offscreen = rect.bottom < 0 || rect.top > window.innerHeight;
    entry.btn.style.display = offscreen ? "none" : "";

    entry.btn.style.top = rect.top + 6 + "px";
    entry.btn.style.left = rect.right - 80 + "px";

    if (entry.showing) {
      entry.preview.style.display = offscreen ? "none" : "";
      entry.preview.style.top = rect.top + "px";
      entry.preview.style.left = rect.left + "px";
      entry.preview.style.width = rect.width + "px";
      entry.preview.style.minHeight = rect.height + "px";
    }
  }

  function repositionAll() {
    entries.forEach(positionEntry);
  }

  /* ---------- UI creation ---------- */

  function createEntry(block, blockId) {
    const btn = document.createElement("button");
    btn.className = "nmp-toggle";
    btn.type = "button";
    btn.textContent = "Preview";
    btn.setAttribute("aria-label", "Toggle markdown preview");

    const preview = document.createElement("div");
    preview.className = "nmp-preview";
    preview.style.display = "none";

    const entry = { block, btn, preview, showing: false };

    function refresh() {
      preview.innerHTML = renderPreview(extractMarkdown(block), marked, DOMPurify);
      preview.querySelectorAll("a[href]").forEach((a) => {
        a.target = "_blank";
        a.rel = "noopener noreferrer";
      });
    }

    function setShowing(next) {
      entry.showing = next;
      if (next) {
        refresh();
        preview.style.display = "";
        btn.textContent = "Edit";
        btn.classList.add("nmp-active");
        positionEntry(entry);
      } else {
        preview.style.display = "none";
        btn.textContent = "Preview";
        btn.classList.remove("nmp-active");
      }
    }

    btn.addEventListener("click", function (e) {
      e.preventDefault();
      e.stopPropagation();
      setShowing(!entry.showing);
    });

    // Overlay nodes go in <body>, NOT in the locked code block.
    document.body.appendChild(preview);
    document.body.appendChild(btn);

    positionEntry(entry);
    entries.set(blockId, entry);
  }

  function removeEntry(blockId) {
    const entry = entries.get(blockId);
    if (!entry) return;
    entry.btn.remove();
    entry.preview.remove();
    entries.delete(blockId);
  }

  /* ---------- scan loop ---------- */

  // Reconcile: ensure every on-page code block has an overlay, and drop overlays
  // whose block has been removed from the DOM.
  function scan() {
    if (!enabled) return;

    const seen = new Set();
    findCodeBlocks(document).forEach(function (block) {
      const blockId = block.getAttribute("data-block-id");
      if (!blockId || !codeSurface(block)) return;
      seen.add(blockId);

      const existing = entries.get(blockId);
      if (existing) {
        existing.block = block; // Notion may have re-rendered the node
        positionEntry(existing);
      } else {
        createEntry(block, blockId);
      }
    });

    // Garbage-collect overlays for blocks that disappeared.
    Array.from(entries.keys()).forEach(function (id) {
      if (!seen.has(id)) removeEntry(id);
    });
  }

  function teardownAll() {
    Array.from(entries.keys()).forEach(removeEntry);
  }

  /* ---------- observers ---------- */

  let scanTimer = null;
  function scheduleScan() {
    if (scanTimer) return;
    scanTimer = setTimeout(function () {
      scanTimer = null;
      scan();
    }, 300);
  }

  const observer = new MutationObserver(scheduleScan);

  // Keep overlays glued to their blocks as the page scrolls/resizes.
  function onViewportChange() {
    repositionAll();
  }

  function start() {
    observer.observe(document.body, { childList: true, subtree: true });
    window.addEventListener("scroll", onViewportChange, true);
    window.addEventListener("resize", onViewportChange);
    scan();
  }

  function stop() {
    observer.disconnect();
    window.removeEventListener("scroll", onViewportChange, true);
    window.removeEventListener("resize", onViewportChange);
    teardownAll();
  }

  /* ---------- enable/disable via popup ---------- */

  chrome.storage.sync.get(STATE_KEY, function (res) {
    enabled = res[STATE_KEY] !== false; // default on
    if (enabled) start();
  });

  chrome.storage.onChanged.addListener(function (changes, area) {
    if (area !== "sync" || !(STATE_KEY in changes)) return;
    enabled = changes[STATE_KEY].newValue !== false;
    if (enabled) start();
    else stop();
  });
})();
