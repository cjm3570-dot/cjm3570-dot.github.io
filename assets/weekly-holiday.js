/* 주휴수당·시급 계산 (2026년 최저임금 10,320원 기준)
   근거: 근로기준법 제55조①, 같은 법 시행령 제30조①, 같은 법 제18조③(4주 평균 1주 15시간 미만 제외)
   주휴수당 = 통상시급 × 1일 소정근로시간(최대 8시간)
   주 40시간 미만: 주휴시간 = 1주 소정근로시간 ÷ 5 (1일 소정근로시간, 8시간 한도) */
(function (global) {
  "use strict";

  var MIN_WAGE_2026 = 10320;          // 고용노동부 고시 제2025-47호
  var MIN_WAGE_MONTHLY_HOURS = 209;   // (주 40시간 + 주휴 8시간) × 365 ÷ 7 ÷ 12
  var THRESHOLD_HOURS = 15;           // 4주 평균 1주 소정근로시간 15시간 이상
  var MAX_HOLIDAY_HOURS = 8;          // 1일 소정근로시간 상한

  /**
   * @param {object} input
   *   hourlyWage: 시급(원)
   *   weeklyHours: 1주 소정근로시간(시간)
   *   attended: 그 주 소정근로일 개근 여부 (기본 true)
   *   weeks: 4주 평균으로 볼 주 수 (기본 1 — 화면에서는 쓰지 않음)
   */
  function compute(input) {
    var it = input || {};
    var wage = Math.max(0, Number(it.hourlyWage) || 0);
    var weeklyHours = Math.max(0, Number(it.weeklyHours) || 0);
    var attended = it.attended !== false;

    var overThreshold = weeklyHours >= THRESHOLD_HOURS;
    var eligible = overThreshold && attended && wage > 0;

    // 1일 소정근로시간 = 주 소정근로시간 ÷ 5, 최대 8시간
    var dailyHours = Math.min(MAX_HOLIDAY_HOURS, weeklyHours / 5);
    var holidayHours = eligible ? dailyHours : 0;

    var holidayPay = Math.round(holidayHours * wage);
    var workPay = Math.round(weeklyHours * wage);
    var weekTotal = workPay + holidayPay;

    // 월 환산: (주 소정 + 주휴) × 365 ÷ 7 ÷ 12 → 반올림한 시간 수 × 시급
    var monthlyHours = Math.round((weeklyHours + holidayHours) * 365 / 7 / 12);
    var monthlyPay = monthlyHours * wage;

    var minWageGap = MIN_WAGE_2026 - wage;
    var belowMin = wage > 0 && wage < MIN_WAGE_2026;

    // 2026년 최저임금으로 같은 조건을 계산했을 때
    var holidayPayAtMin = Math.round(holidayHours * MIN_WAGE_2026);
    var weekTotalAtMin = Math.round(weeklyHours * MIN_WAGE_2026) + holidayPayAtMin;

    return {
      hourlyWage: wage,
      weeklyHours: weeklyHours,
      attended: attended,
      overThreshold: overThreshold,
      eligible: eligible,
      dailyHours: dailyHours,
      holidayHours: holidayHours,
      holidayPay: holidayPay,
      workPay: workPay,
      weekTotal: weekTotal,
      weeklyHolidayRate: weeklyHours > 0 ? holidayHours / weeklyHours * 100 : 0,
      monthlyHours: monthlyHours,
      monthlyPay: monthlyPay,
      // 최저임금 대비
      minWage: MIN_WAGE_2026,
      minWageMonthly: MIN_WAGE_2026 * MIN_WAGE_MONTHLY_HOURS,
      minWageGap: minWageGap,
      belowMin: belowMin,
      holidayPayAtMin: holidayPayAtMin,
      weekTotalAtMin: weekTotalAtMin
    };
  }

  var api = {
    compute: compute,
    MIN_WAGE_2026: MIN_WAGE_2026,
    MIN_WAGE_MONTHLY_HOURS: MIN_WAGE_MONTHLY_HOURS,
    THRESHOLD_HOURS: THRESHOLD_HOURS,
    MAX_HOLIDAY_HOURS: MAX_HOLIDAY_HOURS
  };
  global.WeeklyHolidayCalc = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
