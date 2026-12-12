import { defaults, resolveViews, viewOptions, viewUsage } from "#tooling/capture-views";

const viewportPresets = { desktop: [1280, 800], tablet: [768, 1024], mobile: [390, 844] };
const schemeChoices = { light: ["light"], dark: ["dark"], both: ["light", "dark"] };

export const usage = `scripts/capture <route> [options]
scripts/capture --again <name> [options]

Screenshots a route from a warm dev server and reports the browser's errors.
Prints the path of each file. Exits 1 when the page reports an error.
Still captures simulate one second after loading and any waits. Videos and
frame sheets run in real time.

  --viewport <list>     desktop (1280x800), tablet (768x1024), mobile (390x844),
                        or <width>x<height>, comma-separated for several
  --scheme <scheme>     light, dark, or both
  --full                the whole page, not only the viewport
  --of <selector>       only this element
  --motion              allow motion while the page settles. The default requests
                        reduced motion. Use --frames or --video to see it move
  --dpr <number>        device pixel ratio, default 1
  --video               also record the page loading and the steps as a .webm, in real
                        time, with animations running and a pointer on each action

Steps run in order before the screenshot. For stills, the page gets a simulated
second after each action. A timed --wait after an action replaces that second.
  --scroll-to <target>  a selector, or a pixel offset from the top
  --click <selector>
  --hover <selector>
  --press <key>         a key such as Tab or Enter
  --wait <target>       a selector, or a number of milliseconds to simulate
  --shot <label>        screenshot now as well, to show a before and an after
  --expect <selector>   require one visible element at this step (also used by --test)

  --save <name>         save a new baseline of steps, shots, focus and accessible state
                        (strict targets, no query strings, --eval, --video or --frames)
  --again <name>        repeat all actions. Review differences per shot. Pass --origin
                        again for an external server. Changes alone exit successfully
  --test <name>         export to a new test in scratch or to e2e/<name>.spec.ts
                        after --expect verifies the outcome of the last action

${viewUsage}

  --targets             list interactive controls with reusable role selectors and state
  --strict              reject ambiguous targets instead of using the first match
  --inspect <selector>  show box, type, parent spacing, hit test and available local source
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

Use Playwright selectors like css=button, text=Copy or role=button[name="Copy"].
Save only actions safe to repeat. Captures can include private app data.`;

export function usageError(problem, json = false) {
  if (json) return JSON.stringify({ ok: false, error: problem });
  return `${problem}\nRun scripts/capture --help for the options.`;
}

function viewportNamed(name) {
  const preset = Object.hasOwn(viewportPresets, name) ? viewportPresets[name] : undefined;
  const [width, height] = preset ?? (/^\d+x\d+$/.test(name) ? name.split("x").map(Number) : []);
  return Number.isSafeInteger(width) && Number.isSafeInteger(height) && width > 0 && height > 0
    ? { name, width, height }
    : undefined;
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
  const url = new URL(value);
  if (url.protocol !== "http:" && url.protocol !== "https:")
    return "--origin takes a URL with http or https.";
  request.origin = url.origin;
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

function named(field) {
  return (request, value) => {
    if (!/^[a-zA-Z0-9][\w-]{0,63}$/.test(value))
      return (
        "--" +
        field +
        " needs a name of 1–64 letters, numbers, dashes or underscores starting with a letter or number."
      );
    request[field] = value;
    return undefined;
  };
}

function setTest(request, value) {
  if (!/^(?:e2e\/[\w-]+\.spec\.ts|[\w-]+)$/.test(value))
    return "--test needs a name or e2e/<name>.spec.ts.";
  request.test = value;
  return undefined;
}

function set(field) {
  return (request, value) => {
    request[field] = value;
    return undefined;
  };
}

export function isNumericTarget(target) {
  return /^\d+$/.test(target);
}

export function isTimedWait(candidate) {
  return candidate?.action === "wait" && isNumericTarget(candidate.target);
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
  "--layout": set("layout"),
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
  ...viewOptions,
  "--rows": set("rows"),
  "--target": set("target"),
  "--viewport": setViewports,
  "--scheme": setSchemes,
  "--dpr": setDpr,
  "--origin": setOrigin,
  "--name": setName,
  "--save": named("save"),
  "--again": named("again"),
  "--test": setTest,
  "--expect": step("expect"),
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
  const optional =
    Object.hasOwn(defaults, argument) &&
    (!rest.length || rest[0].startsWith("--") || rest[0].startsWith("/"));
  if (
    !optional &&
    rest[0]?.startsWith("--") &&
    (Object.hasOwn(options, rest[0]) || Object.hasOwn(flags, rest[0]))
  )
    return argument + " needs a value.";
  const value = optional ? defaults[argument] : rest.shift();
  return value === undefined ? `${argument} needs a value.` : options[argument](request, value);
}

const rerunOptions = new Set([
  "--again",
  "--expect",
  "--test",
  "--json",
  "--origin",
  "--diagnose",
  "--responsive",
  "--keyboard",
  "--targets",
  "--inspect",
  "--snapshot",
  "--layout",
  "--grid",
  "--view",
  "--rows",
  "--target",
]);

export function testProblem({ steps, test }) {
  if (!test) return undefined;
  const last = steps.findLast(({ action }) => action !== "shot" && action !== "wait");
  return last?.action === "expect"
    ? undefined
    : "--test needs an explicit --expect <selector> after the last action.";
}

function recordingProblem(request, asked) {
  if (request.again) {
    const invalid = asked.find((argument) => !rerunOptions.has(argument));
    if (invalid) return "--again reuses the saved route and steps. Remove " + invalid + ".";
    return undefined;
  }
  if (!request.save && !request.test) return undefined;
  if (request.evaluate !== undefined)
    return "Cannot save or export --eval. Use interaction steps instead.";
  if (request.video || request.frames) return "Use still captures for --save and --test.";
  const shots = request.steps.filter((s) => s.action === "shot").map((s) => s.target);
  if (new Set(shots).size !== shots.length) return "Use a unique --shot label for each checkpoint.";
  if (request.save && request.name) return "Use --save without --name.";
  if (new Set(request.viewports.map((v) => v.name)).size !== request.viewports.length)
    return "Each saved viewport must have a unique name.";
  if (/[?#]/.test(request.route))
    return "Use a route without queries or fragments for saved captures and tests.";
  return testProblem(request);
}

export function parseCapture(args) {
  const command = args.find((argument) => Object.hasOwn(commands, argument));
  if (command !== undefined) return { command: commands[command] };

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
  const asked = [];
  while (rest.length > 0) {
    asked.push(rest[0]);
    const problem = applyArgument(request, rest.shift(), rest);
    if (problem !== undefined) return { error: problem };
  }
  if (!request.again && !request.route?.startsWith("/")) {
    return { error: "Name the route to capture, starting with a slash, such as /." };
  }
  const problem = resolveViews(request) ?? recordingProblem(request, asked);
  if (problem) return { error: problem };
  if (request.video || request.frames) request.motion = true;
  if (request.save || request.test) request.strict = true;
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
