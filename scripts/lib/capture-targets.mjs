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

export function targets(tree) {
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
  if (matches) attributes.push("(" + matches + " matches)");
  return [selector, ...attributes].join(" ");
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

function match(query, tree) {
  const role = /role=([a-z]+)/.exec(query)?.[1];
  const name =
    /name="(.*?)"/.exec(query)?.[1] ??
    /name=\/\^?(.*?)\//.exec(query)?.[1] ??
    query.replace(/^text=/, "");
  return targets(tree)
    .filter((item) => item.name && !item.matches && (!role || item.role === role))
    .map((item) => ({ item, score: score(name, item.name) }))
    .filter((hit) => hit.score > 0.2)
    .toSorted((a, b) => b.score - a.score)
    .slice(0, 3);
}

export async function suggest(page, query) {
  const tree = await page.locator("body").ariaSnapshotJSON({ timeout: 700 });
  const usable = await Promise.all(
    match(query, tree).map(async ({ item }) => {
      const locator = page.locator(item.selector);
      return (await locator.count()) === 1 && (await locator.isVisible()) ? item : undefined;
    }),
  );
  return usable.filter(Boolean);
}
