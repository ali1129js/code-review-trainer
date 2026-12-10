// Browser e2e: axe, horizontal overflow and keyboard checks for all three themes at 1280 and 390 px.
// Runs in CI as the `e2e` job in .github/workflows/ci.yml (the runner's Chrome), and locally with:  npm run e2e
// It builds, serves dist/ with `vite preview`, and drives Chrome (CHROME, default
// /usr/bin/google-chrome). Screenshots go to OUT (default /workspace/projects/crt-shots).
import { spawn } from "node:child_process";
import { mkdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright-core");
const axeSource = readFileSync(require.resolve("axe-core/axe.min.js"), "utf8");
const PORT = 4183;
const BASE = process.env.APP_URL ?? `http://localhost:${PORT}/code-review-trainer/`;
const OUT = process.env.OUT ?? "/workspace/projects/crt-shots";
const THEMES = ["khaki", "graphite", "midnight"];
const WIDTHS = [1280, 390];
mkdirSync(OUT, { recursive: true });

let server;
if (!process.env.APP_URL) {
  server = spawn("npx", ["vite", "preview", "--port", String(PORT), "--strictPort"], {
    stdio: "ignore",
  });
  for (let i = 0; i < 50; i++) {
    try {
      if ((await fetch(BASE)).ok) break;
    } catch {
      /* not up yet */
    }
    await new Promise((r) => setTimeout(r, 200));
  }
}

const browser = await chromium.launch({
  executablePath: process.env.CHROME ?? "/usr/bin/google-chrome",
  args: ["--no-sandbox"],
});
const problems = [];

/** Serious and critical axe violations fail; the rest are listed as notes. */
async function check(page, label) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  if (overflow > 0) problems.push(`${label}: horizontal overflow ${overflow}px`);
  await page.evaluate(axeSource);
  const result = await page.evaluate(() =>
    axe.run(document, { runOnly: ["wcag2a", "wcag2aa", "wcag21aa", "best-practice"] }),
  );
  const bad = result.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
  for (const v of bad) problems.push(`${label}: axe ${v.id} (${v.impact}) x${v.nodes.length}`);
  const minor = result.violations.filter((v) => !bad.includes(v)).map((v) => v.id);
  console.log(
    `${label.padEnd(28)} overflow ${overflow}px, serious/critical ${bad.length}` +
      (minor.length ? `, minor: ${minor.join(" ")}` : ""),
  );
}

async function run(theme, width) {
  const ctx = await browser.newContext({ viewport: { width, height: 900 } });
  await ctx.addInitScript((t) => {
    localStorage.setItem("crt.v1.theme", JSON.stringify(t));
    localStorage.setItem("crt.v1.level", JSON.stringify("read"));
  }, theme);
  const page = await ctx.newPage();
  const tag = `${theme}-${width}`;
  page.on("pageerror", (e) => problems.push(`${tag}: pageerror ${e.message}`));
  page.on("console", (m) => {
    // The missing file below is requested on purpose; its 404 is expected.
    if (m.type() === "error" && !m.text().includes("404"))
      problems.push(`${tag}: console ${m.text()}`);
  });
  // Add one missing file to the index so the CRT-02 "skipped files" area is on screen too.
  await page.route("**/scenarios/index.json", async (route) => {
    const res = await route.fetch();
    const body = await res.json();
    body.scenarios.push("missing-on-purpose.json");
    await route.fulfill({ response: res, json: body });
  });

  await page.goto(BASE, { waitUntil: "networkidle" });
  if ((await page.evaluate(() => document.documentElement.dataset.theme)) !== theme)
    problems.push(`${tag}: theme not applied`);
  if ((await page.evaluate(() => document.documentElement.dataset.motion)) !== "static")
    problems.push(`${tag}: motion is not static by default`);
  await page.getByText("scenario file skipped").click();
  await page.getByText("missing-on-purpose.json").waitFor();

  // Keyboard: Tab from the top must reach the motion toggle, and Space must switch it.
  let reached = false;
  for (let i = 0; i < 25 && !reached; i++) {
    await page.keyboard.press("Tab");
    reached = await page.evaluate(
      () => document.activeElement?.getAttribute("aria-label") === "Animated background",
    );
  }
  if (!reached) problems.push(`${tag}: motion toggle not reachable by Tab`);
  else {
    await page.keyboard.press("Space");
    if ((await page.evaluate(() => document.documentElement.dataset.motion)) !== "animated")
      problems.push(`${tag}: Space did not switch the motion toggle`);
    await page.keyboard.press("Space");
  }
  await check(page, `${tag} start`);
  await page.screenshot({ path: `${OUT}/${tag}-start.png`, fullPage: true });

  // Review screen: mark a line, reject.
  await page.getByRole("button", { name: "Start a session" }).click();
  await page
    .getByRole("button", { name: /^Line 1 of / })
    .first()
    .click();
  await check(page, `${tag} review`);
  await page.screenshot({ path: `${OUT}/${tag}-review.png`, fullPage: true });
  await page.getByRole("button", { name: "Reject" }).click();
  await page.getByRole("button", { name: "Submit review" }).click();

  // Explain and fix.
  await page.getByLabel("Why?").fill("The first line looks wrong.");
  await page.getByRole("radio").first().check();
  await check(page, `${tag} explain`);
  await page.getByRole("button", { name: "Score it" }).click();
  await page.getByRole("heading", { name: /points$/ }).waitFor();
  await check(page, `${tag} feedback`);
  await page.screenshot({ path: `${OUT}/${tag}-feedback.png`, fullPage: true });

  // Report.
  await page.getByRole("button", { name: "End session" }).click();
  await page.getByRole("heading", { name: "Session report" }).waitFor();
  await check(page, `${tag} report`);
  await page.screenshot({ path: `${OUT}/${tag}-report.png`, fullPage: true });
  await ctx.close();
}

try {
  for (const theme of THEMES) for (const width of WIDTHS) await run(theme, width);
} catch (e) {
  problems.push(`run failed: ${e.message}`);
} finally {
  await browser.close();
  server?.kill();
}
if (problems.length) {
  console.error(`\nE2E: ${problems.length} problem(s)\n` + problems.join("\n"));
  process.exit(1);
}
console.log(`\nE2E: clean. Screenshots in ${OUT}`);
