import { setTimeout as delay } from "node:timers/promises";

const whileNetworkIsQuiet = "pauseIfNetworkFetchesPending";
const regardlessOfNetwork = "advance";
const openRequestLimit = 3000;
const lostBudgetLimit = 3000;
const clockReadLimit = 1000;
const unmovedLimit = 4;
const readsPageTime = { expression: "Date.now()", returnByValue: true };
const stillWaiting = Symbol("still waiting");

export class PageStalled extends Error {}

export function firstLine(error) {
  return String(error instanceof Error ? error.message : error).split("\n")[0];
}

export function loggedAs(doing) {
  return (error) => console.error(`${doing} failed: ${firstLine(error)}`);
}

export async function within(limit, work) {
  const giveUp = new AbortController();
  const waited = delay(limit, stillWaiting, { signal: giveUp.signal }).catch(() => stillWaiting);
  try {
    return (await Promise.race([work, waited])) !== stillWaiting;
  } finally {
    giveUp.abort();
  }
}

export function createClock(cdp, network, onOpenRequest) {
  let policy = whileNetworkIsQuiet;
  let onExpiry;
  let onNavigation;
  cdp.on("Emulation.virtualTimeBudgetExpired", () => onExpiry?.());

  async function granted(milliseconds, withPolicy) {
    const expired = new Promise((resolve) => {
      onExpiry = resolve;
    });
    await cdp.send("Emulation.setVirtualTimePolicy", {
      policy: withPolicy,
      budget: milliseconds,
    });
    return expired;
  }

  async function expiredBeforeStuck(expired) {
    if (await within(openRequestLimit, expired)) return true;
    return network.stuck(openRequestLimit) ? false : expiredBeforeStuck(expired);
  }

  // why: Chrome stops the simulated clock while a request is open, so a page that holds one
  // open, such as an event stream, would never move on. Once a request has been open for three
  // seconds the rest of the capture stops waiting for the network. The clock of a page whose
  // own document never finishes loading cannot move at all, and that capture fails.
  async function grantedOnce(milliseconds) {
    if (policy === whileNetworkIsQuiet) {
      if (await expiredBeforeStuck(granted(milliseconds, policy))) return;
      policy = regardlessOfNetwork;
      onOpenRequest(network.describe(openRequestLimit));
    }
    if (await within(lostBudgetLimit, granted(milliseconds, policy))) return;
    throw new PageStalled(`The page did not respond for ${lostBudgetLimit / 1000} s.`);
  }

  async function pageTime() {
    const read = cdp.send("Runtime.evaluate", readsPageTime).then(
      ({ result }) => Number(result.value),
      () => Number.NaN,
    );
    return (await within(clockReadLimit, read)) ? read : Number.NaN;
  }

  // why: Chrome keeps the expiry of a grant that was given up, for a navigation or an open
  // request. A new grant does not drop it, and neither does pausing the clock or setting a
  // policy without a budget. It fires during a later grant and ends that one early, and so would
  // every grant after it, so each wait would pass about half its time. A wait is measured on the
  // page's own clock, and the time that did not pass is granted again.
  async function passed(milliseconds, unmoved = 0) {
    const until = (await pageTime()) + milliseconds;
    await grantedOnce(milliseconds);
    const left = until - (await pageTime());
    if (!(left >= 1 && left <= milliseconds)) return;
    if (left < milliseconds) {
      await passed(left);
    } else if (unmoved < unmovedLimit) {
      await passed(left, unmoved + 1);
    } else {
      throw new PageStalled("The page's clock did not move.");
    }
  }

  return {
    startOver() {
      policy = whileNetworkIsQuiet;
    },

    gaveUpOnNetwork: () => policy === regardlessOfNetwork,

    // why: A page that reloads, as the dev server asks it to when a config file changes, can take
    // the rest of its budget with it, and then the expiry never arrives. A navigation to a new
    // document ends the wait, and the time that was left is granted to the new document.
    navigated() {
      onNavigation?.();
      onExpiry?.();
    },

    nextNavigation: () =>
      new Promise((resolve) => {
        onNavigation = resolve;
      }),

    advance: (milliseconds) => passed(milliseconds),

    skip: (milliseconds) => within(lostBudgetLimit, granted(milliseconds, regardlessOfNetwork)),
  };
}
