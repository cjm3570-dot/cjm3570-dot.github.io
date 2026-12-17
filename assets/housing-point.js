/* 청약가점 계산 — 주택공급에 관한 규칙 [별표 1] 가점제 적용기준 (2026.11.24. 개정 시행)
   ① 무주택기간 32점  ② 부양가족 수 35점  ③ 주택청약종합저축 가입기간 17점  →  총 84점
   - 무주택기간: 1년 미만 2점부터 1년마다 2점, 15년 이상 32점
     만 30세가 되는 날부터 기산(30세 전 혼인하면 혼인신고일부터). 만 30세 미만 미혼은 0점.
   - 부양가족: 0명 5점 + 1명마다 5점, 6명 이상 35점 (본인 제외)
   - 청약통장: 6개월 미만 1점, 6개월~1년 2점, 그 뒤 1년마다 1점, 15년 이상 17점
     배우자 통장은 가입기간의 50%에 해당하는 점수(최대 3점)를 더하되 합계 17점까지 */
(function (global) {
  "use strict";

  var MAX = { house: 32, dependents: 35, account: 17, total: 84 };

  /** 무주택기간(개월) → 점수 */
  function houseScore(months) {
    var m = Math.max(0, Math.floor(Number(months) || 0));
    if (m >= 180) return 32;            // 15년 이상
    return 2 + Math.floor(m / 12) * 2;  // 1년 미만 2점 … 14~15년 30점
  }

  /** 부양가족 수(본인 제외) → 점수 */
  function dependentScore(count) {
    var c = Math.max(0, Math.floor(Number(count) || 0));
    return Math.min(35, 5 + c * 5);
  }

  /** 청약통장 가입기간(개월) → 점수 */
  function accountScore(months) {
    var m = Math.max(0, Math.floor(Number(months) || 0));
    if (m < 6) return 1;
    if (m >= 180) return 17;            // 15년 이상
    return Math.min(17, 2 + Math.floor(m / 12));
  }

  /**
   * @param {object} input
   *   houseType: "period"(무주택 기간 입력) | "under30"(만 30세 미만 미혼 → 0점) | "owner"(유주택 → 0점)
   *   houseYears, houseMonths: 무주택기간 (년, 개월)
   *   dependents: 부양가족 수 (본인 제외, 0~6)
   *   accountYears, accountMonths: 청약통장 가입기간
   *   spouseScore: 배우자 통장 점수 (0~3, 배우자 가입기간의 50% 기준)
   */
  function compute(input) {
    var it = input || {};
    var houseType = it.houseType || "period";
    var hy = Math.max(0, Math.floor(Number(it.houseYears) || 0));
    var hm = Math.max(0, Math.min(11, Math.floor(Number(it.houseMonths) || 0)));
    var dep = Math.max(0, Math.min(6, Math.floor(Number(it.dependents) || 0)));
    var ay = Math.max(0, Math.floor(Number(it.accountYears) || 0));
    var am = Math.max(0, Math.min(11, Math.floor(Number(it.accountMonths) || 0)));
    var spouse = Math.max(0, Math.min(3, Math.floor(Number(it.spouseScore) || 0)));

    var houseMonths = hy * 12 + hm;
    var accountMonths = ay * 12 + am;

    var house = houseType === "period" ? houseScore(houseMonths) : 0;
    var dependents = dependentScore(dep);
    var accountMine = accountScore(accountMonths);
    var accountTotal = Math.min(MAX.account, accountMine + spouse);

    var total = house + dependents + accountTotal;
    var MAX_TOTAL = MAX.total;

    // 다음 점수 구간까지 남은 기간(안내용)
    var houseNext = null;
    if (houseType === "period" && house < MAX.house) {
      houseNext = (Math.floor(houseMonths / 12) + 1) * 12 - houseMonths; // 다음 1년 경계까지 개월
    }

    return {
      valid: true,
      houseType: houseType,
      houseMonths: houseMonths,
      houseScore: house,
      houseNextMonths: houseNext,
      dependents: dep,
      dependentScore: dependents,
      accountMonths: accountMonths,
      accountScoreMine: accountMine,
      spouseScore: spouse,
      accountScore: accountTotal,
      total: total,
      maxTotal: MAX_TOTAL,
      max: MAX,
      percentOfMax: total / MAX_TOTAL * 100
    };
  }

  var api = {
    compute: compute,
    houseScore: houseScore,
    dependentScore: dependentScore,
    accountScore: accountScore,
    MAX: MAX
  };
  global.HousingPointCalc = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
