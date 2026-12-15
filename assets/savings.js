/* 예·적금 이자 계산 — 단리 기준, 이자소득세 원천징수 반영
   - 예금(거치식): 이자 = 원금 × 연이율 × (개월/12)
   - 적금(월 납입): 이자 = 월납입액 × 연이율/12 × n(n+1)/2  (매월 초 납입 기준)
   - 과세: 일반 15.4%(소득세 14% + 지방소득세 1.4%), 세금우대 9.5%, 비과세 0% */
(function (global) {
  "use strict";

  var TAX = {
    normal: { rate: 0.154, label: "일반과세 15.4%" },
    preferred: { rate: 0.095, label: "세금우대 9.5%" },
    exempt: { rate: 0, label: "비과세 0%" }
  };

  /**
   * @param {object} input
   *   type: "deposit" | "installment"
   *   amount: 예금 원금 또는 월 납입액(원)
   *   months: 가입기간(개월)
   *   annualRate: 연이율(%)
   *   taxType: "normal" | "preferred" | "exempt"
   */
  function compute(input) {
    var it = input || {};
    var type = it.type === "installment" ? "installment" : "deposit";
    var amount = Math.max(0, Number(it.amount) || 0);
    var months = Math.round(Math.max(0, Number(it.months) || 0));
    var annualRate = Math.max(0, Number(it.annualRate) || 0);
    var taxType = TAX[it.taxType] ? it.taxType : "normal";
    var r = annualRate / 100;

    var principal = type === "installment" ? amount * months : amount;
    var interest;
    if (type === "installment") {
      // 매월 초 납입: 마지막 납입분이 만기까지 n개월, 첫 납입분이 n개월 — 합계 n(n+1)/2 개월분
      interest = amount * (r / 12) * (months * (months + 1) / 2);
    } else {
      interest = amount * r * (months / 12);
    }
    if (principal <= 0 || interest < 0) interest = 0;

    var taxRate = TAX[taxType].rate;
    var tax = Math.floor(interest * taxRate); // 원 미만 절사
    var afterTaxInterest = interest - tax;
    var maturity = principal + afterTaxInterest;
    var monthsAvgBalance = type === "installment" ? principal / 2 : principal;
    var effectiveRate = principal > 0 && months > 0
      ? (afterTaxInterest / monthsAvgBalance) * (12 / months) * 100
      : 0;

    return {
      type: type,
      typeLabel: type === "installment" ? "적금(매월 납입)" : "예금(거치식)",
      amount: amount,
      months: months,
      annualRate: annualRate,
      taxType: taxType,
      taxLabel: TAX[taxType].label,
      principal: principal,
      interest: interest,
      taxRate: taxRate,
      tax: tax,
      afterTaxInterest: afterTaxInterest,
      maturity: maturity,
      effectiveRate: effectiveRate,
      monthlyAvgBalance: monthsAvgBalance,
      valid: principal > 0 && months > 0
    };
  }

  var api = { compute: compute, TAX: TAX };
  global.SavingsCalc = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
