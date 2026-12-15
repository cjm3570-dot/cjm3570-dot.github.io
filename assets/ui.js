/* 똑똑한 생활계산기 — 화면 공통 유틸 (숫자 표시·입력 처리) */
(function (global) {
  "use strict";

  function num(v) {
    if (v === null || v === undefined) return 0;
    var n = Number(String(v).replace(/[^0-9.\-]/g, ""));
    return isFinite(n) ? n : 0;
  }

  function comma(n) {
    var v = Math.round(Number(n) || 0);
    return v.toLocaleString("ko-KR");
  }

  /** 원 단위 표시 */
  function won(n) {
    return comma(n) + "원";
  }

  /** 만원 단위 표시 (큰 금액 요약용) */
  function manwon(n) {
    var v = (Number(n) || 0) / 10000;
    return v.toLocaleString("ko-KR", { maximumFractionDigits: 1 }) + "만원";
  }

  function pct(v, digits) {
    var d = typeof digits === "number" ? digits : 1;
    return (Number(v) || 0).toFixed(d) + "%";
  }

  /** 입력칸: 숫자만 허용, 포커스 해제 시 천단위 콤마 */
  function bindNumberInputs(scope) {
    var root = scope || document;
    root.querySelectorAll('input[data-num]').forEach(function (el) {
      el.addEventListener("input", function () {
        var cleaned = el.value.replace(/[^0-9.]/g, "");
        if (cleaned !== el.value) el.value = cleaned;
      });
      el.addEventListener("blur", function () {
        var v = num(el.value);
        el.value = el.value === "" ? "" : comma(v);
      });
      el.addEventListener("focus", function () {
        el.value = el.value.replace(/,/g, "");
      });
    });
  }

  function setText(id, text) {
    var el = document.getElementById(id);
    if (el) el.textContent = text;
  }

  global.UI = {
    num: num,
    comma: comma,
    won: won,
    manwon: manwon,
    pct: pct,
    bindNumberInputs: bindNumberInputs,
    setText: setText
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
