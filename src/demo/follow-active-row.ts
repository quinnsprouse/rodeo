export function activeRowFollower(
  active: string | number | undefined,
  attribute: `data-${string}`,
) {
  return function followActiveRow(rows: HTMLElement | null) {
    const row =
      active === undefined ? null : rows?.querySelector<HTMLElement>(`[${attribute}="${active}"]`);
    if (!rows || !row?.parentElement) return;
    const inset = (Number.parseFloat(getComputedStyle(row.parentElement).rowGap) || 0) / 2;
    rows.style.setProperty("--row-top", `${row.offsetTop - inset}px`);
    rows.style.setProperty("--row-height", `${row.offsetHeight + inset * 2}px`);
  };
}
