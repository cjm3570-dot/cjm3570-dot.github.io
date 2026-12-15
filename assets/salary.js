/* 월급 실수령액 계산 (2026년 기준) */
(function (global) {
  "use strict";

  var Core = global.TaxCore ||
    (typeof require === "function" ? require("./tax-core.js") : null);

  /**
   * @param {object} input
   *   mode: "annual" | "monthly"  (입력 단위)
   *   amount: 숫자 (원 단위 총액 — annual이면 연 총급여, monthly면 월 급여)
   *   dependents: 부양가족 수 (본인 제외)
   *   mealIncluded: 총급여에 식대(월 20만원 비과세)가 포함되어 있는지
   */
  function compute(input) {
    var it = input || {};
    var amount = Math.max(0, Number(it.amount) || 0);
    var annual = it.mode === "monthly" ? amount * 12 : amount;
    var dep = Math.max(0, Math.floor(Number(it.dependents) || 0));
    var mealIncluded = it.mealIncluded !== false;

    var ledger = Core.salaryLedger(annual, dep, mealIncluded);
    var m = ledger.monthly;
    var c = ledger.contributions;

    var netRate = ledger.annual.gross > 0 ? (m.net / ledger.monthlyGross) * 100 : 0;
    var taxRate = ledger.annual.gross > 0 ? (ledger.totalTax / ledger.annual.gross) * 100 : 0;

    return {
      input: { mode: it.mode, amount: amount, dependents: dep, mealIncluded: mealIncluded },
      annualGross: ledger.annual.gross,
      monthlyGross: ledger.monthlyGross,
      mealMonthly: ledger.mealMonthly,
      monthlyTaxable: ledger.monthlyTaxable,
      pension: c.pension,
      health: c.health,
      ltc: c.ltc,
      employ: c.employ,
      contributionTotal: m.contribution,
      incomeTax: m.incomeTax,
      localTax: m.localTax,
      deductionTotal: m.deduction,
      netMonthly: m.net,
      netAnnual: ledger.annual.net,
      annualContribution: ledger.annual.contribution,
      annualTax: ledger.annual.tax,
      netRate: netRate,
      taxRate: taxRate,
      // 상세 (연간·과세표준 흐름)
      detail: {
        earnedDeduction: ledger.earnedDeduction,
        earnedIncome: ledger.earnedIncome,
        personalDeduction: ledger.deductions.personal,
        pensionDeduction: ledger.deductions.pension,
        healthDeduction: ledger.deductions.health,
        deductionTotal: ledger.deductions.total,
        deductionCapped: ledger.deductions.raw > ledger.deductions.total,
        taxBase: ledger.taxBase,
        marginalRate: ledger.marginalRate,
        calcTax: ledger.calcTax,
        taxCredit: ledger.taxCredit,
        incomeTaxAnnual: ledger.incomeTax,
        localTaxAnnual: ledger.localTax
      }
    };
  }

  var api = { compute: compute };
  global.SalaryCalc = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
