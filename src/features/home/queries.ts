import "server-only";
import type { CurrentStaff } from "@/features/auth/session";
import {
  monthlyForRoles,
  type MonthlyCountDue,
  type MonthlyCountRow,
  type OpenSlot,
} from "@/features/reminders/queries";
import { createClient } from "@/lib/supabase/server";

export interface BranchHomeData {
  incoming: number;
  // مواد خام طلعت من المصنع ولسا ما انستلمت (20 ديسمبر)
  rawIncoming?: number;
  // أصناف من طلبية اليوم ما طلعت من المصنع كاملة (27 ديسمبر)
  shortages?: string[];
  nearExpiry: string[];
  // تحت الحد الأدنى: اسم الصنف والموجود والحد (بالقطع)
  belowMin: { name: string; qty: number; min: number; piecesPerCake: number | null }[];
}

export interface FactoryHomeData {
  pendingRequests: number;
  // أصناف ناقصة من طلبية اليوم (لخطة الإنتاج)
  shortages?: string[];
  lastDay: {
    productName: string;
    dayNumber: number;
    productionDate: string;
    shelfLifeDays: number;
    frozen: boolean;
    qty: number;
    piecesPerCake: number | null;
  }[];
  openReturns: number;
  returnsEnabled: boolean;
  rawBelowMin: string[];
  // أوامر شراء جاية اليوم (أو فات يومها)، وطلبات الشراء اللي لسا ما انرد عليها
  purchaseArriving?: number;
  // كيك المصنع تحت الحد الأدنى
  belowMin: { name: string; qty: number; min: number; piecesPerCake: number | null }[];
}

export interface HomeSummary {
  unread: number;
  slot: OpenSlot | null;
  monthly: MonthlyCountDue[];
  branch: BranchHomeData | null;
  factory: FactoryHomeData | null;
  packaging: { storeName: string; pending: number } | null;
  tasks: { total: number; done: number; late: number };
}

interface RawHomeSummary {
  features: { tasks: boolean };
  unread: number;
  monthly: MonthlyCountRow[];
  slot?: { time_of_day: string; slot_at: string; status: OpenSlot["status"] } | null;
  tasks?: { total: number; done: number; late: number } | null;
  branch?: BranchHomeData;
  factory?: FactoryHomeData;
  packaging?: { storeName: string; pending: number };
}

/**
 * الصفحة الرئيسية للموظف برحلة وحدة لقاعدة البيانات (home_summary، خطة السرعة المرحلة 2):
 * الموعد، الجرد الشهري، أرقام الفرع/المصنع/التغليف، المهام، وعدد الإشعارات غير المقروءة.
 */
export async function homeSummary(staff: CurrentStaff): Promise<HomeSummary> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("home_summary", {
    p_location: (staff.location?.id ?? null) as string,
    p_roles: [...staff.roles],
  });
  if (error) throw new Error(`Could not load the home summary: ${error.message}`);
  const h = data as unknown as RawHomeSummary;
  return {
    unread: h.unread ?? 0,
    slot: h.slot ? { timeOfDay: h.slot.time_of_day, slotAt: h.slot.slot_at, status: h.slot.status } : null,
    monthly: monthlyForRoles(h.monthly ?? [], staff.roles),
    branch: h.branch ?? null,
    factory: h.factory ?? null,
    packaging: h.packaging ?? null,
    tasks: h.features.tasks && h.tasks ? h.tasks : { total: 0, done: 0, late: 0 },
  };
}
