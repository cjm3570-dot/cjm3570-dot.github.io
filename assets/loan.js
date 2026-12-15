/* 대출이자 계산 — 원리금균등·원금균등·만기일시 (거치기간 없는 단순 상환 기준) */
(function (global) {
  "use strict";

  var METHODS = {
    "equal-payment": "원리금균등분할상환",
    "equal-principal": "원금균등분할상환",
    "bullet": "만기일시상환"
  };

  /** 원리금균등 월 상환액 */
  function equalPaymentAmount(principal, monthlyRate, months) {
    if (months <= 0) return 0;
    if (monthlyRate === 0) return principal / months;
    return principal * monthlyRate / (1 - Math.pow(1 + monthlyRate, -months));
  }

  /**
   * @param {object} input
   *   principal: 대출금액(원)
   *   annualRate: 연이자율(%)
   *   months: 대출기간(개월)
   *   method: "equal-payment" | "equal-principal" | "bullet"
   */
  function compute(input) {
    var it = input || {};
    var principal = Math.max(0, Number(it.principal) || 0);
    var annualRate = Math.max(0, Number(it.annualRate) || 0);
    var months = Math.round(Math.max(0, Number(it.months) || 0));
    var method = METHODS[it.method] ? it.method : "equal-payment";
    var r = annualRate / 100 / 12;

    var schedule = [];
    var bal = principal;
    var totalInterest = 0;
    var fixedPayment = method === "equal-payment" ? equalPaymentAmount(principal, r, months) : 0;
    var principalPart = months > 0 ? principal / months : 0;

    for (var m = 1; m <= months; m++) {
      var interest = bal * r;
      var pay;
      if (method === "equal-payment") {
        pay = fixedPayment;
      } else if (method === "equal-principal") {
        pay = principalPart + interest;
      } else {
        pay = interest;
      }
      var prin = pay - interest;
      if (m === months) {
        // 마지막 회차에서 잔액을 모두 정리 (반올림 오차 제거)
        prin = bal;
        pay = prin + interest;
      }
      if (prin > bal) prin = bal;
      bal = Math.max(0, bal - prin);
      totalInterest += interest;
      schedule.push({
        month: m,
        payment: pay,
        interest: interest,
        principal: prin,
        balance: bal
      });
    }

    var yearly = [];
    for (var i = 0; i < schedule.length; i += 12) {
      var slice = schedule.slice(i, i + 12);
      var interestSum = 0;
      for (var j = 0; j < slice.length; j++) interestSum += slice[j].interest;
      yearly.push({
        year: Math.floor(i / 12) + 1,
        interest: interestSum,
        principal: principal - slice[slice.length - 1].balance,
        balance: slice[slice.length - 1].balance,
        months: slice.length
      });
    }

    var first = schedule[0] || { payment: 0, interest: 0, principal: 0, balance: principal };
    var last = schedule[schedule.length - 1] || first;
    var totalPayment = principal + totalInterest;

    return {
      principal: principal,
      annualRate: annualRate,
      months: months,
      method: method,
      methodLabel: METHODS[method],
      monthlyRate: r,
      monthlyPayment: first.payment,
      firstPayment: first.payment,
      lastPayment: last.payment,
      firstInterest: first.interest,
      firstPrincipal: first.principal,
      lastInterest: last.interest,
      totalInterest: totalInterest,
      totalPayment: totalPayment,
      interestRatio: totalPayment > 0 ? totalInterest / totalPayment * 100 : 0,
      schedule: schedule,
      yearly: yearly,
      valid: principal > 0 && months > 0
    };
  }

  var api = { compute: compute, METHODS: METHODS, equalPaymentAmount: equalPaymentAmount };
  global.LoanCalc = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
