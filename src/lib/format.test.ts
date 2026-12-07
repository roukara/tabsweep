import { test } from "vitest";
import assert from "node:assert/strict";
import { formatTabs } from "./format";

const rows = [
  { index: 3, title: "B", url: "https://b.com" },
  { index: 1, title: "A [x]\nline", url: "https://a.com" },
  { index: 5, title: "", url: "https://c.com" },
  { index: 7, title: "dup", url: "https://a.com" },
];

test("markdown", () => {
  assert.equal(
    formatTabs(rows, "markdown"),
    "- [A \\[x\\] line](https://a.com)\n- [B](https://b.com)\n- [https://c.com](https://c.com)",
  );
});

test("url", () => {
  assert.equal(formatTabs(rows, "url"), "https://a.com\nhttps://b.com\nhttps://c.com");
});
