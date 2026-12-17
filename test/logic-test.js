/* 계산 로직 검증 스크립트 — 실제 배포본 assets/*.js 를 그대로 읽어 실행합니다.
   Node 없이 QuickJS 등 아무 ES5+ 엔진에서 돌도록 작성했습니다.
   결과는 globalThis.__RESULT 에 담깁니다. */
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
  function w(n) { return comma(n); }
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

  var Core = globalThis.TaxCore, Salary = globalThis.SalaryCalc,
      Yearend = globalThis.YearendTax, Stock = globalThis.StockAvg;
  if (!Core || !Salary || !Yearend || !Stock) {
    globalThis.__RESULT = { fail: 1, lines: ["모듈 로드 실패: TaxCore=" + !!Core + " Salary=" + !!Salary + " Yearend=" + !!Yearend + " Stock=" + !!Stock] };
    return;
  }

  log("[1] 근로소득공제 구간");
  check("총급여 300만", Core.earnedDeduction(3000000) === 2100000, w(Core.earnedDeduction(3000000)));
  check("총급여 1,000만", close(Core.earnedDeduction(10000000), 3500000 + 5000000 * 0.4), w(Core.earnedDeduction(10000000)));
  check("총급여 3,000만", close(Core.earnedDeduction(30000000), 7500000 + 15000000 * 0.15), w(Core.earnedDeduction(30000000)));
  check("총급여 8,000만", close(Core.earnedDeduction(80000000), 12000000 + 35000000 * 0.05), w(Core.earnedDeduction(80000000)));
  check("총급여 2억", close(Core.earnedDeduction(200000000), 14750000 + 100000000 * 0.02), w(Core.earnedDeduction(200000000)));

  log("[2] 기본세율 누진공제 — 구간 경계 연속성");
  var edges = [14000000, 50000000, 88000000, 150000000, 300000000, 500000000, 1000000000];
  for (var i = 0; i < edges.length; i++) {
    var b = edges[i], lo = Core.progressiveTax(b), hi = Core.progressiveTax(b + 1);
    check("과세표준 " + w(b) + "원 경계", hi - lo > 0 && hi - lo < 1, (hi - lo).toFixed(2) + "원");
  }
  check("과세표준 0원 → 세액 0", Core.progressiveTax(0) === 0);
  check("음수 안전", Core.progressiveTax(-100) === 0);

  log("[3] 월급 실수령액 (연봉 4,000만·부양가족 0·식대 포함)");
  var s1 = Salary.compute({ mode: "annual", amount: 40000000, dependents: 0, mealIncluded: true });
  log("   월 급여 " + w(s1.monthlyGross) + " / 과세 " + w(s1.monthlyTaxable));
  log("   4대보험 " + w(s1.contributionTotal) + " (연금 " + w(s1.pension) + "·건강 " + w(s1.health) + "·요양 " + w(s1.ltc) + "·고용 " + w(s1.employ) + ")");
  log("   소득세 " + w(s1.incomeTax) + " + 지방 " + w(s1.localTax) + " → 실수령 " + w(s1.netMonthly) + " (" + s1.netRate.toFixed(1) + "%)");
  check("국민연금 4.75% (2026년)", close(s1.pension, 3133333 * 0.0475));
  check("건강보험 3.595%", close(s1.health, 3133333 * 0.03595));
  check("장기요양 = 건강보험료×13.14%", close(s1.ltc, s1.health * 0.1314));
  check("고용보험 0.9%", close(s1.employ, 3133333 * 0.009));
  check("실수령 280~295만원", s1.netMonthly > 2800000 && s1.netMonthly < 2950000, w(s1.netMonthly));
  check("공제합계 = 급여 − 실수령", close(s1.monthlyGross - s1.netMonthly, s1.deductionTotal));
  check("공제합계 = 4대보험+세금", close(s1.deductionTotal, s1.contributionTotal + s1.incomeTax + s1.localTax));
  check("NaN 없음", badNumbers(s1, "salary").length === 0, badNumbers(s1, "salary").join(","));

  log("[4] 월급 모드 = 연봉 모드");
  var s2 = Salary.compute({ mode: "monthly", amount: 3333333, dependents: 0, mealIncluded: true });
  check("월 3,333,333원 ≈ 연 4,000만", Math.abs(s2.netMonthly - s1.netMonthly) < 5000, w(s2.netMonthly));

  log("[5] 연봉·부양가족 구간별");
  var cases = [[24000000, 0], [30000000, 1], [50000000, 2], [80000000, 3], [120000000, 1], [200000000, 2], [500000000, 0]];
  for (var j = 0; j < cases.length; j++) {
    var r = Salary.compute({ mode: "annual", amount: cases[j][0], dependents: cases[j][1] });
    check("연봉 " + w(cases[j][0]) + "·부양 " + cases[j][1] + "인",
      r.netMonthly > 0 && r.netMonthly < r.monthlyGross && badNumbers(r, "x").length === 0,
      "실수령 " + w(r.netMonthly) + " (한계세율 " + r.detail.marginalRate + "%)");
  }
  var low = Salary.compute({ mode: "annual", amount: 1500000, dependents: 0 });
  var zero = Salary.compute({ mode: "annual", amount: 0, dependents: 0 });
  check("저소득(연 150만) 음수 없음", low.netMonthly >= 0 && badNumbers(low, "low").length === 0, w(low.netMonthly));
  check("0원 입력 안전", zero.netMonthly === 0 && badNumbers(zero, "zero").length === 0, w(zero.netMonthly));
  check("국민연금 상한 659만 적용", close(Salary.compute({ mode: "annual", amount: 200000000, dependents: 0 }).pension, 6590000 * 0.0475, 0.01), w(Salary.compute({ mode: "annual", amount: 200000000, dependents: 0 }).pension));
  check("국민연금 하한 41만 적용", close(Salary.compute({ mode: "monthly", amount: 200000, dependents: 0, mealIncluded: false }).pension, 410000 * 0.0475, 0.01), w(Salary.compute({ mode: "monthly", amount: 200000, dependents: 0, mealIncluded: false }).pension));
  check("부양가족 늘면 세금 줄어듦",
    Salary.compute({ mode: "annual", amount: 50000000, dependents: 3 }).incomeTax <
    Salary.compute({ mode: "annual", amount: 50000000, dependents: 0 }).incomeTax);
  check("식대 제외하면 세금 늘어남",
    Salary.compute({ mode: "annual", amount: 40000000, dependents: 0, mealIncluded: false }).incomeTax >
    Salary.compute({ mode: "annual", amount: 40000000, dependents: 0, mealIncluded: true }).incomeTax);

  log("[6] 연말정산 — 기납부를 비우면 환급 0");
  var y0 = Yearend.compute({ gross: 40000000, paidTax: null, dependents: 0 });
  check("환급액 0원 근처", Math.abs(y0.refund) < 10, w(y0.refund) + "원 (기납부 " + w(y0.paid) + ")");
  check("결정세액 + 지방 = 총납부", close(y0.decided + y0.localTax, y0.totalTax, 0.01));
  check("지방소득세 = 결정세액×10%", close(y0.localTax, y0.decided * 0.1, 0.01));
  check("paidEstimated 표시", y0.paidEstimated === true);
  check("NaN 없음", badNumbers(y0, "y0").length === 0, badNumbers(y0, "y0").join(","));

  log("[7] 연말정산 — 연금저축 900만원");
  var y1 = Yearend.compute({ gross: 40000000, paidTax: null, dependents: 0, pension: 9000000 });
  log("   세액공제 " + w(y1.credits.pension) + " → 환급 " + w(y1.refund));
  check("연금저축 공제 15%", close(y1.credits.pension, 1350000, 0.01), w(y1.credits.pension));
  check("환급 = 공제액 + 지방세 10%", Math.abs(y1.refund - 1350000 * 1.1) < 100, w(y1.refund));
  check("한도 초과 입력은 900만으로 제한", close(Yearend.compute({ gross: 40000000, dependents: 0, pension: 20000000 }).credits.pension, 1350000, 0.01));
  check("총급여 6,000만은 공제율 12%", close(Yearend.compute({ gross: 60000000, dependents: 0, pension: 9000000 }).credits.pension, 1080000, 0.01));

  log("[8] 연말정산 — 카드·월세·의료비·교육비");
  var y2 = Yearend.compute({
    gross: 45000000, paidTax: null, dependents: 1,
    card: 12000000, check: 6000000, market: 2000000,
    pension: 3000000, rentMonthly: 500000, medical: 2000000, education: 3000000
  });
  log("   소득공제 " + w(y2.deductions.total) + " / 카드공제 " + w(y2.deductions.card) +
      " / 세액공제 " + w(y2.credits.total) + " / 환급 " + w(y2.refund));
  check("카드공제 > 0", y2.deductions.card > 0, w(y2.deductions.card));
  check("카드공제 ≤ 기본한도 300만 + 추가한도 300만", y2.deductions.card <= 6000000, w(y2.deductions.card));
  check("월세 공제 17% (연 600만)", close(y2.credits.rent, 1020000, 0.01), w(y2.credits.rent));
  check("의료비 = (200만 − 총급여 3%)×15%", close(y2.credits.medical, Math.max(0, 2000000 - 45000000 * 0.03) * 0.15, 0.01), w(y2.credits.medical));
  check("교육비 15%", close(y2.credits.education, 450000, 0.01), w(y2.credits.education));
  check("세액공제 합 = 항목 합", close(y2.credits.total, y2.credits.earned + y2.credits.pension + y2.credits.rent + y2.credits.medical + y2.credits.education, 0.01));
  check("소득공제 합계 = 인적+연금+건강+카드", close(y2.deductions.total, y2.deductions.personal + y2.deductions.pension + y2.deductions.health + y2.deductions.card, 0.01), w(y2.deductions.total));

  log("[8-1] 연말정산 — 2026년 신용카드 한도 (자녀 수 가산·추가한도)");
  var L = Yearend.cardDeductionLimit;
  check("총급여 4,500만·자녀 0명 → 기본 300만·추가 300만", L(45000000, 0).base === 3000000 && L(45000000, 0).extra === 3000000);
  check("총급여 4,500만·자녀 1명 → 기본 350만", L(45000000, 1).base === 3500000);
  check("총급여 4,500만·자녀 2명 → 기본 400만", L(45000000, 2).base === 4000000);
  check("총급여 4,500만·자녀 3명도 400만 상한", L(45000000, 3).base === 4000000);
  check("총급여 8,000만·자녀 0명 → 기본 250만·추가 200만", L(80000000, 0).base === 2500000 && L(80000000, 0).extra === 2000000);
  check("총급여 8,000만·자녀 2명 → 기본 300만", L(80000000, 2).base === 3000000);
  var c0 = Yearend.compute({ gross: 45000000, card: 40000000, check: 0, market: 0 }).deductions.card;
  var c1 = Yearend.compute({ gross: 45000000, children: 1, card: 40000000, check: 0, market: 0 }).deductions.card;
  check("카드만 쓰면 자녀 0명 300만 한도", close(c0, 3000000, 0.01), w(c0));
  check("자녀 1명이면 카드만으로도 350만", close(c1, 3500000, 0.01), w(c1));
  var c2 = Yearend.compute({ gross: 45000000, card: 40000000, market: 10000000, check: 0 }).deductions.card;
  check("전통시장 추가한도 반영 ≤ 600만", c2 <= 6000000 && c2 > 3000000, w(c2));
  check("총급여 25% 미만 카드 사용이면 공제 0", Yearend.compute({ gross: 40000000, card: 9000000 }).deductions.card === 0);
  check("NaN 없음", badNumbers(y2, "y2").length === 0, badNumbers(y2, "y2").join(","));

  log("[9] 연말정산 — 기납부 직접 입력");
  var y3 = Yearend.compute({ gross: 60000000, paidTax: 1000000, dependents: 0 });
  check("기납부 < 결정세액 → 추가납부(음수)", y3.refund < 0, w(y3.refund));
  check("paidEstimated=false", y3.paidEstimated === false);
  check("기납부 크면 환급(+)", Yearend.compute({ gross: 60000000, paidTax: 5000000, dependents: 0 }).refund > 0);

  log("[10] 연말정산 — 극단값 안전");
  var gs = [0, 1000000, 100000000, 1000000000];
  for (var k = 0; k < gs.length; k++) {
    var g = gs[k];
    var rr = Yearend.compute({ gross: g, paidTax: null, dependents: 5, card: g * 0.3, pension: 20000000, rentMonthly: 1000000, medical: g * 0.05, education: 5000000 });
    check("총급여 " + w(g), badNumbers(rr, "g").length === 0 && rr.totalTax >= 0 && rr.refund === rr.refund, "환급 " + w(rr.refund));
  }

  log("[11] 주식 평단가·물타기");
  var st = Stock.compute({ qty: 100, avg: 10000, addQty: 100, addPrice: 8000, targetPct: 10, feePct: 0.015, taxPct: 0.2 });
  log("   새 평단 " + w(st.afterBuy.avg) + " / 총매입 " + w(st.afterBuy.cost) + " / 목표가 " + w(st.target.price) + " / 손익분기 " + w(st.afterBuy.breakeven));
  check("평단 = (q1p1+q2p2)/(q1+q2)", close(st.afterBuy.avg, 9000, 0.01), w(st.afterBuy.avg));
  check("평단 -10%", close(st.afterBuy.avgDelta, -10, 0.01), st.afterBuy.avgDelta.toFixed(2) + "%");
  check("목표가 = 평단×1.1", close(st.target.price, 9900, 0.01), w(st.target.price));
  check("손익분기 > 평단", st.afterBuy.breakeven > st.afterBuy.avg, w(st.afterBuy.breakeven));
  check("세후 수익률 < 목표(수수료·세금)", st.target.profitPct < 10 && st.target.profitPct > 9, st.target.profitPct.toFixed(2) + "%");
  check("수수료 = 대금×0.015%", close(st.target.fee, st.target.grossProceeds * 0.00015, 0.5));
  check("거래세 = 대금×0.2%", close(st.target.tax, st.target.grossProceeds * 0.002, 0.5));
  check("NaN 없음", badNumbers(st, "stock").length === 0);

  log("[12] 주식 — 분할 매도 후 재매수");
  var sw = Stock.compute({ qty: 100, avg: 10000, targetPct: 5, feePct: 0.015, taxPct: 0.2, sellQty: 50, sellPrice: 11000, rebuyPrice: 9500 });
  log("   실현손익 " + w(sw.swing.realized) + " / 재매수 후 평단 " + w(sw.swing.afterAvg) + " / 현금 " + w(sw.swing.cashAfter));
  check("실현손익 > 0", sw.swing.realized > 0, w(sw.swing.realized));
  check("재매수 후 평단 < 기존", sw.swing.afterAvg < 10000, w(sw.swing.afterAvg));
  check("수량 유지", sw.swing.afterQty === 100, sw.swing.afterQty);
  check("보유 초과 매도는 계산 안 함", Stock.compute({ qty: 10, avg: 10000, sellQty: 50, sellPrice: 11000 }).swing === null);

  log("[13] 주식 — 목표 평단까지 추가 매수");
  var lw = Stock.compute({ qty: 100, avg: 10000, addPrice: 8000, targetAvg: 9000, feePct: 0.015, taxPct: 0.2 });
  log("   필요 수량 " + w(lw.lower.needQty) + " / 필요 금액 " + w(lw.lower.needCost));
  check("필요 수량 100주", close(lw.lower.needQty, 100, 0.01), w(lw.lower.needQty));
  check("목표가 위쪽이면 불가 안내", Stock.compute({ qty: 100, avg: 10000, targetAvg: 11000, addPrice: 9000 }).lower.possible === false);
  check("매수단가 ≥ 목표면 불가 안내", Stock.compute({ qty: 100, avg: 10000, targetAvg: 9000, addPrice: 9000 }).lower.possible === false);

  log("[14] 주식 — 빈 입력·0 안전");
  var empty = Stock.compute({});
  check("모두 0이면 NaN 없음", badNumbers(empty, "stock").length === 0, "평단 " + w(empty.afterBuy.avg));
  check("수량만 있고 단가 0", badNumbers(Stock.compute({ qty: 10 }), "s").length === 0);

  log("");
  log(fail === 0 ? "결과: 모든 검사 " + (lines.length) + "건 통과 ✅" : "결과: 실패 " + fail + "건 ❌");
  globalThis.__RESULT = { fail: fail, lines: lines };
})();
