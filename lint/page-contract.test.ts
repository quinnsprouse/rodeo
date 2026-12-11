import { describe, expect, it } from "vite-plus/test";

import { ruleProbes } from "./harness";

const { probe, rulesHit } = ruleProbes();

function route(path: string, options: string) {
  return probe(`export const Route = createFileRoute("${path}")({ ${options} });`);
}

function product(page: string) {
  return route(
    "/(shop)/products/$id",
    `staticData: { page: { ...details, ${page} } }, component: Product`,
  );
}

describe("page-contract", () => {
  const rejected = [
    route("/about", "component: About"),
    route("/about", "staticData: { canvas: 'card' }, component: About"),
    route("/about", 'staticData: { page: { ...info, examplePath: "/other" } }, component: About'),
    route("/_app/products/$id", "staticData: { page: details }, component: Product"),
    product("listed: false"),
    product('listed: true, examplePath: "/products/one"'),
    ...["/products/$id", "//other.site", "https://other.site", "/a?b", "/a#b", "/a/../b"].map(
      (path) => product(`listed: false, examplePath: "${path}"`),
    ),
  ];
  it.for(rejected)("rejects $source", (file) => {
    expect(rulesHit(file)).toEqual(["page-contract"]);
  });

  const allowed = [
    route("/about", "staticData: { page: aboutPage }, component: About"),
    route("/_account", "component: AccountLayout"),
    route("/feed", "server: { handlers }"),
    route("/old", "beforeLoad: redirect"),
    product('listed: false, examplePath: "/products/one"'),
  ];
  it.for(allowed)("allows $source", (file) => {
    expect(rulesHit(file)).toEqual([]);
  });
});
