/*
 * Notion Markdown Preview — core logic (pure / DOM-detection helpers).
 *
 * This module holds the testable pieces: code-block detection, markdown
 * extraction, and the sanitized render step. It is loaded
 * both as a plain content script (populating window.NotionMD) and in Node for
 * unit tests (via module.exports). It must therefore avoid any top-level use of
 * chrome.* APIs or browser-only globals beyond what is passed in.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api; // Node / tests
  }
  if (root) {
    root.NotionMD = api; // browser content script
  }
})(typeof window !== "undefined" ? window : null, function () {
  "use strict";

  const PROCESSED_ATTR = "data-nmp-processed";

  /* ---------- code block discovery ---------- */

  // Real Notion DOM (observed June 2026): a code block is
  //   <div class="notion-code-block" data-block-id="...">
  //     ... <div role="textbox" aria-roledescription="code block"
  //              contenteditable="true">CODE TEXT</div> ...
  // The language ("Markdown", "JavaScript", ...) is NOT present anywhere in the
  // rendered DOM — it lives only in Notion's internal React state. So we cannot
  // language-gate; instead we attach to every code block and let the user toggle
  // the preview on demand (harmless on non-markdown blocks).
  function findCodeBlocks(scope) {
    const root = scope && scope.querySelectorAll ? scope : null;
    if (!root) return [];
    return Array.from(root.querySelectorAll(".notion-code-block")).filter(
      isNotionCodeBlock
    );
  }

  // A genuine code block is the .notion-code-block that carries a data-block-id
  // (the outer block wrapper) and contains an editable code surface. Notion also
  // applies notion-code-block to an inner line-numbers div, which we skip.
  function isNotionCodeBlock(block) {
    if (!block || !block.querySelector) return false;
    if (!block.hasAttribute || !block.hasAttribute("data-block-id")) return false;
    return !!codeSurface(block);
  }

  // The contenteditable surface that holds the actual code text.
  function codeSurface(block) {
    return (
      block.querySelector('[aria-roledescription="code block"]') ||
      block.querySelector('[role="textbox"]') ||
      block.querySelector('[contenteditable="true"]')
    );
  }

  // The block element is itself the positioning container for our button.
  function codeBlockContainer(block) {
    return block;
  }

  /* ---------- text extraction ---------- */

  function extractMarkdown(block) {
    const surface = codeSurface(block) || block;
    // innerText preserves visual line breaks; fall back to textContent in
    // environments (like jsdom) where innerText is not implemented.
    const text = surface.innerText != null ? surface.innerText : surface.textContent;
    return (text || "").replace(/ /g, " ");
  }

  /* ---------- rendering ---------- */

  // marked + DOMPurify are injected so this stays pure and testable.
  function renderPreview(md, marked, DOMPurify) {
    const rawHtml = (marked.parse || marked)(md);
    return DOMPurify.sanitize(rawHtml, {
      USE_PROFILES: { html: true },
      ADD_ATTR: ["target"],
      FORBID_TAGS: ["style", "form", "input", "button"],
    });
  }

  return {
    PROCESSED_ATTR,
    findCodeBlocks,
    isNotionCodeBlock,
    codeBlockContainer,
    codeSurface,
    extractMarkdown,
    renderPreview,
  };
});
