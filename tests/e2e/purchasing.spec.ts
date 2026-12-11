import { expect, test } from "@playwright/test";
import { FACTORY, PURCHASING, signInAndWait } from "./support";

// أمين المستودع بيطلب ← المشتريات بتعمل أمر وبتبعته ← المستودع بيستلم على الأمر
test("purchase request → order → receipt on the order", async ({ browser }) => {
  const supplier = `مورد تجربة ${Date.now() % 100000}`;

  const store = await browser.newPage();
  await signInAndWait(store, FACTORY.phone, FACTORY.pin);
  await store.goto("/factory/raw/purchase/new");
  const showAll = store.getByRole("button", { name: "+ مادة ثانية مش ناقصة" });
  if (await showAll.isVisible()) await showAll.click();
  const flour = store.getByRole("listitem", { name: "طحين" }).first();
  const check = flour.getByRole("checkbox");
  if ((await check.getAttribute("aria-checked")) !== "true") await check.click();
  await flour.getByRole("radiogroup", { name: "وحدة طحين" }).getByRole("radio", { name: "كيلو", exact: true }).click();
  await flour.getByLabel("كمية طحين").fill("50");
  await flour.getByRole("button", { name: "عاجل؟" }).click();
  await store.getByRole("button", { name: /^ابعت للمشتريات/ }).click();
  await store.waitForURL(/\/factory\/raw\/purchase\?sent=1/);

  const buyer = await browser.newPage();
  await signInAndWait(buyer, PURCHASING.phone, PURCHASING.pin);
  await expect(buyer).toHaveURL(/\/purchasing/);
  await buyer.goto("/purchasing/requests");
  await buyer.getByRole("article").filter({ hasText: "طحين" }).first().getByRole("link", { name: "افتح الطلب" }).click();
  await buyer.getByRole("link", { name: "اعمل أمر شراء" }).click();
  await expect(buyer.getByRole("listitem", { name: "طحين" })).toBeVisible();
  await buyer.getByLabel("اسم المورد").fill(supplier);
  await buyer.getByRole("button", { name: "احفظ الأمر" }).click();
  await buyer.waitForURL(/\/purchasing\/orders\/[0-9a-f-]+\?saved=1/);
  await buyer.getByRole("button", { name: "ابعت للمورد" }).click();
  await expect(buyer.getByText("انبعت للمورد").first()).toBeVisible();

  await store.goto("/factory/raw/move");
  await store.getByRole("button", { name: new RegExp(supplier) }).click();
  await expect(store.getByText(/عم تستلم على PO-/)).toBeVisible();
  await expect(store.getByRole("listitem", { name: "طحين" }).getByLabel("كمية طحين")).not.toHaveValue("");
  await store.getByRole("button", { name: /^سجّل (ال)?استلام/ }).click();
  await expect(store.getByText("انحفظت الحركة")).toBeVisible();

  await buyer.reload();
  await expect(buyer.getByText("وصل كله").first()).toBeVisible();
  await buyer.goto("/purchasing/receipts");
  await expect(buyer.getByText(supplier).first()).toBeVisible();
});
