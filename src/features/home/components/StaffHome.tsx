import Link from "next/link";
import type { ReactNode } from "react";
import { BatchBadge } from "@/components/ui/BatchBadge";
import { DayBadge } from "@/components/ui/DayBadge";
import { Logo } from "@/components/ui/Logo";
import { LogoutButton } from "@/features/auth/components/LogoutButton";
import type { CurrentStaff } from "@/features/auth/session";
import { CountReminder } from "@/features/reminders/components/CountReminder";
import { EnableNotifications } from "@/features/reminders/components/EnableNotifications";
import { MonthlyCountBanner } from "@/features/reminders/components/MonthlyCountBanner";
import type { MonthlyCountDue, OpenSlot } from "@/features/reminders/queries";
import { ROLE_LABELS } from "@/features/staff/roles";
import { batchLabel } from "@/lib/batch-label";
import { dayNumberOf } from "@/lib/day-number";
import { businessDate, formatLongDate, greetingFor } from "@/lib/time";
import { itemsPhrase } from "@/features/orders/logic";
import { formatQuantity } from "@/lib/units";
import type { BranchHomeData, FactoryHomeData } from "../queries";
import {
  BoxIcon,
  CartIcon,
  CheckListIcon,
  ClipboardIcon,
  ListIcon,
  OvenIcon,
  ReturnIcon,
  TrashIcon,
  TruckIcon,
} from "./icons";
import { TaskLink } from "./TaskLink";

type Props = {
  staff: CurrentStaff;
  now: Date;
  slot?: OpenSlot | null;
  // آخر يوم بالشهر: جرد شهري لكل شي
  monthly?: MonthlyCountDue[];
  vapidPublicKey?: string | null;
  // الجرس (مركز الإشعارات)
  bell?: ReactNode;
  branch?: BranchHomeData | null;
  factory?: FactoryHomeData | null;
  // أمين التغليف (بأي موقع)
  packaging?: { storeName: string; pending: number } | null;
  // المهام المتكررة لليوم (تنظيف، فحص حرارة…)
  tasks?: { total: number; done: number; late: number } | null;
};

/** الرئيسية للفرع (design/branch/Main) وللمصنع (design/factory/FactoryHome). */
export function StaffHome({
  staff,
  now,
  slot = null,
  monthly = [],
  vapidPublicKey = null,
  branch = null,
  factory = null,
  packaging = null,
  tasks = null,
  bell = null,
}: Props) {
  const today = businessDate(now);
  const day = dayNumberOf(today);
  const firstName = staff.fullName.split(" ")[0];
  const atFactory = staff.location?.kind === "factory";
  const atBranch = staff.location?.kind === "branch" && staff.roles.includes("branch_staff");
  const factoryRoles = staff.roles.filter((r) => r === "dispatcher" || r === "storekeeper");

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col gap-4 px-5 pt-5 pb-3">
      <header className="flex flex-col gap-1">
        <div className="flex items-center justify-between">
          <Logo priority />
          <span className="flex items-center gap-2">
            <span className="flex items-center gap-1.5 text-sm text-muted">
              {formatLongDate(today)} · يوم <DayBadge day={day} size="sm" />
            </span>
            {bell}
          </span>
        </div>
        <h1 className="mt-2 text-[26px] leading-tight font-bold">
          {greetingFor(now)}، {firstName}
        </h1>
        {atFactory ? (
          <ul className="flex flex-wrap gap-1.5" aria-label="الموقع والأدوار">
            {[staff.location?.name, ...factoryRoles.map((r) => ROLE_LABELS[r])].map((label) => (
              <li key={label} className="rounded-[10px] bg-quiet-strong px-2.5 py-0.5 text-[13px] text-muted">
                {label}
              </li>
            ))}
          </ul>
        ) : staff.location?.kind === "branch" ? (
          <p className="text-base text-muted">فرع {staff.location?.name}</p>
        ) : (
          <p className="text-base text-muted">{staff.location?.name}</p>
        )}
      </header>

      {slot && <CountReminder slot={slot} now={now} />}
      {monthly.length > 0 && <MonthlyCountBanner items={monthly} />}
      {tasks && tasks.total > 0 && <TodayTasksLink {...tasks} />}

      {atFactory && <FactoryTasks staff={staff} data={factory} />}
      {atBranch && <BranchTasks data={branch} />}
      {atFactory && staff.roles.includes("factory_manager") && (
        <Link
          href="/factory/report"
          className="flex h-14 items-center justify-center gap-2 rounded-[14px] border border-line bg-surface text-base font-semibold"
        >
          تقرير المصنع
        </Link>
      )}
      {atBranch && staff.roles.includes("branch_manager") && (
        <Link
          href="/branch"
          className="flex h-14 items-center justify-center gap-2 rounded-[14px] border border-line bg-surface text-base font-semibold"
        >
          تقرير الفرع
        </Link>
      )}
      {packaging && <PackagingTasks data={packaging} showTitle={staff.location?.kind !== "packaging"} />}
      {staff.roles.includes("purchasing") && (
        <TaskLink
          href="/purchasing"
          title="المشتريات"
          description="النواقص وطلبات المستودع وأوامر الشراء"
          icon={<CartIcon />}
        />
      )}

      <div className="grow" />
      <EnableNotifications vapidPublicKey={vapidPublicKey} />
      <LogoutButton className="self-center" />
    </main>
  );
}

function TodayTasksLink({ total, done, late }: { total: number; done: number; late: number }) {
  const description =
    done === total
      ? "خلصت كلها ✓"
      : late > 0
        ? `${done} من ${total} · ${late} متأخرة`
        : `${done} من ${total}`;
  return (
    <TaskLink
      href="/tasks"
      title="مهام اليوم"
      description={description}
      icon={
        <span className={late > 0 ? "text-danger" : done === total ? "text-ok" : ""}>
          <CheckListIcon />
        </span>
      }
      aside={<Badge n={total - done} />}
    />
  );
}

/** مجموعة مربعات بعنوان. إذا عددهم فردي، الأخير بياخذ السطر كله مشان ما يضل فراغ. */
function TileGroup({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section aria-label={title} className="flex flex-col gap-2.5">
      <h2 className="text-[15px] font-semibold text-muted">{title}</h2>
      <div className="grid grid-cols-2 gap-2.5 [&>*:last-child:nth-child(odd)]:col-span-2">{children}</div>
    </section>
  );
}

function Badge({ n }: { n: number }) {
  if (n <= 0) return null;
  return (
    <span className="flex h-8 min-w-8 items-center justify-center rounded-full bg-ink px-2 text-base font-bold text-white">
      {n}
    </span>
  );
}

function BranchTasks({ data }: { data: BranchHomeData | null }) {
  const incoming = data?.incoming ?? 0;
  const rawIncoming = data?.rawIncoming ?? 0;
  const shortages = data?.shortages ?? [];
  return (
    <>
      {shortages.length > 0 && (
        <Link
          href="/orders"
          className="flex items-center gap-3 rounded-[14px] border border-info bg-info-soft px-3.5 py-2.5 text-info-text"
        >
          <span className="shrink-0">
            <ListIcon size={24} />
          </span>
          <span className="flex min-w-0 grow flex-col">
            <strong className="text-[15px]">نواقص طلبية اليوم: {itemsPhrase(shortages.length)}</strong>
            <span className="text-[13px]">
              {shortages.slice(0, 3).map((name, i) => (
                <span key={name}>
                  {i > 0 && "، "}
                  <bdi>{name}</bdi>
                </span>
              ))}
              {shortages.length > 3 && " وغيرهم"}
            </span>
          </span>
          <span className="shrink-0 text-sm font-semibold underline">شوفهم</span>
        </Link>
      )}
      {data && data.nearExpiry.length > 0 && (
        <Link
          href="/waste"
          className="flex items-center gap-3 rounded-[14px] border border-danger-line bg-danger-soft px-3.5 py-2.5"
        >
          <svg
            width="24"
            height="24"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
            className="shrink-0 text-danger"
          >
            <circle cx="12" cy="13" r="8" />
            <path d="M12 9v4l2 2M9 2h6" />
          </svg>
          <span className="flex grow flex-col text-danger-text">
            <strong className="text-[15px]">
              {data.nearExpiry.length}{" "}
              {data.nearExpiry.length >= 3 && data.nearExpiry.length <= 10 ? "أصناف" : "صنف"} قربت تخلص مدتها
            </strong>
            <span dir="auto" className="text-[13px]">
              {data.nearExpiry.slice(0, 4).join("، ")} · بيعهم أول
            </span>
          </span>
        </Link>
      )}
      {data && data.belowMin.length > 0 && (
        <Link
          href="/order"
          className="flex items-center gap-3 rounded-[14px] border border-danger-line bg-danger-soft px-3.5 py-2.5"
        >
          <span className="shrink-0 text-danger">
            <CartIcon size={24} />
          </span>
          <span className="flex grow flex-col text-danger-text">
            <strong className="text-[15px]">
              {data.belowMin.length}{" "}
              {data.belowMin.length >= 3 && data.belowMin.length <= 10 ? "أصناف" : "صنف"} تحت الحد الأدنى
            </strong>
            <span dir="auto" className="text-[13px]">
              {data.belowMin
                .slice(0, 3)
                .map((b) => `${b.name} ${formatQuantity(b.qty, b.piecesPerCake)}`)
                .join("، ")}{" "}
              · اطلب
            </span>
          </span>
        </Link>
      )}
      <nav aria-label="المهام" className="flex flex-col gap-3">
        <TaskLink href="/count" title="جرد" description="عدّ الكيك الموجود بالفرع" icon={<ClipboardIcon />} />
        <TaskLink
          href="/orders"
          title="استلام"
          description={
            incoming === 0
              ? "ما في شي بالطريق"
              : incoming === 1
                ? "طلبية وحدة بالطريق"
                : `${incoming} طلبيات بالطريق`
          }
          icon={<TruckIcon />}
          aside={<Badge n={incoming} />}
        />
        <TaskLink href="/order" title="طلب" description="اطلب كيك من المصنع" icon={<CartIcon />} />
        <TaskLink
          href="/order/packaging"
          title="تغليف"
          description="علب وأكياس من مستودع التغليف"
          icon={<BoxIcon />}
        />
        <TaskLink
          href="/order/raw"
          title="مواد خام"
          description={rawIncoming > 0 ? "في مواد بالطريق، استلمها" : "كاكاو وغيره من المصنع"}
          icon={<BoxIcon />}
          aside={<Badge n={rawIncoming} />}
        />
      </nav>
      <div className="grid grid-cols-2 gap-3">
        <Link
          href="/waste"
          className="flex h-14 items-center justify-center gap-2 rounded-[14px] border border-line bg-surface text-base font-semibold"
        >
          <span className="text-danger">
            <TrashIcon size={20} />
          </span>
          تسجيل تالف
        </Link>
        <Link
          href="/orders"
          className="flex h-14 items-center justify-center gap-2 rounded-[14px] border border-line bg-surface text-base font-semibold"
        >
          <span className="text-muted">
            <ListIcon size={20} />
          </span>
          طلبياتي
        </Link>
      </div>
    </>
  );
}

function PackagingTasks({
  data,
  showTitle,
}: {
  data: { storeName: string; pending: number };
  // العنوان بس لموظف موقعه مش المستودع (فرع أو مصنع وعنده دور التغليف)
  showTitle: boolean;
}) {
  return (
    <section aria-label={data.storeName} className="flex flex-col gap-2.5">
      {showTitle && <h2 className="text-[15px] font-semibold text-muted">{data.storeName}</h2>}
      <div className="grid grid-cols-2 gap-2.5">
        <TaskLink
          variant="tile"
          href="/packaging"
          title="طلبات التغليف"
          icon={<ListIcon size={24} />}
          aside={<Badge n={data.pending} />}
        />
        <TaskLink
          variant="tile"
          href="/packaging/count"
          title="جرد المستودع"
          icon={<ClipboardIcon size={24} />}
        />
      </div>
    </section>
  );
}

function FactoryTasks({ staff, data }: { staff: CurrentStaff; data: FactoryHomeData | null }) {
  const isStorekeeper = staff.roles.includes("storekeeper");
  const isDispatcher = staff.roles.includes("dispatcher");
  const lastDay = data?.lastDay ?? [];
  // المواد الأولية لأمين المستودع بس (الإخراج ما بيفتح صفحتها)
  const rawBelowMin = isStorekeeper ? (data?.rawBelowMin ?? []) : [];
  const belowMin = data?.belowMin ?? [];
  const shortages = data?.shortages ?? [];
  const arriving = isStorekeeper ? (data?.purchaseArriving ?? 0) : 0;

  return (
    <>
      {arriving > 0 && (
        <Link
          href="/factory/raw/move"
          className="flex items-center gap-3 rounded-[14px] border border-info bg-info-soft px-3.5 py-2.5 text-info-text"
        >
          <TruckIcon size={24} />
          <strong className="text-[15px]">
            جاي من الموردين اليوم: {arriving === 1 ? "أمر شراء واحد" : `${arriving} أوامر شراء`}
          </strong>
        </Link>
      )}
      {(lastDay.length > 0 || rawBelowMin.length > 0 || belowMin.length > 0) && (
        <section aria-label="تنبيهات" className="flex flex-col gap-2">
          {lastDay.length > 0 && (
            <details className="group rounded-[14px] border border-danger-line bg-danger-soft text-danger-text">
              <summary className="flex cursor-pointer list-none items-center gap-3 px-3.5 py-2.5 [&::-webkit-details-marker]:hidden">
                <BatchBadge
                  productionDate={lastDay[0]!.productionDate}
                  shelfLifeDays={lastDay[0]!.shelfLifeDays}
                  frozen={lastDay[0]!.frozen}
                />
                <span className="flex grow flex-col">
                  <strong className="text-[15px]">
                    {lastDay.length === 1
                      ? `دفعة ${batchLabel(lastDay[0]!.productionDate, lastDay[0]!.shelfLifeDays).text} آخر يوم إلها`
                      : `${lastDay.length} دفعات آخر يوم إلها`}
                  </strong>
                  <span dir="auto" className="text-[13px]">
                    {lastDay
                      .slice(0, 2)
                      .map((b) => `${b.productName}: ${formatQuantity(b.qty, b.piecesPerCake)}`)
                      .join("، ")}{" "}
                    · لازم تطلع اليوم
                  </span>
                </span>
                <span aria-hidden className="text-lg transition-transform group-open:rotate-180">
                  ⌄
                </span>
              </summary>
              <div className="flex flex-col gap-2 border-t border-danger-line px-3.5 py-2.5">
                <table aria-label="الدفعات اللي آخر يوم إلها" className="w-full text-sm">
                  <thead>
                    <tr>
                      <th className="pb-1 text-start font-normal">الصنف</th>
                      <th className="pb-1 text-center font-normal">الدفعة</th>
                      <th className="pb-1 text-end font-normal">الموجود</th>
                    </tr>
                  </thead>
                  <tbody>
                    {lastDay.map((b) => (
                      <tr
                        key={`${b.productName}-${b.productionDate}-${b.frozen}`}
                        className="border-t border-danger-line"
                      >
                        <td dir="auto" className="py-1.5 text-start">
                          {b.productName}
                        </td>
                        <td className="py-1.5 text-center">
                          <BatchBadge
                            productionDate={b.productionDate}
                            shelfLifeDays={b.shelfLifeDays}
                            frozen={b.frozen}
                          />
                        </td>
                        <td className="py-1.5 text-end font-semibold">
                          {formatQuantity(b.qty, b.piecesPerCake)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <Link
                  href={isDispatcher ? "/factory/requests" : "/count"}
                  className="flex h-12 items-center justify-center rounded-xl bg-surface font-semibold text-ink"
                >
                  {isDispatcher ? "طلبات الفروع" : "جرد المصنع"}
                </Link>
              </div>
            </details>
          )}
          {belowMin.length > 0 && (
            <details className="group rounded-[14px] border border-danger-line bg-danger-soft text-danger-text">
              <summary className="flex cursor-pointer list-none items-center gap-3 px-3.5 py-2.5 [&::-webkit-details-marker]:hidden">
                <CartIcon size={24} />
                <span className="flex grow flex-col">
                  <strong className="text-[15px]">
                    {belowMin.length} {belowMin.length >= 3 && belowMin.length <= 10 ? "أصناف" : "صنف"}{" "}
                    بالمصنع تحت الحد الأدنى
                  </strong>
                  <span dir="auto" className="text-[13px]">
                    {belowMin
                      .slice(0, 3)
                      .map((b) => `${b.name} ${formatQuantity(b.qty, b.piecesPerCake)}`)
                      .join("، ")}
                  </span>
                </span>
                <span aria-hidden className="text-lg transition-transform group-open:rotate-180">
                  ⌄
                </span>
              </summary>
              <div className="border-t border-danger-line px-3.5 py-2.5">
                <table aria-label="الأصناف تحت الحد الأدنى" className="w-full text-sm">
                  <thead>
                    <tr>
                      <th className="pb-1 text-start font-normal">الصنف</th>
                      <th className="pb-1 text-center font-normal">الموجود</th>
                      <th className="pb-1 text-end font-normal">الحد الأدنى</th>
                    </tr>
                  </thead>
                  <tbody>
                    {belowMin.map((b) => (
                      <tr key={b.name} className="border-t border-danger-line">
                        <td dir="auto" className="py-1.5 text-start">
                          {b.name}
                        </td>
                        <td className="py-1.5 text-center font-semibold">
                          {formatQuantity(b.qty, b.piecesPerCake)}
                        </td>
                        <td className="py-1.5 text-end">{formatQuantity(b.min, b.piecesPerCake)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
          )}
          {rawBelowMin.length > 0 && (
            <Link
              href="/factory/raw"
              className="flex items-center gap-3 rounded-[14px] border border-warn-line bg-warn-soft px-3.5 py-2.5 text-warn-text"
            >
              <BoxIcon size={24} />
              <span className="flex flex-col">
                <strong className="text-[15px]">
                  {rawBelowMin.length === 1
                    ? "مادة وحدة"
                    : rawBelowMin.length === 2
                      ? "مادتين"
                      : `${rawBelowMin.length} مواد`}{" "}
                  تحت الحد الأدنى
                </strong>
                <span className="text-[13px]">{rawBelowMin.slice(0, 4).join("، ")}</span>
              </span>
            </Link>
          )}
        </section>
      )}
      {(isDispatcher || isStorekeeper) && (
        <TaskLink
          href="/factory/plan"
          title="خطة الإنتاج اليومي"
          description={
            shortages.length > 0
              ? `الحد الأدنى + النواقص (${itemsPhrase(shortages.length)})`
              : "الحد الأدنى + نواقص طلبية اليوم"
          }
          icon={<OvenIcon />}
        />
      )}
      {isDispatcher && (
        <TileGroup title="الإخراج للفروع">
          <TaskLink
            variant="tile"
            href="/factory/requests"
            title="طلبات الفروع"
            icon={<ListIcon size={24} />}
            aside={<Badge n={data?.pendingRequests ?? 0} />}
          />
          <TaskLink
            variant="tile"
            href="/factory/dispatch"
            title="إخراج جديد"
            icon={<TruckIcon size={24} />}
          />
          <TaskLink
            variant="tile"
            href="/factory/sheets"
            title="أوراق الإخراج"
            icon={<CheckListIcon size={24} />}
          />
          <TaskLink
            variant="tile"
            href="/factory/today"
            title="مجموع طلبات اليوم"
            icon={<ClipboardIcon size={24} />}
          />
        </TileGroup>
      )}
      {isStorekeeper && (
        <>
          <TileGroup title="الكيك بالمصنع">
            <TaskLink
              variant="tile"
              href="/factory/production"
              title="تسجيل إنتاج"
              icon={<OvenIcon size={24} />}
            />
            <TaskLink variant="tile" href="/count" title="جرد المصنع" icon={<ClipboardIcon size={24} />} />
            <TaskLink
              variant="tile"
              href="/waste"
              title="تالف"
              icon={
                <span className="text-danger">
                  <TrashIcon size={24} />
                </span>
              }
            />
            {data?.returnsEnabled && (
              <TaskLink
                variant="tile"
                href="/factory/returns"
                title="المرتجعات"
                icon={<ReturnIcon size={24} />}
                aside={<Badge n={data.openReturns} />}
              />
            )}
            {!isDispatcher && (
              <TaskLink
                variant="tile"
                href="/factory/today"
                title="مجموع طلبات اليوم"
                icon={<ClipboardIcon size={24} />}
              />
            )}
          </TileGroup>
          <TileGroup title="المواد الأولية">
            <TaskLink
              variant="tile"
              href="/factory/raw"
              title="الموجود والجرد"
              icon={<BoxIcon size={24} />}
            />
            <TaskLink
              variant="tile"
              href="/factory/raw/move"
              title="استلام مواد من مورد"
              icon={<TruckIcon size={24} />}
            />
            <TaskLink
              variant="tile"
              href="/factory/raw/requests"
              title="مواد خام للفروع"
              icon={<CartIcon size={24} />}
            />
          </TileGroup>
        </>
      )}
    </>
  );
}
