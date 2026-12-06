import { expect, test } from "@playwright/test";
import { BRANCH_DBQ, FACTORY, signInAndWait } from "./support";

// 6 ديسمبر: الفرع بيختار حروف مع طلبه، والمصنع بيشوفها (بدون كمية ولا ستوك)
test("a branch orders letters with its order and the factory sees them", async ({ page }) => {
  await signInAndWait(page, BRANCH_DBQ.phone, BRANCH_DBQ.pin);
  await page.goto("/order");
  await expect(page.getByRole("listitem", { name: "Carrot" })).toBeVisible();
  for (const item of await page.getByRole("listitem").all()) {
    const box = item.getByRole("textbox", { name: "كيكات" });
    if (await box.count()) await box.fill("0");
  }
  await page.getByRole("listitem", { name: "Flan" }).getByRole("textbox", { name: "كيكات" }).fill("1");
  const letters = page.getByRole("listitem", { name: "حروف" });
  for (const c of ["M", "K", "A"]) await letters.getByRole("button", { name: `حرف ${c}` }).click();
  await expect(letters.getByRole("button", { name: "حرف K" })).toHaveAttribute("aria-pressed", "true");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await page.getByRole("button", { name: "مراجعة الطلب" }).click();
  await expect(page.getByRole("dialog").getByText("A K M")).toBeVisible();
  await page.getByRole("button", { name: "إرسال الطلب للمصنع" }).click();
  await expect(page.getByText("انبعت طلبك للمصنع")).toBeVisible();
  await expect(page.getByRole("note", { name: "الحروف المطلوبة" }).first()).toContainText("A K M");

  await page.context().clearCookies();
  await signInAndWait(page, FACTORY.phone, FACTORY.pin);
  await page.goto("/factory/requests");
  const request = page.getByRole("listitem", { name: "طلب فرع دابوق" }).first();
  await expect(request.getByRole("note", { name: "الحروف المطلوبة" })).toContainText("A K M");
  await page.goto("/factory/today");
  await expect(page.getByRole("region", { name: "الحروف" })).toContainText("A K M");
});
