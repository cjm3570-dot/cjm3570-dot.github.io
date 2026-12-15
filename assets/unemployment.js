/* 실업급여(구직급여) 계산 — 2026년 1월 1일 이후 이직자 기준
   - 기초일액 = 퇴직 전 3개월 임금총액 ÷ 그 기간의 총일수 (상한 113,500원)
   - 구직급여일액 = 기초일액 × 60% (상한 68,100원, 하한 2026년 최저임금 10,320원 × 1일 소정근로시간 × 80%)
   - 소정급여일수: 고용보험 가입기간 × 이직 당시 만 나이 */
(function (global) {
  "use strict";

  var LIMIT_2026 = {
    baseDailyCap: 113500,   // 고용보험법 시행령 제68조 — 2026.1.1 이후 이직자
    benefitCap: 68100,      // 113,500 × 60%
    minWageHour: 10320,     // 2026년 최저임금(시급)
    lowerRate: 0.8          // 최저구직급여일액 = 최저임금 × 소정근로시간 × 80%
  };

  /** 가입기간(년)과 연령으로 소정급여일수 [50세 미만, 50세 이상·장애인] */
  function benefitDays(insuredYears, over50) {
    var y = Math.max(0, Number(insuredYears) || 0);
    var col = over50 ? 1 : 0;
    if (y < 1) return 120;
    if (y < 3) return [150, 180][col];
    if (y < 5) return [180, 210][col];
    if (y < 10) return [210, 240][col];
    return [240, 270][col];
  }

  function lowerDaily(hours) {
    var h = Math.max(0, Number(hours) || 0);
    return Math.floor(LIMIT_2026.minWageHour * h * LIMIT_2026.lowerRate);
  }

  /**
   * @param {object} input
   *   monthlyWage: 퇴직 전 3개월 월평균 급여(세전, 원)
   *   months3Days: 3개월 총일수 (89~92, 기본 91)
   *   insuredYears: 고용보험 피보험 가입기간(년)
   *   over50: 이직 당시 만 50세 이상(또는 장애인) 여부
   *   hoursPerDay: 1일 소정근로시간 (기본 8)
   */
  function compute(input) {
    var it = input || {};
    var monthlyWage = Math.max(0, Number(it.monthlyWage) || 0);
    var days = Math.round(Math.max(1, Number(it.months3Days) || 91));
    var hours = Math.min(8, Math.max(1, Number(it.hoursPerDay) || 8));
    var over50 = !!it.over50;
    var insuredYears = Math.max(0, Number(it.insuredYears) || 0);

    var baseRaw = monthlyWage * 3 / days;
    var baseCapped = Math.min(baseRaw, LIMIT_2026.baseDailyCap);
    var sixty = baseCapped * 0.6;
    var lower = lowerDaily(hours);
    var daily = Math.max(sixty, lower);
    if (daily > LIMIT_2026.benefitCap) daily = LIMIT_2026.benefitCap;
    daily = Math.floor(daily); // 구직급여일액은 원 미만 절사

    var payableDays = benefitDays(insuredYears, over50);
    var total = daily * payableDays;

    var boundNote = "평균임금의 60%";
    if (daily >= LIMIT_2026.benefitCap - 0 && sixty >= LIMIT_2026.benefitCap) boundNote = "상한액 적용";
    else if (lower > sixty) boundNote = "하한액 적용";
    if (hours < 8 && lower > sixty) boundNote = "하한액 적용(단시간)";

    return {
      monthlyWage: monthlyWage,
      months3Days: days,
      baseRaw: baseRaw,
      baseDaily: baseCapped,
      baseCapped: baseRaw > LIMIT_2026.baseDailyCap,
      sixty: sixty,
      lowerDaily: lower,
      dailyBenefit: daily,
      boundNote: boundNote,
      hoursPerDay: hours,
      over50: over50,
      insuredYears: insuredYears,
      payableDays: payableDays,
      total: total,
      cap: LIMIT_2026.benefitCap,
      baseCap: LIMIT_2026.baseDailyCap,
      minWageHour: LIMIT_2026.minWageHour,
      valid: monthlyWage > 0
    };
  }

  var api = {
    compute: compute,
    benefitDays: benefitDays,
    lowerDaily: lowerDaily,
    LIMIT: LIMIT_2026
  };
  global.UnemploymentCalc = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
