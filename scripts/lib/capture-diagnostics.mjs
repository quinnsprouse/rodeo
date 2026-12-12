import { firstLine } from "#tooling/capture-clock";

function observeShifts() {
  const events = [];
  const collect = (entries) => {
    for (const entry of entries) {
      const sources = entry.sources
        .map(({ node }) => node?.localName + (node?.id ? "#" + node.id : ""))
        .slice(0, 3);
      events.push({
        score: entry.value,
        ms: Math.round(entry.startTime),
        recentInput: entry.hadRecentInput,
        sources,
      });
    }
  };
  const observer = new PerformanceObserver((list) => collect(list.getEntries()));
  observer.observe({ type: "layout-shift", buffered: true });
  window.captureShifts = () => {
    collect(observer.takeRecords());
    return events;
  };
}

function pageDetails() {
  const state = window.captureState?.();
  return {
    started: state?.started ?? false,
    rendering: state?.rendering ?? false,
    loading: state?.loading ?? false,
    routing: state?.routing ?? false,
    shifts: window.captureShifts?.() ?? [],
  };
}

function describe(request) {
  const url = new URL(request.url());
  return (
    request.method() +
    " " +
    (url.protocol.startsWith("http") ? url.origin + url.pathname : url.protocol)
  );
}

function requests(page) {
  const active = new Map();
  const slow = [];
  const measure = (request, started, pending) => {
    const ms = Math.round(performance.now() - started);
    if (ms >= 500 || pending) slow.push({ request: describe(request), ms, pending });
  };
  const end = (request) => {
    if (active.has(request)) measure(request, active.get(request), false);
    active.delete(request);
  };
  page.on("request", (request) => active.set(request, performance.now()));
  page.on("requestfinished", end);
  page.on("requestfailed", end);
  return () => {
    for (const [request, start] of active) measure(request, start, true);
    return slow.toSorted((a, b) => b.ms - a.ms).slice(0, 8);
  };
}

export async function diagnose(run) {
  const { page, origin } = run;
  const problems = [];
  const add = (text) => {
    const line = text
      .replaceAll(origin, "")
      .replace(/\?[^\s)]+/g, "")
      .slice(0, 900);
    if (problems.length < 8 && !problems.includes(line)) problems.push(line);
  };
  const slow = requests(page);
  page.on("pageerror", (error) =>
    add((error.stack || error.message).split("\n").slice(0, 5).join("\n")),
  );
  page.on("console", (message) => {
    if (message.type() !== "error" && !/hydrat/i.test(message.text())) return;
    const location = message.location();
    add(
      firstLine(message.text()) +
        " " +
        location.url.split("?")[0] +
        ":" +
        (location.lineNumber + 1),
    );
  });
  await page.addInitScript(observeShifts);
  return async (unsettled) => {
    const data = await page.evaluate(pageDetails).catch(() => ({ shifts: [] }));
    const hydration = unsettled ?? (data.started ? "React started" : "React start not observed");
    const network = slow();
    const lines = [
      hydration,
      ...(data.routing ? ["Route still pending"] : []),
      ...network.map(
        (item) => item.ms + " ms " + item.request + (item.pending ? " (pending)" : ""),
      ),
      data.shifts.length + " layout shifts",
      ...data.shifts
        .slice(0, 5)
        .map(
          (item) => item.ms + " ms · " + item.score.toFixed(4) + " · " + item.sources.join(", "),
        ),
      ...problems,
    ];
    run.add("diagnose", { ...data, hydration, network, problems }, lines);
  };
}
