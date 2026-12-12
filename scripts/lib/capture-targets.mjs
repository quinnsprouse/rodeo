const controls = new Set([
  "button",
  "link",
  "tab",
  "checkbox",
  "radio",
  "switch",
  "combobox",
  "textbox",
  "searchbox",
  "listbox",
  "option",
  "menuitem",
  "menuitemradio",
  "menuitemcheckbox",
  "slider",
  "spinbutton",
  "treeitem",
  "scrollbar",
  "gridcell",
]);
const scopes = new Set([
  "navigation",
  "banner",
  "dialog",
  "main",
  "region",
  "form",
  "contentinfo",
  "tablist",
  "group",
]);
const states = ["checked", "selected", "disabled", "pressed", "expanded", "active", "invalid"];

function roleSelector({ role, name }) {
  return "role=" + role + (name ? "[name=" + JSON.stringify(name) + "s]" : "");
}

function collect(tree, parents, result) {
  for (const node of tree) {
    const { role, name = "", box, children } = node;
    if (controls.has(role)) {
      const state = Object.fromEntries(
        states.filter((key) => node[key] !== undefined).map((key) => [key, node[key]]),
      );
      result.push({ role, name, selector: roleSelector(node), parents, state, box });
    }
    if (children)
      collect(children, scopes.has(role) ? [roleSelector(node), ...parents] : parents, result);
  }
}

function targets(tree) {
  const items = [];
  collect(tree, [], items);
  const groups = Map.groupBy(items, (item) => item.selector);
  return items.map(({ parents, ...item }) => {
    const { selector } = item;
    const same = groups.get(selector);
    if (same.length === 1) return item;
    const scope = parents.find(
      (parent) => same.filter((peer) => peer.parents.includes(parent)).length === 1,
    );
    if (scope) item.selector = scope + " >> " + selector;
    else item.matches = same.length;
    return item;
  });
}

export function describeTarget({ selector, state, matches }) {
  const attributes = Object.entries(state).map(([key, value]) =>
    value === true ? "[" + key + "]" : "[" + key + "=" + value + "]",
  );
  if (matches !== undefined) attributes.push("(" + matches + " matches)");
  return [selector, ...attributes].join(" ");
}

function status(page, selector) {
  return page
    .locator(selector)
    .evaluateAll((nodes) => ({
      count: nodes.length,
      focused: nodes.length === 1 && nodes[0].matches(":focus"),
    }))
    .catch(() => ({ count: 0 }));
}

async function verified(page, item, scope) {
  const global = await status(page, item.selector);
  let result = global;
  if (global.count !== 1 && scope && scope !== "body") {
    const scoped = scope + " >> " + item.selector;
    const within = await status(page, scoped);
    if (within.count) {
      item.selector = scoped;
      result = within;
    } else if ((await page.locator(scope).and(page.locator(item.selector)).count()) === 1) {
      const root = await status(page, scope);
      if (root.count === 1) {
        item.selector = scope;
        result = root;
      }
    }
  }
  if (result.focused) item.state.focused = true;
  if (result.count === 1) delete item.matches;
  else item.matches = result.count;
  return item;
}

export async function listTargets(run, scope, tree) {
  const items = await Promise.all(targets(tree).map((item) => verified(run.page, item, scope)));
  const lines = items.slice(0, 40).map(describeTarget);
  if (items.length > 40) lines.push("+" + (items.length - 40) + " more · use --of or --json");
  run.add("targets", items, lines);
}

function words(text) {
  return new Set(text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []);
}

function pairs(text) {
  const letters = Array.from(text.toLowerCase());
  return new Set(letters.slice(1).map((letter, i) => letters[i] + letter));
}

function score(query, name) {
  const wanted = words(query);
  const actual = words(name);
  const common = [...wanted].filter((word) => actual.has(word));
  const initials = [...wanted]
    .filter((word) => !actual.has(word))
    .map((word) => word[0])
    .join("");
  const abbreviation = initials.length > 1 && actual.has(initials) ? 1 : 0;
  const a = pairs(query);
  const b = pairs(name);
  const shared = [...a].filter((pair) => b.has(pair));
  return (
    abbreviation +
    common.length / Math.max(1, wanted.size + actual.size) +
    shared.length / Math.max(1, a.size + b.size)
  );
}

function match(query, items) {
  const role = /role=([a-z]+)/.exec(query)?.[1];
  const name =
    /name="(.*?)"/.exec(query)?.[1] ??
    /name=\/\^?(.*?)\//.exec(query)?.[1] ??
    query.replace(/^text=/, "");
  return items
    .filter((item) => item.name && (!role || item.role === role))
    .map((item) => ({ item, score: score(name, item.name) }))
    .filter((hit) => hit.score > 0.2)
    .toSorted((a, b) => b.score - a.score)
    .slice(0, 6)
    .map((hit) => hit.item);
}

export async function suggest(page, query) {
  const tree = await page.locator("body").ariaSnapshotJSON({ timeout: 700 });
  const candidates = targets(tree).filter((item) => !item.matches && !item.state.disabled);
  const failed = page.locator(query);
  const ambiguous = (await failed.count().catch(() => 0)) > 1;
  const hits = ambiguous ? candidates : match(query, candidates);
  const usable = await Promise.all(
    hits.map(async (item) => {
      const locator = page.locator(item.selector);
      if (ambiguous && (await failed.and(locator).count()) !== 1) return undefined;
      return (await locator.count()) === 1 && (await locator.isVisible()) ? item : undefined;
    }),
  );
  return usable.filter(Boolean).slice(0, 3);
}
