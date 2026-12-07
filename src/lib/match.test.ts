import { test } from "vitest";
import assert from "node:assert/strict";
import { normalizeDomain, hostMatches, hostOf, shouldAutoCheck } from "./match";

test("normalizeDomain", () => {
  assert.equal(normalizeDomain("  https://X.com/home/ "), "x.com");
  assert.equal(normalizeDomain("twitter.com/"), "twitter.com");
  assert.equal(normalizeDomain("http://news.ycombinator.com:443/item?id=1"), "news.ycombinator.com");
  assert.equal(normalizeDomain(""), "");
});

test("hostMatches", () => {
  assert.ok(hostMatches("x.com", "x.com"));
  assert.ok(hostMatches("mobile.x.com", "x.com"));
  assert.ok(hostMatches("Mobile.X.com", "x.com"));
  assert.ok(!hostMatches("max.com", "x.com"));
  assert.ok(!hostMatches("", "x.com"));
});

test("hostOf", () => {
  assert.equal(hostOf("https://Zenn.dev/a"), "zenn.dev");
  assert.equal(hostOf("not a url"), "");
});

test("shouldAutoCheck", () => {
  const base = { pinned: false, active: false, url: "https://zenn.dev/a", openerTabId: 1 };
  const ctx = { openerHost: "x.com", domains: ["x.com"] };
  assert.ok(shouldAutoCheck(base, ctx));
  assert.ok(!shouldAutoCheck({ ...base, pinned: true }, ctx));
  assert.ok(!shouldAutoCheck({ ...base, active: true }, ctx));
  assert.ok(!shouldAutoCheck({ ...base, openerTabId: undefined }, ctx));
  assert.ok(!shouldAutoCheck(base, { ...ctx, openerHost: undefined }));
  assert.ok(!shouldAutoCheck(base, { ...ctx, openerHost: "max.com" }));
  assert.ok(!shouldAutoCheck({ ...base, url: "chrome://newtab/" }, ctx));
  assert.ok(!shouldAutoCheck(base, { ...ctx, domains: [] }));
});
