import {
  createServer,
  type IncomingMessage,
  type ServerResponse,
} from "node:http";
import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { GET as renderWidget } from "../../app/widget/[widgetId]/route";

async function serve(
  handler: (req: IncomingMessage, res: ServerResponse) => void | Promise<void>,
) {
  const server = createServer(
    (req, res) =>
      void Promise.resolve(handler(req, res)).catch((error) => {
        res
          .writeHead(500)
          .end(error instanceof Error ? error.message : "Fixture failed");
      }),
  );
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  const address = server.address();
  if (!address || typeof address === "string")
    throw new Error("Fixture did not bind a port");
  return {
    origin: "http://127.0.0.1:" + address.port,
    stop: () => {
      server.closeAllConnections();
      server.close();
    },
  };
}
async function readBody(req: IncomingMessage) {
  const pieces = [];
  for await (const piece of req) pieces.push(Buffer.from(piece));
  return JSON.parse(Buffer.concat(pieces).toString());
}

test("desktop homepage, setup routes and integration guide", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  const uncaught: string[] = [];
  page.on("pageerror", (error) => uncaught.push(error.message));
  await page.goto("/");
  const mainNav = page.getByRole("navigation", { name: "Main" });
  const currentLink = mainNav.locator("a[aria-current]");
  await expect(page).toHaveTitle("Askavell | AI Chatbot Builder for Businesses in Pakistan");
  await expect(page.locator('meta[property="og:title"]')).toHaveAttribute("content", "Askavell | AI Chatbot Builder for Businesses in Pakistan");
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", "https://askavell.comova.live");
  await expect(page.locator('meta[name="description"]')).toHaveAttribute("content", /AI support chatbot.*Pakistan/);
  await expect(page.locator('meta[name="keywords"]')).toHaveAttribute("content", /AI chatbot Pakistan/);
  await expect(page.locator('meta[property="og:image"]')).toHaveAttribute("content", /^https:\/\/askavell\.comova\.live\/opengraph-image/);
  const homeSchema = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent()) ?? "null");
  expect(homeSchema["@graph"]).toEqual(expect.arrayContaining([
    expect.objectContaining({ "@type": "WebSite", name: "Askavell" }),
    expect.objectContaining({ "@type": "WebApplication", name: "Askavell" }),
  ]));
  const sitemap = await page.request.get("/sitemap.xml");
  expect(sitemap.ok()).toBe(true);
  expect([...((await sitemap.text()).matchAll(/<loc>([^<]+)<\/loc>/g))].map((match) => match[1]))
    .toEqual(["https://askavell.comova.live", "https://askavell.comova.live/docs"]);
  const robots = await page.request.get("/robots.txt");
  expect(robots.ok()).toBe(true);
  expect(await robots.text()).toContain("Sitemap: https://askavell.comova.live/sitemap.xml");
  const social = await page.request.get("/opengraph-image");
  expect(social.status()).toBe(200);
  expect(social.headers()["content-type"]).toContain("image/png");
  await expect(
    page.getByRole("heading", {
      name: "Build an AI chatbot for your business.",
    }),
  ).toBeVisible();
  await expect(page.locator(".market-hero").getByText("Customer support", { exact: true })).toHaveCount(0);
  await expect(page.locator(".launch-art img")).toBeVisible();
  await expect(page.locator(".launch-beam")).toHaveCSS("opacity", "0.76");
  await expect(page.locator(".market-hero + #demo")).toHaveCount(1);
  await expect(mainNav.getByRole("link").first()).toHaveText("Demo");
  await expect(currentLink).toHaveCount(0);
  await expect(
    page.getByRole("link", { name: "Try the sample support assistant" }),
  ).toBeVisible();
  const logos = page.locator(".market-providers img");
  await expect(logos).toHaveCount(5);
  await expect(page.locator(".market-providers li")).toHaveText(["OpenAI", "Google Gemini", "Anthropic", "xAI", "OpenRouter"]);
  await expect.poll(() => logos.evaluateAll((images) =>
    images.every((image) => image instanceof HTMLImageElement && image.naturalWidth > 0),
  )).toBe(true);
  await page.keyboard.press("Tab");
  await expect(
    page.getByRole("link", { name: "Skip to content" }),
  ).toBeFocused();
  await mainNav.getByRole("link", { name: "Use cases" }).click();
  const chapters = page.locator(".market-case-track");
  await expect(page).toHaveURL(/#use-cases$/);
  await expect(chapters).toHaveAttribute("data-pinned", "");
  await expect(page.locator("html")).toHaveClass(/\blenis\b/);
  await expect(page.locator("html")).not.toHaveClass(/\blenis-smooth\b/);
  await expect(page.getByRole("button", { name: "Retail and ecommerce" })).toHaveAttribute("aria-pressed", "true");
  await expect(currentLink).toHaveText("Use cases");
  for (const [index, label] of ["Software and SaaS", "Service businesses"].entries()) {
    await chapters.evaluate((track, chapter) => {
      const style = getComputedStyle(track);
      const pinTop = parseFloat(style.getPropertyValue("--case-pin-top"));
      const distance = parseFloat(style.getPropertyValue("--case-scroll-distance"));
      const start = track.getBoundingClientRect().top + window.scrollY - pinTop;
      window.scrollTo({ top: start + distance / 3 * chapter, behavior: "instant" });
    }, index + 1.15);
    await expect(page.getByRole("button", { name: label })).toHaveAttribute("aria-pressed", "true");
    const drift = await chapters.evaluate((track) => {
      const top = parseFloat(getComputedStyle(track).getPropertyValue("--case-pin-top"));
      return Math.abs(track.firstElementChild!.getBoundingClientRect().top - top);
    });
    expect(drift).toBeLessThan(2);
    await expect(currentLink).toHaveText("Use cases");
  }
  await page.getByRole("button", { name: "Software and SaaS" }).click();
  await expect(page.getByRole("button", { name: "Software and SaaS" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByText("How do I invite someone to my workspace?")).toBeVisible();
  await expect(page.getByText("Knowledge library", { exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Decide what your bot can share." })).toBeVisible();
  const workflow = page.getByRole("list", { name: "Steps to publish a chatbot" });
  const steps = workflow.getByRole("listitem");
  await expect(steps).toHaveCount(3);
  await mainNav.getByRole("link", { name: "Workflow" }).click();
  await expect(page).toHaveURL(/#workflow$/);
  await expect(page.locator("html")).not.toHaveClass(/\blenis-smooth\b/);
  await expect(workflow.locator(".has-entered")).toHaveCount(1);
  await expect(steps.nth(1)).toHaveCSS("opacity", "0");
  await expect(steps.nth(2)).toHaveCSS("opacity", "0");
  await page.evaluate(() => window.scrollBy({ top: 170, behavior: "instant" }));
  await expect(workflow.locator(".has-entered")).toHaveCount(2);
  await expect(steps.nth(2)).toHaveCSS("opacity", "0");
  await page.evaluate(() => window.scrollBy({ top: 170, behavior: "instant" }));
  await expect(workflow.locator(".has-entered")).toHaveCount(3);
  await expect(steps.nth(2)).toHaveCSS("opacity", "1");
  await expect(currentLink).toHaveText("Workflow");
  await page.locator("#integrations").evaluate((section) => section.scrollIntoView({ behavior: "instant" }));
  await expect(currentLink).toHaveText("Integrations");
  await page.locator("#demo").evaluate((section) => section.scrollIntoView({ behavior: "instant" }));
  await expect(currentLink).toHaveText("Demo");
  await page.locator("#knowledge").evaluate((section) => section.scrollIntoView({ behavior: "instant" }));
  await expect(currentLink).toHaveCount(0);
  await expect(page).toHaveURL(/#workflow$/);
  await expect(page.locator(".footer-wordmark")).toHaveText("Askavell");
  await page.getByRole("link", { name: "Back to top" }).click();
  await expect(page).toHaveURL(/#top$/);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
  await page.getByRole("link", { name: "Try the demo", exact: true }).click();
  await expect(page).toHaveURL(/#demo$/);
  await expect(currentLink).toHaveText("Demo");
  await expect(page.locator(".market-laser-stage .demo-frame")).toBeVisible();
  await page.getByRole("button", { name: "Warranty", exact: true }).click();
  await page
    .getByRole("button", { name: "Warranty terms", exact: true })
    .click();
  await expect(
    page
      .getByRole("complementary", { name: "Retrieved source" })
      .getByText(/manufacturing defects/),
  ).toBeVisible();
  await page
    .getByRole("main")
    .getByRole("link", { name: "Read the setup guide" })
    .click();
  await expect(
    page.getByRole("heading", { name: "Setup and integration guide" }),
  ).toBeVisible();
  await expect(currentLink).toHaveText("Docs");
  await expect(page).toHaveTitle("Askavell | Chatbot Setup and Integration Guide");
  await expect(currentLink).toHaveAttribute("aria-current", "page");
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", "https://askavell.comova.live/docs");
  await expect(
    page.getByRole("link", { name: "Download shortcode plugin" }),
  ).toHaveAttribute("href", "/wordpress/rag-studio.zip");
  await expect(
    page.request.get("/openapi.yaml").then((result) => result.ok()),
  ).resolves.toBe(true);
  await page.getByRole("link", { name: "Open workspace" }).click();
  const health = await page.request.get("/api/health");
  const connected = (await health.json()).status !== "setup_required";
  await expect(
    page.getByRole("heading", {
      name: connected
        ? "Sign in to your workspace"
        : "Connect a Supabase project",
    }),
  ).toBeVisible();
  await page.goto("/register");
  const register = await page.request.get("/register");
  expect(register.headers()["x-robots-tag"]).toBe("noindex");
  await expect(
    page.getByRole("heading", { name: "Register your business" }),
  ).toBeVisible();
  await expect(page.getByLabel("Work email")).toBeEditable();
  const submitApplication = page.getByRole("button", {
    name: "Submit application",
  });
  if (connected) await expect(submitApplication).toBeEnabled();
  else await expect(submitApplication).toBeDisabled();
  await page.getByRole("link", { name: "Sign in" }).click();
  await page.getByRole("link", { name: "Forgot password?" }).click();
  await expect(
    page.getByRole("heading", { name: "Reset your password" }),
  ).toBeVisible();
  expect(uncaught).toEqual([]);
});

test("mobile menu and product preview fit 390px", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await expect(page.locator(".launch-art img")).toBeVisible();
  await expect(page.locator(".site-preloader")).toBeHidden();
  await expect(page.locator(".launch-beam")).toHaveCSS("animation-name", "none");
  await expect(page.locator(".market-case-backdrop")).toHaveCSS("animation-name", "none");
  await expect(page.locator(".market-case-stage")).toHaveCSS("opacity", "1");
  await expect(page.locator(".market-case-track[data-pinned]")).toHaveCount(0);
  await expect(page.locator(".flow-stage").last()).toHaveCSS("opacity", "1");
  await expect(page.locator(".market-laser-fallback")).toBeVisible();
  await expect(page.locator(".laser-flow-canvas")).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    390,
  );
  await page.getByRole("button", { name: "Open menu" }).click();
  await expect(
    page.getByRole("button", { name: "Close menu" }),
  ).toHaveAttribute("aria-expanded", "true");
  await page
    .getByRole("navigation", { name: "Main" })
    .getByRole("link", { name: "Integrations" })
    .click();
  await expect(page).toHaveURL(/#integrations$/);
  await expect(page.getByRole("button", { name: "Open menu" })).toHaveAttribute(
    "aria-expanded",
    "false",
  );
  await expect(
    page.getByRole("heading", { name: "Website and API integrations." }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Open menu" }).click();
  await expect(page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Integrations" }))
    .toHaveAttribute("aria-current", "location");
  await page.goto("/sign-in");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    390,
  );
  await expect(page.getByLabel("Password")).toBeVisible();
});

test("cross-origin iframe loader opens, streams a citation, resets, and restores focus", async ({
  page,
}) => {
  const id = "1e097b26-41c1-44a7-8cd2-f6ceead37371";
  let platform = "";
  const fixture = await serve((_req, res) => {
    res.writeHead(200, { "Content-Type": "text/html" });
    res.end(
      '<title>Fixture Help</title><h1>Help center</h1><script src="' +
        platform +
        '/widget.js" data-rag-widget="' +
        id +
        '"></script>',
    );
  });
  const host = fixture.origin;
  const assets = {
    "widget.js": "application/javascript",
    "widget-frame.js": "application/javascript",
    "widget-frame.css": "text/css",
  };
  const widget = await serve(async (req, res) => {
    const url = new URL(req.url ?? "/", platform);
    if (url.pathname === "/widget/" + id) {
      const response = await renderWidget(new Request(url), {
        params: Promise.resolve({ widgetId: id }),
      });
      res
        .writeHead(response.status, Object.fromEntries(response.headers))
        .end(await response.text());
    } else if (url.pathname === "/api/widget/session") {
      const body = await readBody(req);
      const valid =
        body.parentOrigin === host && req.headers.origin === platform;
      res
        .writeHead(valid ? 200 : 400, { "Content-Type": "application/json" })
        .end(
          JSON.stringify({
            token: "test-only-token",
            expires: Date.now() + 60_000,
          }),
        );
    } else if (url.pathname === "/api/widget/chat") {
      const body = await readBody(req);
      if (
        req.headers.authorization !== "Bearer test-only-token" ||
        body.message !== "Can I return an order?"
      ) {
        res
          .writeHead(400, { "Content-Type": "application/json" })
          .end('{"error":{"message":"Invalid test request"}}');
        return;
      }
      res
        .writeHead(200, { "Content-Type": "text/event-stream" })
        .end(
          'event: delta\ndata: {"text":"Within 30 days."}\n\n' +
            'event: complete\ndata: {"answer":"Within 30 days. [1]","sessionId":"fixture","citations":[{"id":1,"title":"Returns policy","page":1,"url":"https://docs.fixture.test/returns"}]}\n\n',
        );
    } else {
      const file = url.pathname.slice(1) as keyof typeof assets;
      const type = assets[file];
      if (!type) {
        res.writeHead(404).end();
        return;
      }
      res
        .writeHead(200, { "Content-Type": type })
        .end(await readFile(new URL("../../public/" + file, import.meta.url)));
    }
  });
  platform = widget.origin;
  process.env.SUPABASE_URL = "https://widget-db.fixture.test";
  process.env.SUPABASE_PUBLISHABLE_KEY = "test";
  process.env.SUPABASE_SERVICE_ROLE_KEY = "test";
  process.env.APP_ORIGIN = platform;
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (input, init) =>
    (input instanceof Request ? input.url : String(input)).includes(
      "widget-db.fixture.test",
    )
      ? Response.json({
          origins: [host],
          config: {
            name: "Support assistant",
            greeting: "How can I help?",
            theme: "light",
            position: "right",
          },
        })
      : realFetch(input, init);
  try {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(host + "/");
    const frame = page.frameLocator('iframe[title="Support assistant"]');
    await frame.getByRole("button", { name: "Open support chat" }).click();
    await expect(
      frame.getByRole("heading", { name: "Support assistant" }),
    ).toBeVisible();
    await expect(frame.getByLabel("Ask a question")).toBeFocused();
    await frame.getByLabel("Ask a question").fill("Can I return an order?");
    await frame.getByRole("button", { name: "Send message" }).click();
    await expect(
      frame.getByText("Within 30 days. [1]", { exact: true }),
    ).toBeVisible();
    await expect(
      frame.getByRole("link", { name: /Returns policy/ }),
    ).toHaveAttribute("href", "https://docs.fixture.test/returns");
    await frame.getByRole("button", { name: "Reset chat" }).click();
    await expect(frame.getByText("How can I help?")).toBeVisible();
    await expect(
      frame.getByText("Within 30 days. [1]", { exact: true }),
    ).toHaveCount(0);
    await frame.getByLabel("Ask a question").press("Escape");
    await expect(
      frame.getByRole("button", { name: "Open support chat" }),
    ).toBeFocused();
    const denied = await renderWidget(
      new Request(
        platform + "/widget/" + id + "?origin=https://denied.fixture.test",
      ),
      { params: Promise.resolve({ widgetId: id }) },
    );
    expect(denied.status).toBe(404);
    expect(denied.headers.get("content-security-policy")).toContain(
      "frame-ancestors 'none'",
    );
  } finally {
    globalThis.fetch = realFetch;
    delete process.env.SUPABASE_URL;
    delete process.env.SUPABASE_PUBLISHABLE_KEY;
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    widget.stop();
    fixture.stop();
  }
});
