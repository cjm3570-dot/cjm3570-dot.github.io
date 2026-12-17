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

  /** 결과 복사용 텍스트 만들기 */
  function resultText() {
    var box = document.querySelector ? document.querySelector(".receipt") : null;
    var body = box && typeof box.innerText === "string" ? box.innerText : (box ? box.textContent : "");
    body = String(body || "").replace(/\n{2,}/g, "\n").trim();
    var head = String(document.title || "").split("|")[0].trim();
    var url = String(location.href || "").replace(/[?#].*$/, "");
    return head + "\n" + body + "\n" + url;
  }

  function fallbackCopy(text) {
    try {
      var ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.position = "fixed";
      ta.style.top = "-1000px";
      document.body.appendChild(ta);
      ta.select();
      var ok = document.execCommand("copy");
      document.body.removeChild(ta);
      return ok;
    } catch (e) { return false; }
  }

  /**
   * 계산기 화면 편의 버튼: 입력칸 바로 아래에 '처음 값으로' '결과 복사' 버튼을 붙입니다.
   * (브라우저에서만 동작하고, 테스트의 간단한 DOM 스텁에서는 건너뜁니다.)
   */
  function enhanceCalculator() {
    if (typeof document === "undefined" || !document.addEventListener) return;
    if (typeof document.createElement !== "function") return;
    document.addEventListener("DOMContentLoaded", function () {
      try {
        var form = document.getElementById("calcForm");
        if (!form || !form.parentNode) return;
        if (document.querySelector && document.querySelector(".calc-actions")) return;

        var fields = form.querySelectorAll ? form.querySelectorAll("input, select, textarea") : [];
        var snapshot = [];
        for (var i = 0; i < fields.length; i++) {
          snapshot.push({ el: fields[i], value: fields[i].value, checked: !!fields[i].checked });
        }

        var bar = document.createElement("div");
        bar.className = "calc-actions";
        var resetBtn = document.createElement("button");
        resetBtn.type = "button";
        resetBtn.className = "mini-btn";
        resetBtn.textContent = "↺ 처음 값으로";
        var copyBtn = document.createElement("button");
        copyBtn.type = "button";
        copyBtn.className = "mini-btn mini-btn--accent";
        copyBtn.textContent = "📋 결과 복사";
        bar.appendChild(resetBtn);
        bar.appendChild(copyBtn);
        form.parentNode.insertBefore(bar, form.nextSibling);

        resetBtn.addEventListener("click", function () {
          for (var j = 0; j < snapshot.length; j++) {
            var s = snapshot[j];
            if (s.el.type === "radio" || s.el.type === "checkbox") s.el.checked = s.checked;
            else s.el.value = s.value;
            try {
              s.el.dispatchEvent(new Event("input", { bubbles: true }));
              s.el.dispatchEvent(new Event("change", { bubbles: true }));
            } catch (e) {}
          }
          resetBtn.textContent = "↺ 처음 값으로 되돌렸어요";
          setTimeout(function () { resetBtn.textContent = "↺ 처음 값으로"; }, 1600);
        });

        copyBtn.addEventListener("click", function () {
          var payload = resultText();
          function done(ok) {
            copyBtn.textContent = ok ? "✓ 복사됐어요" : "복사가 막혔어요 — 길게 눌러 복사하세요";
            setTimeout(function () { copyBtn.textContent = "📋 결과 복사"; }, 2000);
          }
          if (typeof navigator !== "undefined" && navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(payload).then(function () { done(true); }, function () { done(fallbackCopy(payload)); });
          } else {
            done(fallbackCopy(payload));
          }
        });
      } catch (e) {}
    });
  }

  enhanceCalculator();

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
