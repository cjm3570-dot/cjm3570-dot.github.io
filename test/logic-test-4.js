/* 신규 3종(4대보험료·국민연금 예상수령액·청약가점) 계산 로직 검증
   실제 배포본 assets/*.js 를 그대로 읽어 실행합니다. 결과는 globalThis.__RESULT4 에 담깁니다. */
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

  var Ins = globalThis.InsuranceCalc,
      Pen = globalThis.PensionCalc,
      HP = globalThis.HousingPointCalc;

  if (!Ins || !Pen || !HP) {
    globalThis.__RESULT4 = {
      fail: 1,
      lines: ["모듈 로드 실패: insurance=" + !!Ins + " pension=" + !!Pen + " housing=" + !!HP]
    };
    return;
  }

  // ── 4대보험료 ─────────────────────────────────────────
  log("[1] 4대보험료 — 2026년 요율 (4대보험 정보연계센터 예시와 일치)");
  var i1 = Ins.compute({ monthlyPay: 3000000, size: "small", industrialRate: 0 });
  check("월 300만 근로자 국민연금 4.75% = 142,500원", i1.employee.pension === 142500, w(i1.employee.pension));
  check("건강보험 3.595% = 107,850원", i1.employee.health === 107850, w(i1.employee.health));
  check("장기요양 = 건강보험료×0.9448/7.19 = 14,170원", i1.employee.ltc === 14170, w(i1.employee.ltc));
  check("고용보험 0.9% = 27,000원", i1.employee.employ === 27000, w(i1.employee.employ));
  check("근로자 합계 291,520원", i1.employee.total === 291520, w(i1.employee.total));
  check("사업주 합계 = 299,020원 (고용안정 0.25% 7,500 포함)", i1.employer.total === 299020, w(i1.employer.total));
  check("사업주 고용안정 0.25% = 7,500원", i1.employer.stability === 7500, w(i1.employer.stability));

  log("[2] 4대보험료 — 2,000,000원 예시 (건강 71,900·장기요양 9,440)");
  var i2 = Ins.compute({ monthlyPay: 2000000, size: "small" });
  check("건강보험 71,900원", i2.employee.health === 71900, w(i2.employee.health));
  check("장기요양 9,440원", i2.employee.ltc === 9440, w(i2.employee.ltc));

  log("[3] 4대보험료 — 국민연금 상한 659만·하한 41만");
  var i3 = Ins.compute({ monthlyPay: 8000000, size: "small" });
  check("월 800만 → 기준소득월액 6,590,000원", i3.pensionBase === 6590000, w(i3.pensionBase));
  check("국민연금 659만×4.75% = 313,025원", i3.employee.pension === 313025, w(i3.employee.pension));
  var i4 = Ins.compute({ monthlyPay: 300000, size: "small" });
  check("월 30만 → 기준소득월액 410,000원", i4.pensionBase === 410000, w(i4.pensionBase));
  check("국민연금 41만×4.75% = 19,475원", i4.employee.pension === 19475, w(i4.employee.pension));

  log("[4] 4대보험료 — 사업장 규모·산재보험");
  var i5 = Ins.compute({ monthlyPay: 3000000, size: "public", industrialRate: 1 });
  check("1,000인 이상 고용안정 0.85% = 25,500원", i5.employer.stability === 25500, w(i5.employer.stability));
  check("산재 1% = 30,000원", i5.employer.industrial === 30000, w(i5.employer.industrial));
  check("사업주 합계 = 근로자 동일분+고용안정+산재", close(i5.employer.total, 142500 + 107850 + 14170 + 27000 + 25500 + 30000, 0.01), w(i5.employer.total));
  check("0원 입력 안전", badNumbers(Ins.compute({ monthlyPay: 0 }), "i0").length === 0 && Ins.compute({}).valid === false);
  check("NaN 없음", badNumbers(i1, "i1").length === 0 && badNumbers(i5, "i5").length === 0);

  // ── 국민연금 예상수령액 ────────────────────────────────
  log("[5] 국민연금 — 공단 2026년 예상연금월액표와 일치");
  function pen(income, months, timing) {
    return Pen.compute({ monthlyIncome: income, months: months, timingYears: timing || 0 });
  }
  check("659만·20년 → 월 1,051,720원", pen(6590000, 240).monthly === 1051720, w(pen(6590000, 240).monthly));
  check("659만·30년 → 월 1,577,590원", pen(6590000, 360).monthly === 1577590, w(pen(6590000, 360).monthly));
  check("659만·40년 → 월 2,103,450원", pen(6590000, 480).monthly === 2103450, w(pen(6590000, 480).monthly));
  check("41만·10년 → 월 193,680원", pen(410000, 120).monthly === 193680, w(pen(410000, 120).monthly));
  check("50만·10년 → 월 198,520원", pen(500000, 120).monthly === 198520, w(pen(500000, 120).monthly));
  check("120만·40년 → 월 944,600원", pen(1200000, 480).monthly === 944600, w(pen(1200000, 480).monthly));
  check("350만·20년 → 월 719,550원", pen(3500000, 240).monthly === 719550, w(pen(3500000, 240).monthly));
  check("250만·30년 → 월 918,070원", pen(2500000, 360).monthly === 918070, w(pen(2500000, 360).monthly));

  log("[6] 국민연금 — 지급률·상한 규칙");
  check("지급률 10년 50%", close(Pen.paymentRate(120), 0.5, 1e-9));
  check("지급률 20년 100%", close(Pen.paymentRate(240), 1, 1e-9));
  check("지급률 40년 200%", close(Pen.paymentRate(480), 2, 1e-9));
  check("41만·40년 → B값 410,000원에서 멈춤", pen(410000, 480).monthly === 410000, w(pen(410000, 480).monthly));
  check("659만·40년 초과 가입(500개월)은 40년까지만 반영", pen(6590000, 500).monthly === pen(6590000, 480).monthly, w(pen(6590000, 500).monthly));
  check("입력 소득이 상한 초과면 B값 659만으로 제한", pen(10000000, 240).bValue === 6590000, w(pen(10000000, 240).bValue));
  check("가입 10년 미만 → 노령연금 대상 아님", pen(3000000, 119).eligible === false && pen(3000000, 119).monthly === 0);

  log("[7] 국민연금 — 조기 감액·연기 가산");
  check("5년 조기 → 70%", pen(3500000, 240, -5).monthly === Math.floor(pen(3500000, 240).baseMonthly * 0.7 / 10) * 10, w(pen(3500000, 240, -5).monthly));
  check("5년 연기 → 136%", pen(3500000, 240, 5).monthly === Math.floor(pen(3500000, 240).baseMonthly * 1.36 / 10) * 10, w(pen(3500000, 240, 5).monthly));
  check("조기 < 정상 < 연기", pen(3500000, 240, -3).monthly < pen(3500000, 240).monthly && pen(3500000, 240).monthly < pen(3500000, 240, 3).monthly);
  check("0원 입력 안전", badNumbers(Pen.compute({}), "p0").length === 0 && Pen.compute({}).valid === false);
  check("NaN 없음", badNumbers(pen(3500000, 240, -5), "p1").length === 0);

  // ── 청약가점 ──────────────────────────────────────────
  log("[8] 청약가점 — 항목별 점수표");
  check("무주택 1년 미만 2점", HP.houseScore(0) === 2 && HP.houseScore(11) === 2);
  check("무주택 5년 12점", HP.houseScore(60) === 12);
  check("무주택 14년 11개월 30점", HP.houseScore(179) === 30);
  check("무주택 15년 이상 32점", HP.houseScore(180) === 32 && HP.houseScore(300) === 32);
  check("부양가족 0명 5점", HP.dependentScore(0) === 5);
  check("부양가족 1명 10점·3명 20점", HP.dependentScore(1) === 10 && HP.dependentScore(3) === 20);
  check("부양가족 5명 30점·6명 35점", HP.dependentScore(5) === 30 && HP.dependentScore(6) === 35);
  check("통장 6개월 미만 1점", HP.accountScore(0) === 1 && HP.accountScore(5) === 1);
  check("통장 6개월 2점", HP.accountScore(6) === 2);
  check("통장 1년 3점·2년 4점", HP.accountScore(12) === 3 && HP.accountScore(24) === 4);
  check("통장 10년 12점", HP.accountScore(120) === 12);
  check("통장 14년 11개월 16점", HP.accountScore(179) === 16);
  check("통장 15년 이상 17점", HP.accountScore(180) === 17 && HP.accountScore(300) === 17);

  log("[9] 청약가점 — 총점·배우자·예외");
  var h1 = HP.compute({ houseType: "period", houseYears: 5, houseMonths: 0, dependents: 0, accountYears: 10, accountMonths: 0, spouseScore: 0 });
  check("무주택 5년·부양 0명·통장 10년 → 12+5+12 = 29점", h1.total === 29 && h1.houseScore === 12 && h1.dependentScore === 5 && h1.accountScore === 12, h1.total);
  check("만점 84점", h1.maxTotal === 84);
  var h2 = HP.compute({ houseType: "under30", houseYears: 5, dependents: 2, accountYears: 15, spouseScore: 0 });
  check("만 30세 미만 미혼 → 무주택 0점 (15+17 = 32점)", h2.houseScore === 0 && h2.total === 32, h2.total);
  var h3 = HP.compute({ houseType: "owner", dependents: 0, accountYears: 3, spouseScore: 0 });
  check("유주택 → 무주택 0점 (5+5 = 10점)", h3.houseScore === 0 && h3.total === 10, h3.total);
  var h4 = HP.compute({ houseType: "period", houseYears: 30, dependents: 6, accountYears: 20, spouseScore: 3 });
  check("만점 84점 상한 (32+35+17)", h4.total === 84, h4.total);
  var h5 = HP.compute({ houseType: "period", houseYears: 1, dependents: 0, accountYears: 14, spouseScore: 3 });
  check("배우자 점수 합쳐 통장 17점 상한 (16+3 → 17)", h5.accountScore === 17, h5.accountScore);
  check("0개월 입력 안전", badNumbers(HP.compute({}), "h0").length === 0);
  check("NaN 없음", badNumbers(h1, "h1").length === 0);

  globalThis.__RESULT4 = { fail: fail, lines: lines };
})();
