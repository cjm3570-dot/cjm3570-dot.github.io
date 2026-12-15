/* 부동산 중개보수(복비) 상한 계산 — 공인중개사법 시행규칙 제20조·[별표 1] (2021.10.19 개정)
   실제 보수는 상한 이내에서 의뢰인과 개업공인중개사가 협의해 정하며, 부가가치세는 별도입니다. */
(function (global) {
  "use strict";

  // [별표 1] 주택 중개보수 상한요율 — 거래금액 하한(원, 포함) / 상한(원, 미포함)
  var SALE = [
    { upTo: 50000000, rate: 0.006, cap: 250000 },
    { upTo: 200000000, rate: 0.005, cap: 800000 },
    { upTo: 900000000, rate: 0.004, cap: null },
    { upTo: 1200000000, rate: 0.005, cap: null },
    { upTo: 1500000000, rate: 0.006, cap: null },
    { upTo: Infinity, rate: 0.007, cap: null }
  ];
  var RENT = [
    { upTo: 50000000, rate: 0.005, cap: 200000 },
    { upTo: 100000000, rate: 0.004, cap: 300000 },
    { upTo: 600000000, rate: 0.003, cap: null },
    { upTo: 1200000000, rate: 0.004, cap: null },
    { upTo: 1500000000, rate: 0.005, cap: null },
    { upTo: Infinity, rate: 0.006, cap: null }
  ];

  var VAT_RATE = 0.1;

  function bracketLabel(row, index, list) {
    return "구간 " + (index + 1) + "/6";
  }

  function pick(list, amount) {
    for (var i = 0; i < list.length; i++) {
      if (amount < list[i].upTo) return { row: list[i], index: i };
    }
    return { row: list[list.length - 1], index: list.length - 1 };
  }

  /** 월세 거래금액 환산 (공인중개사법 시행규칙 제20조⑤) — 보증금 + 월세×100, 5천만원 미만이면 월세×70 */
  function monthlyTransactionAmount(deposit, monthlyRent) {
    var with100 = deposit + monthlyRent * 100;
    if (with100 < 50000000) return { amount: deposit + monthlyRent * 70, multiplier: 70 };
    return { amount: with100, multiplier: 100 };
  }

  /**
   * @param {object} input
   *   dealType: "sale" | "jeonse" | "monthly"
   *   price: 매매가(원)
   *   deposit: 보증금(원)
   *   monthlyRent: 월세(원)
   *   vat: 부가가치세 포함 여부(boolean)
   */
  function compute(input) {
    var it = input || {};
    var dealType = it.dealType === "jeonse" || it.dealType === "monthly" ? it.dealType : "sale";
    var price = Math.max(0, Number(it.price) || 0);
    var deposit = Math.max(0, Number(it.deposit) || 0);
    var monthlyRent = Math.max(0, Number(it.monthlyRent) || 0);
    var vat = it.vat !== false;

    var amount = 0;
    var multiplier = 0;
    var table = SALE;
    var kind = "매매·교환";

    if (dealType === "sale") {
      amount = price;
      table = SALE;
      kind = "매매·교환";
    } else if (dealType === "jeonse") {
      amount = deposit;
      table = RENT;
      kind = "임대차(전세)";
    } else {
      var m = monthlyTransactionAmount(deposit, monthlyRent);
      amount = m.amount;
      multiplier = m.multiplier;
      table = RENT;
      kind = "임대차(월세)";
    }

    var picked = pick(table, amount);
    var raw = amount * picked.row.rate;
    var capped = picked.row.cap !== null && raw > picked.row.cap;
    var fee = capped ? picked.row.cap : raw;
    fee = Math.floor(fee);
    var vatAmount = vat ? Math.floor(fee * VAT_RATE) : 0;

    return {
      dealType: dealType,
      kind: kind,
      price: price,
      deposit: deposit,
      monthlyRent: monthlyRent,
      amount: amount,
      multiplier: multiplier,
      rate: picked.row.rate,
      ratePct: picked.row.rate * 100,
      rateCap: picked.row.cap,
      bracketIndex: picked.index,
      bracketLabel: bracketLabel(picked.row, picked.index, table),
      raw: raw,
      capped: capped,
      fee: fee,
      vat: vatAmount,
      total: fee + vatAmount,
      valid: amount > 0
    };
  }

  var api = {
    compute: compute,
    monthlyTransactionAmount: monthlyTransactionAmount,
    SALE: SALE,
    RENT: RENT,
    VAT_RATE: VAT_RATE
  };
  global.BrokerageCalc = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
