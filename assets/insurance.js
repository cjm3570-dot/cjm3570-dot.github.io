/* 4대보험료 계산 (2026년 기준)
   - 국민연금 9.5% (근로자 4.75% + 사업주 4.75%), 기준소득월액 2026.7~2027.6 상한 659만원·하한 41만원
   - 건강보험 7.19% (근로자 3.595% + 사업주 3.595%), 보수월액 상한 127,725,731원·하한 280,667원
   - 장기요양보험 = 건강보험료 × 0.9448% ÷ 7.19% (공표 요율로는 건강보험료의 13.14%)
   - 고용보험: 실업급여 1.8%(각 0.9%) + 사업주만 고용안정·직업능력개발 0.25~0.85%
   - 산재보험: 사업주 전액 부담, 업종별 요율(직접 입력)
   실무처럼 각 보험료의 10원 미만은 절사합니다. */
(function (global) {
  "use strict";

  var RATE = {
    pension: 0.095,        // 국민연금 총 요율 (근로자 4.75%, 사업주 4.75%)
    pensionHalf: 0.0475,
    health: 0.0719,        // 건강보험 총 요율 (각 3.595%)
    healthHalf: 0.03595,
    ltcRatio: 0.9448 / 7.19, // 장기요양보험료율 ÷ 건강보험료율 (2026년 0.9448% ÷ 7.19% = 13.14%)
    unemployment: 0.018,   // 실업급여 (각 0.9%)
    unemploymentHalf: 0.009
  };

  // 국민연금 기준소득월액 상·하한 (2026.7.1~2027.6.30 고시)
  var PENSION_BASE = { min: 410000, max: 6590000 };
  // 건강보험 보수월액 상·하한 (2026년: 월 보험료 하한 20,160원·상한 9,183,480원 역산)
  var HEALTH_BASE = { min: 280667, max: 127725731 };

  // 사업주 고용안정·직업능력개발사업 요율 (실업급여분 0.9%는 별도)
  var STABILITY = {
    small: { rate: 0.0025, label: "150인 미만 기업" },
    priority: { rate: 0.0045, label: "150인 이상 우선지원대상기업" },
    large: { rate: 0.0065, label: "150인 이상 ~ 1,000인 미만 기업" },
    public: { rate: 0.0085, label: "1,000인 이상 기업·국가·지방자치단체" }
  };

  // 부동소수점 오차(예: 3,000,000×0.009 = 26999.999…)로 10원이 덜 깎이지 않도록 작은 여유값을 더합니다.
  function floor10(n) { return Math.floor((Number(n) || 0) / 10 + 1e-6) * 10; }
  function floor1000(n) { return Math.floor((Number(n) || 0) / 1000 + 1e-9) * 1000; }

  /**
   * @param {object} input
   *   monthlyPay: 월 보수(과세 급여, 원)
   *   size: 사업장 규모 key (small | priority | large | public) — 사업주 고용안정 요율
   *   industrialRate: 산재보험료율(%) — 사업주 전액, 업종별 (선택, 기본 0)
   */
  function compute(input) {
    var it = input || {};
    var pay = Math.max(0, Number(it.monthlyPay) || 0);
    var sizeKey = STABILITY[it.size] ? it.size : "small";
    var stability = STABILITY[sizeKey].rate;
    var industrialRate = Math.max(0, Math.min(30, Number(it.industrialRate) || 0));

    if (pay <= 0) {
      return {
        valid: false, monthlyPay: 0,
        pensionBase: 0, healthBase: 0,
        employee: { pension: 0, health: 0, ltc: 0, employ: 0, total: 0, rate: 0 },
        employer: { pension: 0, health: 0, ltc: 0, employ: 0, stability: 0, industrial: 0, total: 0, rate: 0 },
        total: 0, sizeLabel: STABILITY[sizeKey].label, stabilityRate: stability
      };
    }

    // 국민연금: 기준소득월액 = 신고 소득에서 천원 미만 절사, 상·하한 적용
    var pensionBase = Math.min(PENSION_BASE.max, Math.max(PENSION_BASE.min, floor1000(pay)));
    // 국민연금은 기준소득월액(천원 단위)×4.75%를 1원 단위로 계산합니다 (6,590,000 → 313,025원).
    var pensionEach = Math.round(pensionBase * RATE.pensionHalf);

    // 건강보험: 보수월액 상·하한 적용
    var healthBase = Math.min(HEALTH_BASE.max, Math.max(HEALTH_BASE.min, pay));
    var healthEach = floor10(healthBase * RATE.healthHalf);
    // 장기요양: 각자 몫의 건강보험료 × 0.9448/7.19 (10원 미만 절사)
    var ltcEach = floor10(healthEach * RATE.ltcRatio);

    // 고용보험: 근로자 0.9%, 사업주 0.9% + 고용안정(사업장 규모별)
    var employWorker = floor10(pay * RATE.unemploymentHalf);
    var employEmployerUnemp = floor10(pay * RATE.unemploymentHalf);
    var employStability = floor10(pay * stability);
    var employEmployer = employEmployerUnemp + employStability;

    // 산재보험: 사업주 전액, 업종 요율 직접 입력 (기본 0)
    var industrial = floor10(pay * industrialRate / 100);

    var employeeTotal = pensionEach + healthEach + ltcEach + employWorker;
    var employerTotal = pensionEach + healthEach + ltcEach + employEmployer + industrial;

    return {
      valid: true,
      monthlyPay: pay,
      pensionBase: pensionBase,
      pensionCapped: pay > PENSION_BASE.max,
      pensionFloored: pay < PENSION_BASE.min,
      healthBase: healthBase,
      healthCapped: pay > HEALTH_BASE.max,
      healthFloored: pay < HEALTH_BASE.min,
      employee: {
        pension: pensionEach,
        health: healthEach,
        ltc: ltcEach,
        employ: employWorker,
        total: employeeTotal,
        rate: employeeTotal / pay * 100
      },
      employer: {
        pension: pensionEach,
        health: healthEach,
        ltc: ltcEach,
        employ: employEmployer,
        unemployment: employEmployerUnemp,
        stability: employStability,
        industrial: industrial,
        total: employerTotal,
        rate: employerTotal / pay * 100
      },
      total: employeeTotal + employerTotal,
      totalRate: (employeeTotal + employerTotal) / pay * 100,
      sizeKey: sizeKey,
      sizeLabel: STABILITY[sizeKey].label,
      stabilityRate: stability,
      industrialRate: industrialRate
    };
  }

  var api = {
    RATE: RATE,
    PENSION_BASE: PENSION_BASE,
    HEALTH_BASE: HEALTH_BASE,
    STABILITY: STABILITY,
    compute: compute
  };
  global.InsuranceCalc = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
