import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
test("dashboard and journey form", async ({ page }) => {
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Journey overview" }),
  ).toBeVisible();
  const scan = await new AxeBuilder({ page }).analyze();
  expect(scan.violations).toEqual([]);
  await page.getByRole("button", { name: "Add journey" }).click();
  await page.getByLabel("Origin IATA").fill("LHR");
  await page.getByLabel("Destination IATA").fill("CDG");
  await page.getByLabel("Flight number").fill("BA 123");
  await page.getByLabel("Flight date").fill("2026-12-19");
  await page.getByLabel("Distance (km)").fill("344");
  await page.getByLabel("Arrival delay (minutes)").fill("190");
  await page.getByRole("button", { name: "Save journey" }).click();
  await expect(
    page.getByRole("heading", { name: "Journey workspace" }),
  ).toBeVisible();
});
test("mobile navigation", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.getByRole("button", { name: "Open navigation" }).click();
  await page.getByRole("button", { name: "Rights calculator" }).click();
  await expect(
    page.getByRole("heading", { name: "Assessment facts" }),
  ).toBeVisible();
});
test("scenario assessment and claim export", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Demo scenarios" }).click();
  await page.getByRole("button", { name: /Short-haul EU delay/ }).click();
  await expect(
    page.getByRole("heading", { name: "Assessment facts" }),
  ).toBeVisible();
  await page.getByText("Compare EU rule versions").click();
  await expect(page.getByText(/Informational simulation/)).toBeVisible();
  await page.getByRole("button", { name: "Claims", exact: true }).click();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export JSON" }).click();
  expect((await download).suggestedFilename()).toBe("claim-pack.json");
});
test("expense and deadline records persist", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Expenses", exact: true }).click();
  await page.getByLabel("Amount", { exact: true }).fill("12.50");
  await page.getByLabel("Date", { exact: true }).fill("2026-12-19");
  await page.getByLabel("Justification").fill("Meal during delay");
  await page.getByRole("button", { name: "Record expense" }).click();
  await expect(page.getByText(/EUR 12.50/)).toBeVisible();
  await page.getByRole("button", { name: "Deadlines", exact: true }).click();
  await page.getByLabel("Reminder title").fill("Review response");
  await page.getByLabel("Deadline date").fill("2027-01-15");
  await page.getByRole("button", { name: "Add reminder" }).click();
  await expect(page.getByText("Review response")).toBeVisible();
});
