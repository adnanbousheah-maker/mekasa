import { expect, test } from "@playwright/test";
import { ADMIN, BRANCH_JBH, FACTORY, factoryTodayStock, serviceClient, signInAndWait } from "./support";

// 15 ديسمبر: أزرار بدل التصليح اليدوي (إلغاء إنتاج، إخراج ما انستلم، جرد)
test.describe.configure({ mode: "serial" });

const db = serviceClient();
const staffId = async (phone: string) =>
  (
    await db
      .from("staff")
      .select("id")
      .eq("phone", `962${phone.slice(1)}`)
      .single()
  ).data!.id;

test("the storekeeper cancels a production record they saved by mistake", async ({ page }) => {
  const before = await factoryTodayStock("Carrot");
  await signInAndWait(page, FACTORY.phone, FACTORY.pin);
  await page.goto("/factory/production");
  await page
    .getByRole("listitem", { name: "Carrot" })
    .getByRole("textbox", { name: "Carrot", exact: true })
    .fill("2");
  await page.getByRole("button", { name: "حفظ الإنتاج" }).click();
  await page
    .getByRole("dialog", { name: "راجع الإنتاج قبل الحفظ" })
    .getByRole("button", { name: /احفظ/ })
    .click();
  await expect(page.getByRole("status").filter({ hasText: "انحفظ الإنتاج" })).toBeVisible();
  expect(await factoryTodayStock("Carrot")).toBe(before + 20);

  const today = page.getByRole("region", { name: "تسجيلات اليوم" });
  const voided = today.getByText("ملغي", { exact: true });
  const voidedBefore = await voided.count();
  await today.getByRole("button", { name: "الغِ هالتسجيل" }).last().click();
  await page
    .getByRole("dialog", { name: "إلغاء تسجيل الإنتاج" })
    .getByRole("button", { name: "الغِه" })
    .click();
  await expect(voided).toHaveCount(voidedBefore + 1);
  expect(await factoryTodayStock("Carrot")).toBe(before);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});

test("the factory manager cancels a dispatch that did not leave, and the order comes back", async ({
  page,
}) => {
  const id = await staffId(FACTORY.phone);
  await db.from("staff_roles").insert({ staff_id: id, role: "factory_manager" });
  await db.from("app_settings").update({ factory_dispatch_without_stock: true }).eq("id", true);
  try {
    await signInAndWait(page, BRANCH_JBH.phone, BRANCH_JBH.pin);
    await page.goto("/order");
    for (const item of await page.getByRole("listitem").all()) {
      const box = item.getByRole("textbox", { name: "كيكات" });
      if (await box.count()) await box.fill("0");
    }
    await page.getByRole("listitem", { name: "Latte" }).getByRole("textbox", { name: "كيكات" }).fill("1");
    await page.getByRole("button", { name: "مراجعة الطلب" }).click();
    await page.getByRole("button", { name: "إرسال الطلب للمصنع" }).click();
    await expect(page.getByText("انبعت طلبك للمصنع")).toBeVisible();

    await page.context().clearCookies();
    await signInAndWait(page, FACTORY.phone, FACTORY.pin);
    await page.goto("/factory/requests");
    const requests = page.getByRole("listitem", { name: "طلب فرع الجبيهة" });
    await expect(requests.first()).toBeVisible();
    const before = await requests.count();
    await requests.first().getByRole("button", { name: "تم إخراج الطلبية" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "أيوا، طلعت" }).click();
    await expect(requests).toHaveCount(before - 1);

    await page.getByRole("button", { name: "الغِ الإخراج" }).first().click();
    const dialog = page.getByRole("dialog", { name: "إلغاء الإخراج" });
    await expect(dialog.getByRole("button", { name: "الغِه" })).toBeDisabled();
    await dialog.getByRole("textbox", { name: "السبب" }).fill("السيارة ما إجت");
    await dialog.getByRole("button", { name: "الغِه" }).click();
    await expect(requests).toHaveCount(before);

    const { data: voids } = await db
      .from("document_voids")
      .select("reason, document_id")
      .eq("kind", "dispatch")
      .order("voided_at", { ascending: false })
      .limit(1);
    expect(voids?.[0]?.reason).toBe("السيارة ما إجت");

    // لوحة الإدارة بتعرضه ملغي مع السبب
    await page.context().clearCookies();
    await page.setViewportSize({ width: 1280, height: 900 });
    await signInAndWait(page, ADMIN.phone, ADMIN.pin);
    await page.goto(`/admin/orders?id=${voids![0]!.document_id}`);
    await expect(page.getByText("انلغى الإخراج")).toBeVisible();
    await expect(page.getByText("السبب: السيارة ما إجت")).toBeVisible();
  } finally {
    await db.from("app_settings").update({ factory_dispatch_without_stock: false }).eq("id", true);
    await db.from("staff_roles").delete().eq("staff_id", id).eq("role", "factory_manager");
  }
});

test("the admin cancels a count that was done twice", async ({ page }) => {
  // جرد مؤكد (مش افتتاحي) إله جرد بعده بنفس الموقع، فالستوك الحالي ما بيتغير
  const { data: counts } = await db
    .from("stock_counts")
    .select("id, location_id, scope, started_at")
    .eq("status", "confirmed")
    .eq("is_opening", false)
    .order("started_at");
  const target = (counts ?? []).find((c) =>
    (counts ?? []).some(
      (x) => x.location_id === c.location_id && x.scope === c.scope && x.started_at > c.started_at,
    ),
  );
  test.skip(!target, "no count with a later count to cancel");

  await page.setViewportSize({ width: 1280, height: 900 });
  await signInAndWait(page, ADMIN.phone, ADMIN.pin);
  await page.goto(`/admin/counts/${target!.id}`);
  await page.getByRole("button", { name: "الغِ الجرد" }).click();
  const dialog = page.getByRole("dialog", { name: "إلغاء الجرد" });
  await dialog.getByRole("textbox", { name: "السبب" }).fill("جرد مكرر");
  await dialog.getByRole("button", { name: "الغِه" }).click();
  await expect(page.getByText("هالجرد انلغى")).toBeVisible();
  await expect(page.getByText("السبب: جرد مكرر")).toBeVisible();
  await expect(page.getByRole("button", { name: "الغِ الجرد" })).toHaveCount(0);
});

test("the admin cancels a waste record, and the stock comes back", async ({ page }) => {
  // 18 ديسمبر: تالف بفرع (مش من التوصيل) انسجل بالغلط
  const { data: wastes } = await db
    .from("waste_records")
    .select("id, location_id, product_id, qty_pieces, location:locations(kind)")
    .is("batch_id", null)
    .order("occurred_at", { ascending: false });
  const { data: linked } = await db
    .from("receipt_lines")
    .select("damage_waste_id")
    .not("damage_waste_id", "is", null);
  const { data: voided } = await db.from("waste_voids").select("waste_record_id");
  const skip = new Set([
    ...(linked ?? []).map((l) => l.damage_waste_id),
    ...(voided ?? []).map((v) => v.waste_record_id),
  ]);
  const target = (wastes ?? []).find((w) => !skip.has(w.id) && w.location?.kind === "branch");
  test.skip(!target, "no branch waste to cancel");
  const stock = async () =>
    (
      await db
        .from("stock_movements")
        .select("qty_pieces")
        .eq("location_id", target!.location_id)
        .eq("product_id", target!.product_id)
    ).data!.reduce((s, m) => s + m.qty_pieces, 0);
  const before = await stock();

  await page.setViewportSize({ width: 1280, height: 900 });
  await signInAndWait(page, ADMIN.phone, ADMIN.pin);
  await page.goto("/admin/waste?range=month");
  const dialog = page.getByRole("dialog", { name: "إلغاء التالف" });
  const row = page.locator(`tr:has(a[href="/admin/waste/photo/${target!.id}"])`);
  await row.getByRole("button", { name: "إلغاء" }).click();
  await dialog.getByRole("textbox", { name: "السبب" }).fill("انسجل بالغلط");
  await dialog.getByRole("button", { name: "الغِه" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(row).toHaveCount(0);
  expect(await stock()).toBe(before + (target!.qty_pieces ?? 0));
});
