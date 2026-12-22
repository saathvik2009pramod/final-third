import { test, expect } from "@playwright/test";
test("menu, training, movement, offline and settings", async ({ page }) => {
  await page.goto("/");
  await expect(
    page.getByRole("button", { name: "Play With Friends" }),
  ).toBeVisible();
  await page.screenshot({ path: "docs/screenshots/menu.png" });
  await page.getByRole("button", { name: "Training Find your rhythm" }).click();
  await page.getByRole("button", { name: "Shooting", exact: true }).click();
  await expect(page.locator("#clock")).toHaveText("TRAINING");
  await page.keyboard.down("KeyK");
  await page.waitForTimeout(550);
  await page.keyboard.up("KeyK");
  await expect(page.locator("#event")).toContainText(/SHOT|GOAL|SAVE/, {
    timeout: 3000,
  });
  await page.screenshot({ path: "docs/screenshots/training.png" });
  await page.locator("#pause").click();
  await page.getByRole("button", { name: "Leave match" }).click();
  await page.getByRole("button", { name: "Play vs AI" }).click();
  await page.getByRole("button", { name: "Kick off" }).click();
  await expect(page.locator("#score")).toHaveText("0 : 0");
  await page.keyboard.down("KeyD");
  await page.waitForTimeout(800);
  await page.keyboard.up("KeyD");
  await expect(page.locator("#clock")).not.toHaveText("4:00", {
    timeout: 6000,
  });
  await page.screenshot({ path: "docs/screenshots/match.png" });
  await page.locator("#pause").click();
  await page.getByRole("button", { name: "Settings" }).click();
  await page.locator("#quality").selectOption("low");
  await expect(page.locator("#quality")).toHaveValue("low");
  await page.screenshot({ path: "docs/screenshots/settings.png" });
});
test("two independent browsers join a real invite and see shared state", async ({
  browser,
}) => {
  const a = await browser.newContext({
      viewport: { width: 1100, height: 720 },
    }),
    b = await browser.newContext({ viewport: { width: 1100, height: 720 } });
  for (const ctx of [a, b])
    await ctx.addInitScript(() =>
      localStorage.setItem("ft-settings", JSON.stringify({ quality: "low" })),
    );
  const p = await a.newPage(),
    q = await b.newPage();
  await p.goto("/");
  await p.getByRole("button", { name: "Play With Friends" }).click();
  await p.locator("#nickname").fill("Host");
  await p.getByRole("button", { name: "Create private room" }).click();
  await expect(p.getByText("ROOM CODE")).toBeVisible({ timeout: 20000 });
  await q.goto(p.url());
  await expect(q.getByText("ROOM CODE")).toBeVisible({ timeout: 20000 });
  await expect(p.getByText("Guest", { exact: false }).first()).toBeVisible();
  await p.screenshot({ path: "docs/screenshots/lobby.png" });
  await p.locator("#length").selectOption("120");
  await expect(q.locator("#length")).toHaveValue("120");
  await p.getByRole("button", { name: "Ready", exact: true }).click();
  await q.getByRole("button", { name: "Ready", exact: true }).click();
  await p.getByRole("button", { name: "Start match" }).click();
  await expect(p.locator("#score")).toHaveText("0 : 0");
  await expect(q.locator("#score")).toHaveText("0 : 0");
  await p.keyboard.down("KeyD");
  await p.waitForTimeout(400);
  await p.keyboard.up("KeyD");
  await expect(q.locator("#clock")).not.toHaveText("2:00", { timeout: 12000 });
  await p.screenshot({ path: "docs/screenshots/online.png", timeout: 30000 });
  await expect(p.getByRole("heading", { name: "Full time" })).toBeVisible({
    timeout: 155000,
  });
  await expect(q.getByRole("heading", { name: "Full time" })).toBeVisible({
    timeout: 30000,
  });
  expect(await p.locator(".result-score").textContent()).toEqual(
    await q.locator(".result-score").textContent(),
  );
  await p.screenshot({ path: "docs/screenshots/results.png", timeout: 30000 });
  await p.getByRole("button", { name: "Play rematch" }).click();
  await q.getByRole("button", { name: "Play rematch" }).click();
  await expect(p.locator("#score")).toHaveText("0 : 0", { timeout: 15000 });
  await expect(q.locator("#score")).toHaveText("0 : 0", { timeout: 15000 });
  await a.close();
  await b.close();
});

test("offline fallback on failed socket", async ({ page }) => {
  await page.routeWebSocket("ws://127.0.0.1:2567/**", (ws) => ws.close());
  await page.goto("/");
  await page.getByRole("button", { name: "Quick Play" }).click();
  await page.getByRole("button", { name: "Play offline" }).click();
  await page.getByRole("button", { name: "Kick off" }).click();
  await expect(page.locator("#score")).toHaveText("0 : 0");
});

test("complete offline match, pause, statistics and rematch", async ({
  page,
}) => {
  await page.addInitScript(() =>
    localStorage.setItem("ft-settings", JSON.stringify({ quality: "low" })),
  );
  await page.goto("/");
  await page.getByRole("button", { name: "Play vs AI" }).click();
  await page.locator("#duration").selectOption("120");
  await page.getByRole("button", { name: "Kick off" }).click();
  await expect(page.locator("#score")).toHaveText("0 : 0");
  await expect(page.locator("#clock")).not.toHaveText("2:00", {
    timeout: 10000,
  });
  await page.keyboard.down("KeyK");
  await page.waitForTimeout(600);
  await page.keyboard.up("KeyK");
  await page.locator("#pause").click();
  const clock = await page.locator("#clock").textContent();
  await page.waitForTimeout(1400);
  expect(await page.locator("#clock").textContent()).toBe(clock);
  await page.getByRole("button", { name: "Resume" }).click();
  await page.waitForTimeout(2000);
  const fps = await page.locator("body").getAttribute("data-fps");
  console.log("Headless software-rendered low preset sampled FPS:", fps);
  await expect(page.getByRole("heading", { name: "Full time" })).toBeVisible({
    timeout: 180000,
  });
  await expect(page.getByText("Pass completion")).toBeVisible();
  await page.screenshot({ path: "docs/screenshots/offline-results.png" });
  await page.getByRole("button", { name: "Play rematch" }).click();
  await expect(page.locator("#score")).toHaveText("0 : 0");
});

test("Software 3D renderer starts the same offline game", async ({ page }) => {
  await page.goto("/?renderer=software");
  await expect(page.locator("body")).toHaveAttribute(
    "data-renderer",
    "software3d",
  );
  await page.getByRole("button", { name: "Play vs AI" }).click();
  await page.getByRole("button", { name: "Kick off" }).click();
  await expect(page.locator("#score")).toHaveText("0 : 0");
});
