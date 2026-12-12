import { expect, test } from "@playwright/test";
import { FACTORY, PURCHASING, signInAndWait } from "./support";

// المشتريات بتسجّل شو اشترت بالسعر ← المستودع بيستلم على الشراء ← الشراء "وصل كله"
test("purchase with price → storekeeper receives on it", async ({ browser }) => {
  const buyer = await browser.newPage();
  await signInAndWait(buyer, PURCHASING.phone, PURCHASING.pin);
  await expect(buyer).toHaveURL(/\/purchasing/);
  await buyer.getByRole("link", { name: "+ سجّل شراء" }).click();
  await buyer.getByRole("button", { name: "+ اختار المادة" }).click();
  await buyer.getByLabel("دوّر على مادة").fill("طحين");
  await buyer.getByRole("dialog").getByRole("button", { name: /طحين/ }).first().click();
  const flour = buyer.getByRole("listitem", { name: /طحين/ }).first();
  await flour.getByRole("radio", { name: "كيلو", exact: true }).click();
  await flour.getByRole("textbox", { name: /^كمية/ }).fill("50");
  await expect(buyer.getByRole("button", { name: "اكتب سعر كل مادة" })).toBeDisabled();
  await flour.getByRole("textbox", { name: /^سعر/ }).fill("0.75");
  await expect(buyer.getByText("المجموع 37.500 د.أ")).toBeVisible();
  await buyer.getByRole("button", { name: "سجّل الشراء" }).click();
  await buyer.waitForURL(/\/purchasing\/orders\/[0-9a-f-]+\?saved=1/);
  await expect(buyer.getByText("بانتظار الاستلام").first()).toBeVisible();

  const store = await browser.newPage();
  await signInAndWait(store, FACTORY.phone, FACTORY.pin);
  await store.goto("/factory/raw/move");
  await store.getByRole("region", { name: "مشتريات جاية" }).getByRole("button").first().click();
  await expect(store.getByText(/عم تستلم على شراء/)).toBeVisible();
  await expect(store.getByRole("listitem", { name: /طحين/ }).getByLabel(/كمية/).first()).not.toHaveValue("");
  await store.getByRole("button", { name: /^سجّل (ال)?استلام/ }).click();
  await expect(store.getByText("انحفظت الحركة")).toBeVisible();

  await buyer.reload();
  await expect(buyer.getByText("وصل كله").first()).toBeVisible();
});
