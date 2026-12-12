const viewportPresets = { desktop: [1280, 800], tablet: [768, 1024], mobile: [390, 844] };
const schemeChoices = { light: ["light"], dark: ["dark"], both: ["light", "dark"] };

export const usage = `scripts/capture <route> [options]

Screenshots a route from a warm dev server and reports the browser's errors.
Prints the path of each file. Exits 1 when the page reports an error.
A screenshot shows the page one second after it loads. That second and every
wait are simulated, so they cost no time.

  --viewport <list>     desktop (1280x800), tablet (768x1024), mobile (390x844),
                        or <width>x<height>, comma-separated for several
  --scheme <scheme>     light, dark, or both
  --full                the whole page, not only the viewport
  --of <selector>       only this element
  --motion              keep animations running; the default asks for reduced motion.
                        A screenshot shows where an animation ends up, not a moment
                        part of the way through it. Use --video to watch it move
  --dpr <number>        device pixel ratio, default 1
  --video               also record the page loading and the steps as a .webm, in real
                        time, with animations running and a pointer on each action

Steps run in the order given, before the screenshot. The page gets a simulated
second to settle after each one, unless a timed --wait comes next, which then
counts from that step:
  --scroll-to <target>  a selector, or a pixel offset from the top
  --click <selector>
  --hover <selector>
  --press <key>         a key such as Tab or Enter
  --wait <target>       a selector, or a number of milliseconds to simulate
  --shot <label>        screenshot now as well, to show a before and an after

  --targets             list interactive controls with reusable role selectors and state
  --strict              reject ambiguous targets instead of using the first match
  --inspect <selector>  show box, type, parent spacing, hit test and local React source
  --diagnose            report hydration, slow requests, layout shifts and browser stacks
  --json                print one structured result including file paths
  --snapshot            print the page's elements by role and name, to find selectors
                        and to check text without reading an image
  --eval <expression>   print the value of a JavaScript expression from the page
  --name <label>        add a label to the file names, to keep several captures of one route
  --origin <url>        capture another server, such as the built app
  --warm                start the background browser and dev server, without waiting
  --stop                stop the background browser and dev server
  --help

Selectors are Playwright selectors: css, text=Copy, role=button[name="Copy"].`;

export function usageError(problem) {
  return `${problem}\nRun scripts/capture --help for the options.`;
}

function viewportNamed(name) {
  const preset = viewportPresets[name];
  const [width, height] = preset ?? (/^\d+x\d+$/.test(name) ? name.split("x").map(Number) : []);
  return width > 0 && height > 0 ? { name, width, height } : undefined;
}

function setViewports(request, value) {
  const viewports = value.split(",").map(viewportNamed);
  if (viewports.includes(undefined)) {
    return `--viewport takes desktop, tablet, mobile, or <width>x<height>, but got "${value}".`;
  }
  request.viewports = viewports;
  return undefined;
}

function setSchemes(request, value) {
  if (!Object.hasOwn(schemeChoices, value)) {
    return `--scheme takes light, dark, or both, but got "${value}".`;
  }
  request.schemes = schemeChoices[value];
  return undefined;
}

function setDpr(request, value) {
  const dpr = Number(value);
  if (!(dpr >= 1 && dpr <= 3)) return `--dpr takes a number from 1 to 3, but got "${value}".`;
  request.dpr = dpr;
  return undefined;
}

function setOrigin(request, value) {
  if (!URL.canParse(value)) return `--origin takes a URL, but got "${value}".`;
  request.origin = new URL(value).origin;
  return undefined;
}

function labelProblem(flag, value) {
  return /^[\w-]+$/.test(value)
    ? undefined
    : `${flag} takes letters, digits, hyphens, and underscores, but got "${value}".`;
}

function setName(request, value) {
  const problem = labelProblem("--name", value);
  if (problem === undefined) request.name = value;
  return problem;
}

function set(field) {
  return (request, value) => {
    request[field] = value;
    return undefined;
  };
}

function step(action) {
  return (request, target) => {
    request.steps.push({ action, target });
    return undefined;
  };
}

function shotStep(request, label) {
  return labelProblem("--shot", label) ?? step("shot")(request, label);
}

const flags = {
  "--full": set("fullPage"),
  "--motion": set("motion"),
  "--video": set("video"),
  "--snapshot": set("snapshot"),
  "--strict": set("strict"),
  "--targets": set("targets"),
  "--diagnose": set("diagnose"),
  "--json": set("json"),
};

const options = {
  "--viewport": setViewports,
  "--scheme": setSchemes,
  "--dpr": setDpr,
  "--origin": setOrigin,
  "--name": setName,
  "--of": set("of"),
  "--eval": set("evaluate"),
  "--inspect": set("inspect"),
  "--scroll-to": step("scroll-to"),
  "--click": step("click"),
  "--hover": step("hover"),
  "--press": step("press"),
  "--wait": step("wait"),
  "--shot": shotStep,
};

const commands = { "--help": "help", "--stop": "stop", "--ping": "ping", "--warm": "warm" };

function applyArgument(request, argument, rest) {
  if (!argument.startsWith("--")) {
    if (request.route !== undefined)
      return `Capture one route at a time, but got "${argument}" too.`;
    request.route = argument;
    return undefined;
  }
  if (Object.hasOwn(flags, argument)) return flags[argument](request, true);
  if (!Object.hasOwn(options, argument)) return `Unknown option ${argument}.`;
  const value = rest.shift();
  return value === undefined ? `${argument} needs a value.` : options[argument](request, value);
}

export function parseCapture(args) {
  const command = args.map((argument) => commands[argument]).find(Boolean);
  if (command !== undefined) return { command };

  const request = {
    route: undefined,
    viewports: [viewportNamed("desktop")],
    schemes: schemeChoices.light,
    motion: false,
    fullPage: false,
    video: false,
    snapshot: false,
    dpr: 1,
    steps: [],
  };
  const rest = [...args];
  while (rest.length > 0) {
    const problem = applyArgument(request, rest.shift(), rest);
    if (problem !== undefined) return { error: problem };
  }
  if (!request.route?.startsWith("/")) {
    return { error: "Name the route to capture, starting with a slash, such as /." };
  }
  if (request.video) request.motion = true;
  return { request };
}

function routeSlug(route) {
  const slug = route
    .replaceAll(/[?#].*$/g, "")
    .replaceAll(/[^a-z0-9]+/gi, "-")
    .replaceAll(/^-+|-+$/g, "");
  return slug === "" ? "home" : slug.toLowerCase();
}

export function shotName({ route, name }, viewport, scheme) {
  return [routeSlug(route), viewport.name, scheme, name].filter(Boolean).join("-");
}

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

export function report(variants, elapsed, json = false) {
  if (json)
    return JSON.stringify({
      ok: succeeded(variants),
      elapsedMs: Math.round(elapsed),
      variants: variants.map((variant) => ({ ...variant, sections: undefined })),
    });
  const labelled = variants.length > 1;
  const files = variants.flatMap((variant) => variant.files);
  const details = variants.flatMap((variant) => variantLines(variant, labelled));
  const summary = succeeded(variants) ? "no browser errors" : "see the errors above";
  return [...files, ...details, `${summary}, ${Math.round(elapsed)} ms`].join("\n");
}
