function indented(text) {
  return text.split("\n").map((line) => `  ${line}`);
}

function variantLines(variant, labelled) {
  const label = labelled ? `${variant.label}: ` : "";
  const lines = [];
  if (variant.failure !== undefined) lines.push(`${label}failed. ${variant.failure}`);
  if (variant.errors.length > 0) {
    lines.push(`${label}browser errors`, ...variant.errors.map((error) => `  ${error}`));
  }
  lines.push(...(variant.notes ?? []).map((note) => `${label}note: ${note}`));
  for (const section of variant.sections ?? [])
    lines.push(label + section.title, ...section.lines.map((line) => "  " + line));
  if (variant.evaluated !== undefined) lines.push(`${label}eval ${variant.evaluated}`);
  if (variant.snapshot !== undefined) lines.push(`${label}snapshot`, ...indented(variant.snapshot));
  return lines;
}

export function succeeded(variants) {
  return variants.every(({ failure, errors }) => failure === undefined && errors.length === 0);
}

function reviewLines({ saved, again, changed, baseline, test }, count) {
  const lines = [];
  if (saved)
    lines.push(
      "Saved " + saved + " · " + count + " variants",
      baseline,
      "Repeat with scripts/capture --again " + saved,
    );
  if (again) lines.push(again + " · " + changed + "/" + count + " changed");
  if (test) lines.push("Playwright test " + test);
  return lines;
}

export function report(variants, elapsed, json = false, info = {}) {
  if (json)
    return JSON.stringify({
      ok: succeeded(variants),
      elapsedMs: Math.round(elapsed),
      ...info,
      variants: variants.map((variant) => ({
        ...variant,
        sections: undefined,
        checkpoints: undefined,
      })),
    });
  const labelled = variants.length > 1;
  const files = variants.flatMap((variant) =>
    info.again
      ? variant.files.filter(
          (file) => !variant.comparison.some((frame) => frame.after === file && !frame.changed),
        )
      : variant.files,
  );
  const details = variants.flatMap((variant) => variantLines(variant, labelled));
  const summary = succeeded(variants) ? "no browser errors" : "see the errors above";
  return [
    ...reviewLines(info, variants.length),
    ...files,
    ...details,
    `${summary}, ${Math.round(elapsed)} ms`,
  ].join("\n");
}
