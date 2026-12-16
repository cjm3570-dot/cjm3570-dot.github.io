/* 나이별 연봉 순위(상위 %) 추정 — 국가데이터처 「2024년 임금근로일자리 소득(보수) 결과」(
   2026.2.23. 발표) 통계표 7·8의 5세 단위 평균·중위소득과 소득구간 분포를 그대로 옮겨 계산합니다.
   - 기준: 2024년 12월 임금근로일자리의 한 달 보수(세전). 실비·비과세 소득 제외, 일자리 기준.
   - 상위 % : 소득구간 분포에서 내 월 보수가 들어가는 구간을 선형 보간해 구한 추정값.
     1,000만원 이상 구간은 통계가 열린 구간이라 파레토 꼬리(α=1)로 근사합니다. */
(function (global) {
  "use strict";

  var SOURCE = "국가데이터처 「2024년 임금근로일자리 소득(보수) 결과」(2026.2.23.)";
  var BASE_MONTH = "2024년 12월";

  // 소득구간 하한(만원). 마지막 구간은 1,000만원 이상(열린 구간)
  var EDGES = [0, 85, 150, 250, 350, 450, 550, 650, 800, 1000];
  var BUCKET_LABELS = [
    "85만원 미만", "85~150만원", "150~250만원", "250~350만원", "350~450만원",
    "450~550만원", "550~650만원", "650~800만원", "800~1,000만원", "1,000만원 이상"
  ];

  var BANDS = [
    {
      key: "under19", label: "19세 이하", min: 0, max: 19, mean: 95, median: 62,
      dist: [61.2, 17.2, 14.0, 5.7, 1.2, 0.4, 0.2, 0.1, 0.0, 0.0]
    },
    {
      key: "20-24", label: "20~24세", min: 20, max: 24, mean: 200, median: 210,
      dist: [25.2, 12.0, 29.4, 23.9, 6.2, 1.7, 0.8, 0.5, 0.1, 0.1]
    },
    {
      key: "25-29", label: "25~29세", min: 25, max: 29, mean: 304, median: 284,
      dist: [7.4, 4.9, 24.2, 34.8, 16.2, 6.1, 3.0, 2.4, 0.8, 0.3]
    },
    {
      key: "30-34", label: "30~34세", min: 30, max: 34, mean: 368, median: 333,
      dist: [5.4, 4.0, 16.4, 29.0, 20.9, 11.1, 5.1, 4.2, 2.5, 1.3]
    },
    {
      key: "35-39", label: "35~39세", min: 35, max: 39, mean: 430, median: 372,
      dist: [5.7, 4.7, 14.6, 20.9, 17.9, 13.5, 7.8, 6.3, 4.5, 4.1]
    },
    {
      key: "40-44", label: "40~44세", min: 40, max: 44, mean: 464, median: 389,
      dist: [6.5, 5.7, 15.7, 16.6, 13.4, 12.4, 10.0, 8.1, 5.4, 6.3]
    },
    {
      key: "45-49", label: "45~49세", min: 45, max: 49, mean: 474, median: 368,
      dist: [7.4, 6.8, 17.9, 15.8, 10.7, 9.3, 8.9, 9.9, 5.6, 7.7]
    },
    {
      key: "50-54", label: "50~54세", min: 50, max: 54, mean: 464, median: 324,
      dist: [8.6, 8.0, 20.2, 16.7, 9.4, 7.3, 6.3, 9.3, 5.8, 8.4]
    },
    {
      key: "55-59", label: "55~59세", min: 55, max: 59, mean: 424, median: 287,
      dist: [10.6, 9.9, 21.9, 17.6, 8.8, 6.4, 4.5, 6.9, 6.1, 7.2]
    },
    {
      key: "60-64", label: "60~64세", min: 60, max: 64, mean: 319, median: 230,
      dist: [13.9, 14.3, 28.0, 18.3, 7.8, 5.1, 3.2, 3.3, 2.9, 3.3]
    },
    {
      key: "65-69", label: "65~69세", min: 65, max: 69, mean: 253, median: 200,
      dist: [19.8, 17.2, 31.7, 16.0, 5.5, 3.0, 1.8, 1.9, 1.1, 2.0]
    },
    {
      key: "over70", label: "70세 이상", min: 70, max: 200, mean: 165, median: 90,
      dist: [48.6, 14.5, 22.7, 7.2, 2.1, 1.3, 0.7, 0.8, 0.6, 1.5]
    }
  ];

  var OVERALL = {
    key: "all", label: "전체 임금근로자", mean: 375, median: 288,
    dist: [12.2, 8.4, 20.9, 20.1, 11.7, 7.8, 5.3, 5.6, 3.7, 4.3]
  };

  function normalized(distArr) {
    var sum = 0;
    for (var i = 0; i < distArr.length; i++) sum += distArr[i];
    if (sum <= 0) return distArr.slice();
    var out = [];
    for (var j = 0; j < distArr.length; j++) out.push(distArr[j] * 100 / sum);
    return out;
  }

  /** 월 보수(만원)가 이 분포에서 차지하는 누적 하위 비율(%)
   *  medianMan을 주면 그 지점이 정확히 50%가 되도록 구간을 한 번 더 쪼갭니다.
   *  (공식 중위소득과 모델이 어긋나지 않게 하는 보정) */
  function shareBelow(distArr, monthlyMan, medianMan) {
    var d = normalized(distArr);
    var points = [];
    var cum = 0;
    var inserted = false;
    for (var i = 0; i < EDGES.length; i++) {
      var lo = EDGES[i];
      var hi = i < EDGES.length - 1 ? EDGES[i + 1] : Infinity;
      var mass = d[i];
      var m = Number(medianMan);
      if (!inserted && isFinite(m) && m > lo && m < hi) {
        var lowerMass = Math.max(0, Math.min(mass, 50 - cum));
        points.push({ lo: lo, hi: m, mass: lowerMass });
        points.push({ lo: m, hi: hi, mass: mass - lowerMass });
        inserted = true;
      } else {
        points.push({ lo: lo, hi: hi, mass: mass });
      }
      cum += mass;
    }

    var acc = 0;
    for (var j = 0; j < points.length; j++) {
      var p = points[j];
      if (p.hi === Infinity) {
        if (monthlyMan > p.lo) acc += p.mass * (1 - p.lo / monthlyMan);
        break;
      }
      if (monthlyMan >= p.hi) { acc += p.mass; continue; }
      if (monthlyMan > p.lo) acc += p.mass * (monthlyMan - p.lo) / (p.hi - p.lo);
      break;
    }
    return Math.max(0, Math.min(100, acc));
  }

  function bandForAge(age) {
    var a = Math.floor(Number(age));
    if (!isFinite(a) || a < 0) return null;
    for (var i = 0; i < BANDS.length; i++) {
      if (a >= BANDS[i].min && a <= BANDS[i].max) return BANDS[i];
    }
    return BANDS[BANDS.length - 1];
  }

  function findBand(key) {
    for (var i = 0; i < BANDS.length; i++) if (BANDS[i].key === key) return BANDS[i];
    return null;
  }

  /**
   * @param {object} input
   *   age: 만 나이
   *   annualSalary: 연봉(원) — 월 보수로 환산해 비교
   */
  function compute(input) {
    var it = input || {};
    var age = Number(it.age);
    var annual = Math.max(0, Number(it.annualSalary) || 0);
    var band = bandForAge(age);
    var monthly = annual / 12;
    var monthlyMan = monthly / 10000;

    if (!band || annual <= 0) {
      return { valid: false, age: age, annualSalary: annual, monthly: monthly };
    }

    var belowBand = shareBelow(band.dist, monthlyMan, band.median);
    var belowAll = shareBelow(OVERALL.dist, monthlyMan, OVERALL.median);
    var topBand = Math.max(0, 100 - belowBand);
    var topAll = Math.max(0, 100 - belowAll);

    return {
      valid: true,
      age: age,
      bandKey: band.key,
      bandLabel: band.label,
      bandMedian: band.median * 10000,
      bandMean: band.mean * 10000,
      overallMedian: OVERALL.median * 10000,
      overallMean: OVERALL.mean * 10000,
      annualSalary: annual,
      monthly: monthly,
      monthlyMan: monthlyMan,
      monthlyTimesMedian: band.median > 0 ? monthlyMan / band.median : 0,
      monthlyTimesOverall: OVERALL.median > 0 ? monthlyMan / OVERALL.median : 0,
      topPercent: topBand,
      topPercentAll: topAll,
      percentile: belowBand,
      percentileAll: belowAll,
      bandDist: normalized(band.dist),
      bucketLabels: BUCKET_LABELS.slice(),
      myBucket: bucketIndex(monthlyMan),
      source: SOURCE,
      baseMonth: BASE_MONTH
    };
  }

  function bucketIndex(monthlyMan) {
    var idx = 0;
    for (var i = 0; i < EDGES.length; i++) {
      if (monthlyMan >= EDGES[i]) idx = i;
    }
    return idx;
  }

  var api = {
    compute: compute,
    bandForAge: bandForAge,
    findBand: findBand,
    shareBelow: shareBelow,
    bucketIndex: bucketIndex,
    BANDS: BANDS,
    OVERALL: OVERALL,
    EDGES: EDGES,
    BUCKET_LABELS: BUCKET_LABELS,
    SOURCE: SOURCE,
    BASE_MONTH: BASE_MONTH
  };
  global.SalaryRankCalc = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
