import type {
  BusinessIntelligenceReport,
  Category,
  Customer,
  Expense,
  FinanceIncome,
  FinanceSummary,
  Order,
  Product,
  SimplePaymentStage,
} from '../types.ts';

export function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function roundPct(numerator: number, denominator: number): number {
  if (!Number.isFinite(denominator) || denominator <= 0) return 0;
  return Math.round(((numerator / denominator) * 100 + Number.EPSILON) * 100) / 100;
}

export interface OrderFinancialBreakdown {
  total: number;
  dueNow: number;
  remainingCod: number;
  isActive: boolean;
  isCancelled: boolean;
  isFullRefunded: boolean;
  codSettled: boolean;
  depositCollected: number;
  codCollected: number;
  confirmedPaidGross: number;
  grossCashInflow: number;
  executedRefund: number;
  executedPartialRefund: number;
  executedFullRefund: number;
  requestedRefundPending: number;
  approvedRefundPending: number;
  netOrderSales: number;
  collectedCash: number;
  awaitingPayment: number;
  awaitingVerification: number;
  rejectedPayment: number;
  pendingPrepayment: number;
  pendingCod: number;
}

export function computeOrderFinancialBreakdown(o: Order): OrderFinancialBreakdown {
  const total = roundMoney(Math.max(0, Number(o.total_amount || 0)));
  const dueNow =
    o.amount_due_now !== undefined &&
    o.amount_due_now !== null &&
    Number.isFinite(Number(o.amount_due_now)) &&
    Number(o.amount_due_now) >= 0
      ? Math.min(total, roundMoney(Number(o.amount_due_now)))
      : o.payment_plan === 'full_100'
      ? total
      : Math.round(total * 0.5);
  const remainingCod = roundMoney(Math.max(0, total - dueNow));
  const isCancelled = o.order_status === 'cancelled';
  const isFullRefunded = o.order_status === 'refunded';
  const isActive = !isCancelled && !isFullRefunded;
  const codSettled = Boolean(o.cod_settled) && isActive;
  const depositCollected = isActive && o.payment_status === 'paid' ? dueNow : 0;
  const codCollected = isActive && remainingCod > 0 && codSettled ? remainingCod : 0;
  const confirmedPaidGross = roundMoney(depositCollected + codCollected);

  let executedRefund = 0;
  let executedPartialRefund = 0;
  let executedFullRefund = 0;
  let requestedRefundPending = 0;
  let approvedRefundPending = 0;

  const recordedRefund = Number(o.refunded_amount || 0);
  if (isFullRefunded) {
    if (Number.isFinite(recordedRefund) && recordedRefund > 0) {
      executedRefund = roundMoney(Math.min(total, recordedRefund));
    } else if (o.payment_status === 'refunded') {
      executedRefund = dueNow;
    }
    executedFullRefund = executedRefund;
  } else if (isActive) {
    if (o.refund_status === 'executed' && Number.isFinite(recordedRefund) && recordedRefund > 0) {
      executedRefund = roundMoney(Math.min(confirmedPaidGross, recordedRefund));
      executedPartialRefund = executedRefund;
    } else if (o.refund_status === 'approved' && Number.isFinite(recordedRefund) && recordedRefund > 0) {
      approvedRefundPending = roundMoney(Math.min(confirmedPaidGross, recordedRefund));
    } else if (o.refund_status === 'requested' && Number.isFinite(recordedRefund) && recordedRefund > 0) {
      requestedRefundPending = roundMoney(Math.min(total, recordedRefund));
    }
  }

  // Gross cash inflow includes active confirmed cash + cash originally received on now-refunded orders
  const grossCashInflow = isActive ? confirmedPaidGross : isFullRefunded ? executedFullRefund : 0;
  const netOrderSales = isActive ? roundMoney(Math.max(0, total - executedPartialRefund)) : 0;
  const collectedCash = isActive ? roundMoney(Math.max(0, confirmedPaidGross - executedPartialRefund)) : 0;

  const awaitingPayment = isActive && o.payment_status === 'pending' ? dueNow : 0;
  const awaitingVerification = isActive && o.payment_status === 'pending_verification' ? dueNow : 0;
  const rejectedPayment = isActive && o.payment_status === 'rejected' ? dueNow : 0;
  const pendingPrepayment = roundMoney(awaitingPayment + awaitingVerification + rejectedPayment);
  const pendingCod = isActive && remainingCod > 0 && !codSettled ? remainingCod : 0;

  return {
    total,
    dueNow,
    remainingCod,
    isActive,
    isCancelled,
    isFullRefunded,
    codSettled,
    depositCollected,
    codCollected,
    confirmedPaidGross,
    grossCashInflow,
    executedRefund,
    executedPartialRefund,
    executedFullRefund,
    requestedRefundPending,
    approvedRefundPending,
    netOrderSales,
    collectedCash,
    awaitingPayment,
    awaitingVerification,
    rejectedPayment,
    pendingPrepayment,
    pendingCod,
  };
}

export function getSimplePaymentStage(order: Order): SimplePaymentStage {
  if (order.order_status === 'refunded' || order.payment_status === 'refunded') {
    return 'refunded';
  }
  if (order.payment_status === 'rejected') {
    return 'payment_rejected';
  }
  const fin = computeOrderFinancialBreakdown(order);
  if (order.payment_status === 'paid') {
    if (fin.remainingCod > 0 && !order.cod_settled) {
      return 'partially_paid';
    }
    return 'payment_confirmed';
  }
  if (order.payment_status === 'pending_verification') {
    if (order.payment_proof_url) {
      return 'receipt_uploaded';
    }
    return 'under_review';
  }
  const method = String(order.payment_method || '').toLowerCase();
  if (
    order.order_status === 'pending_payment' ||
    method === 'instapay' ||
    method === 'vodafone_cash' ||
    method === 'bank_transfer' ||
    method === 'card'
  ) {
    return 'awaiting_payment';
  }
  return 'unpaid';
}

function getIsoWeekStart(isoDate: string): string {
  const dt = new Date(`${isoDate.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(dt.getTime())) return isoDate.slice(0, 10);
  const day = dt.getUTCDay();
  const diff = (day === 0 ? -6 : 1) - day; // Monday start
  dt.setUTCDate(dt.getUTCDate() + diff);
  return dt.toISOString().slice(0, 10);
}

export function computeFinanceSummary(params: {
  orders: Order[];
  products: Product[];
  expenses: Expense[];
  otherIncomes?: FinanceIncome[];
  from?: string;
  to?: string;
  isSandbox?: boolean;
  costAssumptionNote?: string | null;
}): FinanceSummary {
  const { products, isSandbox = false, costAssumptionNote = null } = params;
  const from = params.from && params.from.trim() ? params.from.trim().slice(0, 10) : '';
  const to = params.to && params.to.trim() ? params.to.trim().slice(0, 10) : '';

  const orders = params.orders.filter((o) => {
    const d = (o.created_at || '').slice(0, 10);
    if (from && d < from) return false;
    if (to && d > to) return false;
    return true;
  });

  const expenses = (params.expenses || []).filter((e) => {
    const d = (e.expense_date || '').slice(0, 10);
    if (from && d < from) return false;
    if (to && d > to) return false;
    return true;
  });

  const otherIncomes = (params.otherIncomes || []).filter((inc) => {
    const d = (inc.income_date || '').slice(0, 10);
    if (from && d < from) return false;
    if (to && d > to) return false;
    return true;
  });

  const productCostMap = new Map<number, number>();
  const productInfoMap = new Map<number, { name: string; sku: string; cost: number }>();
  for (const p of products) {
    const c = Number(p.cost_price || 0);
    productCostMap.set(p.id, c);
    productInfoMap.set(p.id, { name: p.name, sku: p.sku, cost: c });
  }

  let totalOrdersPlaced = orders.length;
  let activeOrdersCount = 0;
  let paidOrdersCount = 0;
  let unpaidOrdersCount = 0;
  let cancelledOrdersCount = 0;
  let fullRefundedOrdersCount = 0;

  let grossMerchandiseValue = 0;
  let totalDiscounts = 0;
  let shippingRevenue = 0;
  let grossOrderValue = 0;
  let grossSales = 0;
  let cashInHand = 0;
  let cashInflows = 0;
  let awaitingPaymentTotal = 0;
  let awaitingVerificationTotal = 0;
  let rejectedPaymentsTotal = 0;
  let pendingPaymentsTotal = 0;
  let pendingCodWithCouriers = 0;
  let settledCodTotal = 0;
  let refundsRequestedTotal = 0;
  let refundsApprovedPendingTotal = 0;
  let partialRefundsExecuted = 0;
  let fullRefundsExecuted = 0;
  let totalRefunded = 0;
  let totalCogs = 0;
  let missingCostItemsCount = 0;
  const missingCostProductSet = new Set<string>();

  const dailyMap = new Map<string, { date: string; orders: number; sales: number; moneyIn: number; moneyOut: number }>();
  const weeklyMap = new Map<string, { weekStart: string; orders: number; sales: number; moneyIn: number; moneyOut: number }>();
  const monthlyMap = new Map<
    string,
    { month: string; orders: number; sales: number; moneyIn: number; moneyOut: number; expenses: number; cogs: number; netProfit: number }
  >();
  const paymentMethodMap = new Map<
    string,
    { method: string; ordersCount: number; totalSales: number; collected: number; pending: number }
  >();
  const productSalesMap = new Map<
    number,
    { productId: number; name: string; sku: string; unitsSold: number; sales: number; cost: number; missingCost: boolean }
  >();

  const touchDay = (date: string) => {
    let row = dailyMap.get(date);
    if (!row) {
      row = { date, orders: 0, sales: 0, moneyIn: 0, moneyOut: 0 };
      dailyMap.set(date, row);
    }
    return row;
  };
  const touchWeek = (weekStart: string) => {
    let row = weeklyMap.get(weekStart);
    if (!row) {
      row = { weekStart, orders: 0, sales: 0, moneyIn: 0, moneyOut: 0 };
      weeklyMap.set(weekStart, row);
    }
    return row;
  };
  const touchMonth = (month: string) => {
    let row = monthlyMap.get(month);
    if (!row) {
      row = { month, orders: 0, sales: 0, moneyIn: 0, moneyOut: 0, expenses: 0, cogs: 0, netProfit: 0 };
      monthlyMap.set(month, row);
    }
    return row;
  };

  for (const raw of orders) {
    const fin = computeOrderFinancialBreakdown(raw);
    const orderDate = (raw.created_at || '').slice(0, 10) || new Date().toISOString().slice(0, 10);
    const orderWeek = getIsoWeekStart(orderDate);
    const orderMonth = orderDate.slice(0, 7);

    cashInflows = roundMoney(cashInflows + fin.grossCashInflow);
    totalRefunded = roundMoney(totalRefunded + fin.executedRefund);
    partialRefundsExecuted = roundMoney(partialRefundsExecuted + fin.executedPartialRefund);
    fullRefundsExecuted = roundMoney(fullRefundsExecuted + fin.executedFullRefund);
    refundsRequestedTotal = roundMoney(refundsRequestedTotal + fin.requestedRefundPending);
    refundsApprovedPendingTotal = roundMoney(refundsApprovedPendingTotal + fin.approvedRefundPending);

    if (fin.grossCashInflow > 0) {
      const d = touchDay(orderDate);
      const w = touchWeek(orderWeek);
      const m = touchMonth(orderMonth);
      d.moneyIn = roundMoney(d.moneyIn + fin.grossCashInflow);
      w.moneyIn = roundMoney(w.moneyIn + fin.grossCashInflow);
      m.moneyIn = roundMoney(m.moneyIn + fin.grossCashInflow);
    }
    if (fin.executedRefund > 0) {
      const refundDate = (raw.refunded_at || raw.updated_at || raw.created_at || '').slice(0, 10) || orderDate;
      const d = touchDay(refundDate);
      const w = touchWeek(getIsoWeekStart(refundDate));
      const m = touchMonth(refundDate.slice(0, 7));
      d.moneyOut = roundMoney(d.moneyOut + fin.executedRefund);
      w.moneyOut = roundMoney(w.moneyOut + fin.executedRefund);
      m.moneyOut = roundMoney(m.moneyOut + fin.executedRefund);
    }

    if (fin.isCancelled) {
      cancelledOrdersCount += 1;
      continue;
    }
    if (fin.isFullRefunded) {
      fullRefundedOrdersCount += 1;
      continue;
    }

    activeOrdersCount += 1;
    if (raw.payment_status === 'paid') paidOrdersCount += 1;
    else unpaidOrdersCount += 1;

    grossMerchandiseValue = roundMoney(grossMerchandiseValue + Number(raw.subtotal || 0));
    totalDiscounts = roundMoney(totalDiscounts + Number(raw.discount_amount || 0));
    shippingRevenue = roundMoney(shippingRevenue + Number(raw.shipping_cost || 0));
    grossOrderValue = roundMoney(grossOrderValue + fin.total);
    grossSales = roundMoney(grossSales + fin.netOrderSales);
    cashInHand = roundMoney(cashInHand + fin.collectedCash);

    awaitingPaymentTotal = roundMoney(awaitingPaymentTotal + fin.awaitingPayment);
    awaitingVerificationTotal = roundMoney(awaitingVerificationTotal + fin.awaitingVerification);
    rejectedPaymentsTotal = roundMoney(rejectedPaymentsTotal + fin.rejectedPayment);
    pendingPaymentsTotal = roundMoney(pendingPaymentsTotal + fin.pendingPrepayment);
    pendingCodWithCouriers = roundMoney(pendingCodWithCouriers + fin.pendingCod);
    settledCodTotal = roundMoney(settledCodTotal + fin.codCollected);

    const d = touchDay(orderDate);
    const w = touchWeek(orderWeek);
    const m = touchMonth(orderMonth);
    d.orders += 1;
    d.sales = roundMoney(d.sales + fin.netOrderSales);
    w.orders += 1;
    w.sales = roundMoney(w.sales + fin.netOrderSales);
    m.orders += 1;
    m.sales = roundMoney(m.sales + fin.netOrderSales);

    const pmKey = String(raw.payment_method || 'other');
    const pmEntry = paymentMethodMap.get(pmKey) || {
      method: pmKey,
      ordersCount: 0,
      totalSales: 0,
      collected: 0,
      pending: 0,
    };
    pmEntry.ordersCount += 1;
    pmEntry.totalSales = roundMoney(pmEntry.totalSales + fin.netOrderSales);
    pmEntry.collected = roundMoney(pmEntry.collected + fin.collectedCash);
    pmEntry.pending = roundMoney(pmEntry.pending + fin.pendingPrepayment + fin.pendingCod);
    paymentMethodMap.set(pmKey, pmEntry);

    let orderCogs = 0;
    for (const item of raw.items || []) {
      const qty = Math.max(0, Number(item.quantity || 0));
      const unitCost = item.product_id ? (productCostMap.get(item.product_id) ?? 0) : 0;
      const lineCost = roundMoney(unitCost * qty);
      orderCogs = roundMoney(orderCogs + lineCost);
      totalCogs = roundMoney(totalCogs + lineCost);
      if (qty > 0 && unitCost <= 0) {
        missingCostItemsCount += qty;
        missingCostProductSet.add(item.product_name || item.product_sku || `Product #${item.product_id || '?'}`);
      }
      if (item.product_id) {
        const info = productInfoMap.get(item.product_id);
        const existingProd = productSalesMap.get(item.product_id) || {
          productId: item.product_id,
          name: info?.name || item.product_name || `Product #${item.product_id}`,
          sku: info?.sku || item.product_sku || '',
          unitsSold: 0,
          sales: 0,
          cost: 0,
          missingCost: unitCost <= 0,
        };
        existingProd.unitsSold += qty;
        existingProd.sales = roundMoney(existingProd.sales + Number(item.line_total || 0));
        existingProd.cost = roundMoney(existingProd.cost + lineCost);
        if (unitCost <= 0) existingProd.missingCost = true;
        productSalesMap.set(item.product_id, existingProd);
      }
    }
    m.cogs = roundMoney(m.cogs + orderCogs);
  }

  // Other Business Income (tracked separately from order sales; confirmed counts in collected cash & available cash)
  let otherIncomeConfirmedTotal = 0;
  let otherIncomePendingTotal = 0;
  for (const inc of otherIncomes) {
    const amt = roundMoney(Math.max(0, Number(inc.amount || 0)));
    if (amt <= 0) continue;
    const incDate = (inc.income_date || inc.created_at || '').slice(0, 10) || new Date().toISOString().slice(0, 10);
    if (inc.status === 'pending') {
      otherIncomePendingTotal = roundMoney(otherIncomePendingTotal + amt);
    } else {
      otherIncomeConfirmedTotal = roundMoney(otherIncomeConfirmedTotal + amt);
      cashInflows = roundMoney(cashInflows + amt);
      cashInHand = roundMoney(cashInHand + amt);
      const d = touchDay(incDate);
      const w = touchWeek(getIsoWeekStart(incDate));
      const m = touchMonth(incDate.slice(0, 7));
      d.moneyIn = roundMoney(d.moneyIn + amt);
      w.moneyIn = roundMoney(w.moneyIn + amt);
      m.moneyIn = roundMoney(m.moneyIn + amt);
    }
  }

  // Expenses: Inventory Purchases are tracked separately from Operating Business Expenses so they are NEVER double-counted with COGS!
  let totalExpenses = 0;
  let paidExpensesTotal = 0;
  let pendingExpensesTotal = 0;
  let inventoryPurchasesTotal = 0;
  let paidInventoryPurchasesTotal = 0;
  let pendingInventoryPurchasesTotal = 0;
  const expensesByCategory: Record<string, number> = {};
  const expenseMonthMap = new Map<string, { month: string; total: number; paid: number; pending: number; inventoryPurchases: number }>();

  for (const e of expenses) {
    const amt = roundMoney(Math.max(0, Number(e.amount || 0)));
    const isPending = e.payment_status === 'pending' || (e.payment_status as string) === 'unpaid';
    const isInventoryPurchase = e.category === 'inventory_purchase';
    const expDate = (e.expense_date || e.created_at || '').slice(0, 10) || new Date().toISOString().slice(0, 10);
    const expMonth = expDate.slice(0, 7);

    const em = expenseMonthMap.get(expMonth) || {
      month: expMonth,
      total: 0,
      paid: 0,
      pending: 0,
      inventoryPurchases: 0,
    };

    expensesByCategory[e.category] = roundMoney((expensesByCategory[e.category] || 0) + amt);

    if (isInventoryPurchase) {
      inventoryPurchasesTotal = roundMoney(inventoryPurchasesTotal + amt);
      em.inventoryPurchases = roundMoney(em.inventoryPurchases + amt);
      if (isPending) {
        pendingInventoryPurchasesTotal = roundMoney(pendingInventoryPurchasesTotal + amt);
      } else {
        paidInventoryPurchasesTotal = roundMoney(paidInventoryPurchasesTotal + amt);
        const d = touchDay(expDate);
        const w = touchWeek(getIsoWeekStart(expDate));
        const m = touchMonth(expMonth);
        d.moneyOut = roundMoney(d.moneyOut + amt);
        w.moneyOut = roundMoney(w.moneyOut + amt);
        m.moneyOut = roundMoney(m.moneyOut + amt);
      }
    } else {
      totalExpenses = roundMoney(totalExpenses + amt);
      em.total = roundMoney(em.total + amt);
      const m = touchMonth(expMonth);
      m.expenses = roundMoney(m.expenses + amt);
      if (isPending) {
        pendingExpensesTotal = roundMoney(pendingExpensesTotal + amt);
        em.pending = roundMoney(em.pending + amt);
      } else {
        paidExpensesTotal = roundMoney(paidExpensesTotal + amt);
        em.paid = roundMoney(em.paid + amt);
        const d = touchDay(expDate);
        const w = touchWeek(getIsoWeekStart(expDate));
        d.moneyOut = roundMoney(d.moneyOut + amt);
        w.moneyOut = roundMoney(w.moneyOut + amt);
        m.moneyOut = roundMoney(m.moneyOut + amt);
      }
    }
    expenseMonthMap.set(expMonth, em);
  }

  for (const m of monthlyMap.values()) {
    m.netProfit = roundMoney(m.sales - m.cogs - m.expenses);
  }

  const totalPendingAll = roundMoney(pendingPaymentsTotal + pendingCodWithCouriers + otherIncomePendingTotal);
  const outstandingBalance = totalPendingAll;
  const grossProfit = roundMoney(grossSales - totalCogs);
  const grossMarginPct = roundPct(grossProfit, grossSales);
  const netProfit = roundMoney(grossSales + otherIncomeConfirmedTotal - totalCogs - totalExpenses);
  const realizedNetProfit = roundMoney(cashInHand - totalCogs - totalExpenses);
  const netMarginPct = roundPct(netProfit, grossSales + otherIncomeConfirmedTotal);
  const totalMoneyCollected = cashInflows;
  const cashOutflows = roundMoney(totalRefunded + paidExpensesTotal + paidInventoryPurchasesTotal);
  const totalMoneyOutPaid = cashOutflows;
  const expectedCashBalance = roundMoney(cashInflows - cashOutflows);
  const availableCash = expectedCashBalance;

  const dailySales = Array.from(dailyMap.values())
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(-30);
  const weeklySales = Array.from(weeklyMap.values())
    .sort((a, b) => a.weekStart.localeCompare(b.weekStart))
    .slice(-16);
  const monthlySales = Array.from(monthlyMap.values())
    .sort((a, b) => a.month.localeCompare(b.month));
  const expensesByMonth = Array.from(expenseMonthMap.values())
    .sort((a, b) => b.month.localeCompare(a.month));
  const paymentMethodsBreakdown = Array.from(paymentMethodMap.values())
    .sort((a, b) => b.totalSales - a.totalSales);
  const bestSellingProducts = Array.from(productSalesMap.values())
    .map((p) => ({
      ...p,
      profit: roundMoney(p.sales - p.cost),
    }))
    .sort((a, b) => b.sales - a.sales)
    .slice(0, 12);

  return {
    totalOrdersPlaced,
    activeOrdersCount,
    paidOrdersCount,
    unpaidOrdersCount,
    cancelledOrdersCount,
    fullRefundedOrdersCount,
    grossMerchandiseValue,
    totalDiscounts,
    shippingRevenue,
    grossOrderValue,
    grossSales,
    cashInHand,
    cashInflows,
    cashOutflows,
    expectedCashBalance,
    otherIncomeConfirmedTotal,
    otherIncomePendingTotal,
    totalMoneyCollected,
    totalMoneyOutPaid,
    availableCash,
    awaitingPaymentTotal,
    awaitingVerificationTotal,
    rejectedPaymentsTotal,
    pendingPaymentsTotal,
    pendingCodWithCouriers,
    settledCodTotal,
    totalPendingAll,
    refundsRequestedTotal,
    refundsApprovedPendingTotal,
    partialRefundsExecuted,
    fullRefundsExecuted,
    totalRefunded,
    outstandingBalance,
    totalCogs,
    missingCostItemsCount,
    missingCostProductNames: Array.from(missingCostProductSet).slice(0, 10),
    grossProfit,
    grossMarginPct,
    totalExpenses,
    paidExpensesTotal,
    pendingExpensesTotal,
    inventoryPurchasesTotal,
    paidInventoryPurchasesTotal,
    pendingInventoryPurchasesTotal,
    netProfit,
    realizedNetProfit,
    netMarginPct,
    expensesByCategory,
    expensesByMonth,
    dailySales,
    weeklySales,
    monthlySales,
    paymentMethodsBreakdown,
    bestSellingProducts,
    isSandbox,
    costAssumptionNote,
  };
}

export function computeBusinessIntelligence(params: {
  environment: 'production' | 'sandbox';
  orders: Order[];
  products: Product[];
  categories: Category[];
  customers: Customer[];
  expenses: Expense[];
  otherIncomes?: FinanceIncome[];
  from?: string;
  to?: string;
  costAssumptionNote?: string | null;
}): BusinessIntelligenceReport {
  const { environment, products, categories, customers, costAssumptionNote = null } = params;
  const from = params.from && params.from.trim() ? params.from.trim().slice(0, 10) : null;
  const to = params.to && params.to.trim() ? params.to.trim().slice(0, 10) : null;

  const filteredOrders = params.orders.filter((o) => {
    const d = (o.created_at || '').slice(0, 10);
    if (from && d < from) return false;
    if (to && d > to) return false;
    return true;
  });

  const finance = computeFinanceSummary({
    orders: params.orders,
    products,
    expenses: params.expenses,
    otherIncomes: params.otherIncomes,
    from: from || undefined,
    to: to || undefined,
    isSandbox: environment === 'sandbox',
    costAssumptionNote,
  });

  // Sales trends (monthly, weekly, daily)
  const monthMap = new Map<
    string,
    { month: string; orders: number; completedOrders: number; cancelledOrders: number; netRevenue: number; collectedCash: number }
  >();
  const weekMap = new Map<string, { weekStart: string; orders: number; netRevenue: number }>();
  const dayMap = new Map<string, { day: string; orders: number; netRevenue: number }>();
  const statusCounts = new Map<string, number>();
  const govMap = new Map<string, { governorate: string; orders: number; netRevenue: number }>();

  // Product metrics
  const prodStats = new Map<number, { unitsSold: number; grossRevenue: number }>();

  // Customer metrics within filtered orders
  const custOrdersMap = new Map<string, { activeOrders: number; totalOrders: number; spend: number; months: Set<string>; firstMonth: string; hasReturn: boolean }>();

  // Operational timing metrics
  let verifyHoursSum = 0;
  let verifyCount = 0;
  let processHoursSum = 0;
  let processCount = 0;
  let deliveryHoursSum = 0;
  let deliveryCount = 0;
  let completedOrders = 0;
  let cancelledOrders = 0;
  let refundedOrders = 0;
  let rejectedPaymentOrders = 0;
  let delayedOrdersCount = 0;
  let deliveryIssueOrdersCount = 0;

  // Reference "now" = latest order date in dataset or current clock
  const maxOrderMs = filteredOrders.reduce(
    (m, o) => Math.max(m, Date.parse(o.created_at || '') || 0),
    Date.now()
  );

  for (const o of filteredOrders) {
    const fin = computeOrderFinancialBreakdown(o);
    const day = (o.created_at || '').slice(0, 10);
    const month = day.slice(0, 7);
    const weekStart = getIsoWeekStart(day);

    statusCounts.set(o.order_status, (statusCounts.get(o.order_status) || 0) + 1);
    if (o.order_status === 'delivered') completedOrders++;
    if (o.order_status === 'cancelled') cancelledOrders++;
    if (o.order_status === 'refunded') refundedOrders++;
    if (o.payment_status === 'rejected') rejectedPaymentOrders++;

    // Delayed open order: active, not yet delivered, older than 7 days from latest dataset timestamp
    const createdMs = Date.parse(o.created_at || '') || 0;
    if (fin.isActive && o.order_status !== 'delivered' && createdMs > 0 && maxOrderMs - createdMs > 7 * 86400_000) {
      delayedOrdersCount++;
    }
    if (
      (o.tracking_note && /issue|unreachable|resched|failed|مشكلة|تأجيل|لم يرد/i.test(o.tracking_note)) ||
      (o.tracking_events || []).some((e) => /issue|unreachable|resched|failed|مشكلة|تأجيل/i.test(e.note || ''))
    ) {
      deliveryIssueOrdersCount++;
    }

    // Operational durations
    const verMs = o.payment_verified_at ? Date.parse(o.payment_verified_at) : NaN;
    const fulMs = o.fulfilled_at ? Date.parse(o.fulfilled_at) : NaN;
    const delMs = o.delivered_at ? Date.parse(o.delivered_at) : NaN;
    if (createdMs > 0 && Number.isFinite(verMs) && verMs >= createdMs) {
      verifyHoursSum += (verMs - createdMs) / 3600_000;
      verifyCount++;
    }
    if (Number.isFinite(verMs) && Number.isFinite(fulMs) && fulMs >= verMs) {
      processHoursSum += (fulMs - verMs) / 3600_000;
      processCount++;
    }
    if (Number.isFinite(fulMs) && Number.isFinite(delMs) && delMs >= fulMs) {
      deliveryHoursSum += (delMs - fulMs) / 3600_000;
      deliveryCount++;
    }

    // Monthly / Weekly / Daily
    const mEntry = monthMap.get(month) || {
      month,
      orders: 0,
      completedOrders: 0,
      cancelledOrders: 0,
      netRevenue: 0,
      collectedCash: 0,
    };
    mEntry.orders += 1;
    if (o.order_status === 'delivered') mEntry.completedOrders += 1;
    if (o.order_status === 'cancelled') mEntry.cancelledOrders += 1;
    if (fin.isActive) {
      mEntry.netRevenue = roundMoney(mEntry.netRevenue + fin.netOrderSales);
      mEntry.collectedCash = roundMoney(mEntry.collectedCash + fin.collectedCash);
    }
    monthMap.set(month, mEntry);

    const wEntry = weekMap.get(weekStart) || { weekStart, orders: 0, netRevenue: 0 };
    wEntry.orders += 1;
    if (fin.isActive) wEntry.netRevenue = roundMoney(wEntry.netRevenue + fin.netOrderSales);
    weekMap.set(weekStart, wEntry);

    const dEntry = dayMap.get(day) || { day, orders: 0, netRevenue: 0 };
    dEntry.orders += 1;
    if (fin.isActive) dEntry.netRevenue = roundMoney(dEntry.netRevenue + fin.netOrderSales);
    dayMap.set(day, dEntry);

    // Governorates
    const govKey = o.governorate || 'Unknown';
    const gEntry = govMap.get(govKey) || { governorate: govKey, orders: 0, netRevenue: 0 };
    gEntry.orders += 1;
    if (fin.isActive) gEntry.netRevenue = roundMoney(gEntry.netRevenue + fin.netOrderSales);
    govMap.set(govKey, gEntry);

    // Products (active orders only)
    if (fin.isActive) {
      for (const it of o.items || []) {
        if (!it.product_id) continue;
        const ps = prodStats.get(it.product_id) || { unitsSold: 0, grossRevenue: 0 };
        ps.unitsSold += Number(it.quantity || 0);
        ps.grossRevenue = roundMoney(ps.grossRevenue + Number(it.line_total || 0));
        prodStats.set(it.product_id, ps);
      }
    }

    // Customers
    const custKey = o.customer_id ? `id:${o.customer_id}` : `ph:${o.phone.replace(/\D/g, '')}`;
    const cEntry = custOrdersMap.get(custKey) || {
      activeOrders: 0,
      totalOrders: 0,
      spend: 0,
      months: new Set<string>(),
      firstMonth: month,
      hasReturn: false,
    };
    cEntry.totalOrders += 1;
    cEntry.months.add(month);
    if (month < cEntry.firstMonth) cEntry.firstMonth = month;
    if (o.order_status === 'refunded') cEntry.hasReturn = true;
    if (fin.isActive) {
      cEntry.activeOrders += 1;
      cEntry.spend = roundMoney(cEntry.spend + fin.netOrderSales);
    }
    custOrdersMap.set(custKey, cEntry);
  }

  const sortedMonths = Array.from(monthMap.values()).sort((a, b) => a.month.localeCompare(b.month));
  const monthlyTrend = sortedMonths.map((m, idx) => {
    const prev = idx > 0 ? sortedMonths[idx - 1] : null;
    const momGrowthPct =
      prev && prev.netRevenue > 0
        ? roundPct(m.netRevenue - prev.netRevenue, prev.netRevenue)
        : null;
    return { ...m, momGrowthPct };
  });

  const weeklyTrend = Array.from(weekMap.values()).sort((a, b) => a.weekStart.localeCompare(b.weekStart));
  const dailyTrend = Array.from(dayMap.values()).sort((a, b) => a.day.localeCompare(b.day)).slice(-30);

  // Product performance with turnover & risk classification
  const catMap = new Map<number, string>();
  for (const c of categories) catMap.set(c.id, c.name);
  const avgUnitsAcrossCatalog =
    products.length > 0
      ? Array.from(prodStats.values()).reduce((s, p) => s + p.unitsSold, 0) / products.length
      : 0;

  const productPerformance = products
    .map((p) => {
      const st = prodStats.get(p.id) || { unitsSold: 0, grossRevenue: 0 };
      const unitCost = Number(p.cost_price || 0);
      const estimatedCogs = roundMoney(st.unitsSold * unitCost);
      const grossProfit = roundMoney(st.grossRevenue - estimatedCogs);
      const grossMarginPct = roundPct(grossProfit, st.grossRevenue);
      const avgInv = Math.max(1, (p.stock_quantity + p.stock_quantity + st.unitsSold) / 2);
      const inventoryTurnover = Math.round(((st.unitsSold / avgInv) + Number.EPSILON) * 100) / 100;
      let stockRisk: 'out_of_stock' | 'critical' | 'low' | 'healthy' | 'slow_mover' = 'healthy';
      if (p.stock_quantity <= 0) stockRisk = 'out_of_stock';
      else if (p.stock_quantity <= Math.max(2, Math.floor(p.low_stock_threshold / 2))) stockRisk = 'critical';
      else if (p.stock_quantity <= p.low_stock_threshold) stockRisk = 'low';
      else if (st.unitsSold < avgUnitsAcrossCatalog * 0.45) stockRisk = 'slow_mover';

      return {
        productId: p.id,
        name: p.name,
        sku: p.sku,
        categoryName: p.category_id ? catMap.get(p.category_id) || '' : '',
        salePrice: Number(p.sale_price ?? p.regular_price),
        unitCost,
        unitsSold: st.unitsSold,
        grossRevenue: st.grossRevenue,
        estimatedCogs,
        grossProfit,
        grossMarginPct,
        currentStock: p.stock_quantity,
        lowStockThreshold: p.low_stock_threshold,
        inventoryTurnover,
        stockRisk,
      };
    })
    .sort((a, b) => b.grossRevenue - a.grossRevenue);

  // Customer analytics & cohort retention
  let activeBuyers = 0;
  let newCustomers = 0;
  let returningCustomers = 0;
  let frequentBuyers = 0;
  let totalBuyerSpend = 0;
  let totalBuyerActiveOrders = 0;
  const cohortMap = new Map<string, { acquired: number; retained: number }>();

  for (const c of custOrdersMap.values()) {
    const coh = cohortMap.get(c.firstMonth) || { acquired: 0, retained: 0 };
    coh.acquired += 1;
    if (c.months.size >= 2 || c.totalOrders >= 2) coh.retained += 1;
    cohortMap.set(c.firstMonth, coh);

    if (c.activeOrders >= 1) {
      activeBuyers += 1;
      totalBuyerSpend = roundMoney(totalBuyerSpend + c.spend);
      totalBuyerActiveOrders += c.activeOrders;
      if (c.activeOrders === 1) newCustomers += 1;
      else returningCustomers += 1;
      if (c.activeOrders >= 4) frequentBuyers += 1;
    }
  }

  const cohortRetention = Array.from(cohortMap.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([cohortMonth, v]) => ({
      cohortMonth,
      acquiredCustomers: v.acquired,
      retainedCustomers: v.retained,
      retentionRatePct: roundPct(v.retained, v.acquired),
    }));

  const hasAnyCost = products.some((p) => Number(p.cost_price || 0) > 0);
  const costDataSource: 'measured' | 'synthetic_assumption' | 'unavailable' = !hasAnyCost
    ? 'unavailable'
    : environment === 'sandbox' && costAssumptionNote
    ? 'synthetic_assumption'
    : 'measured';

  const totalOrders = filteredOrders.length;
  const activeOrders = finance.activeOrdersCount;
  const averageOrderValue = activeOrders > 0 ? roundMoney(finance.grossSales / activeOrders) : 0;

  return {
    environment,
    generatedAt: new Date().toISOString(),
    dateRange: { from, to },
    measurementNotes: {
      costDataSource,
      costAssumptionNote,
      visitorTrackingAvailable: false,
      unavailableMetrics: [
        'Storefront Conversion Rate (no visitor/session analytics pixel recorded)',
        'Customer Acquisition Cost (CAC) & Marketing ROAS (no ad-click attribution tracking)',
      ],
    },
    salesPerformance: {
      totalOrders,
      activeOrders,
      completedOrders,
      cancelledOrders,
      refundedOrders,
      averageOrderValue,
      grossMerchandiseValue: finance.grossMerchandiseValue || 0,
      grossOrderValue: finance.grossOrderValue || 0,
      netRevenue: finance.grossSales,
      totalDiscounts: finance.totalDiscounts || 0,
      shippingRevenue: finance.shippingRevenue || 0,
      monthlyTrend,
      weeklyTrend,
      dailyTrend,
    },
    productPerformance,
    customerAnalytics: {
      observationWindowLabel:
        from || to
          ? `Filtered window (${from || 'start'} to ${to || 'present'})`
          : environment === 'sandbox'
          ? '6-month simulation observation window'
          : 'All-time recorded orders window',
      totalCustomers: customers.length,
      activeBuyers,
      newCustomers,
      returningCustomers,
      frequentBuyers,
      repeatPurchaseRatePct: roundPct(returningCustomers, activeBuyers),
      averageCustomerSpend: activeBuyers > 0 ? roundMoney(totalBuyerSpend / activeBuyers) : 0,
      averagePurchaseFrequency:
        activeBuyers > 0 ? Math.round(((totalBuyerActiveOrders / activeBuyers) + Number.EPSILON) * 100) / 100 : 0,
      clvObservationWindow: activeBuyers > 0 ? roundMoney(totalBuyerSpend / activeBuyers) : 0,
      segmentation: {
        vip: customers.filter((c) => c.segment === 'vip').length,
        returning: returningCustomers,
        firstTime: newCustomers,
        withReturns: customers.filter((c) => Number(c.returned_orders_count || 0) > 0).length,
        blacklist: customers.filter((c) => c.segment === 'blacklist').length,
      },
      topGovernorates: Array.from(govMap.values())
        .sort((a, b) => b.netRevenue - a.netRevenue)
        .slice(0, 10),
      cohortRetention,
    },
    financialPerformance: {
      ...finance,
      refundRatePct: roundPct(finance.totalRefunded || 0, (finance.grossOrderValue || 0) + (finance.fullRefundsExecuted || 0)),
      discountImpactPct: roundPct(finance.totalDiscounts || 0, finance.grossMerchandiseValue || 0),
      collectionRatePct: roundPct(finance.cashInHand, finance.grossSales),
    },
    operationalPerformance: {
      avgPaymentVerificationHours:
        verifyCount > 0 ? Math.round(((verifyHoursSum / verifyCount) + Number.EPSILON) * 10) / 10 : null,
      avgOrderProcessingHours:
        processCount > 0 ? Math.round(((processHoursSum / processCount) + Number.EPSILON) * 10) / 10 : null,
      avgDeliveryHours:
        deliveryCount > 0 ? Math.round(((deliveryHoursSum / deliveryCount) + Number.EPSILON) * 10) / 10 : null,
      fulfillmentRatePct: roundPct(completedOrders, totalOrders),
      cancellationRatePct: roundPct(cancelledOrders, totalOrders),
      refundRatePct: roundPct(refundedOrders, totalOrders),
      paymentRejectionRatePct: roundPct(rejectedPaymentOrders, totalOrders),
      delayedOrdersCount,
      deliveryIssueOrdersCount,
      statusDistribution: Array.from(statusCounts.entries())
        .map(([status, count]) => ({ status, count, pct: roundPct(count, totalOrders) }))
        .sort((a, b) => b.count - a.count),
    },
  };
}
