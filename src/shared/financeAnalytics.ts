import type {
  AppointmentStatus,
  FinanceAppointmentRecord,
  FinancialEntry,
  PackagePlan,
  PaymentMethod,
  ServiceCatalogItem,
  Subscription,
} from './types';

export type FinancePeriod = 'hoje' | '7d' | '30d' | 'tudo';

export interface RevenueStreamSlice {
  key: 'avulso' | 'pacotes' | 'spa' | 'taxidog';
  label: string;
  amountCents: number;
  percent: number;
  color: string;
}

export interface PaymentMixItem {
  method: PaymentMethod;
  label: string;
  amountCents: number;
  percent: number;
}

export interface ExpenseBreakdownItem {
  category: FinancialEntry['category'];
  label: string;
  amountCents: number;
  shareOfExpensesPercent: number;
  shareOfRevenuePercent: number;
  color: string;
}

export interface GroomerFinanceStat {
  groomerName: string;
  petsCount: number;
  benchMinutes: number;
  serviceRevenueCents: number;
  revenuePerHourCents: number;
  spaCount: number;
  commissionCents: number;
}

export interface CashflowBucket {
  label: string;
  startIso: string;
  endIso: string;
  paidInCents: number;
  pendingInCents: number;
  outCents: number;
}

export interface ReceivableQueueItem {
  id: string;
  source: 'caixa' | 'agenda';
  title: string;
  subtitle: string;
  amountCents: number;
  dueDate: string;
  paymentMethod: PaymentMethod;
  entryId?: string;
  appointmentId?: string;
  appointmentStatus?: AppointmentStatus;
  petName?: string;
  tutorName?: string;
  tutorPhone?: string;
  servicesLabel?: string;
}

export interface GroomingFinanceDashboard {
  period: FinancePeriod;
  startDate: string;
  endDate: string;
  futureEnd: string;
  paidRevenueCents: number;
  pendingLedgerRevenueCents: number;
  pendingAgendaRevenueCents: number;
  totalReceivableCents: number;
  projectedRevenueCents: number;
  paidExpenseCents: number;
  pendingExpenseCents: number;
  totalExpenseCents: number;
  netCashCents: number;
  projectedNetCents: number;
  netMarginPercent: number;
  pixSharePercent: number;
  goal: {
    monthKey: string;
    targetCents: number;
    confirmedCents: number;
    scheduledCents: number;
    totalProjectedCents: number;
    progressPercent: number;
    remainingCents: number;
    remainingBathsEstimate: number;
  };
  bench: {
    petsServedCount: number;
    totalBenchMinutes: number;
    totalBenchValueCents: number;
    avgTicketCents: number;
    revenuePerBenchHourCents: number;
    supplyCostPerPetCents: number;
    spaUpsellCount: number;
    spaUpsellRatePercent: number;
    spaRevenueCents: number;
    potentialMonthlyUpsellCents: number;
  };
  revenueStreams: RevenueStreamSlice[];
  revenueMixTotalCents: number;
  paymentMix: PaymentMixItem[];
  expenseBreakdown: ExpenseBreakdownItem[];
  taxiDog: {
    directFeeCents: number;
    vipPackageAllocationCents: number;
    totalRevenueCents: number;
    fuelExpenseCents: number;
    ridesCount: number;
    netCents: number;
    status: 'lucrativo' | 'equilibrado' | 'subsidiado' | 'sem_dados';
  };
  club: {
    activeCount: number;
    mrrCents: number;
    remainingCredits: number;
    deferredCreditsValueCents: number;
    renewalsDueCount: number;
    renewalsValueCents: number;
  };
  groomerStats: GroomerFinanceStat[];
  cashflowSeries: CashflowBucket[];
  receivables: ReceivableQueueItem[];
}

export interface ComputeGroomingFinanceInput {
  todayIso: string;
  period: FinancePeriod;
  entries: FinancialEntry[];
  appointments: FinanceAppointmentRecord[];
  subscriptions: Subscription[];
  plans: PackagePlan[];
  catalog: ServiceCatalogItem[];
  groomers: string[];
  monthlyGoalCents: number;
  commissionRatePercent: number;
}

const EXPENSE_META: Array<{
  category: FinancialEntry['category'];
  label: string;
  color: string;
}> = [
  { category: 'insumos_banho', label: 'Shampoos & Cosméticos', color: '#0ea5e9' },
  { category: 'combustivel_taxidog', label: 'Combustível TaxiDog', color: '#f59e0b' },
  { category: 'comissao_equipe', label: 'Comissão Equipe', color: '#8b5cf6' },
  { category: 'manutencao', label: 'Afiação & Manutenção', color: '#ec4899' },
  { category: 'fixo_estrutura', label: 'Estrutura & Energia', color: '#ef4444' },
];

const SPA_NAME_REGEX = /hidrata|argan|desembol|unha|oral|spa/i;

export function shiftIso(isoDate: string, deltaDays: number): string {
  const safe = /^\d{4}-\d{2}-\d{2}$/.test(isoDate) ? isoDate : '2026-01-01';
  const [y, m, d] = safe.split('-').map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, (d || 1) + deltaDays));
  return dt.toISOString().slice(0, 10);
}

function formatShortBr(isoDate: string): string {
  return `${isoDate.slice(8, 10)}/${isoDate.slice(5, 7)}`;
}

function inRange(dateIso: string | undefined | null, start: string, end: string): boolean {
  if (!dateIso) return false;
  return dateIso >= start && dateIso <= end;
}

function safePct(part: number, total: number): number {
  if (total <= 0 || !Number.isFinite(part) || !Number.isFinite(total)) return 0;
  return Math.round((part / total) * 100);
}

function normalizePercentsTo100(values: number[]): number[] {
  const total = values.reduce((acc, v) => acc + Math.max(0, v), 0);
  if (total <= 0) return values.map(() => 0);
  const raw = values.map((v) => (Math.max(0, v) / total) * 100);
  const rounded = raw.map((x) => Math.floor(x));
  let remainder = 100 - rounded.reduce((a, b) => a + b, 0);
  const order = raw
    .map((x, idx) => ({ idx, frac: x - Math.floor(x), val: values[idx] }))
    .sort((a, b) => b.frac - a.frac || b.val - a.val);
  for (let i = 0; i < order.length && remainder > 0; i++) {
    if (order[i].val > 0) {
      rounded[order[i].idx] += 1;
      remainder -= 1;
    }
  }
  return rounded;
}

function isSpaAddonLine(
  line: { serviceId: string; name: string },
  catalogById: Map<string, ServiceCatalogItem>
): boolean {
  const item = catalogById.get(line.serviceId);
  if (item && (item.category === 'spa' || item.category === 'higiene')) return true;
  return SPA_NAME_REGEX.test(line.name || '');
}

export function computeGroomingFinanceDashboard(
  input: ComputeGroomingFinanceInput
): GroomingFinanceDashboard {
  const {
    todayIso,
    period,
    entries,
    appointments,
    subscriptions,
    plans,
    catalog,
    groomers,
  } = input;

  const monthlyGoalCents = Math.max(100_00, Math.round(input.monthlyGoalCents || 1_200_000));
  const commissionRatePercent = Math.min(80, Math.max(0, Number(input.commissionRatePercent) || 0));

  const startDate =
    period === 'hoje'
      ? todayIso
      : period === '7d'
        ? shiftIso(todayIso, -6)
        : period === '30d'
          ? shiftIso(todayIso, -29)
          : '0000-01-01';
  const endDate = period === 'tudo' ? '9999-12-31' : todayIso;
  const futureEnd =
    period === 'hoje'
      ? todayIso
      : period === '7d'
        ? shiftIso(todayIso, 7)
        : period === '30d'
          ? shiftIso(todayIso, 14)
          : '9999-12-31';

  const linkedApptIds = new Set<string>();
  for (const e of entries) {
    if (e.appointmentId) linkedApptIds.add(e.appointmentId);
  }

  const catalogById = new Map<string, ServiceCatalogItem>();
  for (const item of catalog) {
    catalogById.set(item.id, item);
  }

  const subById = new Map<string, Subscription>();
  for (const sub of subscriptions) {
    subById.set(sub.id, sub);
  }

  const planById = new Map<string, PackagePlan>();
  for (const pl of plans) {
    planById.set(pl.id, pl);
  }

  const activeAppointments = appointments.filter((a) => a.status !== 'cancelado');

  // 1. Realized & Pending Cashflow (zero double counting)
  let paidRevenueCents = 0;
  let pendingLedgerRevenueCents = 0;
  let pendingAgendaRevenueCents = 0;
  let paidExpenseCents = 0;
  let pendingExpenseCents = 0;

  let supplyAndMaintExpenseCents = 0;
  let fuelExpenseCents = 0;
  let ledgerTaxiFeeCents = 0;
  let ledgerClubRevenueCents = 0;
  let ledgerSingleServiceCents = 0;

  const expenseTotals = new Map<FinancialEntry['category'], number>();
  const paymentTotals: Record<'pix' | 'cartao' | 'dinheiro', number> = {
    pix: 0,
    cartao: 0,
    dinheiro: 0,
  };

  for (const e of entries) {
    const refDate = e.status === 'pago' ? e.entryDate : e.dueDate || e.entryDate;
    if (e.type === 'receita') {
      if (e.status === 'pago' && inRange(e.entryDate, startDate, endDate)) {
        paidRevenueCents += e.amountCents;
        if (e.paymentMethod === 'pix' || e.paymentMethod === 'cartao' || e.paymentMethod === 'dinheiro') {
          paymentTotals[e.paymentMethod] += e.amountCents;
        }
        if (e.category === 'taxidog') ledgerTaxiFeeCents += e.amountCents;
        else if (e.category === 'pacote_assinatura') ledgerClubRevenueCents += e.amountCents;
        else ledgerSingleServiceCents += e.amountCents;
      } else if (e.status === 'pendente' && inRange(refDate, startDate, futureEnd)) {
        pendingLedgerRevenueCents += e.amountCents;
        if (e.category === 'taxidog') ledgerTaxiFeeCents += e.amountCents;
        else if (e.category === 'pacote_assinatura') ledgerClubRevenueCents += e.amountCents;
        else ledgerSingleServiceCents += e.amountCents;
      }
    } else {
      if (e.status === 'pago' && inRange(e.entryDate, startDate, endDate)) {
        paidExpenseCents += e.amountCents;
        expenseTotals.set(e.category, (expenseTotals.get(e.category) || 0) + e.amountCents);
        if (e.category === 'insumos_banho' || e.category === 'manutencao') {
          supplyAndMaintExpenseCents += e.amountCents;
        }
        if (e.category === 'combustivel_taxidog') fuelExpenseCents += e.amountCents;
      } else if (e.status === 'pendente' && inRange(refDate, startDate, futureEnd)) {
        pendingExpenseCents += e.amountCents;
        expenseTotals.set(e.category, (expenseTotals.get(e.category) || 0) + e.amountCents);
        if (e.category === 'insumos_banho' || e.category === 'manutencao') {
          supplyAndMaintExpenseCents += e.amountCents;
        }
        if (e.category === 'combustivel_taxidog') fuelExpenseCents += e.amountCents;
      }
    }
  }

  let unlinkedTaxiFeeCents = 0;
  let unlinkedAvulsoCents = 0;
  let unlinkedSpaCents = 0;
  let benchSpaRevenueCents = 0;
  let taxiRidesCount = 0;
  let taxiPackageRidesCount = 0;

  let petsServedCount = 0;
  let totalBenchMinutes = 0;
  let totalBenchValueCents = 0;
  let spaUpsellCount = 0;

  const groomerMap = new Map<
    string,
    {
      groomerName: string;
      petsCount: number;
      benchMinutes: number;
      serviceRevenueCents: number;
      spaCount: number;
    }
  >();

  for (const name of groomers) {
    const clean = (name || '').trim();
    if (clean && !groomerMap.has(clean)) {
      groomerMap.set(clean, {
        groomerName: clean,
        petsCount: 0,
        benchMinutes: 0,
        serviceRevenueCents: 0,
        spaCount: 0,
      });
    }
  }

  for (const a of activeAppointments) {
    const isLinked = linkedApptIds.has(a.id);

    // Unlinked cash & pending revenue accounting
    if (!isLinked && a.totalCents > 0) {
      if (a.paymentStatus === 'pago' && inRange(a.scheduledDate, startDate, endDate)) {
        paidRevenueCents += a.totalCents;
        if (a.paymentMethod === 'pix' || a.paymentMethod === 'cartao' || a.paymentMethod === 'dinheiro') {
          paymentTotals[a.paymentMethod] += a.totalCents;
        }
      } else if (a.paymentStatus === 'pendente' && inRange(a.scheduledDate, startDate, futureEnd)) {
        pendingAgendaRevenueCents += a.totalCents;
      }
    }

    // Bench & Groomer unit economics across window [startDate, futureEnd]
    if (!inRange(a.scheduledDate, startDate, futureEnd)) continue;

    petsServedCount += 1;
    const duration = Math.max(15, Number(a.durationMinutes || 50));
    totalBenchMinutes += duration;

    const taxiFee = Math.max(0, Number(a.taxiFeeCents || 0));
    if (a.taxiMode !== 'nenhum') {
      taxiRidesCount += 1;
      if (a.paymentStatus === 'pacote' || Boolean(a.subscriptionId)) {
        taxiPackageRidesCount += 1;
      }
    }

    const linePricesSum = (a.services || []).reduce((acc, s) => acc + Math.max(0, s.priceCents || 0), 0);
    const isPackageSession =
      (a.paymentStatus === 'pacote' || Boolean(a.subscriptionId)) && linePricesSum === 0;

    let attributedServiceCents = 0;
    if (isPackageSession) {
      const sub = a.subscriptionId ? subById.get(a.subscriptionId) : undefined;
      if (sub && sub.totalCredits > 0) {
        attributedServiceCents = Math.round(sub.priceCents / Math.max(1, sub.totalCredits));
      } else {
        attributedServiceCents = 6000;
      }
    } else if (a.totalCents > 0 || taxiFee > 0) {
      attributedServiceCents = Math.max(0, a.totalCents - taxiFee);
    } else {
      attributedServiceCents = linePricesSum;
    }

    totalBenchValueCents += attributedServiceCents + taxiFee;

    // Detect Spa / Hidratação / Higiene add-ons
    let hasSpaAddon = false;
    let apptSpaCents = 0;
    for (const line of a.services || []) {
      if (isSpaAddonLine(line, catalogById)) {
        hasSpaAddon = true;
        if (line.priceCents > 0) {
          apptSpaCents += line.priceCents;
        } else {
          const catItem = catalogById.get(line.serviceId);
          if (catItem && catItem.basePriceCents > 0) {
            apptSpaCents += catItem.basePriceCents;
          }
        }
      }
    }
    if (hasSpaAddon) {
      spaUpsellCount += 1;
      benchSpaRevenueCents += apptSpaCents;
    }

    // Track unlinked revenue streams for the donut mix
    if (!isLinked) {
      unlinkedTaxiFeeCents += taxiFee;
      if (!isPackageSession) {
        const spaPortion = Math.min(attributedServiceCents, apptSpaCents);
        unlinkedSpaCents += spaPortion;
        unlinkedAvulsoCents += Math.max(0, attributedServiceCents - spaPortion);
      }
    }

    // Groomer productivity (STRICTLY excludes taxiFeeCents!)
    const gName = (a.groomerName || 'Valéria').trim() || 'Valéria';
    const current = groomerMap.get(gName) || {
      groomerName: gName,
      petsCount: 0,
      benchMinutes: 0,
      serviceRevenueCents: 0,
      spaCount: 0,
    };
    current.petsCount += 1;
    current.benchMinutes += duration;
    current.serviceRevenueCents += attributedServiceCents;
    if (hasSpaAddon) current.spaCount += 1;
    groomerMap.set(gName, current);
  }

  const totalReceivableCents = pendingLedgerRevenueCents + pendingAgendaRevenueCents;
  const projectedRevenueCents = paidRevenueCents + totalReceivableCents;
  const totalExpenseCents = paidExpenseCents + pendingExpenseCents;
  const netCashCents = paidRevenueCents - paidExpenseCents;
  const projectedNetCents = projectedRevenueCents - totalExpenseCents;
  const netMarginPercent = safePct(netCashCents, paidRevenueCents);

  const paymentMethodTotal =
    paymentTotals.pix + paymentTotals.cartao + paymentTotals.dinheiro;
  const pixSharePercent = safePct(paymentTotals.pix, paymentMethodTotal);

  // 2. Revenue Streams Mix (4 streams normalized to 100%)
  const rawAvulso = ledgerSingleServiceCents + unlinkedAvulsoCents;
  const rawPacotes = ledgerClubRevenueCents;
  const rawSpa = unlinkedSpaCents;
  const rawTaxi = ledgerTaxiFeeCents + unlinkedTaxiFeeCents;
  const streamAmounts = [rawAvulso, rawPacotes, rawSpa, rawTaxi];
  const streamPcts = normalizePercentsTo100(streamAmounts);
  const revenueStreams: RevenueStreamSlice[] = [
    {
      key: 'avulso',
      label: 'Banho & Tosa Avulso',
      amountCents: rawAvulso,
      percent: streamPcts[0],
      color: '#125b8c',
    },
    {
      key: 'pacotes',
      label: 'Clube & Pacotes',
      amountCents: rawPacotes,
      percent: streamPcts[1],
      color: '#6366f1',
    },
    {
      key: 'spa',
      label: 'Spa & Adicionais',
      amountCents: rawSpa,
      percent: streamPcts[2],
      color: '#059669',
    },
    {
      key: 'taxidog',
      label: 'TaxiDog',
      amountCents: rawTaxi,
      percent: streamPcts[3],
      color: '#0ea5e9',
    },
  ];
  const revenueMixTotalCents = streamAmounts.reduce((a, b) => a + b, 0);

  // 3. Payment Method Mix
  const payValues = [paymentTotals.pix, paymentTotals.cartao, paymentTotals.dinheiro];
  const payPcts = normalizePercentsTo100(payValues);
  const paymentMix: PaymentMixItem[] = [
    { method: 'pix', label: 'PIX (taxa zero)', amountCents: paymentTotals.pix, percent: payPcts[0] },
    { method: 'cartao', label: 'Cartão', amountCents: paymentTotals.cartao, percent: payPcts[1] },
    { method: 'dinheiro', label: 'Dinheiro', amountCents: paymentTotals.dinheiro, percent: payPcts[2] },
  ];

  // 4. Cost Structure Breakdown
  const expenseBreakdown: ExpenseBreakdownItem[] = EXPENSE_META.map((meta) => {
    const amountCents = expenseTotals.get(meta.category) || 0;
    return {
      category: meta.category,
      label: meta.label,
      amountCents,
      shareOfExpensesPercent: safePct(amountCents, totalExpenseCents),
      shareOfRevenuePercent: safePct(amountCents, projectedRevenueCents),
      color: meta.color,
    };
  });

  // 5. Clube Órbita Recurring Metrics
  let activeCount = 0;
  let mrrCents = 0;
  let remainingCredits = 0;
  let deferredCreditsValueCents = 0;
  let renewalsDueCount = 0;
  let renewalsValueCents = 0;
  let vipPackageTaxiAllocation = 0;

  for (const sub of subscriptions) {
    if (sub.status === 'encerrado') continue;
    const rem = Math.max(0, sub.totalCredits - sub.usedCredits);
    const creditUnit = sub.totalCredits > 0 ? sub.priceCents / sub.totalCredits : 0;

    if (sub.status === 'ativo' || sub.status === 'vencendo') {
      activeCount += 1;
      mrrCents += sub.priceCents;
      remainingCredits += rem;
      deferredCreditsValueCents += Math.round(rem * creditUnit);

      const plan = planById.get(sub.planId);
      if (sub.taxiMode !== 'nenhum' || plan?.includesTaxi) {
        if (period === '30d' || period === 'tudo') {
          vipPackageTaxiAllocation += Math.round(sub.priceCents * 0.22);
        }
      }
    }

    if (sub.status === 'vencendo' || sub.status === 'vencido' || rem <= 1) {
      renewalsDueCount += 1;
      renewalsValueCents += sub.priceCents;
    }
  }

  if (period === 'hoje' || period === '7d') {
    vipPackageTaxiAllocation = taxiPackageRidesCount * 1800;
  }

  // 6. TaxiDog P&L
  const directFeeCents = rawTaxi;
  const totalTaxiRev = directFeeCents + vipPackageTaxiAllocation;
  const taxiNetCents = totalTaxiRev - fuelExpenseCents;
  const taxiStatus: GroomingFinanceDashboard['taxiDog']['status'] =
    totalTaxiRev === 0 && fuelExpenseCents === 0
      ? 'sem_dados'
      : taxiNetCents > 1500
        ? 'lucrativo'
        : taxiNetCents >= -1500
          ? 'equilibrado'
          : 'subsidiado';

  // 7. Bench KPIs
  const avgTicketCents =
    petsServedCount > 0 ? Math.round(totalBenchValueCents / petsServedCount) : 0;
  const revenuePerBenchHourCents =
    totalBenchMinutes > 0
      ? Math.round((totalBenchValueCents / totalBenchMinutes) * 60)
      : 0;
  const supplyCostPerPetCents =
    petsServedCount > 0 ? Math.round(supplyAndMaintExpenseCents / petsServedCount) : 0;
  const spaUpsellRatePercent = safePct(spaUpsellCount, petsServedCount);
  const potentialMonthlyUpsellCents =
    petsServedCount > spaUpsellCount
      ? Math.max(1, Math.round((petsServedCount - spaUpsellCount) * 0.35)) * 3800
      : 0;

  // 8. Groomer Stats (sorted by serviceRevenueCents desc)
  const groomerStats: GroomerFinanceStat[] = Array.from(groomerMap.values())
    .map((g) => ({
      ...g,
      revenuePerHourCents:
        g.benchMinutes > 0 ? Math.round((g.serviceRevenueCents / g.benchMinutes) * 60) : 0,
      commissionCents: Math.round(g.serviceRevenueCents * (commissionRatePercent / 100)),
    }))
    .sort((a, b) => b.serviceRevenueCents - a.serviceRevenueCents || b.petsCount - a.petsCount);

  // 9. Cashflow Time Series
  const cashflowSeries: CashflowBucket[] =
    period === 'hoje' || period === '7d'
      ? Array.from({ length: 7 }, (_, i) => {
          const iso = shiftIso(todayIso, i - 5);
          return {
            label: formatShortBr(iso),
            startIso: iso,
            endIso: iso,
            paidInCents: 0,
            pendingInCents: 0,
            outCents: 0,
          };
        })
      : Array.from({ length: 6 }, (_, i) => {
          const startIso = shiftIso(todayIso, -29 + i * 6);
          const endIso = shiftIso(startIso, 5);
          return {
            label: formatShortBr(startIso),
            startIso,
            endIso,
            paidInCents: 0,
            pendingInCents: 0,
            outCents: 0,
          };
        });

  for (const e of entries) {
    const targetDate = e.status === 'pago' ? e.entryDate : e.dueDate || e.entryDate;
    const bucket = cashflowSeries.find((b) => inRange(targetDate, b.startIso, b.endIso));
    if (!bucket) continue;
    if (e.type === 'receita') {
      if (e.status === 'pago') bucket.paidInCents += e.amountCents;
      else bucket.pendingInCents += e.amountCents;
    } else {
      bucket.outCents += e.amountCents;
    }
  }

  for (const a of activeAppointments) {
    if (linkedApptIds.has(a.id) || a.totalCents <= 0) continue;
    const bucket = cashflowSeries.find((b) => inRange(a.scheduledDate, b.startIso, b.endIso));
    if (!bucket) continue;
    if (a.paymentStatus === 'pago') bucket.paidInCents += a.totalCents;
    else if (a.paymentStatus === 'pendente') bucket.pendingInCents += a.totalCents;
  }

  // 10. Unified Receivables Queue
  const receivables: ReceivableQueueItem[] = [];
  for (const e of entries) {
    if (e.type === 'receita' && e.status === 'pendente') {
      receivables.push({
        id: `caixa-${e.id}`,
        source: 'caixa',
        entryId: e.id,
        title: e.title,
        subtitle: e.tutorName ? `Tutor: ${e.tutorName}` : 'Lançamento no Caixa',
        amountCents: e.amountCents,
        dueDate: e.dueDate || e.entryDate,
        paymentMethod: e.paymentMethod,
        tutorName: e.tutorName || undefined,
      });
    }
  }
  for (const a of activeAppointments) {
    if (!linkedApptIds.has(a.id) && a.paymentStatus === 'pendente' && a.totalCents > 0) {
      const servicesLabel = (a.services || []).map((s) => s.name).join(' + ') || 'Banho SpacePet';
      receivables.push({
        id: `agenda-${a.id}`,
        source: 'agenda',
        appointmentId: a.id,
        appointmentStatus: a.status,
        title: `${a.petName || 'Pet'} · ${servicesLabel}`,
        subtitle: `Tutor: ${a.tutorName || 'Cliente'} · ${a.scheduledTime}`,
        amountCents: a.totalCents,
        dueDate: a.scheduledDate,
        paymentMethod: a.paymentMethod,
        petName: a.petName,
        tutorName: a.tutorName,
        tutorPhone: a.tutorPhone,
        servicesLabel,
      });
    }
  }
  receivables.sort((a, b) => a.dueDate.localeCompare(b.dueDate));

  // 11. Monthly Calendar Goal
  const monthKey = todayIso.slice(0, 7);
  let monthConfirmed = 0;
  let monthScheduled = 0;
  for (const e of entries) {
    if (e.type !== 'receita') continue;
    const d = e.status === 'pago' ? e.entryDate : e.dueDate || e.entryDate;
    if (d.startsWith(monthKey)) {
      if (e.status === 'pago') monthConfirmed += e.amountCents;
      else monthScheduled += e.amountCents;
    }
  }
  for (const a of activeAppointments) {
    if (linkedApptIds.has(a.id) || a.totalCents <= 0) continue;
    if (a.scheduledDate.startsWith(monthKey)) {
      if (a.paymentStatus === 'pago') monthConfirmed += a.totalCents;
      else if (a.paymentStatus === 'pendente') monthScheduled += a.totalCents;
    }
  }
  const monthProjected = monthConfirmed + monthScheduled;
  const remainingCents = Math.max(0, monthlyGoalCents - monthProjected);
  const ticketRef = avgTicketCents > 0 ? avgTicketCents : 8800;
  const remainingBathsEstimate = remainingCents > 0 ? Math.ceil(remainingCents / ticketRef) : 0;

  return {
    period,
    startDate,
    endDate,
    futureEnd,
    paidRevenueCents,
    pendingLedgerRevenueCents,
    pendingAgendaRevenueCents,
    totalReceivableCents,
    projectedRevenueCents,
    paidExpenseCents,
    pendingExpenseCents,
    totalExpenseCents,
    netCashCents,
    projectedNetCents,
    netMarginPercent,
    pixSharePercent,
    goal: {
      monthKey,
      targetCents: monthlyGoalCents,
      confirmedCents: monthConfirmed,
      scheduledCents: monthScheduled,
      totalProjectedCents: monthProjected,
      progressPercent: Math.min(100, safePct(monthProjected, monthlyGoalCents)),
      remainingCents,
      remainingBathsEstimate,
    },
    bench: {
      petsServedCount,
      totalBenchMinutes,
      totalBenchValueCents,
      avgTicketCents,
      revenuePerBenchHourCents,
      supplyCostPerPetCents,
      spaUpsellCount,
      spaUpsellRatePercent,
      spaRevenueCents: benchSpaRevenueCents,
      potentialMonthlyUpsellCents,
    },
    revenueStreams,
    revenueMixTotalCents,
    paymentMix,
    expenseBreakdown,
    taxiDog: {
      directFeeCents,
      vipPackageAllocationCents: vipPackageTaxiAllocation,
      totalRevenueCents: totalTaxiRev,
      fuelExpenseCents,
      ridesCount: taxiRidesCount,
      netCents: taxiNetCents,
      status: taxiStatus,
    },
    club: {
      activeCount,
      mrrCents,
      remainingCredits,
      deferredCreditsValueCents,
      renewalsDueCount,
      renewalsValueCents,
    },
    groomerStats,
    cashflowSeries,
    receivables,
  };
}
