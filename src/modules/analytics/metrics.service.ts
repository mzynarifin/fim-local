// Lokasi: src/modules/analytics/metrics.service.ts
// Level Topologis: L11 (Layanan Agregasi Akhir untuk Modul S [Dashboard] & Modul T [Reporting])

import 'server-only';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { translateDatabaseOrRpcError } from '@/lib/errors/app-error';

export interface StandardizedExecutiveMetrics {
  // 1. Metrik Lead & Temperatur
  leads: {
    totalActiveLeads: number;
    hotLeadsCount: number;
    warmLeadsCount: number;
    coldLeadsCount: number;
  };
  // 2. Metrik Penjualan & Kontrak (Dipisahkan tegas sesuai Kamus Metrik Bagian 3.1)
  salesAndContracts: {
    salesClosingsCount: number; // Jumlah Deal dengan sales_outcome_status = 'CLOSED_WON'
    totalContractedSalesValue: number; // Sum(final_deal_value) dari Deal 'CLOSED_WON'
    activeUnderContractCount: number; // Deal dengan contract_status = 'UNDER_CONTRACT'
  };
  // 3. Metrik Realisasi Kas, Refund & Piutang
  finance: {
    grossVerifiedCashInflow: number; // Sum(paid_amount) dari payment_records 'VERIFIED'
    totalRefundedOutflow: number; // Sum(refund_amount) dari refund_transactions 'COMPLETED'
    netVerifiedCashInflow: number; // Gross Verified - Total Refunded
    totalForfeitedRetainedFunds: number; // Sum(forfeited_retained_amount) dari bookings 'CANCELLED'
    outstandingReceivablesTotal: number; // Sum(remaining_amount) dari jadwal aktif belum 'PAID'
    overdueReceivablesAmount: number; // Sum(remaining_amount) dari jadwal berstatus 'OVERDUE'
    pendingVerificationCount: number; // Antrean bukti bayar 'PENDING_VERIFICATION'
  };
  // 4. Metrik Status Inventaris Unit (Ketetapan Final TC-01A: SOLD hanya saat lunas / 100% FULLY_DISBURSED)
  unitInventory: {
    availableUnitsCount: number; // status = 'AVAILABLE'
    heldUnitsCount: number; // status = 'HELD' (Ditahan sementara 72 jam)
    unitsUnderContractOrBookedCount: number; // status = 'BOOKED' (Termasuk Cash Bertahap Under Contract & KPR belum cair 100%)
    unitsFullySoldCount: number; // status = 'SOLD' (Lunas 100% / KPR FULLY_DISBURSED)
  };
  // 5. Metrik Pencairan KPR (Hanya pengajuan berstatus APPROVED / COMPLETED)
  kprDisbursementSummary: {
    totalApprovedLoanPlafond: number;
    totalPrimaryDisbursed: number;
    totalSubsequentDisbursed: number;
    totalRemainingUndisbursed: number;
  };
}

function normalizeMetrics(raw: StandardizedExecutiveMetrics): StandardizedExecutiveMetrics {
  // JSONB number di-normalisasi agar kontrak service tetap konsisten walaupun
  // driver/database mengembalikan nilai NUMERIC sebagai string.
  const toNumber = (value: number | string | null | undefined) => Number(value ?? 0);

  return {
    leads: {
      totalActiveLeads: toNumber(raw.leads?.totalActiveLeads),
      hotLeadsCount: toNumber(raw.leads?.hotLeadsCount),
      warmLeadsCount: toNumber(raw.leads?.warmLeadsCount),
      coldLeadsCount: toNumber(raw.leads?.coldLeadsCount),
    },
    salesAndContracts: {
      salesClosingsCount: toNumber(raw.salesAndContracts?.salesClosingsCount),
      totalContractedSalesValue: toNumber(raw.salesAndContracts?.totalContractedSalesValue),
      activeUnderContractCount: toNumber(raw.salesAndContracts?.activeUnderContractCount),
    },
    finance: {
      grossVerifiedCashInflow: toNumber(raw.finance?.grossVerifiedCashInflow),
      totalRefundedOutflow: toNumber(raw.finance?.totalRefundedOutflow),
      netVerifiedCashInflow: toNumber(raw.finance?.netVerifiedCashInflow),
      totalForfeitedRetainedFunds: toNumber(raw.finance?.totalForfeitedRetainedFunds),
      outstandingReceivablesTotal: toNumber(raw.finance?.outstandingReceivablesTotal),
      overdueReceivablesAmount: toNumber(raw.finance?.overdueReceivablesAmount),
      pendingVerificationCount: toNumber(raw.finance?.pendingVerificationCount),
    },
    unitInventory: {
      availableUnitsCount: toNumber(raw.unitInventory?.availableUnitsCount),
      heldUnitsCount: toNumber(raw.unitInventory?.heldUnitsCount),
      unitsUnderContractOrBookedCount: toNumber(
        raw.unitInventory?.unitsUnderContractOrBookedCount
      ),
      unitsFullySoldCount: toNumber(raw.unitInventory?.unitsFullySoldCount),
    },
    kprDisbursementSummary: {
      totalApprovedLoanPlafond: toNumber(
        raw.kprDisbursementSummary?.totalApprovedLoanPlafond
      ),
      totalPrimaryDisbursed: toNumber(raw.kprDisbursementSummary?.totalPrimaryDisbursed),
      totalSubsequentDisbursed: toNumber(
        raw.kprDisbursementSummary?.totalSubsequentDisbursed
      ),
      totalRemainingUndisbursed: toNumber(
        raw.kprDisbursementSummary?.totalRemainingUndisbursed
      ),
    },
  };
}

async function getMetricsFromTables(
  supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>
): Promise<StandardizedExecutiveMetrics> {
  const [
    leadsRes,
    dealsRes,
    verifiedPaymentsRes,
    pendingPaymentsRes,
    completedRefundsRes,
    cancelledBookingsRes,
    activeSchedulesRes,
    unitsRes,
    kprAppsRes,
  ] = await Promise.all([
    supabase
      .from('leads')
      .select('id, lead_temperature, pipeline_stage')
      .not('pipeline_stage', 'in', '("CLOSED_WON","CLOSED_LOST")'),
    supabase
      .from('deals')
      .select(
        'id, final_deal_value, sales_outcome_status, contract_status, payment_settlement_status'
      ),
    supabase
      .from('payment_records')
      .select('paid_amount')
      .eq('verification_status', 'VERIFIED'),
    supabase
      .from('payment_records')
      .select('id', { count: 'exact', head: true })
      .eq('verification_status', 'PENDING_VERIFICATION'),
    supabase
      .from('refund_transactions')
      .select('refund_amount')
      .eq('status', 'COMPLETED'),
    supabase
      .from('bookings')
      .select('forfeited_retained_amount')
      .eq('status', 'CANCELLED'),
    supabase
      .from('payment_schedules')
      .select('remaining_amount, status')
      .in('status', ['UNPAID', 'PARTIALLY_PAID', 'OVERDUE']),
    supabase.from('units').select('status'),
    supabase
      .from('kpr_applications')
      .select(
        'approved_loan_amount, primary_disbursed_amount, subsequent_disbursed_amount, remaining_undisbursed_amount'
      )
      .in('application_status', ['APPROVED', 'COMPLETED'])
      .not('approved_loan_amount', 'is', null),
  ]);

  const responses = [
    leadsRes,
    dealsRes,
    verifiedPaymentsRes,
    pendingPaymentsRes,
    completedRefundsRes,
    cancelledBookingsRes,
    activeSchedulesRes,
    unitsRes,
    kprAppsRes,
  ];
  const failedResponse = responses.find((response) => response.error);
  if (failedResponse?.error) {
    throw translateDatabaseOrRpcError(failedResponse.error);
  }

  const leads = leadsRes.data ?? [];
  const deals = dealsRes.data ?? [];
  const verifiedPayments = verifiedPaymentsRes.data ?? [];
  const completedRefunds = completedRefundsRes.data ?? [];
  const cancelledBookings = cancelledBookingsRes.data ?? [];
  const activeSchedules = activeSchedulesRes.data ?? [];
  const units = unitsRes.data ?? [];
  const kprApps = kprAppsRes.data ?? [];

  const closedWonDeals = deals.filter((deal) => deal.sales_outcome_status === 'CLOSED_WON');
  const underContractDeals = deals.filter(
    (deal) => deal.contract_status === 'UNDER_CONTRACT'
  );
  const grossVerifiedCashInflow = verifiedPayments.reduce(
    (sum, payment) => sum + Number(payment.paid_amount),
    0
  );
  const totalRefundedOutflow = completedRefunds.reduce(
    (sum, refund) => sum + Number(refund.refund_amount),
    0
  );
  const totalForfeitedRetainedFunds = cancelledBookings.reduce(
    (sum, booking) => sum + Number(booking.forfeited_retained_amount),
    0
  );
  const outstandingReceivablesTotal = activeSchedules.reduce(
    (sum, schedule) => sum + Number(schedule.remaining_amount),
    0
  );
  const overdueReceivablesAmount = activeSchedules
    .filter((schedule) => schedule.status === 'OVERDUE')
    .reduce((sum, schedule) => sum + Number(schedule.remaining_amount), 0);

  return {
    leads: {
      totalActiveLeads: leads.length,
      hotLeadsCount: leads.filter((lead) => lead.lead_temperature === 'HOT').length,
      warmLeadsCount: leads.filter((lead) => lead.lead_temperature === 'WARM').length,
      coldLeadsCount: leads.filter((lead) => lead.lead_temperature === 'COLD').length,
    },
    salesAndContracts: {
      salesClosingsCount: closedWonDeals.length,
      totalContractedSalesValue: closedWonDeals.reduce(
        (sum, deal) => sum + Number(deal.final_deal_value),
        0
      ),
      activeUnderContractCount: underContractDeals.length,
    },
    finance: {
      grossVerifiedCashInflow,
      totalRefundedOutflow,
      netVerifiedCashInflow: grossVerifiedCashInflow - totalRefundedOutflow,
      totalForfeitedRetainedFunds,
      outstandingReceivablesTotal,
      overdueReceivablesAmount,
      pendingVerificationCount: pendingPaymentsRes.count ?? 0,
    },
    unitInventory: {
      availableUnitsCount: units.filter((unit) => unit.status === 'AVAILABLE').length,
      heldUnitsCount: units.filter((unit) => unit.status === 'HELD').length,
      unitsUnderContractOrBookedCount: units.filter((unit) => unit.status === 'BOOKED')
        .length,
      unitsFullySoldCount: units.filter((unit) => unit.status === 'SOLD').length,
    },
    kprDisbursementSummary: {
      totalApprovedLoanPlafond: kprApps.reduce(
        (sum, kpr) => sum + Number(kpr.approved_loan_amount ?? 0),
        0
      ),
      totalPrimaryDisbursed: kprApps.reduce(
        (sum, kpr) => sum + Number(kpr.primary_disbursed_amount ?? 0),
        0
      ),
      totalSubsequentDisbursed: kprApps.reduce(
        (sum, kpr) => sum + Number(kpr.subsequent_disbursed_amount ?? 0),
        0
      ),
      totalRemainingUndisbursed: kprApps.reduce(
        (sum, kpr) => sum + Number(kpr.remaining_undisbursed_amount ?? 0),
        0
      ),
    },
  };
}

export const ExecutiveMetricsService = {
  /**
   * Mengambil seluruh metrik standar sesuai cakupan RLS pengguna yang sedang login
   * (Sales = Pribadi, Supervisor = Timnya, Admin = Seluruh Perusahaan).
   * Side effect system sweep dijadwalkan oleh page layer dengan `after()` agar
   * tidak memblokir response metrik.
   */
  async getStandardizedMetrics(): Promise<StandardizedExecutiveMetrics> {
    const supabase = await createSupabaseServerClient();

    const { data, error } = await supabase.rpc('rpc_get_executive_metrics');
    if (!error && data) {
      return normalizeMetrics(data as StandardizedExecutiveMetrics);
    }

    // Backward-compatible fallback saat migrasi RPC belum terapkan di database.
    // Query langsung tetap memakai client SSR sehingga RLS role pengguna tetap berlaku.
    return getMetricsFromTables(supabase);
  },
};
