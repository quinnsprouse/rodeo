const maxErrors = 12;
const maxErrorLength = 400;
const named = 3;

export function watchErrors({ page, errors }) {
  const note = (text) => {
    const line = text.slice(0, maxErrorLength);
    if (errors.length < maxErrors && !errors.includes(line)) errors.push(line);
  };
  page.on("console", (message) => {
    const text = message.text();
    if (message.type() === "error" && !text.startsWith("Failed to load resource")) {
      note(`console.error: ${text}`);
    }
  });
  page.on("pageerror", (error) => note(`uncaught: ${error.message}`));
  page.on("response", (response) => {
    if (response.status() >= 400) {
      note(`${response.status()} ${response.request().method()} ${response.url()}`);
    }
  });
  page.on("requestfailed", (request) => {
    const reason = request.failure()?.errorText ?? "failed";
    if (reason !== "net::ERR_ABORTED") note(`${reason} ${request.method()} ${request.url()}`);
  });
}

export function watchNetwork(page) {
  const sent = new Map();
  page.on("request", (request) => sent.set(request, Date.now()));
  page.on("requestfinished", (request) => sent.delete(request));
  page.on("requestfailed", (request) => sent.delete(request));

  function openFor(limit) {
    return [...sent].filter(([, since]) => Date.now() - since >= limit).map(([request]) => request);
  }

  return {
    forget: () => sent.clear(),

    // why: A cold page loads hundreds of modules, and the network stays busy for seconds without
    // any one request being stuck. Only a request that has itself been open too long, or a clock
    // that waits with no request open at all, means the network will not go quiet.
    stuck: (limit) => sent.size === 0 || openFor(limit).length > 0,

    describe(limit) {
      const requests = openFor(limit).map((request) => `${request.method()} ${request.url()}`);
      const subject = requests.length > 0 ? requests.slice(0, named).join(", ") : "A request";
      return `${subject} stayed open for ${limit / 1000} s, so the capture stopped waiting for the network.`;
    },
  };
}
