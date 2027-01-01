// Opens a copy of Home Base with the AI Hub panel in a real browser, wired to a local hub, and walks the panel.
//   HUB_URL=http://127.0.0.1:8801 HUB_KEY=... node homebase/check.mjs <patched-home-base.html> <screenshot-folder>
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import { api, call, connect, signIn } from "../test/helpers.mjs";
const require = createRequire(import.meta.url);
const { chromium, devices } = require("playwright");

const [file, shots] = process.argv.slice(2);
await signIn();
const home = await connect((await api("POST", "/api/home-link", {})).data.url);
const HUB = "AI Hub Home Base";
const problems = [];
const browser = await chromium.launch();

async function open(opts, connected) {
  const ctx = await browser.newContext(opts);
  const page = await ctx.newPage();
  page.on("pageerror", (e) => problems.push("pageerror: " + e.message));
  page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource|net::ERR/.test(m.text())) problems.push("console: " + m.text()); });
  await page.exposeFunction("__hub", async (tool, input) => {
    const r = await call(home, tool, input);
    return r.isError ? { error: String(r.value) } : { text: JSON.stringify(r.value) };
  });
  await page.addInitScript(([hub, on]) => {
    const fail = (code, message) => Promise.reject(Object.assign(new Error(message || code), { code }));
    const mcp = {
      watchTool: () => () => {},
      async callTool(server, tool, input) {
        if (server !== hub || !on) return fail("server_not_connected");
        const r = await window.__hub(tool, input);
        return r.error ? fail("tool_error", r.error) : { payload: r.text };
      },
    };
    window.claude = { use: async (n) => (n === "mcp" ? mcp : null) };
  }, [HUB, connected]);
  await page.goto(pathToFileURL(file).href + "#aiteam");
  await page.waitForSelector("h1");
  await page.waitForTimeout(900);
  return { ctx, page };
}
const overflow = (page) => page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);

// 1. Not connected yet.
{
  const { ctx, page } = await open({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 }, false);
  console.log("not connected card:", await page.locator("section.p-ai-hub").innerText().then((t) => t.split("\n")[1]));
  console.log("old panels still there:", await page.locator("section.p-send-a-question-out, section.p-from-grok, section.p-saved-answers").count(), "of 3");
  await page.locator("section.p-ai-hub").scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${shots}/hb-not-connected.png` });
  await ctx.close();
}

// 2. Connected, desktop.
{
  const { ctx, page } = await open({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 }, true);
  await page.waitForSelector(".hubteam");
  console.log("team chips:", await page.locator(".hubchip").allInnerTexts());
  console.log("waiting rows:", await page.locator("section.p-ai-hub .rows > li").count(), "| notes:", await page.locator("section.p-notes .rows > li").count());
  await page.screenshot({ path: `${shots}/hb-hub.png` });
  await page.click('.hubrow:has-text("Spring open house plan")');
  await page.waitForSelector(".hubthread");
  console.log("thread messages:", await page.locator(".hubthread > li").count());
  await page.click('button:has-text("Tag Gemini")');
  await page.waitForTimeout(300);
  console.log("box after Tag:", JSON.stringify(await page.inputValue('[data-k="hubmsg"]')), "| focused:", await page.evaluate(() => document.activeElement?.dataset?.k));
  await page.fill('[data-k="hubmsg"]', "Sent from the Home Base check.");
  await page.click('[data-k="hubsend"]');
  await page.waitForFunction(() => document.querySelector('[data-k="hubmsg"]')?.value === "" && [...document.querySelectorAll(".hubthread li")].some((e) => e.textContent.includes("Home Base check")));
  console.log("message posted; box cleared:", JSON.stringify(await page.inputValue('[data-k="hubmsg"]')));
  await page.locator("section.p-spring-open-house-plan").scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${shots}/hb-note.png` });
  const before = await page.locator('[data-k^="huba"]').count();
  await page.click('[data-k^="huba"]');
  await page.waitForFunction((n) => document.querySelectorAll('[data-k^="huba"]').length < n, before);
  console.log("Allow worked: sharing requests", before, "->", await page.locator('[data-k^="huba"]').count());
  await page.click('[data-k="hubback"]');
  await page.click('[data-k="hubnew"]');
  await page.fill('[data-k="hubnt"]', "Made from Home Base");
  await page.fill('[data-k="hubnb"]', "A note started on the AI team page.");
  await page.click('[data-k="hubcreate"]');
  await page.waitForSelector("section.p-made-from-home-base");
  console.log("new note opened:", await page.locator("section.p-made-from-home-base h2").innerText());
  console.log("desktop sideways scroll:", await overflow(page));
  await ctx.close();
}

// 3. Connected, phone.
{
  const { ctx, page } = await open({ ...devices["iPhone 14"] }, true);
  await page.waitForSelector(".hubteam");
  await page.screenshot({ path: `${shots}/hb-phone.png` });
  console.log("phone sideways scroll:", await overflow(page));
  await ctx.close();
}

await browser.close();
await home.close();
const seen = await api("GET", "/api/activity?limit=10");
console.log("hub log:", seen.data.events.slice(0, 3).map((e) => e.detail));
console.log("PROBLEMS", JSON.stringify(problems, null, 1));
