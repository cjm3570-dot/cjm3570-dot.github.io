/* 퇴직금 계산 (근로자퇴직급여 보장법·근로기준법 기준, 2026년)
   - 1일 평균임금 = (퇴직 전 3개월 임금총액 + 상여금×3/12 + 연차수당×3/12) ÷ 3개월 총일수
   - 퇴직금 = 1일 평균임금 × 30일 × 재직일수 ÷ 365
   - 1일 통상임금이 평균임금보다 크면 통상임금을 씁니다(근로기준법 제2조②). */
(function (global) {
  "use strict";

  var DAY = 86400000;

  /** "YYYY-MM-DD" → {y, m, d} (형식이 아니면 null) */
  function parseDate(s) {
    if (!s) return null;
    var m = String(s).trim().match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
    if (!m) return null;
    var y = Number(m[1]), mo = Number(m[2]), d = Number(m[3]);
    if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
    return { y: y, m: mo, d: d };
  }

  function daysInMonth(y, m) {
    return new Date(Date.UTC(y, m, 0)).getUTCDate();
  }

  function toUTC(o) {
    return Date.UTC(o.y, o.m - 1, o.d);
  }

  /** a → b 사이의 일수 (b − a) */
  function diffDays(a, b) {
    return Math.round((toUTC(b) - toUTC(a)) / DAY);
  }

  /** 달력 기준 n개월 전 날짜 (말일은 그 달 마지막 날로 맞춤) */
  function addMonths(o, n) {
    var total = (o.y * 12 + (o.m - 1)) + n;
    var y = Math.floor(total / 12);
    var m = (total % 12 + 12) % 12 + 1;
    var d = Math.min(o.d, daysInMonth(y, m));
    return { y: y, m: m, d: d };
  }

  /**
   * @param {object} input
   *   startDate: "YYYY-MM-DD" 입사일
   *   endDate:   "YYYY-MM-DD" 퇴직일(마지막 근무일 다음 날)
   *   monthlyWage: 퇴직 전 3개월 월 임금(세전, 기본급+정기수당) 합계의 월평균(원)
   *   bonusAnnual: 퇴직 전 1년간 상여금 총액(원)
   *   leaveAnnual: 퇴직 전 1년간 이미 지급된 연차수당(원)
   *   ordinaryDaily: 1일 통상임금(원, 선택)
   */
  function compute(input) {
    var it = input || {};
    var start = parseDate(it.startDate);
    var end = parseDate(it.endDate);
    var monthlyWage = Math.max(0, Number(it.monthlyWage) || 0);
    var bonusAnnual = Math.max(0, Number(it.bonusAnnual) || 0);
    var leaveAnnual = Math.max(0, Number(it.leaveAnnual) || 0);
    var ordinaryDaily = Math.max(0, Number(it.ordinaryDaily) || 0);

    var empty = {
      valid: false, serviceDays: 0, serviceYears: 0, months3Days: 0,
      wage3m: 0, bonus3m: 0, leave3m: 0, total3m: 0,
      dailyAvg: 0, dailyOrdinary: ordinaryDaily, appliedDaily: 0, appliedBasis: "평균임금",
      severance: 0, eligible: false, reason: ""
    };

    if (!start || !end) {
      empty.reason = "입사일과 퇴직일을 날짜 형식으로 입력해 주세요.";
      return empty;
    }

    var serviceDays = diffDays(start, end);
    if (serviceDays <= 0) {
      empty.reason = "퇴직일이 입사일보다 빠릅니다. 날짜를 확인해 주세요.";
      return empty;
    }

    // 퇴직일 전 3개월(달력 기준)의 총일수 — 보통 89~92일
    var from3m = addMonths(end, -3);
    var months3Days = diffDays(from3m, end);
    if (months3Days <= 0) months3Days = 90;

    var wage3m = monthlyWage * 3;
    var bonus3m = bonusAnnual * 3 / 12;
    var leave3m = leaveAnnual * 3 / 12;
    var total3m = wage3m + bonus3m + leave3m;

    var dailyAvg = total3m / months3Days;
    if (monthlyWage <= 0) dailyAvg = 0;

    // 통상임금이 평균임금보다 크면 통상임금 적용
    var appliedDaily = dailyAvg;
    var appliedBasis = "평균임금";
    if (ordinaryDaily > dailyAvg) {
      appliedDaily = ordinaryDaily;
      appliedBasis = "통상임금";
    }

    var eligible = serviceDays >= 365 && total3m > 0;
    var severance = eligible ? appliedDaily * 30 * serviceDays / 365 : 0;
    var reason = "";
    if (serviceDays < 365) reason = "계속근로기간이 1년 미만이라 법정 퇴직금 대상이 아닙니다.";
    else if (total3m <= 0) reason = "퇴직 전 3개월 임금을 입력하면 퇴직금이 계산됩니다.";

    return {
      valid: true,
      startDate: it.startDate,
      endDate: it.endDate,
      serviceDays: serviceDays,
      serviceYears: serviceDays / 365,
      months3Days: months3Days,
      months3From: from3m,
      wage3m: wage3m,
      bonus3m: bonus3m,
      leave3m: leave3m,
      total3m: total3m,
      dailyAvg: dailyAvg,
      dailyOrdinary: ordinaryDaily,
      appliedDaily: appliedDaily,
      appliedBasis: appliedBasis,
      severance: severance,
      eligible: eligible,
      reason: reason
    };
  }

  var api = { compute: compute, _parseDate: parseDate, _addMonths: addMonths, _diffDays: diffDays };
  global.SeveranceCalc = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
