import { expect, test } from "@playwright/test";
import {
  ADMIN,
  BRANCH_DBQ,
  FACTORY,
  factoryTodayStock,
  lastWaste,
  setParLevels,
  signInAndWait,
  stockOf,
  updateAppSettings,
} from "./support";

test.describe.configure({ mode: "serial" });

let restorePar: () => Promise<void>;
test.beforeAll(async () => {
  // دابوق: الحد المطلوب Flan كيكتين بس، مشان الاقتراح يكون واضح
  restorePar = await setParLevels("DBQ", { Flan: 20 });
});
test.afterAll(async () => restorePar());

test("the storekeeper records today's production", async ({ page }) => {
  const before = await factoryTodayStock("Flan");
  await signInAndWait(page, FACTORY.phone, FACTORY.pin);
  await page.getByRole("link", { name: "تسجيل إنتاج" }).click();
  await expect(page.getByText(/اكتب الرقم \d على كل كيكة/)).toBeVisible();
  const flan = page.getByRole("listitem", { name: "Flan" });
  for (let i = 0; i < 3; i++) await flan.getByRole("button", { name: "زيد Flan" }).click();
  await page.getByRole("button", { name: "حفظ الإنتاج" }).click();
  await page
    .getByRole("dialog", { name: "راجع الإنتاج قبل الحفظ" })
    .getByRole("button", { name: /احفظ/ })
    .click();
  await expect(page.getByRole("status").filter({ hasText: "انحفظ الإنتاج" })).toBeVisible();
  expect(await factoryTodayStock("Flan")).toBe(before + 30);
});

test("part of the production can be frozen, and it shows as its own batch", async ({ page }) => {
  const fresh = await factoryTodayStock("Flan");
  const frozen = await factoryTodayStock("Flan", true);
  await signInAndWait(page, FACTORY.phone, FACTORY.pin);
  await page.getByRole("link", { name: "تسجيل إنتاج" }).click();
  const flan = page.getByRole("listitem", { name: "Flan" });
  await flan.getByRole("textbox", { name: "Flan", exact: true }).fill("5");
  await flan.getByRole("textbox", { name: "مفرّز Flan" }).fill("2");
  await expect(page.getByText(/منها 2 مفرّز ❄/)).toBeVisible();
  await page.getByRole("button", { name: "حفظ الإنتاج" }).click();
  await page
    .getByRole("dialog", { name: "راجع الإنتاج قبل الحفظ" })
    .getByRole("button", { name: /احفظ/ })
    .click();
  await expect(page.getByRole("status").filter({ hasText: "انحفظ الإنتاج" })).toBeVisible();
  expect(await factoryTodayStock("Flan")).toBe(fresh + 30);
  expect(await factoryTodayStock("Flan", true)).toBe(frozen + 20);

  // بجرد المصنع المفرّز سطر لحاله (❄ والتاريخ) جنب دفعة اليوم
  await page.goto("/count");
  const countFlan = page.getByRole("listitem", { name: "Flan" });
  await expect(countFlan.getByRole("textbox", { name: /^Flan ❄ / })).toBeVisible();
  await expect(countFlan.getByText("مفرّز (اليوم)")).toBeVisible();
});

test("the branch orders what is missing from par", async ({ page }) => {
  await signInAndWait(page, BRANCH_DBQ.phone, BRANCH_DBQ.pin);
  const flanStock = await stockOf("DBQ", "Flan");
  test.skip(flanStock >= 20, "Flan is already at par in this database");
  await page
    .getByRole("navigation", { name: "المهام" })
    .getByRole("link", { name: /^طلب اطلب كيك/ })
    .click();
  const flan = page.getByRole("listitem", { name: "Flan" });
  const cakes = flan.getByRole("textbox", { name: "كيكات" });
  await expect(cakes).not.toHaveValue("0");
  // نخليها كيكتين بالضبط، بالكتابة
  await cakes.fill("2");
  await page.getByRole("button", { name: "مراجعة الطلب" }).click();
  await expect(page.getByRole("dialog", { name: "راجع طلبك قبل الإرسال" })).toContainText("كيكتين");
  await page.getByRole("button", { name: "إرسال الطلب للمصنع" }).click();
  await expect(page.getByText("انبعت طلبك للمصنع")).toBeVisible();
  await expect(page.getByText("مرسل").first()).toBeVisible();
});

test("the dispatcher sends it from the oldest batch, and the branch receives one short", async ({ page }) => {
  await signInAndWait(page, FACTORY.phone, FACTORY.pin);
  await page.getByRole("link", { name: /طلبات الفروع/ }).click();
  await page
    .getByRole("listitem", { name: "طلب فرع دابوق" })
    .first()
    .getByRole("link", { name: "ابدأ الإخراج" })
    .click();
  await expect(page.getByRole("radio", { name: "فرع دابوق" })).toHaveAttribute("aria-checked", "true");
  const flan = page.getByRole("listitem", { name: "Flan" });
  await expect(flan.getByText("طلبوا: كيكتين")).toBeVisible();
  await page.getByRole("textbox", { name: "اسم السائق" }).fill("أبو محمد");
  await page.getByRole("button", { name: "تأكيد الإخراج" }).click();
  await expect(page.getByRole("heading", { name: "طلبات الفروع" })).toBeVisible();
  await expect(page.getByText("بالطريق").first()).toBeVisible();

  const before = await stockOf("DBQ", "Flan");
  await page.context().clearCookies();
  await signInAndWait(page, BRANCH_DBQ.phone, BRANCH_DBQ.pin);
  await page
    .getByRole("navigation", { name: "المهام" })
    .getByRole("link", { name: /استلام/ })
    .click();
  await page.getByRole("link", { name: "استلم الطلبية" }).first().click();
  const line = page.getByRole("listitem", { name: "Flan" });
  await expect(line.getByText("طلع: كيكتين")).toBeVisible();
  await line.getByRole("button", { name: "نقّص كيكة Flan" }).click();
  await expect(line.getByText("ناقص كيكة")).toBeVisible();
  await line.getByPlaceholder("مثلاً: وحدة وصلت مكسورة").fill("وحدة مكسورة");
  // من الكيكة اللي وصلت، قطعتين تالفات من التوصيل
  await line.getByRole("button", { name: "في تالف من التوصيل؟" }).click();
  await line.getByRole("button", { name: "زيد قطعة تالفة Flan" }).click();
  await line.getByRole("button", { name: "زيد قطعة تالفة Flan" }).click();
  const confirm = page.getByRole("button", { name: "تأكيد الاستلام" });
  await expect(confirm).toBeDisabled();
  await page.getByRole("checkbox", { name: /فحصت الباقي قدام السائق/ }).check();
  await confirm.click();
  await expect(page.getByText("انسجل الاستلام")).toBeVisible();
  // النواقص صنف صنف بعد الاستلام: طلع كيكتين ووصل كيكة
  const short = page.getByRole("table", { name: "النواقص" }).first();
  await expect(short.getByRole("row", { name: /Flan/ })).toContainText("كيكتين");
  await expect(short.getByRole("row", { name: /Flan/ })).toContainText("كيكة");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  expect(await stockOf("DBQ", "Flan")).toBe(before + 10 - 2);
  const waste = await lastWaste("DBQ");
  expect(waste).toMatchObject({
    qty_pieces: 2,
    reason: "broken",
    reason_note: "وصل تالف بالتوصيل · السائق: أبو محمد",
  });
});

test("half of the missing cake arrives later and the branch adds it to the same receipt", async ({
  page,
}) => {
  const before = await stockOf("DBQ", "Flan");
  await signInAndWait(page, BRANCH_DBQ.phone, BRANCH_DBQ.pin);
  await page.goto("/orders");
  const short = page.getByRole("table", { name: "النواقص" }).first();
  await short.getByRole("button", { name: "وصل الباقي من Flan" }).click();
  const dialog = page.getByRole("dialog", { name: /وصل الباقي: Flan/ });
  await expect(dialog.getByRole("textbox", { name: "Flan كيكات" })).toHaveValue("1");
  // أكثر من الناقص ممنوع
  await dialog.getByRole("textbox", { name: "Flan كيكات" }).fill("2");
  await dialog.getByRole("button", { name: "سجّل اللي وصل" }).click();
  await expect(dialog.getByRole("alert")).toBeVisible();
  // وصلت 5 قطع بس، والباقي 5 قطع
  await dialog.getByRole("textbox", { name: "Flan كيكات" }).fill("0");
  await dialog.getByRole("textbox", { name: "Flan قطع" }).fill("5");
  await dialog.getByRole("button", { name: "سجّل اللي وصل" }).click();
  await expect(dialog).toBeHidden();
  expect(await stockOf("DBQ", "Flan")).toBe(before + 5);
  await expect(short.getByRole("row", { name: /Flan/ })).toContainText("5 قطع");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});

test.describe("admin", () => {
  test.use({ viewport: { width: 1360, height: 900 }, isMobile: false, hasTouch: false });

  test("the admin sees the difference and settles it as waste", async ({ page }) => {
    await signInAndWait(page, ADMIN.phone, ADMIN.pin);
    await expect(page.getByText(/فرق استلام بـدابوق/).first()).toBeVisible();
    // "شوف" بيوصل على السطر اللي فيه المشكلة نفسه، ومعلّم
    await page
      .getByRole("link", { name: /فرق استلام بـدابوق/ })
      .first()
      .click();
    await expect(page).toHaveURL(/filter=diff&id=.*#r-/);
    const detail = page.getByRole("region", { name: "التفاصيل" });
    await expect(detail.locator("tr[data-focus]")).toContainText("Flan");
    await expect(detail).toContainText("وحدة مكسورة");
    const id = new URL(
      (await page.locator('a[aria-current="true"]').getAttribute("href"))!,
      page.url(),
    ).searchParams.get("id");
    await page.goto(`/admin/orders?filter=all&id=${id}`);
    const differences = detail.getByRole("region", { name: "فروقات الاستلام" });
    const decide = async (option: string, branch?: string) => {
      await differences.getByRole("button", { name: "قرّر على فرق Flan" }).click();
      const dialog = page.getByRole("dialog", { name: "فرق Flan" });
      await expect(dialog.getByRole("button", { name: "احفظ القرار" })).toBeDisabled();
      await dialog.getByRole("radio", { name: option }).click();
      if (branch) await dialog.getByRole("button", { name: branch }).click();
      await dialog.getByRole("button", { name: "احفظ القرار" }).click();
      await expect(dialog).toBeHidden();
    };
    const undo = async () => {
      await differences.getByRole("button", { name: "رجّع القرار على Flan" }).click();
      await expect(differences.getByRole("button", { name: "قرّر على فرق Flan" })).toBeVisible();
    };
    // ناقص 5 قطع. ما طلعت من المصنع: بترجع لستوكه، والرجوع عن القرار بيرجّع الستوك
    const factory = await stockOf("FAC", "Flan");
    await decide("ما طلعت من المصنع (نسيوها)");
    await expect(differences).toContainText("✓ ما طلعت من المصنع");
    expect(await stockOf("FAC", "Flan")).toBe(factory + 5);
    await undo();
    expect(await stockOf("FAC", "Flan")).toBe(factory);
    // استلمها فرع ثاني
    const jubeiha = await stockOf("JBH", "Flan");
    await decide("استلمها فرع ثاني", "الجبيهة");
    await expect(differences).toContainText("✓ استلمها الجبيهة");
    expect(await stockOf("JBH", "Flan")).toBe(jubeiha + 5);
    await undo();
    expect(await stockOf("JBH", "Flan")).toBe(jubeiha);

    // متابعة اليوم: نفس الفرق ومنها بينقرر كمان
    await page.goto("/admin/today");
    await expect(page.getByRole("heading", { name: "متابعة اليوم" })).toBeVisible();
    await expect(page.getByRole("row", { name: /Flan/ })).toContainText("وصل");
    expect((await page.request.get("/admin/export/day-follow")).status()).toBe(200);
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(page.getByRole("list", { name: "صنف صنف" })).toContainText("Flan");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    await page.setViewportSize({ width: 1360, height: 900 });

    await page.goto(`/admin/orders?filter=all&id=${id}`);
    await decide("انكسرت أو تلفت بالطريق");
    await expect(detail).toContainText("اعتُمد تالف");

    // الفرع طلع استلم الكيكتين: الأدمن بيصحح اللي وصل بسبب
    const stock = await stockOf("DBQ", "Flan");
    await detail.getByRole("button", { name: "صحّح اللي وصل من Flan" }).click();
    const fix = page.getByRole("dialog", { name: "صحّح الاستلام: Flan" });
    await fix.getByLabel("كيكات").fill("2");
    await fix.getByLabel("قطع").fill("0");
    await fix.getByRole("button", { name: "احفظ التصحيح" }).click();
    await expect(fix.getByRole("alert")).toContainText("اكتب السبب");
    await fix.getByLabel("السبب").fill("استلموا الكيكتين وسجلوا وحدة بالغلط");
    await fix.getByRole("button", { name: "احفظ التصحيح" }).click();
    await expect(fix).toBeHidden();
    await expect(detail).not.toContainText("اعتُمد تالف");
    // وصل 5 قطع بعدين (الاختبار اللي قبل)، فالتصحيح لكيكتين بيزيد 5
    expect(await stockOf("DBQ", "Flan")).toBe(stock + 5);

    await page.goto("/admin/factory");
    await expect(page.getByRole("heading", { name: "إنتاج اليوم مقابل الجرد" })).toBeVisible();
    await expect(page.getByRole("row", { name: /Flan/ }).first()).toBeVisible();

    for (const report of ["orders", "factory"]) {
      expect((await page.request.get(`/admin/export/${report}`)).status(), report).toBe(200);
    }
  });

  test("today's orders add up every branch for production, and print", async ({ page }) => {
    await signInAndWait(page, ADMIN.phone, ADMIN.pin);
    await page.goto("/admin/orders");
    await page.getByRole("link", { name: "مجموع طلبات اليوم (للإنتاج)" }).click();
    const table = page.getByRole("region", { name: "مجموع طلبات اليوم" });
    // افتراضياً اللي لسا ما طلع بس؛ طلب دابوق طلع بالاختبار اللي قبل
    await expect(table.getByRole("heading", { name: /الباقي من طلبات.*\(اليوم\)/ })).toBeVisible();
    // الطلب اللي طلع ما في طريقة يرجع يبين هون
    await expect(table.getByRole("link", { name: "كل طلبات اليوم" })).toHaveCount(0);
    await expect(table.getByText(/طلعت? وانشال/)).toBeVisible();
    expect((await page.request.get("/admin/export/orders-day")).status()).toBe(200);
    expect((await page.request.get("/admin/export/orders-day?all=1")).status()).toBe(200);
  });

  test("each branch and store has its own page with everything about it", async ({ page }) => {
    await signInAndWait(page, ADMIN.phone, ADMIN.pin);
    await page
      .getByRole("navigation", { name: "القائمة الرئيسية" })
      .getByRole("link", { name: "الفروع والمستودعات" })
      .click();
    await expect(page.getByRole("heading", { name: "الفروع والمستودعات" })).toBeVisible();
    await page.getByRole("link", { name: "دابوق", exact: true }).click();
    await expect(page.getByRole("heading", { name: "فرع دابوق" })).toBeVisible();
    for (const section of [
      "الستوك والحدود",
      "الطلبات والإخراج (آخر 7 أيام)",
      "آخر الجرودات",
      "التالف هالأسبوع",
      "الموظفين",
    ]) {
      await expect(page.getByRole("region", { name: section })).toBeVisible();
    }
    await expect(page.getByRole("region", { name: "الموظفين" })).toContainText(BRANCH_DBQ.name);
    // حد اليوم وحد بكرا (مش "المطلوب" القديم)
    const stockTable = page.getByRole("region", { name: "الستوك والحدود" });
    await expect(stockTable.getByRole("columnheader", { name: /أدنى اليوم/ })).toBeVisible();
    await expect(stockTable.getByRole("columnheader", { name: /أدنى بكرا/ })).toBeVisible();
    await expect(stockTable.getByRole("columnheader", { name: "المطلوب" })).toHaveCount(0);
    await page.goto("/admin/locations");
    await page.getByRole("link", { name: "مستودع التغليف" }).click();
    await expect(page.getByRole("region", { name: "مواد التغليف" })).toContainText("Cake Box");
  });

  test("the admin edits par levels in settings", async ({ page }) => {
    await signInAndWait(page, ADMIN.phone, ADMIN.pin);
    await page.goto("/admin/settings?tab=par");
    await page.getByRole("navigation", { name: "الموقع" }).getByRole("link", { name: "فرع دابوق" }).click();
    const field = page.getByRole("textbox", { name: "الحد المطلوب لـ Flan بـدابوق" });
    await expect(field).toHaveValue("2");
    await field.fill("3");
    await field.press("Enter");
    await expect(page.getByRole("status").filter({ hasText: "انحفظ" })).toBeVisible();
    await page.reload();
    await expect(page.getByRole("textbox", { name: "الحد المطلوب لـ Flan بـدابوق" })).toHaveValue("3");
  });
});

test("when the factory sends whole cakes only, the pieces box disappears", async ({ page }) => {
  const restore = await updateAppSettings({ factory_loose_pieces_enabled: false });
  try {
    await signInAndWait(page, BRANCH_DBQ.phone, BRANCH_DBQ.pin);
    await page.goto("/order");
    const flan = page.getByRole("listitem", { name: "Flan" });
    await expect(flan.getByRole("button", { name: "زيد كيكة Flan" })).toBeVisible();
    await expect(flan.getByRole("button", { name: "زيد قطعة Flan" })).toHaveCount(0);
    // الأصناف اللي قطع بس بتضل بالقطعة
    await expect(page.getByRole("button", { name: "زيد قطعة Tiramisu" })).toBeVisible();
  } finally {
    await restore();
  }
});
