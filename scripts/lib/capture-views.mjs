export const viewUsage = [
  "  --layout              measure repeated rows, alignment, gaps, spacing tokens and clipping",
  "  --rows <css>          peers inside --of, defaults to direct children",
  "  --target <css>        anchor inside each row, or :scope for the row itself",
  "  --view <list>         annotated copies with guides, boxes, spacing, grid, or all",
  "  --keyboard [limit]    follow actual Tab stops, flag unseen controls and check for",
  "                        visible focus styles (80 presses by default, up to 250)",
  "  --responsive [a:b]    scan every CSS width from a to b (320:768 by default) for",
  "                        wrapping, clipping, overflow and hidden or missing scope.",
  "                        With --of, save a pair of images around the first change",
  "  --grid [px]           draw a grid every 8 CSS px or at the given interval",
].join("\n");

const layers = ["guides", "boxes", "spacing", "grid"];

function views(request, value) {
  const names = value === "all" ? layers : value.split(",");
  if (names.some((name) => !layers.includes(name)))
    return "--view takes guides, boxes, spacing, grid or all.";
  request.views = [...new Set(names)];
  return undefined;
}

function grid(request, value) {
  if (!/^\d+$/.test(value) || Number(value) < 2 || Number(value) > 256)
    return "--grid takes an interval from 2 to 256 CSS px.";
  request.grid = Number(value);
  return undefined;
}

function responsive(request, value) {
  const [from, to] = value.split(":").map(Number);
  if (!/^\d+:\d+$/.test(value) || from < 1 || to <= from || to > 4096 || to - from > 1536)
    return "--responsive takes min:max widths 1–4096 up to 1536px apart.";
  request.responsive = { from, to };
  return undefined;
}

function keyboard(request, value) {
  if (!/^\d+$/.test(value) || Number(value) < 1 || Number(value) > 250)
    return "--keyboard takes a limit of 1 to 250 Tab presses.";
  request.keyboard = Number(value);
  return undefined;
}

export const viewOptions = {
  "--keyboard": keyboard,
  "--responsive": responsive,
  "--view": views,
  "--grid": grid,
};

export const defaults = { "--grid": "8", "--responsive": "320:768", "--keyboard": "80" };

export function resolveViews(request) {
  const needsLayout = request.layout || request.rows || request.target || request.views;
  if (needsLayout || request.grid) {
    request.views ??= needsLayout ? ["guides"] : [];
    if (request.grid && !request.views.includes("grid")) request.views.push("grid");
    request.layout = true;
    request.grid ??= 8;
  }
  return undefined;
}
