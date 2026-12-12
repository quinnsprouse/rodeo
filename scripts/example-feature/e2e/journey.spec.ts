import { createHmac } from "node:crypto";
import { readFileSync } from "node:fs";
import { parseEnv } from "node:util";

import type { APIRequestContext, Request } from "@playwright/test";

import { pageRoutes } from "./every-page";
import { expect, test } from "./fixtures";
import { callTool, openWithWebMcp } from "./web-mcp";

const e2eEnv = parseEnv(readFileSync(new URL("../.env.e2e", import.meta.url), "utf8"));
const secret = e2eEnv.JOURNEY_SECRET ?? "";
const signature = createHmac("sha256", secret).update("rider").digest("hex").slice(0, 12);
const signedVisit = `Signed for rider: ${signature}`;
const loadingLabel = "Loading the signed visit";
const desktopChrome =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

function replay(request: APIRequestContext, call: Request, site: string) {
  return request.post(call.url(), {
    headers: { ...call.headers(), "sec-fetch-site": site },
    data: call.postDataBuffer() ?? "",
  });
}

test.use({ userAgent: desktopChrome });

test("the signed visit streams in behind its skeleton", async ({ page }) => {
  await page.goto("/journey/rider", { waitUntil: "commit" });

  await expect(page.getByText(loadingLabel)).toBeAttached();
  await expect(page.getByText(signedVisit)).toBeVisible();
  await expect(page.getByText(loadingLabel)).not.toBeAttached();
});

test("the Markdown twin carries the streamed visit, not its skeleton", async ({ request }) => {
  const markdown = await (await request.get("/journey/rider.md")).text();

  expect(markdown).toContain(signedVisit);
  expect(markdown).not.toContain(loadingLabel);
});

test("the server function signs with the secret and refuses other sites", async ({
  page,
  request,
}) => {
  await page.goto("/journey/rider");
  await expect(page.getByText(signedVisit)).toBeVisible();
  const signing = page.waitForRequest((sent) => sent.url().includes("/_serverFn/"));
  await page.getByRole("button", { name: "Sign again" }).click();
  const call = await signing;

  expect((await replay(request, call, "cross-site")).status()).toBe(403);
  const sameOrigin = await replay(request, call, "same-origin");
  expect(sameOrigin.status()).toBe(200);
  expect(await sameOrigin.text()).toContain(signature);
});

test("the shared checks visit the dynamic page without listing its example", async ({
  context,
}) => {
  expect(await pageRoutes(context)).toContainEqual({ path: "/journey/rider", listed: false });
});

test("a browser agent can read the visit but only a person can sign again", async ({ page }) => {
  await openWithWebMcp(page, "/journey/rider");
  await expect(page.getByText(signedVisit)).toBeVisible();
  await expect
    .poll(() => callTool(page, "snapshot", {}))
    .toEqual(
      expect.arrayContaining([
        expect.objectContaining({ label: "Sign again", confirm: "Signs this visit again" }),
      ]),
    );
  const requests: string[] = [];
  page.on("request", (request) => {
    if (request.url().includes("/_serverFn/")) requests.push(request.url());
  });
  expect(
    await callTool(page, "act", { steps: [{ ref: "Sign again", action: "press" }] }),
  ).toMatchObject({ ok: false });
  expect(requests).toEqual([]);
  const signed = page.waitForResponse((response) => response.url().includes("/_serverFn/"));
  await page.getByRole("button", { name: "Sign again" }).click();
  const response = await signed;
  expect(response.status()).toBe(200);
  expect(await response.text()).toContain(signature);
  expect(requests).toHaveLength(1);
});
