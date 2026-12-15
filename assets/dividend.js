/* 배당소득 세후 계산 — 배당소득 원천징수 15.4%(소득세 14% + 지방소득세 1.4%)
   연간 금융소득(이자+배당) 2,000만원 초과 시 종합과세 대상이 됩니다. */
(function (global) {
  "use strict";

  var RATE = {
    incomeTax: 0.14,
    localTax: 0.014,
    total: 0.154,
    financialThreshold: 20000000 // 금융소득 종합과세 기준
  };

  /**
   * @param {object} input
   *   shares: 보유 주식 수
   *   dividendPerShare: 주당 배당금(원, 세전)
   *   buyPrice: 1주당 매수가(원)
   *   otherFinancial: 올해 다른 금융소득(이자 등, 원, 선택)
   */
  function compute(input) {
    var it = input || {};
    var shares = Math.max(0, Math.floor(Number(it.shares) || 0));
    var dps = Math.max(0, Number(it.dividendPerShare) || 0);
    var buyPrice = Math.max(0, Number(it.buyPrice) || 0);
    var other = Math.max(0, Number(it.otherFinancial) || 0);

    var gross = shares * dps;
    var incomeTax = Math.floor(gross * RATE.incomeTax);
    var localTax = Math.floor(gross * RATE.localTax);
    var tax = incomeTax + localTax;
    var net = gross - tax;

    var invested = shares * buyPrice;
    var yieldGross = invested > 0 ? gross / invested * 100 : 0;
    var yieldNet = invested > 0 ? net / invested * 100 : 0;
    var financialTotal = gross + other;

    return {
      shares: shares,
      dividendPerShare: dps,
      buyPrice: buyPrice,
      invested: invested,
      grossDividend: gross,
      incomeTax: incomeTax,
      localTax: localTax,
      tax: tax,
      taxRate: RATE.total,
      netDividend: net,
      yieldGross: yieldGross,
      yieldNet: yieldNet,
      otherFinancial: other,
      financialTotal: financialTotal,
      overThreshold: financialTotal > RATE.financialThreshold,
      threshold: RATE.financialThreshold,
      valid: gross > 0
    };
  }

  var api = { compute: compute, RATE: RATE };
  global.DividendCalc = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
