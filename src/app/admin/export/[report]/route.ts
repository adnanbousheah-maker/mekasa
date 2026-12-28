import { type NextRequest } from "next/server";
import { canEdit, canReadAll, getCurrentStaff } from "@/features/auth/session";
import { addDays, toCakes } from "@/features/reports/format";
import {
  consumptionSince,
  factoryMatrix,
  getCountDetail,
  allCounts,
  listReportLocations,
  listReportProducts,
  listWaste,
  parLevels,
  stockByProduct,
} from "@/features/reports/queries";
import { auditFilterFrom } from "@/features/audit/filter";
import { listOptions } from "@/features/lists/queries";
import {
  belowPar,
  matches,
  applyRawFilter,
  applyStaffFilter,
  applyWasteFilter,
  countsFilter,
  countsQuery,
  rawFilter,
  staffFilter,
  wasteFilter,
} from "@/features/reports/filters";
import { managementReport, totals } from "@/features/reports/kpis";
import { resolvePeriod, wasteShare } from "@/features/reports/period";
import { listAudit } from "@/features/audit/queries";
import { planDay } from "@/features/orders/plan";
import { dayFollowUp, loadDocuments, ordersOfDay, productionPlan } from "@/features/orders/queries";
import { IMPORT_HEADERS, packagingLabel } from "@/features/raw/import";
import {
  listRawMaterials,
  rawPeriodReport,
  rawPrices,
  rawReceiptsReport,
  recentRawMoves,
} from "@/features/raw/queries";
import { stockValue } from "@/features/raw/logic";
import { bucketKeys, defaultBucketBy, type RawBucketBy } from "@/features/raw/period-report";
import { bucketLabel, resolveRawPeriod } from "@/features/raw/raw-period";
import {
  applyReceiptFilters,
  groupDeliveries,
  parseReceiptFilters,
  summarizeByMaterial,
  summarizeByStaff,
  type Delivery,
} from "@/features/raw/receipts-report";
import { listStaff } from "@/features/staff/queries";
import { getFeatures } from "@/features/settings/features";
import { allTasksToday, recentTaskRuns } from "@/features/tasks/queries";
import { ROLE_LABELS } from "@/features/staff/roles";
import { buildWorkbook, excelResponse, sheet, type ExcelSheet } from "@/lib/excel";
import { businessDate, countDay, formatClock, requestDay } from "@/lib/time";
import { unitOf } from "@/lib/units";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// تصدير Excel لكل جداول لوحة الأدمن: /admin/export/{stock|counts|count|waste|staff}
export async function GET(request: NextRequest, { params }: { params: Promise<{ report: string }> }) {
  const staff = await getCurrentStaff();
  if (!staff || !canReadAll(staff)) return new Response("forbidden", { status: 403 });

  const { report } = await params;
  const search = request.nextUrl.searchParams;
  const today = businessDate(new Date());
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- أوراق بأنواع صفوف مختلفة
  let sheets: ExcelSheet<any>[];

  switch (report) {
    case "management": {
      // تقارير الإدارة بنفس الفترة (بالكيكات)
      const period = resolvePeriod(
        countDay(new Date()),
        search.get("p") ?? undefined,
        search.get("from") ?? undefined,
        search.get("to") ?? undefined,
      );
      const report = await managementReport(period);
      const now = totals(report.locations);
      const before = totals(report.previous);
      const r1 = (n: number) => Math.round(n * 10) / 10;
      const kpis = [
        ["الاستهلاك بالفروع (كيكة)", now.consumed, before.consumed],
        ["التالف (كيكة)", now.waste, before.waste],
        [
          "نسبة التالف بالفروع %",
          wasteShare(now.consumed, now.branchWaste) ?? "",
          wasteShare(before.consumed, before.branchWaste) ?? "",
        ],
        ["الإنتاج (كيكة)", now.produced, before.produced],
        ["طلع للفروع (كيكة)", now.dispatched, before.dispatched],
        ["استلمت الفروع (كيكة)", now.received, before.received],
        ["مواعيد الجرد", now.countsExpected, before.countsExpected],
        ["الجرد بوقته", now.countsOnTime, before.countsOnTime],
        ["فروقات الاستلام", now.receiptDiffs, before.receiptDiffs],
        ["أرقام مستحيلة", now.impossible, before.impossible],
      ] as const;
      sheets = [
        sheet({
          name: "المؤشرات",
          rows: [...kpis],
          columns: [
            { header: "المؤشر", value: (k) => k[0], width: 28 },
            { header: `${period.from} – ${period.to}`, value: (k) => k[1], width: 22 },
            { header: `${period.previous.from} – ${period.previous.to}`, value: (k) => k[2], width: 22 },
          ],
        }),
        sheet({
          name: "المواقع",
          rows: report.locations,
          columns: [
            { header: "الموقع", value: (l) => l.name, width: 18 },
            { header: "الاستهلاك", value: (l) => l.consumedCakes },
            { header: "التالف", value: (l) => l.wasteCakes },
            { header: "نسبة التالف %", value: (l) => wasteShare(l.consumedCakes, l.wasteCakes) ?? "" },
            { header: "المستلم", value: (l) => l.receivedCakes },
            { header: "الإنتاج", value: (l) => l.producedCakes },
            { header: "طلع", value: (l) => l.dispatchedCakes },
            { header: "مواعيد الجرد", value: (l) => l.countsExpected },
            { header: "انعمل", value: (l) => l.countsDone },
            { header: "بوقته", value: (l) => l.countsOnTime },
            { header: "فروقات الاستلام", value: (l) => l.receiptDiffs },
            { header: "أرقام مستحيلة", value: (l) => l.impossibleLines },
          ],
        }),
        sheet({
          name: "الأصناف",
          rows: report.products.filter((p) => p.consumed || p.waste || p.produced),
          columns: [
            { header: "الصنف", value: (p) => p.name, width: 26 },
            { header: "قطع بالكيكة", value: (p) => p.piecesPerCake ?? "قطع بس" },
            { header: "الاستهلاك (قطع)", value: (p) => p.consumed },
            {
              header: "الاستهلاك (كيكة)",
              value: (p) => (p.piecesPerCake ? r1(p.consumed / p.piecesPerCake) : ""),
            },
            { header: "التالف (قطع)", value: (p) => p.waste },
            { header: "نسبة التالف %", value: (p) => wasteShare(p.consumed, p.waste) ?? "" },
            { header: "الإنتاج (قطع)", value: (p) => p.produced },
          ],
        }),
        sheet({
          name: "يومي",
          rows: report.daily,
          columns: [
            { header: "اليوم", value: (d) => d.day, width: 14 },
            {
              header: "الموقع",
              value: (d) => report.locations.find((l) => l.id === d.locationId)?.name ?? "",
              width: 16,
            },
            { header: "الاستهلاك (كيكة)", value: (d) => d.consumedCakes },
            { header: "التالف (كيكة)", value: (d) => d.wasteCakes },
          ],
        }),
      ];
      return excelResponse(await buildWorkbook(sheets), `mekasa-management-${period.from}-${period.to}`);
    }
    case "audit": {
      // سجل التعديلات بنفس فلاتر الصفحة (كل الصفحات لحد 2000 سطر)
      const filter = auditFilterFrom(search);
      const rows = [];
      for (let page = 0; page < 40; page += 1) {
        const chunk = await listAudit({ ...filter, page });
        rows.push(...chunk.rows);
        if (!chunk.more) break;
      }
      sheets = [
        sheet({
          name: "سجل التعديلات",
          rows,
          columns: [
            {
              header: "الوقت",
              value: (r) => `${businessDate(new Date(r.at))} ${formatClock(new Date(r.at))}`,
              width: 18,
            },
            { header: "مين", value: (r) => r.who, width: 16 },
            { header: "العملية", value: (r) => `${r.action} ${r.what}`, width: 22 },
            { header: "العنصر", value: (r) => r.item ?? "", width: 24 },
            {
              header: "التغيير",
              value: (r) => r.changes.map((c) => `${c.field}: ${c.from} ← ${c.to}`).join(" | "),
              width: 60,
            },
            { header: "السبب", value: (r) => r.reason ?? "", width: 30 },
          ],
        }),
      ];
      return excelResponse(await buildWorkbook(sheets), `mekasa-audit-${today}`);
    }
    case "raw-template": {
      // قالب جرد المواد: كل المواد الفعّالة، والكمية فاضية (src/features/raw/import.ts)
      const materials = (await listRawMaterials()).filter((m) => m.isActive);
      sheets = [
        sheet({
          name: "جرد المواد",
          rows: materials,
          columns: [
            { header: IMPORT_HEADERS[0], value: (m) => m.code ?? "", width: 14 },
            { header: IMPORT_HEADERS[1], value: (m) => m.name, width: 26 },
            { header: IMPORT_HEADERS[2], value: (m) => packagingLabel(m.baseUnit, m.units[0]), width: 20 },
            { header: IMPORT_HEADERS[3], value: () => "", width: 12 },
          ],
        }),
      ];
      return excelResponse(await buildWorkbook(sheets), `mekasa-raw-count-template-${today}`);
    }
    case "production-plan": {
      // خطة إنتاج يوم: الحد الأدنى + النواقص − المتبقي، ونواقص كل فرع
      const param = search.get("date");
      const date = param && /^\d{4}-\d{2}-\d{2}$/.test(param) ? param : planDay(new Date());
      const { rows, byBranch } = await productionPlan(date);
      type Row = (typeof rows)[number];
      const units = (pieces: number, r: Row) =>
        r.product.piecesPerCake ? toCakes(pieces, r.product.piecesPerCake) : pieces;
      const missing = new Map(byBranch.rows.map((r) => [r.product.id, r.byBranch]));
      sheets = [
        sheet({
          name: `خطة الإنتاج ${date}`,
          rows,
          columns: [
            { header: "الصنف", value: (r) => r.product.nameEn, width: 28 },
            {
              header: "الوحدة",
              value: (r) =>
                r.product.piecesPerCake ? (r.product.wholeUnit ?? "كيكة") : unitOf(r.product, "قطعة"),
            },
            { header: "الحد الأدنى", value: (r) => units(r.min, r) },
            { header: "النواقص", value: (r) => units(r.short, r) },
            { header: "المتبقي بعد الإخراج", value: (r) => units(r.remaining, r) },
            { header: "المطلوب إنتاجه", value: (r) => units(r.plan, r) },
            { header: "انسجّل إنتاج", value: (r) => units(r.produced, r) },
            ...byBranch.branches.map((b) => ({
              header: `نواقص ${b.name}`,
              value: (r: Row) => units(missing.get(r.product.id)?.get(b.id) ?? 0, r),
            })),
          ],
        }),
      ];
      return excelResponse(await buildWorkbook(sheets), `mekasa-plan-${date}`);
    }
    case "day-follow": {
      // متابعة يوم: الإنتاج، اللي طلع، واللي استلمه كل فرع
      const param = search.get("date");
      const date = param && /^\d{4}-\d{2}-\d{2}$/.test(param) ? param : businessDate(new Date());
      const { follow, differences } = await dayFollowUp(date);
      type Row = (typeof follow.rows)[number];
      // كيكات للأصناف اللي إلها كيكة، وإلا العدد
      const units = (pieces: number, r: Row) =>
        r.product.piecesPerCake ? toCakes(pieces, r.product.piecesPerCake) : pieces;
      sheets = [
        sheet({
          name: `متابعة ${date}`,
          rows: follow.rows,
          columns: [
            { header: "الصنف", value: (r) => r.product.nameEn, width: 28 },
            {
              header: "الوحدة",
              value: (r) =>
                r.product.piecesPerCake ? (r.product.wholeUnit ?? "كيكة") : unitOf(r.product, "قطعة"),
            },
            { header: "الإنتاج", value: (r) => units(r.produced, r) },
            { header: "طلع", value: (r) => units(r.sent, r) },
            ...follow.branches.flatMap((b) => [
              { header: `${b.name} (طلع)`, value: (r: Row) => units(r.byBranch.get(b.id)?.sent ?? 0, r) },
              {
                header: `${b.name} (وصل)`,
                value: (r: Row) => {
                  const got = r.byBranch.get(b.id)?.received;
                  return got === null || got === undefined ? "" : units(got, r);
                },
              },
            ]),
          ],
        }),
        sheet({
          name: "فروقات الاستلام",
          rows: differences,
          columns: [
            { header: "الصنف", value: (d) => d.productName, width: 28 },
            { header: "من", value: (d) => d.fromName },
            { header: "لـ", value: (d) => d.toName },
            { header: "طلع", value: (d) => d.sent },
            { header: "وصل", value: (d) => d.got },
            { header: "الفرق", value: (d) => `${d.short ? "ناقص" : "زايد"} ${d.diff}` },
            { header: "القرار", value: (d) => d.decision ?? "مفتوح", width: 24 },
            { header: "ملاحظة", value: (d) => d.decisionNote ?? d.branchNote ?? "", width: 30 },
          ],
        }),
      ];
      return excelResponse(await buildWorkbook(sheets), `mekasa-day-${date}`);
    }
    case "orders-day": {
      // طلبيات يوم مجمّعة حسب الصنف (للإنتاج)، بالكيكات والقطع
      const param = search.get("date");
      const date = param && /^\d{4}-\d{2}-\d{2}$/.test(param) ? param : requestDay(new Date());
      const summary = await ordersOfDay(date, { all: search.get("all") === "1" });
      const split = (pieces: number, ppc: number | null) =>
        ppc ? { cakes: Math.floor(pieces / ppc), pieces: pieces % ppc } : { cakes: 0, pieces };
      sheets = [
        sheet({
          name: `طلبيات ${date}`,
          rows: summary.rows,
          columns: [
            { header: "التصنيف", value: (r) => r.product.category ?? "" },
            { header: "الصنف", value: (r) => r.product.nameEn, width: 28 },
            ...summary.branches.flatMap((b) => [
              {
                header: `${b.name} (كيكات)`,
                value: (r: (typeof summary.rows)[number]) =>
                  split(r.byBranch.get(b.id) ?? 0, r.product.piecesPerCake).cakes,
              },
              {
                header: `${b.name} (قطع)`,
                value: (r: (typeof summary.rows)[number]) =>
                  split(r.byBranch.get(b.id) ?? 0, r.product.piecesPerCake).pieces,
              },
            ]),
            { header: "المجموع (كيكات)", value: (r) => split(r.total, r.product.piecesPerCake).cakes },
            { header: "المجموع (قطع)", value: (r) => split(r.total, r.product.piecesPerCake).pieces },
          ],
        }),
      ];
      return excelResponse(await buildWorkbook(sheets), `mekasa-orders-${date}`);
    }
    case "stock": {
      const use = search.get("view") === "use";
      const q = (search.get("q") ?? "").slice(0, 60);
      const low = !use && search.get("low") === "1";
      const [locations, products, source, stockNow, par] = await Promise.all([
        listReportLocations(),
        listReportProducts(),
        use ? consumptionSince(addDays(today, -6)) : stockByProduct(),
        low ? stockByProduct() : Promise.resolve(new Map<string, Map<string, number>>()),
        low ? parLevels() : Promise.resolve(new Map<string, Map<string, number>>()),
      ]);
      const columns = use ? locations.filter((l) => l.kind === "branch") : locations;
      sheets = [
        sheet({
          name: use ? "استهلاك 7 أيام" : "الستوك",
          rows: products.filter(
            (p) =>
              (p.isActive || source.has(p.id)) &&
              matches(q, p.nameEn) &&
              (!low || belowPar(p.id, stockNow, par, locations)),
          ),
          columns: [
            { header: "الصنف", value: (p: (typeof products)[number]) => p.nameEn, width: 28 },
            { header: "قطع بالكيكة", value: (p) => p.piecesPerCake ?? "قطع بس" },
            ...columns.map((l) => ({
              header: `${l.name} (قطع)`,
              value: (p: (typeof products)[number]) => source.get(p.id)?.get(l.id) ?? 0,
            })),
            ...columns.map((l) => ({
              header: `${l.name} (كيكات)`,
              value: (p: (typeof products)[number]) =>
                p.piecesPerCake
                  ? Math.round(toCakes(source.get(p.id)?.get(l.id) ?? 0, p.piecesPerCake) * 10) / 10
                  : null,
            })),
          ],
        }),
      ];
      break;
    }
    case "counts": {
      const cf = countsFilter(search);
      const counts = await allCounts(countsQuery(cf));
      sheets = [
        sheet({
          name: "الجرودات",
          rows: counts,
          columns: [
            { header: "الموقع", value: (c: (typeof counts)[number]) => c.locationName },
            { header: "التاريخ", value: (c) => c.businessDate },
            { header: "الموعد", value: (c) => c.scheduleTime?.slice(0, 5) ?? "" },
            { header: "بلش", value: (c) => formatClock(new Date(c.startedAt)) },
            { header: "تأكد", value: (c) => formatClock(new Date(c.confirmedAt)) },
            { header: "الموظف", value: (c) => c.countedBy },
            { header: "الطريقة", value: (c) => (c.method === "photo" ? "بالصورة" : "يدوي") },
            { header: "افتتاحي", value: (c) => (c.isOpening ? "نعم" : "") },
            { header: "الاستهلاك (كيكات)", value: (c) => (c.isOpening ? null : c.consumedCakes) },
            { header: "أرقام مستحيلة", value: (c) => c.impossibleLines },
            { header: "صححها الموظف", value: (c) => c.staffCorrectedLines },
          ],
        }),
      ];
      break;
    }
    case "count": {
      const id = search.get("id") ?? "";
      const detail = UUID.test(id) ? await getCountDetail(id) : null;
      if (!detail) return new Response("not found", { status: 404 });
      sheets = [
        sheet({
          name: `جرد ${detail.summary.locationName}`.slice(0, 31),
          rows: detail.lines,
          columns: [
            // الموقع ويوم الجرد بكل سطر: الملف لحاله ما بيبين لأي فرع (1 ديسمبر: دابوق انقرأ صويفية)
            { header: "الموقع", value: () => detail.summary.locationName, width: 14 },
            { header: "يوم الجرد", value: () => detail.summary.businessDate, width: 12 },
            { header: "الصنف", value: (l: (typeof detail.lines)[number]) => l.productName, width: 28 },
            { header: "رقم الدفعة", value: (l) => l.dayNumber ?? "" },
            { header: "كيكات", value: (l) => l.wholeCakes },
            { header: "قطع", value: (l) => l.loosePieces },
            { header: "العد (قطع)", value: (l) => l.counted },
            { header: "الجرد قبل (قطع)", value: (l) => l.prev },
            { header: "دخل", value: (l) => l.in },
            { header: "طلع", value: (l) => l.out },
            { header: "تالف", value: (l) => l.waste },
            { header: "المتوقع", value: (l) => l.expected },
            { header: "الاستهلاك", value: (l) => (detail.summary.isOpening ? null : -l.adjustment) },
            { header: "قراءة الصورة: كيكات", value: (l) => l.ocr.wholeCakes },
            { header: "قراءة الصورة: قطع", value: (l) => l.ocr.loosePieces },
          ],
        }),
        sheet({
          name: "سجل التعديلات",
          rows: detail.audit,
          columns: [
            { header: "الوقت", value: (a: (typeof detail.audit)[number]) => a.changedAt },
            { header: "مين", value: (a) => a.changedBy },
            { header: "الصنف", value: (a) => a.productName },
            { header: "قبل", value: (a) => `${a.before.wholeCakes} ك · ${a.before.loosePieces} ق` },
            { header: "بعد", value: (a) => `${a.after.wholeCakes} ك · ${a.after.loosePieces} ق` },
            { header: "السبب", value: (a) => a.reason, width: 40 },
          ],
        }),
      ];
      return excelResponse(
        await buildWorkbook(sheets),
        `mekasa-count-${detail.summary.businessDate}-${detail.summary.id.slice(0, 6)}`,
      );
    }
    case "waste": {
      const wf = wasteFilter(search);
      const rows = applyWasteFilter((await listWaste(wf.range)).rows, wf);
      sheets = [
        sheet({
          name: "التالف",
          rows,
          columns: [
            { header: "الوقت", value: (r: (typeof rows)[number]) => r.occurredAt },
            { header: "الموقع", value: (r) => r.locationName },
            { header: "الصنف", value: (r) => r.productName, width: 28 },
            { header: "رقم الدفعة", value: (r) => r.dayNumber ?? "" },
            { header: "الكمية", value: (r) => r.enteredQty },
            { header: "الوحدة", value: (r) => (r.enteredUnit === "cake" ? "كيكة" : "قطعة") },
            { header: "بالقطع", value: (r) => r.qtyPieces },
            { header: "السبب", value: (r) => r.reasonName },
            { header: "ملاحظة", value: (r) => r.note, width: 30 },
            { header: "مين", value: (r) => r.recordedBy },
            { header: "صورة", value: (r) => (r.photoPath ? "نعم" : "") },
          ],
        }),
      ];
      break;
    }
    case "tasks": {
      if (!(await getFeatures()).tasks) return new Response("not found", { status: 404 });
      const [today, runs] = await Promise.all([allTasksToday(), recentTaskRuns(500)]);
      const STATUS = { done: "انعملت", late: "متأخرة", open: "لسا" } as const;
      sheets = [
        sheet({
          name: "مهام اليوم",
          rows: today,
          columns: [
            { header: "الموقع", value: (r: (typeof today)[number]) => r.locationName },
            { header: "المهمة", value: (r) => r.title, width: 28 },
            { header: "قبل الساعة", value: (r) => r.dueTime },
            { header: "الحالة", value: (r) => STATUS[r.status] },
            { header: "مين", value: (r) => r.doneBy ?? "" },
            { header: "الساعة", value: (r) => r.doneAt ?? "" },
            { header: "ملاحظة", value: (r) => r.note ?? "", width: 30 },
          ],
        }),
        sheet({
          name: "اللي انعمل",
          rows: runs,
          columns: [
            { header: "اليوم", value: (r: (typeof runs)[number]) => r.dueDate },
            { header: "الوقت", value: (r) => r.doneAt },
            { header: "الموقع", value: (r) => r.locationName },
            { header: "المهمة", value: (r) => r.title, width: 28 },
            { header: "مين", value: (r) => r.doneBy },
            { header: "ملاحظة", value: (r) => r.note ?? "", width: 30 },
            { header: "صورة", value: (r) => (r.photoPath ? "نعم" : "") },
          ],
        }),
      ];
      break;
    }
    case "orders": {
      const { requests, dispatches } = await loadDocuments({ requests: {}, dispatches: {}, sinceDays: 60 });
      const rows = dispatches.flatMap((d) =>
        d.lines.map((l) => {
          const request = requests.find((r) => r.id === d.requestId);
          const requested = request?.lines.find((rl) => rl.lineId === l.requestLineId);
          return { d, l, requested };
        }),
      );
      sheets = [
        sheet({
          name: "الإخراج والاستلام",
          rows,
          columns: [
            { header: "طلع", value: (r) => r.d.dispatchedAt },
            {
              header: "النوع",
              value: (r) => ({ replenishment: "إخراج", transfer: "تحويل", return: "إرجاع" })[r.d.kind],
            },
            { header: "من", value: (r) => r.d.fromName },
            { header: "لـ", value: (r) => r.d.toName },
            { header: "الصنف", value: (r) => r.l.productName, width: 28 },
            { header: "المطلوب (قطع)", value: (r) => r.requested?.qtyPieces ?? null },
            { header: "طلع (قطع)", value: (r) => r.l.qtyPieces },
            { header: "وصل (قطع)", value: (r) => r.l.received?.qtyPieces ?? null },
            {
              header: "الدفعات",
              value: (r) =>
                r.l.batches
                  .map((b) => `رقم ${b.dayNumber}: ${b.qtyPieces}${b.isOverride ? " (تجاوز)" : ""}`)
                  .join("، "),
            },
            { header: "ملاحظة الاستلام", value: (r) => r.l.received?.note ?? "" },
            { header: "طلّعه", value: (r) => r.d.dispatchedBy },
            { header: "استلمه", value: (r) => r.d.receivedBy ?? "" },
          ],
        }),
        sheet({
          name: "الطلبات",
          rows: requests.flatMap((r) => r.lines.map((l) => ({ r, l }))),
          columns: [
            { header: "الوقت", value: (x) => x.r.requestedAt },
            { header: "الفرع", value: (x) => x.r.fromName },
            { header: "الحالة", value: (x) => x.r.status },
            { header: "الصنف", value: (x) => x.l.productName, width: 28 },
            { header: "المطلوب (قطع)", value: (x) => x.l.qtyPieces },
            { header: "المقترح (قطع)", value: (x) => x.l.suggestedPieces },
            { header: "طلبه", value: (x) => x.r.requestedBy },
          ],
        }),
      ];
      break;
    }
    case "factory": {
      const matrix = await factoryMatrix();
      sheets = [
        sheet({
          name: "دفعات المصنع",
          rows: matrix.rows,
          columns: [
            { header: "الصنف", value: (r) => r.nameEn, width: 28 },
            ...matrix.dates.map((d) => ({
              header: `${d} (قطع)`,
              value: (r: (typeof matrix.rows)[number]) => r.byDate.get(d) ?? 0,
            })),
            ...(matrix.hasFrozen
              ? [{ header: "مفرّز (قطع)", value: (r: (typeof matrix.rows)[number]) => r.frozen }]
              : []),
          ],
        }),
      ];
      break;
    }
    case "raw": {
      const [allMaterials, moves, rawCategories, prices] = await Promise.all([
        listRawMaterials(true),
        recentRawMoves(1000),
        listOptions("raw_categories"),
        rawPrices(),
      ]);
      const parentOf = new Map(rawCategories.map((c) => [c.id, c.parentId]));
      const materials = applyRawFilter(allMaterials, rawFilter(search), (id) => parentOf.get(id) ?? null);
      sheets = [
        sheet({
          name: "المواد الأولية",
          rows: materials,
          columns: [
            { header: "المادة", value: (m) => m.name, width: 22 },
            { header: "الوحدة", value: (m) => m.baseUnit },
            { header: "الموجود", value: (m) => m.qty },
            { header: "السعر (دينار)", value: (m) => prices.get(m.id)?.price ?? "" },
            {
              header: "السعر لكل",
              value: (m) => (prices.has(m.id) ? (prices.get(m.id)!.unitName ?? m.baseUnit) : ""),
            },
            { header: "سعر الوحدة الأساسية", value: (m) => prices.get(m.id)?.perBase ?? "" },
            { header: "القيمة (دينار)", value: (m) => stockValue(m.qty, prices.get(m.id)?.perBase) ?? "" },
            { header: "الحد الأدنى", value: (m) => m.minQty },
            { header: "صرف يومي", value: (m) => m.dailyIssue },
            { header: "بيكفي (أيام)", value: (m) => m.daysLeft },
            {
              header: "التحويلات",
              value: (m) => m.units.map((u) => `${u.name} = ${u.factor}`).join("، "),
              width: 24,
            },
          ],
        }),
        sheet({
          name: "الحركات",
          rows: moves,
          columns: [
            { header: "الوقت", value: (m) => m.at },
            { header: "النوع", value: (m) => m.kind },
            { header: "المادة", value: (m) => m.materialName },
            { header: "بالوحدة الأساسية", value: (m) => m.qtyBase },
            {
              header: "انكتب",
              value: (m) => (m.enteredQty ? `${m.enteredQty} ${m.unitName ?? m.baseUnit}` : ""),
            },
            { header: "المورد", value: (m) => m.supplierName ?? "" },
            { header: "مين", value: (m) => m.by },
          ],
        }),
      ];
      break;
    }
    case "raw-report": {
      // تقرير المواد لفترة: الاستهلاك (مجموع ومقسّم) والاستلامات
      const period = resolveRawPeriod(
        countDay(new Date()),
        search.get("p") ?? "month",
        search.get("from") ?? undefined,
        search.get("to") ?? undefined,
      );
      const byParam = search.get("by");
      const by: RawBucketBy =
        byParam === "day" || byParam === "week" || byParam === "month"
          ? byParam
          : defaultBucketBy(period.days);
      const { materials, receipts, buckets } = await rawPeriodReport(period.from, period.to, by);
      const rows = materials.filter((m) => m.row.received || m.row.consumed || m.row.toBranches);
      const keys = bucketKeys(period.from, period.to, by);
      sheets = [
        sheet({
          name: "الاستهلاك",
          rows,
          columns: [
            { header: "الكود", value: (m: (typeof rows)[number]) => m.code ?? "" },
            { header: "المادة", value: (m) => m.name, width: 24 },
            { header: "الوحدة", value: (m) => m.baseUnit },
            { header: "أول الفترة", value: (m) => m.row.opening },
            { header: "المستلم", value: (m) => m.row.received },
            { header: "طلع للفروع", value: (m) => m.row.toBranches },
            { header: "الاستهلاك", value: (m) => m.row.consumed },
            { header: "آخر الفترة", value: (m) => m.row.closing },
          ],
        }),
        sheet({
          name: by === "day" ? "كل يوم" : by === "week" ? "كل أسبوع" : "كل شهر",
          rows,
          columns: [
            { header: "المادة", value: (m: (typeof rows)[number]) => m.name, width: 24 },
            { header: "الوحدة", value: (m) => m.baseUnit },
            ...keys.map((k) => ({
              header: bucketLabel(k, by, period.from, period.to),
              value: (m: (typeof rows)[number]) => buckets.get(m.id)?.get(k) ?? 0,
            })),
            { header: "المجموع", value: (m) => m.row.consumed },
          ],
        }),
        receiptsSheet(groupDeliveries(receipts)),
      ];
      break;
    }
    case "raw-receipts": {
      const period = resolveRawPeriod(
        countDay(new Date()),
        search.get("p") ?? "month",
        search.get("from") ?? undefined,
        search.get("to") ?? undefined,
      );
      const deliveries = applyReceiptFilters(
        groupDeliveries(await rawReceiptsReport(period.from, period.to)),
        parseReceiptFilters(Object.fromEntries(search)),
      );
      const staffRows = summarizeByStaff(deliveries);
      const materialRows = summarizeByMaterial(deliveries);
      sheets = [
        receiptsSheet(deliveries),
        sheet({
          name: "حسب الموظف",
          rows: staffRows,
          columns: [
            { header: "الموظف", value: (s: (typeof staffRows)[number]) => s.by, width: 20 },
            { header: "استلامات", value: (s) => s.deliveries },
            { header: "بفاتورة", value: (s) => s.withInvoice },
            { header: "بدون فاتورة", value: (s) => s.withoutInvoice },
            { header: "أسطر", value: (s) => s.lines },
          ],
        }),
        sheet({
          name: "حسب المادة",
          rows: materialRows,
          columns: [
            { header: "المادة", value: (m: (typeof materialRows)[number]) => m.materialName, width: 24 },
            { header: "المجموع", value: (m) => m.qtyBase },
            { header: "الوحدة", value: (m) => m.baseUnit },
            { header: "بالتعبئة", value: (m) => (m.packs ? `${m.packs.count} ${m.packs.unitName}` : "") },
            { header: "كم مرة", value: (m) => m.times },
          ],
        }),
      ];
      break;
    }
    case "staff": {
      // أرقام جوالات الموظفين للأدمن بس (المدير العام بيشوف لوحة الإدارة بدون الموظفين)
      if (!canEdit(staff)) return new Response("forbidden", { status: 403 });
      const rows = applyStaffFilter(await listStaff(), staffFilter(search));
      sheets = [
        sheet({
          name: "الموظفين",
          rows,
          columns: [
            { header: "الاسم", value: (s: (typeof rows)[number]) => s.fullName, width: 22 },
            { header: "الجوال", value: (s) => s.phone },
            { header: "الموقع", value: (s) => s.location?.name ?? "كل المواقع" },
            { header: "الأدوار", value: (s) => s.roles.map((r) => ROLE_LABELS[r]).join("، "), width: 30 },
            { header: "الحالة", value: (s) => (s.isActive ? (s.isLocked ? "مقفول" : "نشط") : "موقوف") },
            { header: "آخر دخول", value: (s) => s.lastLoginAt },
          ],
        }),
      ];
      break;
    }
    default:
      return new Response("not found", { status: 404 });
  }

  return excelResponse(await buildWorkbook(sheets), `mekasa-${report}-${today}`);
}

/** ورقة الاستلامات: سطر لكل مادة، مع الاستلام اللي هي منه وإذا إله فاتورة. */
type ReceiptSheetRow = { d: Delivery; l: Delivery["lines"][number] };
function receiptsSheet(deliveries: Delivery[]): ExcelSheet<ReceiptSheetRow> {
  const rows: ReceiptSheetRow[] = deliveries.flatMap((d) => d.lines.map((l) => ({ d, l })));
  return sheet({
    name: "الاستلامات",
    rows,
    columns: [
      { header: "يوم الجرد", value: (r: ReceiptSheetRow) => r.d.day },
      { header: "الساعة", value: (r) => formatClock(new Date(r.d.at)) },
      { header: "مين استلم", value: (r) => r.d.by, width: 18 },
      { header: "المورد", value: (r) => r.d.supplierName ?? "" },
      { header: "فاتورة", value: (r) => (r.d.invoiceMovementId !== null ? "في" : "بدون") },
      { header: "أمر الشراء", value: (r) => r.d.orderNumber ?? "" },
      { header: "المادة", value: (r) => r.l.materialName, width: 22 },
      {
        header: "انكتب",
        value: (r) => (r.l.enteredQty ? `${r.l.enteredQty} ${r.l.unitName ?? r.l.baseUnit}` : ""),
      },
      { header: "بالوحدة الأساسية", value: (r) => r.l.qtyBase },
      { header: "الوحدة", value: (r) => r.l.baseUnit },
    ],
  });
}
