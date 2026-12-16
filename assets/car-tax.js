/* 자동차 취득세 계산 (2026년 지방세법 제12조·지방세특례제한법 기준)
   - 세율: 비영업용 승용 7%, 경차 4%, 승합·화물 5%, 영업용 4%, 이륜 2%
   - 감면: 경차 75만원 한도(2027.12.31), 전기차 140만원 한도(2026.12.31),
           수소차 140만원 한도(2027.12.31), 다자녀 3자녀 이상 면제·2자녀 50% 경감(2027.12.31)
   - 하이브리드 40만원 감면은 2024.12.31 일몰 → 2026년에는 감면 없음 */
(function (global) {
  "use strict";

  var VAT_RATE = 0.1;                 // 부가가치세 10% (과세표준에서 제외)
  var NO_TAX_BASE = 500000;           // 취득가액 50만원 이하 비과세
  var MIN_PAY_RULE_BASE = 2000000;    // 최소납부세제: 면제라도 산출세액 200만원 초과면 15% 과세

  var TYPES = {
    sedan: { label: "승용자동차(비영업용)", rate: 0.07 },
    compact: { label: "경차(경형 승용)", rate: 0.04 },
    van: { label: "승합·화물(비영업용)", rate: 0.05 },
    commercial: { label: "영업용 자동차", rate: 0.04 },
    moto: { label: "이륜자동차(125cc 이하)", rate: 0.02 }
  };

  var RELIEFS = {
    none: { label: "감면 없음", until: null, law: "" },
    compact: { label: "경차 감면", limit: 750000, until: "2027-12-31", law: "지방세특례제한법 제67조①" },
    ev: { label: "전기차 감면", limit: 1400000, until: "2026-12-31", law: "지방세특례제한법 제66조④" },
    hydrogen: { label: "수소차 감면", limit: 1400000, until: "2027-12-31", law: "지방세특례제한법 제66조⑤" },
    kids3: { label: "다자녀 3자녀 이상", until: "2027-12-31", law: "지방세특례제한법 제22조의2①" },
    kids2: { label: "다자녀 2자녀", until: "2027-12-31", law: "지방세특례제한법 제22조의2②" },
    hybrid: { label: "하이브리드(감면 종료)", until: "2024-12-31", law: "지방세특례제한법 제66조③(일몰)" }
  };

  /** 원 단위 절사 */
  function floorWon(n) {
    return Math.floor(Number(n) || 0);
  }

  /**
   * @param {object} input
   *   price: 차량 가격(원)
   *   vatIncluded: 가격에 부가가치세가 포함되어 있는지 (기본 true)
   *   type: sedan | compact | van | commercial | moto
   *   relief: none | compact | ev | hydrogen | kids3 | kids2 | hybrid
   *   seats: 승차정원 (다자녀 감면에서 7~10인승 여부 판단, 기본 5)
   */
  function compute(input) {
    var it = input || {};
    var price = Math.max(0, Number(it.price) || 0);
    var vatIncluded = it.vatIncluded !== false;
    var type = TYPES[it.type] ? it.type : "sedan";
    var relief = RELIEFS[it.relief] ? it.relief : "none";
    var seats = Math.max(0, Math.floor(Number(it.seats) || 5));

    var base = vatIncluded ? Math.round(price / (1 + VAT_RATE)) : Math.round(price);

    var rate = TYPES[type].rate;
    var rawTax = Math.floor(base * rate + 1e-7);
    if (base > 0 && base <= NO_TAX_BASE) rawTax = 0;

    var reliefAmount = 0;
    var notes = [];
    var minTaxApplied = false;
    var familySeats = seats >= 7 && seats <= 10;

    if (rawTax > 0) {
      if (relief === "compact") {
        reliefAmount = Math.min(rawTax, RELIEFS.compact.limit);
      } else if (relief === "ev" || relief === "hydrogen") {
        reliefAmount = Math.min(rawTax, RELIEFS[relief].limit);
      } else if (relief === "kids3") {
        if (familySeats) {
          if (rawTax > MIN_PAY_RULE_BASE) {
            reliefAmount = floorWon(rawTax * 0.85);
            minTaxApplied = true;
            notes.push("산출세액이 200만원을 넘어 최소납부세제(15%)가 적용됩니다.");
          } else {
            reliefAmount = rawTax;
          }
        } else {
          reliefAmount = Math.min(rawTax, 1400000);
        }
      } else if (relief === "kids2") {
        if (familySeats) {
          reliefAmount = floorWon(rawTax * 0.5);
        } else if (rawTax <= 1400000) {
          reliefAmount = floorWon(rawTax * 0.5);
        } else {
          reliefAmount = 700000;
        }
      } else if (relief === "hybrid") {
        reliefAmount = 0;
        notes.push("하이브리드 취득세 감면(40만원 한도)은 2024년 12월 31일로 일몰했습니다. 전기·수소차가 아니라면 일반 승용차와 같은 7%를 냅니다.");
      }
    }

    if (reliefAmount > rawTax) reliefAmount = rawTax;
    var payable = Math.max(0, rawTax - reliefAmount);

    if (relief === "ev") {
      notes.push("전기차 감면은 2026년 12월 31일 취득분까지입니다. 연장 입법이 없으면 2027년 1월 1일부터 감면이 사라집니다.");
    }
    if (relief === "compact" && type === "compact") {
      notes.push("경차는 세율이 4%이고, 산출세액에서 75만원을 빼 줍니다(2027년 12월 31일까지).");
    }
    if ((relief === "kids3" || relief === "kids2") && seats === 0) {
      notes.push("다자녀 감면은 가구당 먼저 신청하는 1대만 해당하고, 18세 미만 자녀 수가 기준입니다.");
    }

    return {
      valid: price > 0,
      type: type,
      typeLabel: TYPES[type].label,
      rate: rate,
      price: price,
      vatIncluded: vatIncluded,
      base: base,
      rawTax: rawTax,
      relief: relief,
      reliefLabel: RELIEFS[relief].label,
      reliefUntil: RELIEFS[relief].until,
      reliefLaw: RELIEFS[relief].law,
      reliefAmount: reliefAmount,
      payable: payable,
      minTaxApplied: minTaxApplied,
      familySeats: familySeats,
      notes: notes
    };
  }

  var api = {
    compute: compute,
    TYPES: TYPES,
    RELIEFS: RELIEFS,
    VAT_RATE: VAT_RATE,
    NO_TAX_BASE: NO_TAX_BASE,
    MIN_PAY_RULE_BASE: MIN_PAY_RULE_BASE
  };
  global.CarTaxCalc = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
