/* 신규 3종(나이별 연봉 순위·주휴수당·자동차 취득세) 계산 로직 검증
   실제 배포본 assets/*.js 를 그대로 읽어 실행합니다. 결과는 globalThis.__RESULT3 에 담깁니다. */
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

  var Wh = globalThis.WeeklyHolidayCalc,
      Car = globalThis.CarTaxCalc,
      Rank = globalThis.SalaryRankCalc;

  if (!Wh || !Car || !Rank) {
    globalThis.__RESULT3 = {
      fail: 1,
      lines: ["모듈 로드 실패: weekly=" + !!Wh + " car=" + !!Car + " rank=" + !!Rank]
    };
    return;
  }

  // ── 주휴수당 ────────────────────────────────────────────
  log("[1] 주휴수당 — 2026년 최저임금 주 40시간");
  var f = Wh.compute({ hourlyWage: 10320, weeklyHours: 40, attended: true });
  check("2026 최저임금 10,320원", Wh.MIN_WAGE_2026 === 10320, Wh.MIN_WAGE_2026);
  check("주휴시간 8시간", f.holidayHours === 8, f.holidayHours);
  check("주휴수당 82,560원", f.holidayPay === 82560, w(f.holidayPay));
  check("주 소정급여 412,800원", f.workPay === 412800, w(f.workPay));
  check("주급 합계 495,360원", f.weekTotal === 495360, w(f.weekTotal));
  check("월 환산 209시간", f.monthlyHours === 209, f.monthlyHours);
  check("월 환산 급여 2,156,880원(최저임금 월 환산액)", f.monthlyPay === 2156880, w(f.monthlyPay));
  check("최저임금 미달 아님", f.belowMin === false);
  check("NaN 없음", badNumbers(f, "f").length === 0, badNumbers(f, "f").join(","));

  log("[2] 주휴수당 — 시간제 비례");
  var p20 = Wh.compute({ hourlyWage: 10320, weeklyHours: 20 });
  check("주 20시간 → 주휴 4시간", p20.holidayHours === 4, p20.holidayHours);
  check("주 20시간 → 41,280원", p20.holidayPay === 41280, w(p20.holidayPay));
  check("주 20시간 → 주급 247,680원", p20.weekTotal === 247680, w(p20.weekTotal));
  check("주 20시간 → 월 104시간", p20.monthlyHours === 104, p20.monthlyHours);
  var p15 = Wh.compute({ hourlyWage: 10320, weeklyHours: 15 });
  check("주 15시간 → 주휴 3시간", p15.holidayHours === 3, p15.holidayHours);
  check("주 15시간 → 30,960원", p15.holidayPay === 30960, w(p15.holidayPay));
  var p35 = Wh.compute({ hourlyWage: 10320, weeklyHours: 35 });
  check("주 35시간 → 7시간(8시간 한도 내)", p35.holidayHours === 7, p35.holidayHours);

  log("[3] 주휴수당 — 조건 미달·결근·최저임금 미달");
  var p14 = Wh.compute({ hourlyWage: 10320, weeklyHours: 14 });
  check("주 14시간 → 주휴수당 0", p14.eligible === false && p14.holidayPay === 0, p14.holidayPay);
  check("주 14시간 → 15시간 미만 표시", p14.overThreshold === false);
  var absent = Wh.compute({ hourlyWage: 10320, weeklyHours: 40, attended: false });
  check("결근한 주 → 주휴수당 0", absent.holidayPay === 0, absent.holidayPay);
  check("결근이어도 주 소정급여는 계산", absent.workPay === 412800, w(absent.workPay));
  var low = Wh.compute({ hourlyWage: 9000, weeklyHours: 40 });
  check("시급 9,000원 → 최저임금 미달", low.belowMin === true);
  check("최저임금 차액 1,320원", low.minWageGap === 1320, low.minWageGap);
  var zero = Wh.compute({ hourlyWage: 0, weeklyHours: 40 });
  check("시급 0원 안전", zero.holidayPay === 0 && badNumbers(zero, "zero").length === 0);

  // ── 자동차 취득세 ───────────────────────────────────────
  log("[4] 자동차 취득세 — 승용차 기본(부가세 제외 과세표준)");
  var c1 = Car.compute({ price: 33000000, vatIncluded: true, type: "sedan", relief: "none" });
  check("과세표준 3,000만원(3,300÷1.1)", c1.base === 30000000, w(c1.base));
  check("산출세액 210만원(7%)", c1.rawTax === 2100000, w(c1.rawTax));
  check("감면 없음 → 210만원", c1.payable === 2100000, w(c1.payable));
  var c2 = Car.compute({ price: 30000000, vatIncluded: false, type: "sedan", relief: "none" });
  check("부가세 별도면 그대로 과세표준", c2.base === 30000000 && c2.payable === 2100000, w(c2.payable));
  var c3 = Car.compute({ price: 33000000, type: "van", relief: "none" });
  check("승합·화물 5% → 150만원", c3.rawTax === 1500000, w(c3.rawTax));
  var c4 = Car.compute({ price: 5000000, type: "moto", relief: "none" });
  check("이륜 2% → 90,909원(원 절사)", c4.rawTax === 90909, w(c4.rawTax));
  check("승용 NaN 없음", badNumbers(c1, "c1").length === 0, badNumbers(c1, "c1").join(","));

  log("[5] 자동차 취득세 — 경차(4% + 75만원 한도)");
  var k1 = Car.compute({ price: 16500000, type: "compact", relief: "compact" });
  check("경차 과세표준 1,500만원", k1.base === 15000000, w(k1.base));
  check("경차 세율 4% → 60만원", k1.rawTax === 600000, w(k1.rawTax));
  check("75만원 이하 → 전액 면제", k1.payable === 0, w(k1.payable));
  var k2 = Car.compute({ price: 33000000, type: "compact", relief: "compact" });
  check("경차 3,000만원 → 120만 − 75만 = 45만원", k2.payable === 450000, w(k2.payable));

  log("[6] 자동차 취득세 — 전기차·수소차 140만원 한도");
  var e1 = Car.compute({ price: 55000000, type: "sedan", relief: "ev" });
  check("전기차 5,000만원 → 350만 − 140만 = 210만원", e1.payable === 2100000, w(e1.payable));
  check("전기차 감면액 140만원", e1.reliefAmount === 1400000, w(e1.reliefAmount));
  check("전기차 감면 일몰 2026-12-31", e1.reliefUntil === "2026-12-31", e1.reliefUntil);
  var e2 = Car.compute({ price: 22000000, type: "sedan", relief: "ev" });
  check("전기차 2,000만원 → 140만원 이하 전액 면제", e2.payable === 0, w(e2.payable));
  var h2 = Car.compute({ price: 55000000, type: "sedan", relief: "hydrogen" });
  check("수소차 140만원 공제", h2.payable === 2100000, w(h2.payable));

  log("[7] 자동차 취득세 — 다자녀(3자녀 면제·2자녀 50%)");
  var d3 = Car.compute({ price: 33000000, type: "sedan", relief: "kids3", seats: 5 });
  check("3자녀 6인 이하 승용 → 140만원 한도", d3.payable === 700000, w(d3.payable));
  var d3v = Car.compute({ price: 33000000, type: "sedan", relief: "kids3", seats: 7 });
  check("3자녀 7인승 → 최소납부세제 15%(315,000원)", d3v.payable === 315000, w(d3v.payable));
  check("최소납부 표시", d3v.minTaxApplied === true);
  var d3s = Car.compute({ price: 10000000, type: "sedan", relief: "kids3", seats: 7 });
  check("산출세액 200만원 이하 7인승 → 전액 면제", d3s.payable === 0, w(d3s.payable));
  var d2a = Car.compute({ price: 33000000, type: "sedan", relief: "kids2", seats: 5 });
  check("2자녀 6인 이하 140만원 초과 → 70만원 공제", d2a.payable === 1400000, w(d2a.payable));
  var d2b = Car.compute({ price: 16500000, type: "sedan", relief: "kids2", seats: 5 });
  check("2자녀 140만원 이하 → 50% 경감", d2b.payable === 525000, w(d2b.payable));
  var d2c = Car.compute({ price: 33000000, type: "sedan", relief: "kids2", seats: 9 });
  check("2자녀 7인승 → 50% 경감", d2c.payable === 1050000, w(d2c.payable));

  log("[8] 자동차 취득세 — 하이브리드 감면 종료·경계값");
  var hy = Car.compute({ price: 33000000, type: "sedan", relief: "hybrid" });
  check("하이브리드 감면 0", hy.reliefAmount === 0, w(hy.reliefAmount));
  check("하이브리드 7% 그대로", hy.payable === 2100000, w(hy.payable));
  check("일몰 안내 문구", hy.notes.join(" ").indexOf("2024년 12월 31일") >= 0, hy.notes.join(" "));
  var small = Car.compute({ price: 300000, type: "sedan", relief: "none" });
  check("과세표준 50만원 이하 비과세", small.payable === 0, w(small.payable));
  var zeroCar = Car.compute({ price: 0, type: "sedan", relief: "none" });
  check("가격 0원이면 valid=false", zeroCar.valid === false);

  // ── 나이별 연봉 순위 ────────────────────────────────────
  log("[9] 연봉 순위 — 분포 보간이 중위소득에서 50%가 되는지");
  for (var i = 0; i < Rank.BANDS.length; i++) {
    var b = Rank.BANDS[i];
    var atMedian = Rank.shareBelow(b.dist, b.median, b.median);
    check(b.label + " 중위소득 → 누적 " + atMedian.toFixed(1) + "%", close(atMedian, 50, 0.05), atMedian.toFixed(1));
  }
  check("전체 중위 288만원 → 누적 50%", close(Rank.shareBelow(Rank.OVERALL.dist, 288, 288), 50, 0.05),
    Rank.shareBelow(Rank.OVERALL.dist, 288, 288).toFixed(1));

  log("[10] 연봉 순위 — 연령대 매핑");
  check("만 19세 → 19세 이하", Rank.bandForAge(19).key === "under19", Rank.bandForAge(19).key);
  check("만 20세 → 20~24세", Rank.bandForAge(20).key === "20-24", Rank.bandForAge(20).key);
  check("만 24세 → 20~24세", Rank.bandForAge(24).key === "20-24", Rank.bandForAge(24).key);
  check("만 25세 → 25~29세", Rank.bandForAge(25).key === "25-29", Rank.bandForAge(25).key);
  check("만 70세 → 70세 이상", Rank.bandForAge(70).key === "over70", Rank.bandForAge(70).key);
  check("만 90세 → 70세 이상", Rank.bandForAge(90).key === "over70", Rank.bandForAge(90).key);

  log("[11] 연봉 순위 — 상위 % 추정");
  var r1 = Rank.compute({ age: 42, annualSalary: 50000000 });
  check("만 42세·5,000만원 → 월 417만원", close(r1.monthlyMan, 416.67, 0.01), r1.monthlyMan.toFixed(2));
  check("만 42세·5,000만원 → 상위 46.4%", close(r1.topPercent, 46.4, 0.1), r1.topPercent.toFixed(1));
  check("전체 기준 상위 30.6%", close(r1.topPercentAll, 30.6, 0.2), r1.topPercentAll.toFixed(1));
  check("연령대 중위 389만원", r1.bandMedian === 3890000, w(r1.bandMedian));
  check("중위 대비 107%", close(r1.monthlyTimesMedian * 100, 107, 1), (r1.monthlyTimesMedian * 100).toFixed(1));
  var r2 = Rank.compute({ age: 55, annualSalary: 120000000 });
  check("만 55세·1.2억원 → 상위 7%대", r2.topPercent > 5 && r2.topPercent < 9, r2.topPercent.toFixed(1));
  var r3 = Rank.compute({ age: 42, annualSalary: 3890000 * 12 });
  check("연령대 중위 연봉 → 상위 50% 근처", close(r3.topPercent, 50, 3), r3.topPercent.toFixed(1));
  var r4 = Rank.compute({ age: 30, annualSalary: 0 });
  check("연봉 0원 → valid=false", r4.valid === false);
  var r5 = Rank.compute({ age: 30, annualSalary: 36000000 });
  check("합계 검증: 상위% + 누적% = 100", close(r5.topPercent + r5.percentile, 100, 0.001));
  check("NaN 없음", badNumbers(r1, "r1").length === 0, badNumbers(r1, "r1").join(","));

  log("[12] 연봉 순위 — 1,000만원 이상 구간(열린 구간) 단조성");
  var prev = Rank.compute({ age: 45, annualSalary: 120000000 }).topPercent;
  var next = Rank.compute({ age: 45, annualSalary: 240000000 }).topPercent;
  check("연봉이 두 배면 상위 %는 줄어든다", next < prev, prev.toFixed(2) + " → " + next.toFixed(2));
  check("상위 %는 0 이상", next >= 0, next.toFixed(3));

  globalThis.__RESULT3 = { fail: fail, lines: lines };
})();
