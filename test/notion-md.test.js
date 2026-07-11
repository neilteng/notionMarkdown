/*
 * Unit tests for src/notion-md.js using node:test + jsdom.
 *
 * The fixtures mirror the real Notion code-block DOM observed on app.notion.com
 * (June 2026):
 *
 *   <div class="notion-selectable notion-code-block" data-block-id="...">
 *     <div> ...wrappers...
 *       <div class="line-numbers notion-code-block">
 *         <div role="textbox" aria-roledescription="code block"
 *              contenteditable="true">CODE TEXT</div>
 *       </div>
 *     </div>
 *   </div>
 *
 * Notably, the language ("Markdown", etc.) is NOT in the rendered DOM, so there
 * is no language detection to test — we attach to every code block.
 */
const test = require("node:test");
const assert = require("node:assert/strict");
const { JSDOM } = require("jsdom");

const NMP = require("../src/notion-md.js");

// Pull real marked + DOMPurify so the render test covers the actual pipeline.
const marked = require("../vendor/marked.min.js");

/* ---------- fixtures ---------- */

// Builds a document whose body contains one Notion-style code block matching
// the real structure. `code` is the block body; set blockId to "" to omit the
// data-block-id (simulating the inner line-numbers div that must NOT match).
function mountBlock({ code = "# Hi", blockId = "abc-123", withSurface = true } = {}) {
  const dom = new JSDOM("<!doctype html><html><body></body></html>");
  const { document } = dom.window;

  const block = document.createElement("div");
  block.className = "notion-selectable notion-code-block";
  if (blockId) block.setAttribute("data-block-id", blockId);

  // Inner content wrapper (block.firstElementChild — hidden when previewing).
  const content = document.createElement("div");
  const inner = document.createElement("div");
  inner.className = "line-numbers notion-code-block";

  if (withSurface) {
    const surface = document.createElement("div");
    surface.setAttribute("contenteditable", "true");
    surface.setAttribute("role", "textbox");
    surface.setAttribute("aria-roledescription", "code block");
    surface.textContent = code;
    inner.appendChild(surface);
  }
  content.appendChild(inner);
  block.appendChild(content);
  document.body.appendChild(block);

  return { dom, document, block, content };
}

// Returns marked's parse fn regardless of how the vendored UMD exports it.
function getMarked() {
  if (typeof marked === "function") return marked;
  if (marked && typeof marked.parse === "function") return marked;
  if (marked && marked.marked) return marked.marked;
  throw new Error("could not resolve marked");
}

// DOMPurify is a factory that binds to a window.
function getPurify(dom) {
  return require("../vendor/purify.min.js")(dom.window);
}

/* ---------- findCodeBlocks / isNotionCodeBlock ---------- */

test("findCodeBlocks finds the outer notion-code-block with a data-block-id", () => {
  const { document, block } = mountBlock();
  const found = NMP.findCodeBlocks(document);
  assert.equal(found.length, 1);
  assert.equal(found[0], block);
});

test("findCodeBlocks does not match the inner line-numbers div", () => {
  // The inner div also has class notion-code-block but no data-block-id, so it
  // must be filtered out — otherwise we'd attach twice per block.
  const { document } = mountBlock();
  const allWithClass = document.querySelectorAll(".notion-code-block");
  assert.ok(allWithClass.length >= 2, "fixture should have inner + outer");
  assert.equal(NMP.findCodeBlocks(document).length, 1);
});

test("isNotionCodeBlock true for outer block with data-block-id + surface", () => {
  const { block } = mountBlock();
  assert.equal(NMP.isNotionCodeBlock(block), true);
});

test("isNotionCodeBlock false without a data-block-id", () => {
  const { document } = mountBlock({ blockId: "" });
  const block = document.querySelector(".notion-code-block");
  assert.equal(NMP.isNotionCodeBlock(block), false);
});

test("isNotionCodeBlock false when there is no code surface", () => {
  const { block } = mountBlock({ withSurface: false });
  assert.equal(NMP.isNotionCodeBlock(block), false);
});

test("findCodeBlocks returns [] for null / non-element scope", () => {
  assert.deepEqual(NMP.findCodeBlocks(null), []);
  assert.deepEqual(NMP.findCodeBlocks({}), []);
});

/* ---------- codeSurface ---------- */

test("codeSurface prefers the aria-roledescription code block element", () => {
  const { block } = mountBlock();
  const surface = NMP.codeSurface(block);
  assert.equal(surface.getAttribute("aria-roledescription"), "code block");
});

/* ---------- extractMarkdown ---------- */

test("extractMarkdown pulls text from the code surface", () => {
  const { block } = mountBlock({ code: "# Title\n\n- a\n- b" });
  assert.equal(NMP.extractMarkdown(block), "# Title\n\n- a\n- b");
});

test("extractMarkdown converts non-breaking spaces to normal spaces", () => {
  const { block } = mountBlock({ code: "a b" });
  assert.equal(NMP.extractMarkdown(block), "a b");
});

/* ---------- renderPreview ---------- */

test("renderPreview renders GFM markdown to HTML", () => {
  const { dom } = mountBlock();
  const html = NMP.renderPreview("# Hello\n\n- a\n- b", getMarked(), getPurify(dom));
  assert.match(html, /<h1[^>]*>Hello<\/h1>/);
  assert.match(html, /<li>a<\/li>/);
});

test("renderPreview sanitizes script injection", () => {
  const { dom } = mountBlock();
  const html = NMP.renderPreview(
    "ok\n\n<script>alert(1)</script>\n\n<img src=x onerror=alert(1)>",
    getMarked(),
    getPurify(dom)
  );
  assert.doesNotMatch(html, /<script/i);
  assert.doesNotMatch(html, /onerror/i);
  assert.match(html, /ok/);
});

test("renderPreview keeps safe links (target added later by content.js)", () => {
  const { dom } = mountBlock();
  const html = NMP.renderPreview("[x](https://example.com)", getMarked(), getPurify(dom));
  assert.match(html, /href="https:\/\/example\.com"/);
});
