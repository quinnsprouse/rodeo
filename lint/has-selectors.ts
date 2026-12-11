type Piece = { text: string; depth: number };

function pieces(selector: string): Piece[] {
  const found: Piece[] = [];
  let depth = 0;
  for (let index = 0; index < selector.length; index += 1) {
    const character = selector.charAt(index);
    if (character === "\\") {
      found.push({ text: selector.slice(index, index + 2), depth });
      index += 1;
      continue;
    }
    if (character === ")" || character === "]") depth -= 1;
    found.push({ text: character, depth });
    if (character === "(" || character === "[") depth += 1;
  }
  return found;
}

function splitAtDepthZero(selector: string, separator: RegExp) {
  const parts = [""];
  for (const { text, depth } of pieces(selector)) {
    if (depth === 0 && separator.test(text)) parts.push("");
    else parts[parts.length - 1] += text;
  }
  return parts.map((part) => part.trim()).filter((part) => part !== "");
}

function functionArguments(compound: string) {
  const found: { name: string; body: string }[] = [];
  let open: { name: string; body: string } | null = null;
  let name = "";
  for (const { text, depth } of pieces(compound)) {
    if (open !== null && depth >= 1) {
      open.body += text;
      continue;
    }
    if (open !== null) {
      found.push(open);
      open = null;
      name = "";
      continue;
    }
    if (text === "(") open = { name, body: "" };
    else name = text === ":" ? "" : name + text;
  }
  return found;
}

function withoutNegations(compound: string) {
  return functionArguments(compound)
    .filter(({ name }) => name === "not")
    .reduce((rest, { body }) => rest.replace(`:not(${body})`, ""), compound);
}

function namesAClassOrAttribute(compound: string) {
  return pieces(withoutNegations(compound)).some(({ text }) => /^[.#[]$/.test(text));
}

function anchorsTheDocument(compound: string) {
  return /^(?:html|body|:root)(?![\w-])/.test(compound);
}

function containsHas(compound: string) {
  return /(?<!\\):has\(/.test(compound);
}

export type SlowHasShape = "root" | "broad";

function shapeOfComplex(complex: string): SlowHasShape | null {
  const compounds = splitAtDepthZero(complex, /^[\s>+~]$/);
  const subject = compounds.at(-1) ?? "";
  const ancestors = compounds.slice(0, -1).filter((compound) => containsHas(compound));
  if (ancestors.some((compound) => anchorsTheDocument(compound))) return "root";
  if (ancestors.length > 0 && !namesAClassOrAttribute(subject)) return "broad";
  for (const compound of compounds) {
    for (const { name, body } of functionArguments(compound)) {
      const nested = name === "has" ? null : slowHasShape(body);
      if (nested !== null) return nested;
    }
  }
  return null;
}

export function slowHasShape(selector: string): SlowHasShape | null {
  for (const complex of splitAtDepthZero(selector, /^,$/)) {
    const shape = shapeOfComplex(complex);
    if (shape !== null) return shape;
  }
  return null;
}
