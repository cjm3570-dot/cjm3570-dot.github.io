/* 전월세 전환 계산 — 주택임대차보호법 제7조의2·시행령 제9조
   법정 전환율 상한 = min(연 10%, 한국은행 기준금리 + 연 2%p)
   - 보증금 → 월세: 월세 = 전환할 보증금 × 전환율 ÷ 12
   - 월세 → 보증금: 보증금 = 월세 × 12 ÷ 전환율 */
(function (global) {
  "use strict";

  var RATE_CAP = 10;      // 시행령 제9조① — 연 1할
  var BASE_MARGIN = 2;    // 시행령 제9조② — 기준금리 + 연 2%

  /** 법정 상한 전환율(%) */
  function legalCap(baseRate) {
    var b = Math.max(0, Number(baseRate) || 0);
    return Math.min(RATE_CAP, b + BASE_MARGIN);
  }

  /**
   * @param {object} input
   *   direction: "deposit-to-rent" | "rent-to-deposit"
   *   amount: 전환 대상 금액(원) — 보증금 또는 월세
   *   rate: 적용 전환율(연 %)
   *   baseRate: 한국은행 기준금리(%)
   */
  function compute(input) {
    var it = input || {};
    var direction = it.direction === "rent-to-deposit" ? "rent-to-deposit" : "deposit-to-rent";
    var amount = Math.max(0, Number(it.amount) || 0);
    var baseRate = Math.max(0, Number(it.baseRate) || 0);
    var cap = legalCap(baseRate);
    var rate = Number(it.rate);
    if (!isFinite(rate) || rate <= 0) rate = cap;
    rate = Math.max(0, rate);

    var converted = 0;
    var annual = 0;
    var effectiveRate = 0;

    if (direction === "deposit-to-rent") {
      annual = amount * rate / 100;
      converted = Math.floor(annual / 12); // 월세는 원 단위 절사
    } else {
      converted = rate > 0 ? Math.floor(amount * 12 / (rate / 100)) : 0;
      annual = amount * 12;
      effectiveRate = amount > 0 ? annual / converted * 100 : 0;
    }

    var capMonthly = direction === "deposit-to-rent" ? Math.floor(amount * cap / 100 / 12) : 0;
    var overCap = direction === "deposit-to-rent" && rate > cap + 1e-9;
    var excessMonthly = overCap ? converted - capMonthly : 0;

    return {
      direction: direction,
      amount: amount,
      rate: rate,
      baseRate: baseRate,
      legalCap: cap,
      capMonthly: capMonthly,
      converted: converted,
      annual: direction === "deposit-to-rent" ? annual : annual,
      effectiveRate: direction === "deposit-to-rent"
        ? (amount > 0 ? converted * 12 / amount * 100 : 0)
        : effectiveRate,
      overCap: overCap,
      excessMonthly: excessMonthly,
      valid: amount > 0 && rate > 0
    };
  }

  var api = { compute: compute, legalCap: legalCap, RATE_CAP: RATE_CAP, BASE_MARGIN: BASE_MARGIN };
  global.RentConvertCalc = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
