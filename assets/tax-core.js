/* 똑똑한 생활계산기 — 세금·4대보험 공통 계산 모듈 (2026년 귀속 기준)
   window.TaxCore / Node require 양쪽에서 동작하도록 전역에 노출합니다. */
(function (global) {
  "use strict";

  // ── 2026년 기준 요율 (근로자 부담) ──────────────────────
  var RATE = {
    mealNonTaxMonthly: 200000, // 식대 비과세 한도 (월 20만원)
    pension: 0.0475,           // 국민연금 4.75% (총 9.5%의 근로자분, 2026년 연금개혁 1단계)
    health: 0.03595,           // 건강보험 3.595% (총 7.19%의 근로자분, 2026년)
    ltc: 0.1314,               // 장기요양보험 = 건강보험료의 13.14% (2026년 요율 0.9448%)
    employ: 0.009              // 고용보험 0.9%
  };

  // 국민연금 기준소득월액 상·하한 (2026.7~2027.6 고시: 상한 659만원, 하한 41만원)
  var PENSION_BASE = { min: 410000, max: 6590000 };

  // 종합소득세 기본세율 (누진공제 방식)
  var BRACKETS = [
    { upTo: 14000000, rate: 0.06, prog: 0 },
    { upTo: 50000000, rate: 0.15, prog: 1260000 },
    { upTo: 88000000, rate: 0.24, prog: 5760000 },
    { upTo: 150000000, rate: 0.35, prog: 15440000 },
    { upTo: 300000000, rate: 0.38, prog: 19940000 },
    { upTo: 500000000, rate: 0.40, prog: 25940000 },
    { upTo: 1000000000, rate: 0.42, prog: 35940000 },
    { upTo: Infinity, rate: 0.45, prog: 65940000 }
  ];

  var INCOME_DEDUCTION_CAP = 25000000; // 소득공제 종합한도
  var PERSONAL_DEDUCTION = 1500000;    // 기본공제 1인당

  /** 근로소득공제 (총급여 기준) */
  function earnedDeduction(gross) {
    var g = Number(gross) || 0;
    if (g <= 0) return 0;
    if (g <= 5000000) return g * 0.7;
    if (g <= 15000000) return 3500000 + (g - 5000000) * 0.4;
    if (g <= 45000000) return 7500000 + (g - 15000000) * 0.15;
    if (g <= 100000000) return 12000000 + (g - 45000000) * 0.05;
    return 14750000 + (g - 100000000) * 0.02;
  }

  /** 과세표준 → 산출세액 */
  function progressiveTax(taxBase) {
    var b = Number(taxBase) || 0;
    if (b <= 0) return 0;
    for (var i = 0; i < BRACKETS.length; i++) {
      if (b <= BRACKETS[i].upTo) return b * BRACKETS[i].rate - BRACKETS[i].prog;
    }
    return 0;
  }

  /** 과세표준에 적용되는 한계세율(%) — 표시용 */
  function marginalRate(taxBase) {
    var b = Number(taxBase) || 0;
    for (var i = 0; i < BRACKETS.length; i++) {
      if (b <= BRACKETS[i].upTo) return BRACKETS[i].rate * 100;
    }
    return 45;
  }

  /** 근로소득세액공제 */
  function earnedIncomeTaxCredit(calcTax, gross) {
    var t = Number(calcTax) || 0;
    if (t <= 0) return 0;
    var raw = t <= 1300000 ? t * 0.55 : 715000 + (t - 1300000) * 0.3;
    var g = Number(gross) || 0;
    var cap = g <= 33000000 ? 740000 :
              g <= 70000000 ? 660000 :
              g <= 120000000 ? 500000 : 200000;
    return Math.min(raw, cap);
  }

  /** 국민연금 기준소득월액 (상·하한 적용). 소득이 없으면 0. */
  function pensionBase(monthlyTaxable) {
    var m = Number(monthlyTaxable) || 0;
    if (m <= 0) return 0;
    return Math.min(Math.max(m, PENSION_BASE.min), PENSION_BASE.max);
  }

  /** 월 4대보험 근로자 부담액 */
  function monthlyContributions(monthlyTaxable) {
    var m = Number(monthlyTaxable) || 0;
    var pension = pensionBase(m) * RATE.pension;
    var health = m * RATE.health;
    var ltc = health * RATE.ltc;
    var employ = m * RATE.employ;
    return {
      pension: pension,
      health: health,
      ltc: ltc,
      employ: employ,
      total: pension + health + ltc + employ
    };
  }

  /**
   * 연 급여 기준 세금·4대보험 명세.
   * 비과세 식대는 총급여(=과세 급여)와 4대보험 부과 기준 모두에서 빠집니다.
   * @param {number} grossAnnual 계약 연봉(원) — 식대 포함 금액일 수 있음
   * @param {number} dependents  부양가족 수 (본인 제외)
   * @param {boolean} mealIncluded 비과세 식대(월 20만원)가 포함된 금액인지
   */
  function salaryLedger(grossAnnual, dependents, mealIncluded) {
    var gross = Math.max(0, Number(grossAnnual) || 0);
    var dep = Math.max(0, Math.floor(Number(dependents) || 0));
    var mealAnnual = mealIncluded === false
      ? 0
      : Math.min(RATE.mealNonTaxMonthly * 12, gross);
    var taxableAnnual = Math.max(0, gross - mealAnnual);
    var monthlyTaxable = taxableAnnual / 12;
    var monthlyGross = gross / 12;

    var contrib = monthlyContributions(monthlyTaxable);
    var pensionInsAnnual = contrib.pension * 12;
    var healthInsAnnual = (contrib.health + contrib.ltc) * 12;

    var earnedIncome = Math.max(0, taxableAnnual - earnedDeduction(taxableAnnual));
    var personal = (1 + dep) * PERSONAL_DEDUCTION;
    var special = healthInsAnnual; // 건강보험·장기요양보험료 특별소득공제
    var deductionSum = personal + pensionInsAnnual + special;
    // 소득공제 종합한도(조특법 제132조의2, 2,500만원)는 인적공제·연금보험료공제·건강보험료를
    // 제외하고 특별소득공제(주택자금 등)·신용카드 등에만 적용되므로, 여기서는 별도로 상한을 씌우지 않습니다.
    var cappedDeduction = deductionSum;
    var taxBase = Math.max(0, earnedIncome - cappedDeduction);

    var calcTax = progressiveTax(taxBase);
    var credit = earnedIncomeTaxCredit(calcTax, taxableAnnual);
    var incomeTax = Math.max(0, calcTax - credit);
    var localTax = incomeTax * 0.1;

    return {
      monthlyGross: monthlyGross,
      taxGrossAnnual: taxableAnnual,
      mealMonthly: mealAnnual / 12,
      monthlyTaxable: monthlyTaxable,
      contributions: contrib,
      earnedIncome: earnedIncome,
      earnedDeduction: earnedDeduction(taxableAnnual),
      deductions: { personal: personal, pension: pensionInsAnnual, health: healthInsAnnual, total: cappedDeduction, raw: deductionSum },
      taxBase: taxBase,
      marginalRate: marginalRate(taxBase),
      calcTax: calcTax,
      taxCredit: credit,
      incomeTax: incomeTax,
      localTax: localTax,
      totalTax: incomeTax + localTax,
      monthly: {
        contribution: contrib.total,
        incomeTax: incomeTax / 12,
        localTax: localTax / 12,
        deduction: contrib.total + (incomeTax + localTax) / 12,
        net: monthlyGross - contrib.total - (incomeTax + localTax) / 12
      },
      annual: {
        gross: gross,
        contribution: contrib.total * 12,
        tax: incomeTax + localTax,
        net: gross - contrib.total * 12 - (incomeTax + localTax)
      }
    };
  }

  var api = {
    RATE: RATE,
    PENSION_BASE: PENSION_BASE,
    INCOME_DEDUCTION_CAP: INCOME_DEDUCTION_CAP,
    PERSONAL_DEDUCTION: PERSONAL_DEDUCTION,
    earnedDeduction: earnedDeduction,
    progressiveTax: progressiveTax,
    marginalRate: marginalRate,
    earnedIncomeTaxCredit: earnedIncomeTaxCredit,
    pensionBase: pensionBase,
    monthlyContributions: monthlyContributions,
    salaryLedger: salaryLedger
  };

  global.TaxCore = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
