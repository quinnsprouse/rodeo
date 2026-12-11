import { describe, expect, it } from "vite-plus/test";

import { slowHasShape } from "./has-selectors";

const broad = [
  ".group:has(.on) *",
  ".group:has(.on) > *",
  ".group:has(.on) > :not(.c)",
  ".group:has(.on) li",
  ".u:is(:where(.group):has(:is(.on)) *)",
  String.raw`.not-group-has-\[a\]\:flex:not(:is(:where(.group):has(:is(a)) *))`,
  String.raw`.not-peer-has-\[a\]\:flex:not(:is(:where(.peer):has(:is(a)) ~ *))`,
  String.raw`:is(.has-\[a\]\:\*\:flex:has(:is(a)) > *)`,
  String.raw`:is(:is(:where(.group):has(:is(a)) .group-has-\[a\]\:\*\:flex) > *)`,
  String.raw`.\[\&\:has\(a\)_\*\]\:flex:has(a) *`,
  ".card, .list:has(.on) *",
];

const root = [
  ":root:has(.on) .u",
  "html:has(dialog[open]) body",
  "body:has([data-open]) .sheet",
  String.raw`html:has(dialog[open]) .\[html\:has\(dialog\[open\]\)_\&\]\:flex`,
];

const fine = [
  ".card:has(.on)",
  ":root:has(.on)",
  ".card:has(> img):hover",
  ":where(.group):has(.on) .u",
  String.raw`:is(:where(.group):has(:is(a)) .group-has-\[a\]\:flex)`,
  String.raw`:is(:where(.peer):has(:checked) ~ .peer-has-checked\:flex)`,
  String.raw`.not-has-\[a\]\:flex:not(:has(:is(a)))`,
  String.raw`:is(.\*\:has-\[a\]\:flex > *):has(:is(a))`,
  String.raw`.has-\[a\]\:before\:flex:has(:is(a))::before`,
  ".list:has(.on) [data-slot=item]",
  ".list:has(.on) #first",
  ".group:hover *",
  String.raw`.has-\[a\]\:flex *`,
];

describe("slowHasShape", () => {
  it.for(broad)("reads %s as a :has() that every element under it depends on", (selector) => {
    expect(slowHasShape(selector)).toBe("broad");
  });

  it.for(root)("reads %s as a :has() hung on the document", (selector) => {
    expect(slowHasShape(selector)).toBe("root");
  });

  it.for(fine)("leaves %s alone", (selector) => {
    expect(slowHasShape(selector)).toBeNull();
  });
});
