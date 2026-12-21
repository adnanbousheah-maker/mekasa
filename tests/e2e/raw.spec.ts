import ExcelJS from "exceljs";
import { expect, test } from "@playwright/test";
import { ADMIN, BRANCH, FACTORY, serviceClient, signInAndWait } from "./support";

test("the storekeeper receives two materials from one supplier, and counts every day", async ({ page }) => {
  await signInAndWait(page, FACTORY.phone, FACTORY.pin);
  await page.getByRole("link", { name: "استلام مواد من مورد" }).click();
  await expect(page.getByRole("heading", { name: "استلام من مورد" })).toBeVisible();
  // الصرف انسكّر (اجتماع 20 نوفمبر)
  await expect(page.getByRole("radio", { name: "صرف للإنتاج" })).toHaveCount(0);

  await page.getByRole("button", { name: "+ اختار المادة" }).click();
  await page.getByRole("dialog").getByRole("button", { name: /^طحين/ }).click();
  const flourLine = page.getByRole("listitem", { name: "طحين" });
  // الكيس (25 كيلو) مختار لحاله
  await expect(flourLine.getByRole("radio", { name: "كيس (25 كيلو)" })).toHaveAttribute(
    "aria-checked",
    "true",
  );
  await flourLine.getByLabel("كمية طحين").fill("4");
  await expect(flourLine.getByText(/= 100 كيلو/)).toBeVisible();

  await page.getByRole("button", { name: "+ ضيف مادة ثانية" }).click();
  await page.getByRole("dialog").getByRole("button", { name: /^سكر/ }).first().click();
  const sugarLine = page.getByRole("listitem").filter({ has: page.getByLabel(/^كمية سكر/) });
  await sugarLine.getByRole("radio", { name: /^كيلو$/ }).click();
  await sugarLine.getByLabel(/^كمية سكر/).fill("10");

  await page.getByPlaceholder("اسم المورد").fill("المطاحن");
  await page.getByRole("button", { name: "سجّل استلام 2 مواد" }).click();
  await expect(page.getByText("انحفظت الحركة")).toBeVisible();
  await expect(page.getByRole("link", { name: "صرف" })).toHaveCount(0);

  const flour = page.getByRole("listitem", { name: "طحين" });
  await page.getByRole("link", { name: "جرد المواد اليومي" }).click();
  await expect(page.getByRole("heading", { name: "جرد المواد الأولية" })).toBeVisible();
  const countRow = page.getByRole("main").getByRole("listitem", { name: "طحين" });
  // أكثر من تعبئة لنفس المادة: 3 أكياس (25 كيلو) + 5 كيلو
  await countRow.getByRole("textbox", { name: "طحين كيس" }).fill("3");
  await countRow.getByRole("textbox", { name: "طحين كيلو" }).fill("5");
  await expect(countRow).toContainText("المجموع: 80 كيلو");
  await page.getByRole("button", { name: "تأكيد جرد المواد" }).click();
  // الجرد كامل: اللي ما انعدّ بينحسب صفر، بس بنسأل أول
  const missing = page.getByRole("dialog", { name: "في مواد ما عدّيتها" });
  await expect(missing).toBeVisible();
  await missing.getByRole("button", { name: "أكيد، ما في منهم" }).click();
  await expect(page.getByText("انحفظ جرد المواد")).toBeVisible();
  await expect(flour).toContainText("80 كيلو");
});

test("a receipt recorded while the count is open is not counted twice", async ({ page, context }) => {
  await signInAndWait(page, FACTORY.phone, FACTORY.pin);
  await page.goto("/factory/raw/count");
  await expect(page.getByRole("heading", { name: "جرد المواد الأولية" })).toBeVisible();
  const countRow = page.getByRole("main").getByRole("listitem", { name: "طحين" });
  await countRow.getByRole("textbox", { name: "طحين كيس" }).fill("2");

  // وهو بيجرد، انستلم 4 أكياس طحين (من شاشة ثانية)
  const other = await context.newPage();
  await other.goto("/factory/raw/move");
  await other.getByRole("button", { name: "+ اختار المادة" }).click();
  await other.getByRole("dialog").getByRole("button", { name: /^طحين/ }).click();
  await other.getByRole("listitem", { name: "طحين" }).getByLabel("كمية طحين").fill("4");
  await other.getByRole("button", { name: "سجّل الاستلام" }).click();
  await expect(other.getByText("انحفظت الحركة")).toBeVisible();
  await other.close();

  await page.getByRole("button", { name: "تأكيد جرد المواد" }).click();
  await page
    .getByRole("dialog", { name: "في مواد ما عدّيتها" })
    .getByRole("button", { name: "أكيد، ما في منهم" })
    .click();
  const during = page.getByRole("dialog", { name: "صار حركات مواد وانت بتجرد" });
  await expect(during).toContainText("طحين");
  await expect(during).toContainText("100 كيلو");
  await during.getByRole("button", { name: "آه، عدّيت بعدها" }).click();
  await expect(page.getByText("انحفظ جرد المواد")).toBeVisible();
  // الموجود = اللي انعدّ (مش العد + الاستلام)
  await expect(page.getByRole("listitem", { name: "طحين" })).toContainText("50 كيلو");
});

test.describe("admin", () => {
  test.use({ viewport: { width: 1360, height: 900 }, isMobile: false, hasTouch: false });

  test("the admin adds a material with a unit and sees the movements", async ({ page }) => {
    await signInAndWait(page, ADMIN.phone, ADMIN.pin);
    await page.goto("/admin/raw");
    await expect(page.getByRole("heading", { name: "آخر الحركات" })).toBeVisible();
    await expect(page.getByText(/المطاحن/).first()).toBeVisible();

    const name = `فانيلا ${Date.now() % 100000}`;
    await page.getByRole("button", { name: "+ مادة جديدة" }).click();
    const dialog = page.getByRole("dialog", { name: "مادة جديدة" });
    await dialog.getByLabel("الاسم").fill(name);
    await dialog.getByLabel("الحد الأدنى").fill("2");
    await dialog.getByLabel("وحدة ثانية (اختياري)").fill("علبة");
    await dialog.getByLabel(/بتساوي كم/).fill("0.5");
    await dialog.getByRole("button", { name: "أضف المادة" }).click();
    await expect(dialog).toBeHidden();
    const row = page.getByRole("row", { name: new RegExp(name) });
    await expect(row).toContainText("علبة = 0.5 كيلو");
    // تعديل الاسم
    const renamed = `${name} بلدي`;
    await row.getByLabel(`اسم ${name}`).fill(renamed);
    await row.getByLabel(`اسم ${name}`).press("Enter");
    const renamedRow = page.getByRole("row", { name: new RegExp(renamed) });
    await expect(renamedRow.getByLabel(`اسم ${renamed}`)).toHaveValue(renamed);
    await renamedRow.getByRole("switch", { name: `${renamed} فعّالة` }).click();
    await expect(renamedRow.getByRole("switch", { name: `${renamed} فعّالة` })).toHaveAttribute(
      "aria-checked",
      "false",
    );
    expect((await page.request.get("/admin/export/raw")).status()).toBe(200);
  });

  test("the admin prices a material by its pack, and the value is worked out per kilo", async ({ page }) => {
    await signInAndWait(page, ADMIN.phone, ADMIN.pin);
    await page.goto("/admin/raw");
    await expect(page.getByRole("region", { name: "قيمة المواد" })).toContainText(
      "قيمة المواد الموجودة بالمصنع",
    );

    const name = `سكر سعر ${Date.now() % 100000}`;
    await page.getByRole("button", { name: "+ مادة جديدة" }).click();
    const dialog = page.getByRole("dialog", { name: "مادة جديدة" });
    await dialog.getByLabel("الاسم").fill(name);
    await dialog.getByLabel("وحدة ثانية (اختياري)").fill("شوال");
    await dialog.getByLabel(/بتساوي كم/).fill("50");
    await dialog.getByRole("button", { name: "أضف المادة" }).click();
    await expect(dialog).toBeHidden();

    const row = page.getByRole("row", { name: new RegExp(name) });
    await expect(row.getByLabel(`سعر ${name} لكل`)).toHaveValue(/.+/);
    await row.getByLabel(`سعر ${name} بالدينار`).fill("24.5");
    await expect(row).toContainText("0.49 د للكيلو");
    await row.getByLabel(`سعر ${name} بالدينار`).press("Enter");
    await expect(row.getByRole("status")).toHaveText("انحفظ");

    await page.reload();
    const again = page.getByRole("row", { name: new RegExp(name) });
    await expect(again.getByLabel(`سعر ${name} بالدينار`)).toHaveValue("24.5");
    await expect(again).toContainText("0 د");
    const xlsx = await page.request.get("/admin/export/raw");
    expect(xlsx.status()).toBe(200);
    const book = new ExcelJS.Workbook();
    await book.xlsx.load(new Uint8Array(await xlsx.body()).buffer);
    const sheetRows = book.worksheets[0]!.getSheetValues().map((r) => JSON.stringify(r));
    expect(sheetRows.some((r) => r.includes(name) && r.includes("24.5") && r.includes("شوال"))).toBe(true);
  });

  test("the admin reads raw consumption and receipts reports", async ({ page }) => {
    await signInAndWait(page, ADMIN.phone, ADMIN.pin);
    await page.goto("/admin/raw");
    await page.getByRole("link", { name: "تقرير الاستلامات" }).click();
    await expect(page).toHaveURL(/\/admin\/raw\/receipts/);
    await page.getByRole("navigation", { name: "الفترة" }).getByRole("link", { name: "اليوم" }).click();
    await expect(page).toHaveURL(/p=today/);

    // استلام الطحين والسكر من المطاحن = استلام واحد بدون فاتورة
    const delivery = page.getByRole("article").filter({ hasText: "المطاحن" }).first();
    await expect(delivery).toContainText("بدون فاتورة");
    await expect(delivery.getByRole("listitem").filter({ hasText: "طحين" })).toContainText(
      "4 كيس (100 كيلو)",
    );
    await page
      .getByRole("navigation", { name: "الفاتورة" })
      .getByRole("link", { name: "بفاتورة", exact: true })
      .click();
    await expect(page).toHaveURL(/inv=with/);
    await expect(page.getByRole("article").filter({ hasText: "المطاحن" })).toHaveCount(0);
    await page
      .getByRole("navigation", { name: "الفاتورة" })
      .getByRole("link", { name: "بدون فاتورة" })
      .click();
    await expect(page.getByRole("article").filter({ hasText: "المطاحن" }).first()).toBeVisible();
    const exportHref = await page.getByRole("link", { name: /Excel/ }).getAttribute("href");
    expect(exportHref).toContain("inv=without");
    expect((await page.request.get(exportHref!)).status()).toBe(200);

    // الاستهلاك بنفس الفترة، مقسّم
    await page.getByRole("navigation", { name: "التقرير" }).getByRole("link", { name: "الاستهلاك" }).click();
    await expect(page).toHaveURL(/\/admin\/raw\/report\?p=today/);
    await page.getByRole("navigation", { name: "الفترة" }).getByRole("link", { name: "هالشهر" }).click();
    await page.getByRole("navigation", { name: "قسّم" }).getByRole("link", { name: "كل أسبوع" }).click();
    await expect(page).toHaveURL(/by=week/);
    await page.getByRole("searchbox", { name: "دوّر على مادة" }).fill("طحين");
    await page.getByRole("button", { name: "دوّر" }).click();
    await expect(page).toHaveURL(/q=/);
    await expect(page.locator("summary").filter({ hasText: "طحين" }).first()).toBeVisible();
    const reportHref = await page.getByRole("link", { name: /Excel/ }).getAttribute("href");
    expect((await page.request.get(reportHref!)).status()).toBe(200);
  });

  test("the admin corrects a line of a confirmed raw count, with a reason", async ({ page }) => {
    await signInAndWait(page, ADMIN.phone, ADMIN.pin);
    await page.goto("/admin/raw");
    await page.getByRole("region", { name: "آخر جرودات المواد" }).getByRole("link").first().click();
    await expect(page.getByRole("heading", { name: /جرد مواد/ })).toBeVisible();
    const row = page.getByRole("table", { name: "أسطر الجرد" }).getByRole("row", { name: "طحين" });
    await row.getByRole("button", { name: "صحّح طحين" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("الكمية").fill("7");
    await dialog.getByLabel("الوحدة").selectOption({ label: "كيلو" });
    await dialog.getByLabel("السبب").fill("انكتب كيس بدل كيلو");
    await dialog.getByRole("button", { name: "احفظ التصحيح" }).click();
    await expect(row).toContainText("7 كيلو");
    await expect(page.getByRole("region", { name: "التصحيحات" })).toContainText("انكتب كيس بدل كيلو");
    await expect(page.getByRole("region", { name: "التصحيحات" })).toContainText(ADMIN.name);
  });

  test("the admin counts raw materials from an Excel file", async ({ page }) => {
    await signInAndWait(page, ADMIN.phone, ADMIN.pin);
    // القالب بينزل وفيه المواد الموجودة
    const template = await page.request.get("/admin/export/raw-template");
    expect(template.status()).toBe(200);
    const read = new ExcelJS.Workbook();
    await read.xlsx.load(new Uint8Array(await template.body()).buffer);
    const sheet = read.worksheets[0];
    expect(sheet.getRow(1).values).toEqual([, "الكود", "اسم المادة", "التعبئة", "الكمية"]);
    const flourRow = sheet.getColumn(2).values.indexOf("طحين");
    expect(sheet.getRow(flourRow).getCell(3).value).toBe("كيس 25 كيلو");

    // الملف: طحين بالكيس، مادة جديدة، وسطر غلط
    const name = `هيل ${Date.now() % 100000}`;
    const write = new ExcelJS.Workbook();
    const ws = write.addWorksheet("جرد");
    ws.addRow(["الكود", "اسم المادة", "التعبئة", "الكمية"]);
    ws.addRow(["", "طحين", "كيس 25 كيلو", 2]);
    ws.addRow(["", name, "علبة 0.25 كيلو", 8]);
    ws.addRow(["", "سكر", "كيس كبير", 1]);
    const file = Buffer.from(await write.xlsx.writeBuffer());

    await page.goto("/admin/raw");
    await page.getByRole("button", { name: "رفع جرد من Excel" }).click();
    const dialog = page.getByRole("dialog", { name: "جرد المواد من Excel" });
    await dialog.getByLabel("الملف").setInputFiles({
      name: "count.xlsx",
      mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      buffer: file,
    });
    const review = dialog.getByRole("table", { name: "مراجعة الجرد" });
    await expect(review.getByRole("row", { name: /طحين/ })).toContainText("50 كيلو");
    await expect(review.getByRole("row", { name: new RegExp(name) })).toContainText("جديدة");
    await expect(dialog.getByRole("alert")).toContainText("السطر 4");
    await dialog.getByRole("button", { name: /احفظ جرد 2 مواد \(1 جديدة\)/ }).click();
    await expect(dialog.getByRole("status")).toHaveText("انحفظ جرد 2 مواد.");
    await dialog.getByRole("button", { name: "تمام" }).click();
    await expect(page.getByRole("row", { name: new RegExp(name) })).toContainText("2 كيلو");
  });
});

test("materials of one group are counted side by side in one card", async ({ page }) => {
  const db = serviceClient();
  const tag = `${Date.now() % 100000}`;
  const group = `قواعد ${tag}`;
  const { data, error } = await db
    .from("raw_materials")
    .insert([
      { name: `${group} كبير`, base_unit: "ربطة", count_group: group, sort_order: 0 },
      { name: `${group} وسط`, base_unit: "ربطة", count_group: group, sort_order: 0 },
    ])
    .select("id");
  if (error) throw error;
  try {
    await signInAndWait(page, FACTORY.phone, FACTORY.pin);
    await page.goto("/factory/raw/count");
    const card = page.getByRole("main").getByRole("listitem", { name: group });
    await expect(card.getByRole("group")).toHaveCount(2);
    await expect(card.getByRole("group", { name: `${group} كبير` })).toContainText("كبير");
    await card.getByRole("textbox", { name: `${group} كبير ربطة` }).fill("3");
    await card.getByRole("textbox", { name: `${group} وسط ربطة` }).fill("4");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  } finally {
    await db
      .from("raw_materials")
      .update({ is_active: false })
      .in(
        "id",
        (data ?? []).map((r) => r.id),
      );
  }
});

test("a branch orders a raw material, and the factory sends it from its raw stock", async ({ page }) => {
  const db = serviceClient();
  await db.from("raw_materials").update({ branch_orderable: true }).eq("name", "طحين");
  try {
    await signInAndWait(page, BRANCH.phone, BRANCH.pin);
    await page.getByRole("link", { name: /مواد خام/ }).click();
    await expect(page.getByRole("heading", { name: "طلب مواد خام" })).toBeVisible();
    await page.getByLabel("كمية طحين").fill("2.5");
    await page.getByRole("button", { name: "ابعت الطلب للمصنع" }).click();
    await expect(page.getByText("انبعت طلبك للمصنع")).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);

    await page.context().clearCookies();
    await signInAndWait(page, FACTORY.phone, FACTORY.pin);
    await page.getByRole("link", { name: "مواد خام للفروع" }).click();
    const request = page.getByRole("listitem", { name: /طلب مواد فرع/ }).last();
    await expect(request.getByLabel("طلع طحين")).toHaveValue("2.5");
    await request.getByLabel("طلع طحين").fill("2");
    await request.getByRole("button", { name: /طلّعت الطلب/ }).click();
    await expect(page.getByText("ما في طلبات جديدة.")).toBeVisible();

    // ورقة الإخراج للسائق (18 ديسمبر)، متل ورقة الأصناف
    await page.getByRole("link", { name: "ورقة الإخراج" }).first().click();
    const sheet = page.getByRole("article", { name: /ورقة إخراج مواد خام فرع/ });
    await expect(sheet).toHaveCount(1);
    await expect(sheet.getByRole("row", { name: /طحين/ })).toContainText("2");
    await expect(page.getByRole("button", { name: "اطبع الورقة" })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);

    const { data } = await db
      .from("raw_movements")
      .select("qty_base, movement_type, raw_request_line_id")
      .not("raw_request_line_id", "is", null);
    expect(data?.some((m) => Number(m.qty_base) === -2 && m.movement_type === "issue")).toBe(true);
  } finally {
    await db.from("raw_materials").update({ branch_orderable: false }).eq("name", "طحين");
  }
});

test("a material ordered by the pack: the branch and the factory both count packs", async ({ page }) => {
  const db = serviceClient();
  const { data: flour } = await db
    .from("raw_materials")
    .select("id, raw_material_units(id, unit_name)")
    .eq("name", "طحين")
    .single();
  const bag = flour!.raw_material_units.find((u) => u.unit_name === "كيس")!;
  await db
    .from("raw_materials")
    .update({ branch_orderable: true, branch_order_unit_id: bag.id })
    .eq("id", flour!.id);
  try {
    await signInAndWait(page, BRANCH.phone, BRANCH.pin);
    await page.goto("/order/raw");
    const line = page.getByRole("listitem", { name: "طحين" });
    await expect(line).toContainText("الكيس = 25 كيلو");
    await line.getByLabel("كمية طحين").fill("2");
    await page.getByRole("button", { name: "ابعت الطلب للمصنع" }).click();
    await expect(page.getByText("انبعت طلبك للمصنع")).toBeVisible();
    await expect(page.getByText("طحين: 2 كيس (50 كيلو)").first()).toBeVisible();

    await page.context().clearCookies();
    await signInAndWait(page, FACTORY.phone, FACTORY.pin);
    await page.goto("/factory/raw/requests");
    const request = page.getByRole("listitem", { name: /طلب مواد فرع/ }).last();
    await expect(request).toContainText("طلبوا 2 كيس (50 كيلو)");
    await expect(request.getByLabel("طلع طحين")).toHaveValue("2");
    await request.getByLabel("طلع طحين").fill("1");
    await request.getByRole("button", { name: /طلّعت الطلب/ }).click();
    await expect(page.getByText("ما في طلبات جديدة.")).toBeVisible();

    // ورقة الإخراج للسائق (18 ديسمبر)، متل ورقة الأصناف
    await page.getByRole("link", { name: "ورقة الإخراج" }).first().click();
    const sheet = page.getByRole("article", { name: /ورقة إخراج مواد خام فرع/ });
    await expect(sheet).toHaveCount(1);
    await expect(sheet.getByRole("row", { name: /طحين/ })).toContainText("2");
    await expect(page.getByRole("button", { name: "اطبع الورقة" })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);

    const { data } = await db
      .from("raw_movements")
      .select("qty_base")
      .not("raw_request_line_id", "is", null)
      .order("id", { ascending: false })
      .limit(1);
    expect(Number(data?.[0]?.qty_base)).toBe(-25);

    // الفرع بيستلم (20 ديسمبر): طلع كيس ووصل صفر = فرق أحمر عند المصنع
    await page.context().clearCookies();
    await signInAndWait(page, BRANCH.phone, BRANCH.pin);
    await expect(page.getByRole("link", { name: /مواد خام/ })).toContainText("في مواد بالطريق، استلمها");
    await page.goto("/order/raw");
    // الطلب الأحدث فوق (طلب الطحين من التجربة اللي قبل كمان بالطريق)
    const onTheWay = page.getByRole("listitem", { name: /طلب مواد/ }).filter({ hasText: "بالطريق" });
    await expect(onTheWay).toHaveCount(2);
    const latest = onTheWay.first();
    await expect(latest.getByLabel("وصل طحين")).toHaveValue("1");
    await latest.getByLabel("وصل طحين").fill("0");
    await expect(latest.getByText("اللي وصل مش متل اللي طلع")).toBeVisible();
    await latest.getByRole("button", { name: "استلمت" }).click();
    await expect(onTheWay).toHaveCount(1);
    await expect(page.getByText(/وصل 0 كيس/).first()).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);

    await page.context().clearCookies();
    await signInAndWait(page, FACTORY.phone, FACTORY.pin);
    await page.goto("/factory/raw/requests");
    await expect(page.getByRole("listitem", { name: /طلعت لفرع/ }).first()).toContainText(
      "فرق بالاستلام: طحين طلع 1 كيس (25 كيلو) ووصل 0 كيس (0 كيلو)",
    );
  } finally {
    await db
      .from("raw_materials")
      .update({ branch_orderable: false, branch_order_unit_id: null })
      .eq("id", flour!.id);
  }
});

test("when the internet drops while saving, the screen stays with its numbers and says so", async ({
  page,
  context,
}) => {
  await signInAndWait(page, FACTORY.phone, FACTORY.pin);
  await page.goto("/factory/raw/move");
  await page.getByRole("button", { name: "+ اختار المادة" }).click();
  await page.getByRole("dialog").getByRole("button", { name: /^طحين/ }).click();
  await page.getByRole("listitem", { name: "طحين" }).getByLabel("كمية طحين").fill("3");

  await context.setOffline(true);
  await page.getByRole("button", { name: "سجّل الاستلام" }).click();
  await expect(page.getByText(/النت فصل وما وصلنا رد/)).toBeVisible();
  await expect(page.getByText("صار خطأ بهالشاشة")).toHaveCount(0);
  await expect(page.getByRole("listitem", { name: "طحين" }).getByLabel("كمية طحين")).toHaveValue("3");
  await context.setOffline(false);
});
