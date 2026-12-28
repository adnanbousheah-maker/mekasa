import { expect, test } from "@playwright/test";
import {
  BRANCH_DBQ,
  BRANCH_JBH,
  FACTORY,
  MANAGER,
  serviceClient,
  signInAndWait,
  updateAppSettings,
} from "./support";

// 22 نوفمبر: التطليع بدون ستوك، الطلب على دفعتين، وتقرير مسؤول المصنع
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

test("the general manager allows dispatching without stock", async ({ browser }) => {
  const restore = await updateAppSettings({ factory_dispatch_without_stock: false });
  const page = await browser.newPage({ viewport: { width: 1360, height: 900 } });
  try {
    await signInAndWait(page, MANAGER.phone, MANAGER.pin);
    await page.goto("/admin/orders");
    const section = page.getByRole("region", { name: "التطليع بدون ستوك" });
    await section.getByRole("switch", { name: "المصنع بيطلّع حتى لو ما في ستوك" }).click();
    await expect(section.getByText("مسموح")).toBeVisible();
    await expect
      .poll(
        async () => (await db.from("app_settings").select("factory_dispatch_without_stock").single()).data,
      )
      .toEqual({ factory_dispatch_without_stock: true });
  } finally {
    await page.close();
    await restore();
  }
});

test("an order goes out in two parts, the second from today's batch without stock", async ({ page }) => {
  const restore = await updateAppSettings({ factory_dispatch_without_stock: true });
  try {
    // الجبيهة بتطلب 3 كيكات Latte
    await signInAndWait(page, BRANCH_JBH.phone, BRANCH_JBH.pin);
    await page.goto("/order");
    for (const item of await page.getByRole("listitem").all()) {
      const box = item.getByRole("textbox", { name: "كيكات" });
      if (await box.count()) await box.fill("0");
    }
    await page.getByRole("listitem", { name: "Latte" }).getByRole("textbox", { name: "كيكات" }).fill("3");
    await page.getByRole("button", { name: "مراجعة الطلب" }).click();
    await page.getByRole("button", { name: "إرسال الطلب للمصنع" }).click();
    await expect(page.getByText("انبعت طلبك للمصنع")).toBeVisible();

    // المصنع بيطلّع كيكة وحدة، والباقي بيضل مفتوح
    await page.context().clearCookies();
    await signInAndWait(page, FACTORY.phone, FACTORY.pin);
    await page.goto("/factory/requests");
    const request = page.getByRole("listitem", { name: "طلب فرع الجبيهة" }).first();
    await request.getByRole("link", { name: "ابدأ الإخراج" }).click();
    await page.getByRole("listitem", { name: "Latte" }).getByRole("textbox", { name: "كيكات" }).fill("1");
    const keepOpen = page.getByRole("checkbox", { name: "الباقي من الطلب رح يطلع بدفعة ثانية اليوم" });
    await expect(keepOpen).toBeChecked();
    await page.getByRole("button", { name: "تأكيد الإخراج" }).click();
    await expect(page.getByRole("heading", { name: "طلبات الفروع" })).toBeVisible();

    const open = page.getByRole("listitem", { name: "طلب فرع الجبيهة" }).first();
    await expect(open.getByText("طلع جزء · الباقي")).toBeVisible();
    const shortages = open.getByRole("table", { name: "نواقص طلب الجبيهة" });
    await expect(shortages.getByRole("row", { name: /Latte/ })).toContainText("كيكتين");
    // الفرع بيشوف النواقص لحالها بطلبياتي، بدون ما يفتح الطلب (26 ديسمبر)
    await page.context().clearCookies();
    await signInAndWait(page, BRANCH_JBH.phone, BRANCH_JBH.pin);
    await page.goto("/orders");
    await expect(page.getByText("نواقص الطلبية: صنف").first()).toBeVisible();
    const missing = page.getByRole("list", { name: "نواقص الطلبية" }).first();
    await expect(missing.getByRole("listitem").filter({ hasText: "Latte" })).toContainText("ناقص كيكتين");
    // وبالرئيسية (27 ديسمبر)
    await page.goto("/");
    await expect(page.getByRole("link", { name: /نواقص طلبية اليوم: .*Latte/ })).toHaveAttribute(
      "href",
      "/orders",
    );
    await page.goto("/orders");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    await page.context().clearCookies();
    await signInAndWait(page, FACTORY.phone, FACTORY.pin);
    // خطة الإنتاج اليومي: الحد الأدنى + النواقص، وورقة السائق فيها النواقص
    await page.goto("/");
    await page.getByRole("link", { name: /خطة الإنتاج اليومي/ }).click();
    const plan = page.getByRole("table", { name: "المطلوب إنتاجه" });
    await expect(plan.getByRole("row", { name: /^Latte/ })).toBeVisible();
    await expect(page.getByRole("listitem", { name: "نواقص الجبيهة" })).toContainText("Latte");
    await expect(plan.getByRole("columnheader", { name: "المتبقي" })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    await page.goto("/factory/sheets");
    await expect(
      page
        .getByRole("article", { name: "ورقة إخراج فرع الجبيهة" })
        .getByRole("region", { name: "نواقص الطلبية" })
        .first(),
    ).toContainText("Latte");
    await page.goto("/factory/requests");

    await open.getByRole("link", { name: "طلّع الباقي" }).click();
    await expect(
      page.getByRole("listitem", { name: "Latte" }).getByRole("textbox", { name: "كيكات" }),
    ).toHaveValue("2");
    await page.getByRole("button", { name: "تأكيد الإخراج" }).click();
    await expect(page.getByRole("heading", { name: "طلبات الفروع" })).toBeVisible();
    await expect(page.getByRole("listitem", { name: "طلب فرع الجبيهة" })).toHaveCount(0);

    // الفرع بيستلم كل دفعة لحالها (2 ديسمبر: الدفعة الثانية ما كان إلها زر استلام)
    await page.context().clearCookies();
    await signInAndWait(page, BRANCH_JBH.phone, BRANCH_JBH.pin);
    await page.goto("/orders");
    await expect(page.getByRole("link", { name: "استلم الدفعة 1" }).first()).toBeVisible();
    await expect(page.getByRole("link", { name: "استلم الدفعة 2" }).first()).toBeVisible();
  } finally {
    await restore();
  }
});

test("the management sees the same production plan, with Excel", async ({ browser }) => {
  // حد أدنى للمصنع، فالخطة ما بتعتمد على ساعة التشغيل (النواقص قبل 10 الصبح غير بعدها)
  const { data: factory } = await db.from("locations").select("id").eq("code", "FAC").single();
  const { data: latte } = await db.from("products").select("id").eq("name_en", "Latte").single();
  const level = { location_id: factory!.id, product_id: latte!.id };
  const { error } = await db.from("par_levels").upsert({ ...level, par_pieces: 0, min_pieces: 5000 });
  if (error) throw error;
  const page = await browser.newPage({ viewport: { width: 1360, height: 900 } });
  try {
    await signInAndWait(page, MANAGER.phone, MANAGER.pin);
    await page.goto("/admin/plan");
    const plan = page.getByRole("table", { name: "المطلوب إنتاجه" });
    await expect(plan.getByRole("row", { name: /^Latte/ })).toContainText("500 كيكة");
    const download = page.waitForEvent("download");
    await page.getByRole("link", { name: "Excel" }).click();
    expect((await download).suggestedFilename()).toMatch(/^mekasa-plan-\d{4}-\d{2}-\d{2}\.xlsx$/);
  } finally {
    await db.from("par_levels").delete().match(level);
    await page.close();
  }
});

test("the daily round can add an item the branch did not order", async ({ page }) => {
  await signInAndWait(page, BRANCH_DBQ.phone, BRANCH_DBQ.pin);
  await page.goto("/order");
  await expect(page.getByRole("listitem", { name: "Carrot" })).toBeVisible();
  for (const item of await page.getByRole("listitem").all()) {
    const box = item.getByRole("textbox", { name: "كيكات" });
    if (await box.count()) await box.fill("0");
  }
  await page.getByRole("listitem", { name: "Latte" }).getByRole("textbox", { name: "كيكات" }).fill("1");
  await page.getByRole("button", { name: "مراجعة الطلب" }).click();
  await page.getByRole("button", { name: "إرسال الطلب للمصنع" }).click();
  await expect(page.getByText("انبعت طلبك للمصنع")).toBeVisible();

  const restore = await updateAppSettings({ factory_dispatch_without_stock: true });
  try {
    await page.context().clearCookies();
    await signInAndWait(page, FACTORY.phone, FACTORY.pin);
    await page.goto("/factory/round");
    // طلب دابوق الجديد (Latte بس) آخر واحد
    const branch = page.getByRole("listitem", { name: "توزيع فرع دابوق" }).last();
    await branch.getByRole("button", { name: /أضف صنف ما انطلب/ }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Carrot" }).click();
    await expect(branch.getByText("ما انطلب", { exact: true })).toBeVisible();
    await branch.getByRole("button", { name: "زيد كيكة Carrot لـدابوق" }).click();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    await page.getByRole("button", { name: /^طلّع/ }).click();
    await page
      .getByRole("dialog", { name: "متأكد بدك تطلّع؟" })
      .getByRole("button", { name: "أكيد، طلّع" })
      .click();
    await expect(page.getByRole("heading", { name: "طلبات الفروع" })).toBeVisible();

    const { data } = await db
      .from("dispatch_lines")
      .select("qty_pieces, products!inner(name_en)")
      .eq("products.name_en", "Carrot")
      .is("request_line_id", null);
    expect(data?.some((l) => l.qty_pieces === 10)).toBe(true);
  } finally {
    await restore();
  }
});

test("the factory manager sees the factory report and a count's differences", async ({ page }) => {
  const id = await staffId(FACTORY.phone);
  await db.from("staff_roles").insert({ staff_id: id, role: "factory_manager" });
  try {
    await signInAndWait(page, FACTORY.phone, FACTORY.pin);
    await page.getByRole("link", { name: "تقرير المصنع" }).click();
    await expect(page.getByRole("heading", { name: "تقرير المصنع" })).toBeVisible();
    await expect(page.getByRole("region", { name: "المؤشرات" }).getByText("الإنتاج")).toBeVisible();
    await expect(page.getByRole("heading", { name: "آخر الجرودات" })).toBeVisible();
    const first = page.getByRole("link", { name: /كيك/ }).first();
    if (await first.count()) {
      await first.click();
      await expect(page.getByRole("heading", { name: "جرد المصنع" })).toBeVisible();
      // نفس جدول الإدارة، قراءة بس
      await expect(page.getByRole("columnheader", { name: "الفرق" })).toBeVisible();
      await expect(page.getByRole("button", { name: "تعديل الأرقام" })).toHaveCount(0);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  } finally {
    await db.from("staff_roles").delete().eq("staff_id", id).eq("role", "factory_manager");
  }
});

test("the factory manager sends a whole order with one tap, and the branch can receive it", async ({
  page,
}) => {
  const id = await staffId(FACTORY.phone);
  await db.from("staff_roles").insert({ staff_id: id, role: "factory_manager" });
  // المصنع بيطلّع حتى لو ستوكه ما بيكفي (الناقص على دفعة اليوم)
  await db.from("app_settings").update({ factory_dispatch_without_stock: true }).eq("id", true);
  try {
    await signInAndWait(page, BRANCH_JBH.phone, BRANCH_JBH.pin);
    await page.goto("/order");
    for (const item of await page.getByRole("listitem").all()) {
      const box = item.getByRole("textbox", { name: "كيكات" });
      if (await box.count()) await box.fill("0");
    }
    await page.getByRole("listitem", { name: "Flan" }).getByRole("textbox", { name: "كيكات" }).fill("2");
    await page.getByRole("button", { name: "مراجعة الطلب" }).click();
    await page.getByRole("button", { name: "إرسال الطلب للمصنع" }).click();
    await expect(page.getByText("انبعت طلبك للمصنع")).toBeVisible();

    await page.context().clearCookies();
    await signInAndWait(page, FACTORY.phone, FACTORY.pin);
    await page.goto("/factory/requests");
    const request = page.getByRole("listitem", { name: "طلب فرع الجبيهة" }).first();
    await request.getByRole("button", { name: "تم إخراج الطلبية" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "أيوا، طلعت" }).click();
    await expect(page.getByRole("listitem", { name: "طلب فرع الجبيهة" })).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);

    // الفرع بيشوف "استلم" فوراً
    await page.context().clearCookies();
    await signInAndWait(page, BRANCH_JBH.phone, BRANCH_JBH.pin);
    await page.goto("/orders");
    await expect(page.getByRole("link", { name: "استلم الطلبية" }).first()).toBeVisible();
  } finally {
    await db.from("app_settings").update({ factory_dispatch_without_stock: false }).eq("id", true);
    await db.from("staff_roles").delete().eq("staff_id", id).eq("role", "factory_manager");
  }
});
