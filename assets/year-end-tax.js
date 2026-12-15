/* 2026년 귀속 연말정산 환급금 미리보기 (근로소득자·간이 계산) */
(function (global) {
  "use strict";

  var Core = global.TaxCore ||
    (typeof require === "function" ? require("./tax-core.js") : null);

  var CREDIT = {
    pensionLimit: 9000000,   // 연금저축+IRP 합산 세액공제 한도
    pensionLimitOnly: 6000000, // 연금저축 단독 한도(참고)
    rentLimit: 10000000,     // 월세 세액공제 한도(연)
    medicalRate: 0.15,
    educationRate: 0.15
  };

  function cardDeductionLimit(gross) {
    if (gross <= 70000000) return { base: 3000000, extra: 1000000 };
    if (gross <= 120000000) return { base: 2500000, extra: 1000000 };
    return { base: 2000000, extra: 1000000 };
  }

  /**
   * @param {object} input (모두 원 단위)
   *   gross 총급여, paidTax 기납부세액(소득세+지방소득세, 없으면 null),
   *   dependents 부양가족 수(본인 제외), card 신용카드, check 체크·현금영수증,
   *   market 전통시장·대중교통, pension 연금저축·IRP 납입, rentMonthly 월세(월),
   *   medical 의료비, education 교육비
   */
  function compute(input) {
    var it = input || {};
    var gross = Math.max(0, Number(it.gross) || 0);
    var dep = Math.max(0, Math.floor(Number(it.dependents) || 0));
    var card = Math.max(0, Number(it.card) || 0);
    var check = Math.max(0, Number(it.check) || 0);
    var market = Math.max(0, Number(it.market) || 0);
    var pension = Math.max(0, Number(it.pension) || 0);
    var rentMonthly = Math.max(0, Number(it.rentMonthly) || 0);
    var medical = Math.max(0, Number(it.medical) || 0);
    var education = Math.max(0, Number(it.education) || 0);

    // ── 1. 근로소득금액 ────────────────────────────────
    var earnedDeduction = Core.earnedDeduction(gross);
    var earnedIncome = Math.max(0, gross - earnedDeduction);

    // ── 2. 소득공제 ────────────────────────────────────
    var personal = (1 + dep) * Core.PERSONAL_DEDUCTION;

    var monthlyTaxable = Math.max(0, gross) / 12; // 총급여는 이미 비과세 제외된 과세 급여
    var contrib = Core.monthlyContributions(monthlyTaxable);
    var pensionIns = contrib.pension * 12;                 // 국민연금(연금보험료공제)
    var healthIns = (contrib.health + contrib.ltc) * 12;   // 건강·장기요양(특별소득공제)

    // 신용카드 등 사용액 소득공제
    var threshold = gross * 0.25;
    var cardUsed = Math.min(card, threshold);
    var rest = threshold - cardUsed;
    var checkUsed = Math.min(check, rest);
    rest -= checkUsed;
    var marketUsed = Math.min(market, rest);
    var cardExcess = Math.max(0, card - cardUsed);
    var checkExcess = Math.max(0, check - checkUsed);
    var marketExcess = Math.max(0, market - marketUsed);
    var lim = cardDeductionLimit(gross);
    var cardCheckDeduct = Math.min(cardExcess * 0.15 + checkExcess * 0.3, lim.base);
    var marketDeduct = Math.min(marketExcess * 0.4, lim.extra);
    var cardDeduct = cardCheckDeduct + marketDeduct;

    var deductionRaw = personal + pensionIns + healthIns + cardDeduct;
    var deductionTotal = Math.min(deductionRaw, Core.INCOME_DEDUCTION_CAP);
    var taxBase = Math.max(0, earnedIncome - deductionTotal);

    // ── 3. 산출세액 ────────────────────────────────────
    var calcTax = Core.progressiveTax(taxBase);

    // ── 4. 세액공제 ────────────────────────────────────
    var earnedCredit = Core.earnedIncomeTaxCredit(calcTax, gross);

    var pensionRate = gross <= 55000000 ? 0.15 : 0.12;
    var pensionBaseAmt = Math.min(pension, CREDIT.pensionLimit);
    var pensionCredit = pensionBaseAmt * pensionRate;

    var rentRate = gross <= 55000000 ? 0.17 : gross <= 80000000 ? 0.15 : 0;
    var rentBase = Math.min(rentMonthly * 12, CREDIT.rentLimit);
    var rentCredit = rentBase * rentRate;

    var medicalBase = Math.max(0, medical - gross * 0.03);
    var medicalCredit = medicalBase * CREDIT.medicalRate;

    var educationCredit = education * CREDIT.educationRate;

    var creditTotal = earnedCredit + pensionCredit + rentCredit + medicalCredit + educationCredit;

    var decided = Math.max(0, calcTax - creditTotal);
    var localTax = decided * 0.1;
    var totalTax = decided + localTax;

    // ── 5. 기납부세액 ──────────────────────────────────
    var paid = it.paidTax === null || it.paidTax === undefined || it.paidTax === "" || Number(it.paidTax) <= 0
      ? null
      : Math.max(0, Number(it.paidTax));
    var estimatedPaid = Core.salaryLedger(gross, dep, false).totalTax;
    var paidUsed = paid === null ? estimatedPaid : paid;
    var diff = paidUsed - totalTax; // +면 환급, -면 추가납부

    return {
      gross: gross,
      earnedDeduction: earnedDeduction,
      earnedIncome: earnedIncome,
      deductions: {
        personal: personal,
        pension: pensionIns,
        health: healthIns,
        card: cardDeduct,
        cardDetail: { cardExcess: cardExcess, checkExcess: checkExcess, marketExcess: marketExcess, limitBase: lim.base },
        total: deductionTotal,
        capped: deductionRaw > deductionTotal
      },
      taxBase: taxBase,
      marginalRate: Core.marginalRate(taxBase),
      calcTax: calcTax,
      credits: {
        earned: earnedCredit,
        pension: pensionCredit,
        pensionRate: pensionRate * 100,
        pensionBase: pensionBaseAmt,
        rent: rentCredit,
        rentRate: rentRate * 100,
        rentBase: rentBase,
        medical: medicalCredit,
        medicalBase: medicalBase,
        education: educationCredit,
        total: creditTotal
      },
      decided: decided,
      localTax: localTax,
      totalTax: totalTax,
      paid: paidUsed,
      paidEstimated: paid === null,
      refund: diff,
      isRefund: diff >= 0,
      effectiveRate: gross > 0 ? (totalTax / gross) * 100 : 0,
      pensionRoom: Math.max(0, CREDIT.pensionLimit - pension),
      cardThreshold: threshold,
      cardUsage: card + check + market
    };
  }

  var api = { compute: compute, cardDeductionLimit: cardDeductionLimit, CREDIT: CREDIT };
  global.YearendTax = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
