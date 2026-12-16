import { appOrigin } from "./environment";
import { expect, test } from "./fixtures";

function linkedOrigins(headers: { name: string; value: string }[]) {
  return headers
    .filter(({ name }) => name.toLowerCase() === "link")
    .map(({ value }) => new URL(value.slice(value.indexOf("<") + 1, value.indexOf(">"))).origin);
}

const baselineHeaders = {
  "content-security-policy":
    "base-uri 'self'; object-src 'none'; frame-ancestors 'none'; form-action 'self'",
  "x-content-type-options": "nosniff",
  "referrer-policy": "strict-origin-when-cross-origin",
  "cross-origin-opener-policy": "same-origin",
  "permissions-policy": "camera=(), microphone=(), geolocation=(), payment=()",
  "strict-transport-security": "max-age=31536000",
};

test("the Worker and static assets send the same security headers", async ({ request }) => {
  const paths = ["/", "/index.md", "/favicon.svg", "/robots.txt", "/missing-page/"];
  await Promise.all(
    paths.map(async (path) => {
      const response = await request.get(path, { maxRedirects: 0 });
      expect(response.headers(), path).toMatchObject(baselineHeaders);
    }),
  );
});

test("the trailing-slash redirect never leaves the site", async ({ baseURL, request }) => {
  const response = await request.get(`${baseURL}//evil.example/`, { maxRedirects: 0 });

  expect(response.status()).toBe(308);
  expect(response.headers().location).toBe("/evil.example");
});

test("a Markdown page never names or redirects to another site", async ({ baseURL, request }) => {
  const response = await request.get(`${baseURL}//evil.example/.md`, { maxRedirects: 0 });

  const elsewhere = linkedOrigins(response.headersArray()).filter((origin) => origin !== appOrigin);
  expect(elsewhere).toEqual([]);
  expect(response.headers().location).toBe("/evil.example.md");
});

test("server functions reject cross-site requests", async ({ request }) => {
  const unknownServerFn = "/_serverFn/csrf-probe";
  const post = (fetchSite: string) =>
    request.post(unknownServerFn, { headers: { "sec-fetch-site": fetchSite } });

  expect((await post("cross-site")).status()).toBe(403);
  expect((await post("same-origin")).status()).toBe(404);
});
