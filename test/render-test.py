#!/usr/bin/env python3
"""페이지별 인라인 스크립트 실행 검증 — 최소 DOM 스텁을 만들어 실제 렌더 결과를 확인합니다.
   (브라우저 없이 QuickJS로 render() 실행, 기본값·단위 변환·이벤트 재계산까지 검사)"""
import json
import pathlib
import re
import sys

import quickjs

root = pathlib.Path(__file__).resolve().parent.parent
ASSETS = ["assets/ui.js"] + [
    "assets/tax-core.js", "assets/severance.js", "assets/unemployment.js", "assets/loan.js",
    "assets/savings.js", "assets/rent-convert.js", "assets/brokerage.js", "assets/dividend.js",
    "assets/salary-rank.js", "assets/weekly-holiday.js", "assets/car-tax.js",
    "assets/insurance.js", "assets/pension.js", "assets/housing-point.js",
]

PRELUDE = r"""
var __INIT = __INIT_JSON__;
function El(tag, init) {
  this.tagName = tag || "div";
  this._text = "";
  this.innerHTML = "";
  this.style = {};
  this.className = "";
  this.value = init && init.value !== undefined ? init.value : "";
  this.checked = !!(init && init.checked);
  this.listeners = {};
}
El.prototype.addEventListener = function (t, f) {
  (this.listeners[t] = this.listeners[t] || []).push(f);
};
El.prototype.fire = function (t) {
  var l = this.listeners[t] || [];
  for (var i = 0; i < l.length; i++) l[i]({ target: this });
  return l.length;
};
Object.defineProperty(El.prototype, "textContent", {
  get: function () { return this._text; },
  set: function (v) { this._text = String(v); }
});
var __els = {}, __groups = {}, __dataNum = [];
(function () {
  for (var id in __INIT.ids) __els[id] = new El(__INIT.ids[id].tag, __INIT.ids[id]);
  for (var name in __INIT.groups) {
    __groups[name] = [];
    for (var i = 0; i < __INIT.groups[name].length; i++)
      __groups[name].push(new El("input", __INIT.groups[name][i]));
  }
  for (var j = 0; j < __INIT.dataNum.length; j++) {
    var el = __els[__INIT.dataNum[j]];
    if (el) __dataNum.push(el);
  }
})();
var document = {
  getElementById: function (id) { return __els[id] || (__els[id] = new El("div")); },
  querySelector: function (sel) {
    var m = /^input\[name="([^"]+)"\]:checked$/.exec(sel);
    if (m) {
      var arr = __groups[m[1]] || [];
      for (var i = 0; i < arr.length; i++) if (arr[i].checked) return arr[i];
      return null;
    }
    return null;
  },
  querySelectorAll: function (sel) {
    var m = /^input\[name="([^"]+)"\]$/.exec(sel);
    if (m) return __groups[m[1]] || [];
    if (/^input\[data-num\]$/.test(sel)) return __dataNum;
    return [];
  }
};
var window = this, globalThis = globalThis || this;
function __dump() {
  var out = {};
  for (var id in __els) {
    var e = __els[id];
    var html = e.innerHTML ? String(e.innerHTML).replace(/<[^>]*>/g, "") : "";
    var text = e._text || "";
    out[id] = (html + (text ? " " + text : "")).replace(/\s+/g, " ").trim();
  }
  return JSON.stringify(out);
}
function __set(id, value) {
  var e = __els[id];
  if (e.tagName === "input" || e.tagName === "select") { e.value = value; return e.fire("input"); }
  return 0;
}
function __change(id, value) {
  var e = __els[id];
  if (e.tagName === "input" || e.tagName === "select") { e.value = value; return e.fire("change"); }
  return 0;
}
function __toggle(id, on) {
  var e = __els[id];
  e.checked = !!on;
  return e.fire("change");
}
function __radio(name, value) {
  var arr = __groups[name] || [];
  for (var i = 0; i < arr.length; i++) {
    arr[i].checked = (arr[i].value === value);
    if (arr[i].checked) return arr[i].fire("change");
  }
  return 0;
}
"""


def parse_init(html):
    ids, groups, data_num = {}, {}, []
    for m in re.finditer(r"<input\b([^>]*)>", html):
        attrs = m.group(1)
        eid = re.search(r'id="([^"]+)"', attrs)
        name = re.search(r'name="([^"]+)"', attrs)
        typ = re.search(r'type="([^"]+)"', attrs)
        val = re.search(r'value="([^"]*)"', attrs)
        checked = "checked" in attrs
        if name and typ and typ.group(1) == "radio":
            groups.setdefault(name.group(1), []).append(
                {"value": val.group(1) if val else "", "checked": checked})
            continue
        if eid:
            ids[eid.group(1)] = {
                "tag": "input",
                "value": val.group(1) if val else "",
                "checked": checked,
            }
            if "data-num" in attrs:
                data_num.append(eid.group(1))
    for m in re.finditer(r"<select\b([^>]*)>(.*?)</select>", html, re.S):
        attrs, body = m.group(1), m.group(2)
        eid = re.search(r'id="([^"]+)"', attrs)
        if not eid:
            continue
        opts = re.findall(r'<option value="([^"]*)"([^>]*)>', body)
        chosen = ""
        for val, rest in opts:
            if "selected" in rest:
                chosen = val
                break
        if not chosen and opts:
            chosen = opts[0][0]
        ids[eid.group(1)] = {"tag": "select", "value": chosen, "checked": False}
    return {"ids": ids, "groups": groups, "dataNum": data_num}


def load_page(page):
    html = (root / page).read_text(encoding="utf-8")
    init = parse_init(html)
    ctx = quickjs.Context()
    ctx.eval(PRELUDE.replace("__INIT_JSON__", json.dumps(init)))
    for a in ASSETS:
        ctx.eval((root / a).read_text(encoding="utf-8"))
    scripts = re.findall(r"<script(?![^>]*\bsrc=)(?![^>]*application/ld\+json)[^>]*>(.*?)</script>", html, re.S)
    for s in scripts:
        if s.strip():
            ctx.eval(s)
    return ctx


def text_of(ctx, key):
    dump = json.loads(ctx.eval("__dump()"))
    return dump.get(key, "")


def norm(s):
    """QuickJS에는 ko-KR 로케일이 없어 toLocaleString이 쉼표를 넣지 않습니다.
    실제 브라우저 표시(천단위 쉼표)와 비교하기 위해 양쪽에서 쉼표를 제거합니다."""
    return s.replace(",", "").replace(" ", "")


CASES = [
    {
        "page": "severance.html",
        "checks": [
            ("sAmt", "원"),
            ("sDays", "2,130일"),
            ("sDaily", "97,826원"),
            ("sSub", "재직 5년 10개월"),
        ],
        "steps": [("__set", "wage", "400"), ("__set", "bonus", "600")],
        "after": [("sAmt", "원"), ("sFoot", "퇴직금 =")],
    },
    {
        "page": "unemployment.html",
        "checks": [
            ("uDaily", "66,048원"),
            ("uDays", "150일"),
            ("uAmt", "9,907,200원"),
            ("uRows", "하한액 적용"),
        ],
        "steps": [("__radio", ("age", "over"))],
        "after": [("uDays", "180일"), ("uAmt", "11,888,640원")],
    },
    {
        "page": "loan.html",
        "checks": [
            ("lAmt", "310,915원"),
            ("lInterest", "7,309,827원"),
            ("lRatio", "19.6%"),
            ("lSchedule", "10년차"),
        ],
        "steps": [("__radio", ("method", "bullet"))],
        "after": [("lTitle", "매월 이자"), ("lAmt", "112,500원")],
    },
    {
        "page": "savings.html",
        "checks": [
            ("vInterest", "350,000원"),
            ("vTax", "53,900원"),
            ("vAmt", "10,296,100원"),
        ],
        "steps": [("__radio", ("type", "installment")), ("__set", "amount", "100")],
        "after": [("vInterest", "227,500원"), ("vAmt", "12,192,465원")],
    },
    {
        "page": "rent-convert.html",
        "checks": [
            ("rAmt", "437,500원"),
            ("rCap", "5.25%"),
            ("rCapAmt", "437,500원"),
        ],
        "steps": [("__set", "rate", "6")],
        "after": [("rAmt", "500,000원"), ("rWarnText", "법정 상한을 넘습니다")],
    },
    {
        "page": "brokerage.html",
        "checks": [
            ("bAmt", "2,000,000원"),
            ("bTotal", "2,200,000원"),
            ("bRows", "0.4%"),
        ],
        "steps": [("__radio", ("deal", "monthly"))],
        "after": [("bAmount", "380,000,000원"), ("bRows", "월세×100")],
    },
    {
        "page": "dividend.html",
        "checks": [
            ("dAmt", "84,600원"),
            ("dGross", "100,000원"),
            ("dTax", "15,400원"),
            ("dYield", "2.82%"),
        ],
        "steps": [("__set", "shares", "20000")],
        "after": [("dGross", "20,000,000원")],
    },
    {
        "page": "weekly-holiday.html",
        "checks": [
            ("wAmt", "82,560원"),
            ("wWeek", "495,360원"),
            ("wMonth", "2,156,880원"),
            ("wStamp", "주휴 8시간"),
            ("wFoot", "10,320원"),
        ],
        "steps": [("__set", "weeklyHours", "20")],
        "after": [("wAmt", "41,280원"), ("wWeek", "247,680원"), ("wHours", "104시간")],
    },
    {
        "page": "weekly-holiday.html",
        "checks": [
            ("wAmt", "82,560원"),
        ],
        "steps": [("__toggle", "attended", False)],
        "after": [("wAmt", "0원"), ("wNote", "결근")],
    },
    {
        "page": "car-tax.html",
        "checks": [
            ("cAmt", "2,100,000원"),
            ("cRaw", "2,100,000원"),
            ("cNote", "과세표준 30,000,000원"),
            ("cEffective", "7.00%"),
        ],
        "steps": [("__change", "relief", "ev")],
        "after": [("cAmt", "700,000원"), ("cRelief", "1,400,000원")],
    },
    {
        "page": "car-tax.html",
        "checks": [
            ("cAmt", "2,100,000원"),
        ],
        "steps": [("__change", "type", "compact"), ("__set", "price", "1,650")],
        "after": [("cAmt", "0원"), ("cRaw", "600,000원")],
    },
    {
        "page": "salary-rank.html",
        "checks": [
            ("rTop", "상위 52.0%"),
            ("rSub", "만 40세"),
            ("rMedian", "389만원"),
            ("rRows", "35.5%"),
            ("distBody", "350~450만원"),
        ],
        "steps": [("__set", "salary", "12000")],
        "after": [("rTop", "상위 6.3%"), ("distBody", "1,000만원 이상")],
    },
    {
        "page": "insurance.html",
        "checks": [
            ("iAmt", "291,520원"),
            ("iStamp", "9.7%"),
            ("iEmployer", "299,020원"),
            ("iTotal", "590,540원"),
            ("iRows", "국민연금 4.75%"),
            ("iRows", "고용안정·직업능력개발 0.25%"),
        ],
        "steps": [("__set", "monthlyPay", "500"), ("__change", "size", "public"), ("__set", "industrialRate", "1")],
        "after": [("iAmt", "원"), ("iRows", "고용안정·직업능력개발 0.85%"), ("iRows", "산재보험 1%")],
    },
    {
        "page": "pension.html",
        "checks": [
            ("pAmt", "719,550원"),
            ("pStamp", "100%"),
            ("pYear", "8,634,600원"),
            ("pRows", "기본연금액"),
            ("pRows", "3,193,511원"),
        ],
        "steps": [("__set", "pay", "500")],
        "after": [("pAmt", "880,800원")],
    },
    {
        "page": "pension.html",
        "checks": [("pAmt", "719,550원")],
        "steps": [("__change", "timing", "-5")],
        "after": [("pAmt", "503,680원"), ("pTiming", "70.0%")],
    },
    {
        "page": "housing-point.html",
        "checks": [
            ("hAmt", "29점"),
            ("hStamp", "29 / 84"),
            ("hHouse", "12점"),
            ("hDep", "5점"),
            ("hAcc", "12점"),
            ("hRows", "청약가점 총점"),
        ],
        "steps": [("__change", "houseType", "under30"), ("__change", "dependents", "3"), ("__change", "spouseScore", "3")],
        "after": [("hAmt", "35점"), ("hHouse", "0점"), ("hDep", "20점"), ("hAcc", "15점")],
    },
]

fail = 0
checked = 0
for case in CASES:
    print("── %s ──" % case["page"])
    try:
        ctx = load_page(case["page"])
    except Exception as e:  # noqa: BLE001
        print("  ✗ 스크립트 실행 실패:", e)
        fail += 1
        continue
    for key, needle in case["checks"]:
        got = text_of(ctx, key)
        ok = norm(needle) in norm(got)
        checked += 1
        if not ok:
            fail += 1
        print(("  ✓ " if ok else "  ✗ ") + f"{key} ⊃ '{needle}'" + ("" if ok else f"  (실제: {got[:90]!r})"))
    for step in case.get("steps", []):
        try:
            if step[0] == "__radio":
                ctx.eval("__radio(%s, %s)" % (json.dumps(step[1][0]), json.dumps(step[1][1])))
            elif step[0] == "__change":
                ctx.eval("__change(%s, %s)" % (json.dumps(step[1]), json.dumps(step[2])))
            elif step[0] == "__toggle":
                ctx.eval("__toggle(%s, %s)" % (json.dumps(step[1]), json.dumps(step[2])))
            else:
                ctx.eval("__set(%s, %s)" % (json.dumps(step[1]), json.dumps(step[2])))
        except Exception as e:  # noqa: BLE001
            print("  ✗ 이벤트 실행 실패:", e)
            fail += 1
    for key, needle in case.get("after", []):
        got = text_of(ctx, key)
        ok = norm(needle) in norm(got)
        checked += 1
        if not ok:
            fail += 1
        print(("  ✓ " if ok else "  ✗ ") + f"[변경 후] {key} ⊃ '{needle}'" + ("" if ok else f"  (실제: {got[:90]!r})"))

print()
print("렌더 검사 %d개 통과, 실패 %d개" % (checked - fail, fail))
sys.exit(0 if fail == 0 else 1)
