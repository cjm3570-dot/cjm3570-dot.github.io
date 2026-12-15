/* 추가 7종 계산 로직 검증 — 실제 배포본 assets/*.js 를 그대로 읽어 실행합니다.
   결과는 globalThis.__RESULT2 에 담깁니다. */
(function () {
  "use strict";
  var lines = [];
  var fail = 0;
  function log(s) { lines.push(s); }
  function check(name, cond, extra) {
    if (!cond) { fail++; log("  ✗ " + name + (extra !== undefined ? " → " + extra : "")); }
    else log("  ✓ " + name + (extra !== undefined ? " → " + extra : ""));
  }
  function comma(n) {
    var s = String(Math.round(Number(n) || 0));
    return s.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  }
  var w = comma;
  var close = function (a, b, tol) { return Math.abs(a - b) <= (tol === undefined ? 1 : tol); };
  function badNumbers(obj, label) {
    var bad = [];
    (function walk(o, p) {
      if (o === null || o === undefined) return;
      if (typeof o === "number") { if (!isFinite(o)) bad.push(p); return; }
      if (typeof o === "object") for (var k in o) walk(o[k], p + "." + k);
    })(obj, label);
    return bad;
  }

  var Sev = globalThis.SeveranceCalc, Une = globalThis.UnemploymentCalc,
      Loan = globalThis.LoanCalc, Sav = globalThis.SavingsCalc,
      Rent = globalThis.RentConvertCalc, Bro = globalThis.BrokerageCalc,
      Div = globalThis.DividendCalc;

  if (!Sev || !Une || !Loan || !Sav || !Rent || !Bro || !Div) {
    globalThis.__RESULT2 = {
      fail: 1,
      lines: ["모듈 로드 실패: severance=" + !!Sev + " unemployment=" + !!Une + " loan=" + !!Loan +
        " savings=" + !!Sav + " rent=" + !!Rent + " brokerage=" + !!Bro + " dividend=" + !!Div]
    };
    return;
  }

  // ── 퇴직금 ──────────────────────────────────────────────
  log("[1] 퇴직금 — 고용노동부 예시와 대조");
  var s = Sev.compute({
    startDate: "2014-10-02", endDate: "2017-09-16",
    monthlyWage: 7080000 / 3, bonusAnnual: 4000000, leaveAnnual: 300000
  });
  log("   재직 " + s.serviceDays + "일 / 3개월 " + s.months3Days + "일 / 1일 평균임금 " + s.dailyAvg.toFixed(2) + "원");
  log("   퇴직금 " + w(s.severance) + "원");
  check("재직일수 1,080일", s.serviceDays === 1080, s.serviceDays);
  check("3개월 총일수 92일", s.months3Days === 92, s.months3Days);
  check("3개월 임금총액 8,155,000원", close(s.total3m, 8155000, 0.01), w(s.total3m));
  check("1일 평균임금 88,641.31원", close(s.dailyAvg, 88641.31, 0.05), s.dailyAvg.toFixed(2));
  check("퇴직금 7,868,434원(±5)", close(s.severance, 7868434, 5), w(s.severance));
  check("NaN 없음", badNumbers(s, "s").length === 0, badNumbers(s, "s").join(","));

  log("[2] 퇴직금 — 3개월 총일수 경계(89~92일)");
  var d90 = Sev.compute({ startDate: "2020-01-01", endDate: "2026-03-01", monthlyWage: 3000000 });
  var d91 = Sev.compute({ startDate: "2020-01-01", endDate: "2026-07-01", monthlyWage: 3000000 });
  var d92 = Sev.compute({ startDate: "2020-01-01", endDate: "2027-01-01", monthlyWage: 3000000 });
  check("3/1 퇴직 → 90일", d90.months3Days === 90, d90.months3Days);
  check("7/1 퇴직 → 91일", d91.months3Days === 91, d91.months3Days);
  check("1/1 퇴직 → 92일", d92.months3Days === 92, d92.months3Days);

  log("[3] 퇴직금 — 1년 미만·0원·역순 날짜");
  var short = Sev.compute({ startDate: "2026-01-01", endDate: "2026-06-01", monthlyWage: 3000000 });
  check("1년 미만은 대상 아님", short.eligible === false && short.severance === 0, w(short.severance));
  check("안내 문구 있음", short.reason.indexOf("1년 미만") >= 0);
  var noWage = Sev.compute({ startDate: "2019-01-01", endDate: "2026-01-01", monthlyWage: 0 });
  check("임금 0원이면 퇴직금 0", noWage.severance === 0 && noWage.eligible === false);
  var reverse = Sev.compute({ startDate: "2026-05-01", endDate: "2026-01-01", monthlyWage: 3000000 });
  check("역순 날짜 안전", reverse.valid === false && reverse.severance === 0);
  var bad = Sev.compute({ startDate: "abc", endDate: "2026-01-01", monthlyWage: 3000000 });
  check("잘못된 날짜 안전", bad.valid === false && bad.severance === 0);

  log("[4] 퇴직금 — 통상임금이 더 클 때");
  var ord = Sev.compute({
    startDate: "2014-10-02", endDate: "2017-09-16",
    monthlyWage: 2360000, bonusAnnual: 4000000, leaveAnnual: 300000, ordinaryDaily: 100000
  });
  check("통상임금 적용 표시", ord.appliedBasis === "통상임금", ord.appliedBasis);
  check("통상임금 기준 퇴직금", close(ord.severance, 100000 * 30 * 1080 / 365, 1), w(ord.severance));

  // ── 실업급여 ────────────────────────────────────────────
  log("[5] 실업급여 — 2026년 상한·하한");
  var u1 = Une.compute({ monthlyWage: 3000000, months3Days: 91, insuredYears: 3, over50: false });
  check("기초일액 98,901원", close(u1.baseDaily, 3000000 * 3 / 91, 0.01), u1.baseDaily.toFixed(2));
  check("하한액 66,048원 적용", u1.dailyBenefit === 66048, u1.dailyBenefit);
  check("소정급여일수 180일", u1.payableDays === 180, u1.payableDays);
  check("총 수령액 11,888,640원", u1.total === 66048 * 180, w(u1.total));
  var u2 = Une.compute({ monthlyWage: 5000000, months3Days: 91, insuredYears: 12, over50: true });
  check("기초일액 상한 113,500원", u2.baseDaily === 113500, u2.baseDaily);
  check("상한액 68,100원 적용", u2.dailyBenefit === 68100, u2.dailyBenefit);
  check("50세 이상 10년 → 270일", u2.payableDays === 270, u2.payableDays);
  check("총 수령액 18,387,000원", u2.total === 68100 * 270, w(u2.total));
  check("상한 표시", u2.boundNote === "상한액 적용", u2.boundNote);
  check("하한 표시", u1.boundNote === "하한액 적용", u1.boundNote);

  log("[6] 실업급여 — 소정급여일수 표");
  var table = [
    [0.5, false, 120], [0.5, true, 120], [1, false, 150], [1, true, 180],
    [3, false, 180], [3, true, 210], [5, false, 210], [5, true, 240],
    [10, false, 240], [10, true, 270], [25, true, 270]
  ];
  for (var i = 0; i < table.length; i++) {
    var got = Une.benefitDays(table[i][0], table[i][1]);
    check("가입 " + table[i][0] + "년 " + (table[i][1] ? "50세 이상" : "50세 미만") + " → " + table[i][2] + "일",
      got === table[i][2], got);
  }

  log("[7] 실업급여 — 하한액·단시간·0원");
  check("8시간 하한 66,048원", Une.lowerDaily(8) === 66048, Une.lowerDaily(8));
  check("4시간 하한 33,024원", Une.lowerDaily(4) === 33024, Une.lowerDaily(4));
  check("6시간 하한 49,536원", Une.lowerDaily(6) === 49536, Une.lowerDaily(6));
  var part = Une.compute({ monthlyWage: 1200000, months3Days: 91, insuredYears: 2, hoursPerDay: 4 });
  check("단시간 근로 하한 적용", part.dailyBenefit === 33024, part.dailyBenefit);
  var zeroU = Une.compute({ monthlyWage: 0, insuredYears: 0, over50: false });
  check("0원 입력 NaN 없음", badNumbers(zeroU, "u").length === 0 && zeroU.valid === false);

  // ── 대출이자 ────────────────────────────────────────────
  log("[8] 대출이자 — 원리금균등");
  var l1 = Loan.compute({ principal: 30000000, annualRate: 4.5, months: 120, method: "equal-payment" });
  log("   월 상환액 " + w(l1.monthlyPayment) + "원 / 총 이자 " + w(l1.totalInterest) + "원");
  check("월 상환액 약 310,910원", close(l1.monthlyPayment, 310912, 30), w(l1.monthlyPayment));
  check("총 상환 = 원금 + 이자", close(l1.totalPayment, 30000000 + l1.totalInterest, 0.01));
  check("마지막 잔액 0", close(l1.schedule[119].balance, 0, 0.01), l1.schedule[119].balance);
  check("12개월 스케줄 요약 10행", l1.yearly.length === 10, l1.yearly.length);
  check("이자 비중 19~20%", l1.interestRatio > 19 && l1.interestRatio < 20, l1.interestRatio.toFixed(2) + "%");

  log("[9] 대출이자 — 원금균등·만기일시");
  var l2 = Loan.compute({ principal: 30000000, annualRate: 4.5, months: 120, method: "equal-principal" });
  check("첫 달 362,500원", close(l2.firstPayment, 362500, 0.01), w(l2.firstPayment));
  check("마지막 달 250,937.5원", close(l2.lastPayment, 250937.5, 0.01), l2.lastPayment.toFixed(1));
  check("총 이자 6,806,250원", close(l2.totalInterest, 6806250, 1), w(l2.totalInterest));
  var l3 = Loan.compute({ principal: 30000000, annualRate: 4.5, months: 120, method: "bullet" });
  check("만기일시 월 이자 112,500원", close(l3.firstPayment, 112500, 0.01), w(l3.firstPayment));
  check("만기일시 총 이자 13,500,000원", close(l3.totalInterest, 13500000, 1), w(l3.totalInterest));
  check("만기일시 마지막 상환 30,112,500원", close(l3.lastPayment, 30112500, 0.01), w(l3.lastPayment));

  log("[10] 대출이자 — 무이자·0개월·음수");
  var l0 = Loan.compute({ principal: 12000000, annualRate: 0, months: 12, method: "equal-payment" });
  check("무이자 월 1,000,000원", close(l0.monthlyPayment, 1000000, 0.01), w(l0.monthlyPayment));
  check("무이자 총 이자 0", close(l0.totalInterest, 0, 0.01));
  var lm = Loan.compute({ principal: 10000000, annualRate: 3, months: 0, method: "equal-payment" });
  check("0개월 안전", lm.valid === false && badNumbers(lm, "lm").length === 0);
  var lneg = Loan.compute({ principal: -5000, annualRate: -2, months: -3, method: "가짜" });
  check("음수·잘못된 방식 안전", lneg.valid === false && badNumbers(lneg, "lneg").length === 0 &&
    lneg.method === "equal-payment");

  // ── 예적금 ──────────────────────────────────────────────
  log("[11] 예적금 — 예금(거치식)");
  var p1 = Sav.compute({ type: "deposit", amount: 10000000, months: 12, annualRate: 4, taxType: "normal" });
  check("세전 이자 400,000원", close(p1.interest, 400000, 0.01), w(p1.interest));
  check("세금 61,600원", p1.tax === 61600, w(p1.tax));
  check("세후 실수령 10,338,400원", close(p1.maturity, 10338400, 0.01), w(p1.maturity));
  check("세후 연 수익률 3.384%", close(p1.effectiveRate, 3.384, 0.01), p1.effectiveRate.toFixed(3));

  log("[12] 예적금 — 적금(월 납입)·과세구분");
  var p2 = Sav.compute({ type: "installment", amount: 500000, months: 12, annualRate: 4, taxType: "normal" });
  check("원금 6,000,000원", p2.principal === 6000000, w(p2.principal));
  check("세전 이자 130,000원", close(p2.interest, 130000, 0.01), w(p2.interest));
  check("세금 20,020원", p2.tax === 20020, w(p2.tax));
  check("세후 실수령 6,109,980원", close(p2.maturity, 6109980, 0.01), w(p2.maturity));
  var p3 = Sav.compute({ type: "deposit", amount: 10000000, months: 12, annualRate: 4, taxType: "exempt" });
  check("비과세 세금 0", p3.tax === 0 && close(p3.maturity, 10400000, 0.01), w(p3.maturity));
  var p4 = Sav.compute({ type: "deposit", amount: 10000000, months: 12, annualRate: 4, taxType: "preferred" });
  check("세금우대 9.5% = 38,000원", p4.tax === 38000, w(p4.tax));
  var p5 = Sav.compute({ type: "deposit", amount: 0, months: 12, annualRate: 4, taxType: "normal" });
  check("0원 입력 안전", p5.valid === false && p5.maturity === 0 && badNumbers(p5, "p5").length === 0);

  // ── 전월세 전환 ─────────────────────────────────────────
  log("[13] 전월세 전환 — 법정 상한");
  check("기준금리 3.25% → 상한 5.25%", close(Rent.legalCap(3.25), 5.25, 0.001), Rent.legalCap(3.25));
  check("기준금리 9% → 상한 10%", close(Rent.legalCap(9), 10, 0.001), Rent.legalCap(9));
  check("기준금리 0% → 상한 2%", close(Rent.legalCap(0), 2, 0.001), Rent.legalCap(0));
  var r1 = Rent.compute({ direction: "deposit-to-rent", amount: 100000000, baseRate: 3.25 });
  check("보증금 1억 → 월 437,500원", r1.converted === 437500, w(r1.converted));
  check("상한 초과 아님", r1.overCap === false);
  var r2 = Rent.compute({ direction: "deposit-to-rent", amount: 100000000, baseRate: 3.25, rate: 6 });
  check("전환율 6%는 상한 초과", r2.overCap === true, r2.rate);
  check("상한 초과분 월 62,500원", r2.excessMonthly === 62500, w(r2.excessMonthly));
  var r3 = Rent.compute({ direction: "rent-to-deposit", amount: 400000, baseRate: 3.25 });
  check("월 40만원 → 보증금 91,428,571원", r3.converted === 91428571, w(r3.converted));
  var r0 = Rent.compute({ direction: "deposit-to-rent", amount: 0, baseRate: 3.25 });
  check("0원 입력 안전", r0.valid === false && r0.converted === 0 && badNumbers(r0, "r0").length === 0);

  // ── 중개보수 ────────────────────────────────────────────
  log("[14] 중개보수 — 매매 상한요율·한도액");
  var b1 = Bro.compute({ dealType: "sale", price: 500000000, vat: false });
  check("매매 5억 → 0.4% 2,000,000원", b1.fee === 2000000, w(b1.fee));
  var b2 = Bro.compute({ dealType: "sale", price: 30000000, vat: false });
  check("매매 3천 → 0.6% 180,000원", b2.fee === 180000, w(b2.fee));
  var b3 = Bro.compute({ dealType: "sale", price: 49000000, vat: false });
  check("매매 4,900만 → 한도 250,000원", b3.fee === 250000 && b3.capped === true, w(b3.fee));
  var b4 = Bro.compute({ dealType: "sale", price: 190000000, vat: false });
  check("매매 1.9억 → 한도 800,000원", b4.fee === 800000 && b4.capped === true, w(b4.fee));
  var b5 = Bro.compute({ dealType: "sale", price: 50000000, vat: false });
  check("매매 5,000만 경계 → 0.5% 250,000원", b5.fee === 250000 && b5.ratePct === 0.5, w(b5.fee));
  var b6 = Bro.compute({ dealType: "sale", price: 1600000000, vat: false });
  check("매매 16억 → 0.7% 11,200,000원", b6.fee === 11200000, w(b6.fee));

  log("[15] 중개보수 — 임대차·월세 환산·부가세");
  var b7 = Bro.compute({ dealType: "jeonse", deposit: 300000000, vat: false });
  check("전세 3억 → 0.3% 900,000원", b7.fee === 900000, w(b7.fee));
  var b8 = Bro.compute({ dealType: "jeonse", deposit: 700000000, vat: false });
  check("전세 7억 → 0.4% 2,800,000원", b8.fee === 2800000, w(b8.fee));
  var b9 = Bro.compute({ dealType: "jeonse", deposit: 40000000, vat: false });
  check("전세 4천 경계 → 0.5% 200,000원", b9.fee === 200000, w(b9.fee));
  var b9b = Bro.compute({ dealType: "jeonse", deposit: 45000000, vat: false });
  check("전세 4,500만 → 한도 200,000원", b9b.fee === 200000 && b9b.capped === true, w(b9b.fee));
  var b10 = Bro.compute({ dealType: "monthly", deposit: 10000000, monthlyRent: 500000, vat: false });
  check("월세 환산 = 보증금 + 월세×100", b10.amount === 60000000 && b10.multiplier === 100, w(b10.amount));
  check("월세 6천 환산 → 0.4% 240,000원", b10.fee === 240000, w(b10.fee));
  var b11 = Bro.compute({ dealType: "monthly", deposit: 5000000, monthlyRent: 300000, vat: false });
  check("5천만 미만은 월세×70", b11.amount === 26000000 && b11.multiplier === 70, w(b11.amount));
  check("월세 소액 환산 → 0.5% 130,000원", b11.fee === 130000, w(b11.fee));
  var b12 = Bro.compute({ dealType: "sale", price: 500000000, vat: true });
  check("부가세 10% 별도 200,000원", b12.vat === 200000 && b12.total === 2200000, w(b12.total));
  var b0 = Bro.compute({ dealType: "sale", price: 0, vat: true });
  check("0원 입력 안전", b0.valid === false && b0.fee === 0 && badNumbers(b0, "b0").length === 0);

  // ── 배당소득 ────────────────────────────────────────────
  log("[16] 배당소득 — 15.4% 원천징수");
  var d1 = Div.compute({ shares: 100, dividendPerShare: 1000, buyPrice: 30000 });
  check("세전 배당 100,000원", d1.grossDividend === 100000, w(d1.grossDividend));
  check("소득세 14,000 + 지방 1,400", d1.incomeTax === 14000 && d1.localTax === 1400);
  check("세후 84,600원", d1.netDividend === 84600, w(d1.netDividend));
  check("세전 배당수익률 3.33%", close(d1.yieldGross, 3.3333, 0.01), d1.yieldGross.toFixed(3));
  check("세후 배당수익률 2.82%", close(d1.yieldNet, 2.82, 0.01), d1.yieldNet.toFixed(3));
  var d2 = Div.compute({ shares: 20000, dividendPerShare: 1000, buyPrice: 10000, otherFinancial: 5000000 });
  check("금융소득 2,500만 → 종합과세 대상", d2.overThreshold === true, w(d2.financialTotal));
  var d0 = Div.compute({ shares: 0, dividendPerShare: 0, buyPrice: 0 });
  check("0 입력 안전", d0.valid === false && d0.netDividend === 0 && badNumbers(d0, "d0").length === 0);
  var d3 = Div.compute({ shares: 1234, dividendPerShare: 250, buyPrice: 8500 });
  check("임의값 NaN 없음", badNumbers(d3, "d3").length === 0 && d3.netDividend < d3.grossDividend);

  globalThis.__RESULT2 = { fail: fail, lines: lines };
})();
