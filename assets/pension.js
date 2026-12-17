/* 국민연금 예상 수령액 (2026년 기준, 국민연금공단 「예상연금 간단계산」 방식)
   - 기본연금액(연) = 1.29 × (A + B) × 가입기간별 지급률
     · A = 2026년 전체 가입자 평균소득월액 3,193,511원
     · B = 가입기간 중 기준소득월액의 평균액 (매년 상한 659만원·하한 41만원 적용)
     · 지급률 = 가입기간 10년 50%에서 1개월마다 5/12% 가산 (20년 100%, 40년 200%)
   - 월 연금액 = 기본연금액 ÷ 12, 단 가입기간 평균소득(B)을 넘을 수 없음(최종 5년 평균이 더 크면 그 금액)
   - 조기노령연금: 1년당 6% 감액(최대 5년 30%), 연기연금: 1년당 7.2% 가산(최대 5년 36%)
   - 2026년 1월 최초 가입(전 기간 2026년 이후 가입)으로 가정한 단순 추정치 */
(function (global) {
  "use strict";

  var CONST = {
    aValue: 3193511,        // 2026년 A값
    multiplier: 1.29,       // 2026년 소득대체율 43% 비례상수
    minMonths: 120,         // 노령연금 최소 가입기간 10년
    maxMonths: 480,         // 계산에 반영하는 최대 가입기간 40년
    baseMin: 410000,        // 기준소득월액 하한 (2026.7~2027.6)
    baseMax: 6590000,       // 기준소득월액 상한 (2026.7~2027.6)
    pensionRate: 0.095,     // 2026년 국민연금 보험료율 (근로자 4.75% + 사업주 4.75%)
    earlyRatePerYear: 0.06, // 조기 1년당 감액
    deferRatePerYear: 0.072 // 연기 1년당 가산
  };

  function floor1000(n) { return Math.floor((Number(n) || 0) / 1000) * 1000; }
  function floor10(n) { return Math.floor((Number(n) || 0) / 10) * 10; }

  /** 가입월수(개월) → 가입기간별 지급률 (10년 0.5, 20년 1.0, 40년 2.0) */
  function paymentRate(months) {
    var m = Math.max(0, Math.min(CONST.maxMonths, Math.floor(Number(months) || 0)));
    return m / 240; // 10년(120개월)=0.5
  }

  /**
   * @param {object} input
   *   monthlyIncome: 가입기간 평균 월소득(세전, 원) — 기준소득월액 평균 B
   *   months: 국민연금 가입 월수 (년×12 + 개월)
   *   timingYears: 0 정상, 음수 = 조기(최대 -5), 양수 = 연기(최대 +5)
   */
  function compute(input) {
    var it = input || {};
    var income = Math.max(0, Number(it.monthlyIncome) || 0);
    var rawMonths = Math.max(0, Math.floor(Number(it.months) || 0));
    var timing = Math.round(Math.max(-5, Math.min(5, Number(it.timingYears) || 0)));
    var months = Math.min(CONST.maxMonths, rawMonths);

    var empty = {
      valid: false, eligible: false, months: rawMonths, timingYears: timing,
      monthly: 0, annual: 0, paymentRate: 0, timingFactor: 1,
      bValue: 0, aValue: CONST.aValue, contributionTotal: 0, contributionWorker: 0
    };

    if (income <= 0 || rawMonths <= 0) {
      empty.reason = "월 소득과 가입기간을 입력해 주세요.";
      return empty;
    }

    // 기준소득월액: 천원 미만 절사 + 상·하한
    var b = Math.min(CONST.baseMax, Math.max(CONST.baseMin, floor1000(income)));
    var rate = paymentRate(months);
    var annual = CONST.multiplier * (CONST.aValue + b) * rate;
    var formulaMonthly = annual / 12;
    // 월 연금액은 가입기간 평균소득(B)을 넘을 수 없음(최종 5년 평균이 더 크면 그 금액 → 여기서는 B로 가정)
    var cappedByIncome = formulaMonthly > b;
    var baseMonthly = Math.min(formulaMonthly, b);

    var factor = 1;
    if (timing < 0) factor = 1 - CONST.earlyRatePerYear * (-timing);
    else if (timing > 0) factor = 1 + CONST.deferRatePerYear * timing;
    var monthly = baseMonthly * factor;
    var monthlyRounded = Math.floor(monthly / 10) * 10; // 10원 미만 절사 (공단 예상연금액 표와 같은 방식)

    var eligible = rawMonths >= CONST.minMonths;
    var reason = "";
    if (!eligible) reason = "가입기간이 10년(120개월) 미만이라 노령연금 대상이 아닙니다. 낸 보험료는 반환일시금으로 돌려받을 수 있습니다.";
    else if (months < rawMonths) reason = "가입기간은 40년(480개월)까지만 반영했습니다.";

    var contributionTotal = floor10(b * CONST.pensionRate);
    var contributionWorker = floor10(b * CONST.pensionRate / 2);

    return {
      valid: true,
      eligible: eligible,
      months: rawMonths,
      monthsUsed: months,
      years: rawMonths / 12,
      timingYears: timing,
      monthly: eligible ? monthlyRounded : 0,
      annual: eligible ? monthlyRounded * 12 : 0,
      monthlyBeforeTiming: Math.floor(baseMonthly / 10) * 10,
      paymentRate: rate,
      timingFactor: factor,
      formulaMonthly: formulaMonthly,
      baseMonthly: baseMonthly,
      cappedByIncome: cappedByIncome,
      bValue: b,
      bCapped: income > CONST.baseMax,
      bFloored: income < CONST.baseMin,
      aValue: CONST.aValue,
      contributionTotal: contributionTotal,
      contributionWorker: contributionWorker,
      contributionSumWorker: contributionWorker * months,
      replacementRate: income > 0 && eligible ? monthly / income * 100 : 0,
      reason: reason
    };
  }

  var api = { compute: compute, paymentRate: paymentRate, CONST: CONST };
  global.PensionCalc = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
