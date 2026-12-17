#!/usr/bin/env python3
"""정적 사이트 검증: 인라인 JS 문법, 내부 링크/파일 존재, 필수 메타태그, 내비게이션·사이트맵 일관성."""
import pathlib
import re
import sys
import json

import quickjs

root = pathlib.Path(__file__).resolve().parent.parent

CALCS = [
    "year-end-tax.html", "salary.html", "insurance.html", "salary-rank.html", "weekly-holiday.html",
    "severance.html", "unemployment.html", "pension.html",
    "loan.html", "savings.html", "rent-convert.html", "brokerage.html",
    "housing-point.html", "dividend.html", "stock-avg.html", "car-tax.html",
]
pages = ["index.html"] + CALCS + ["privacy.html"]
assets = [
    "style.css", "ui.js", "tax-core.js", "salary.js", "year-end-tax.js", "stock-avg.js",
    "severance.js", "unemployment.js", "loan.js", "savings.js",
    "rent-convert.js", "brokerage.js", "dividend.js",
    "salary-rank.js", "weekly-holiday.js", "car-tax.js",
    "insurance.js", "pension.js", "housing-point.js",
]
problems = []


def check(cond, msg):
    if cond:
        print("  ✓ " + msg)
    else:
        problems.append(msg)
        print("  ✗ " + msg)


print("[A] 파일 존재 (계산기 %d종)" % len(CALCS))
for f in pages + ["404.html", "robots.txt", "sitemap.xml", "README.md"] + ["assets/" + a for a in assets]:
    check((root / f).is_file(), f + " 존재")

print("\n[B] 인라인 스크립트 문법 (QuickJS 컴파일)")
ctx = quickjs.Context()
for page in pages:
    html = (root / page).read_text(encoding="utf-8")
    blocks = re.findall(r"<script(?![^>]*\bsrc=)(?![^>]*application/ld\+json)[^>]*>(.*?)</script>", html, re.S)
    ok = True
    for i, b in enumerate(blocks):
        if not b.strip():
            continue
        try:
            ctx.eval("(function(){ return function(){ %s } })" % b)
        except Exception as e:  # noqa: BLE001
            ok = False
            problems.append(f"{page} 스크립트 {i} 문법 오류: {e}")
            print(f"  ✗ {page} 스크립트 {i}: {e}")
    check(ok, f"{page} 인라인 스크립트 {len(blocks)}개")

print("\n[C] 외부 JS/CSS 문법")
for a in assets:
    if not a.endswith(".js"):
        continue
    try:
        ctx.eval((root / "assets" / a).read_text(encoding="utf-8"))
        check(True, "assets/" + a)
    except Exception as e:  # noqa: BLE001
        check(False, f"assets/{a} 오류: {e}")

print("\n[D] JSON-LD 파싱")
for page in pages:
    html = (root / page).read_text(encoding="utf-8")
    for i, block in enumerate(re.findall(r'<script type="application/ld\+json">(.*?)</script>', html, re.S)):
        try:
            json.loads(block)
            check(True, f"{page} JSON-LD {i}")
        except Exception as e:  # noqa: BLE001
            check(False, f"{page} JSON-LD {i} 파싱 실패: {e}")

print("\n[E] 내부 링크·리소스 경로")
for page in pages + ["404.html"]:
    html = (root / page).read_text(encoding="utf-8")
    refs = re.findall(r'(?:href|src)="([^"]+)"', html)
    local = [r for r in refs if not r.startswith(("http", "#", "data:", "mailto:", "tel:"))]
    missing = []
    for r in local:
        target = r.split("#")[0].split("?")[0]
        if not target:
            continue
        p = root / target
        if not p.exists():
            missing.append(r)
    check(not missing, f"{page} 내부 링크 {len(local)}개 모두 존재" + (f" (없음: {missing})" if missing else ""))

print("\n[F] 앵커 대상 확인")
for page in pages:
    html = (root / page).read_text(encoding="utf-8")
    ids = set(re.findall(r'id="([^"]+)"', html))
    anchors = [a for a in re.findall(r'href="#([^"]+)"', html)]
    bad = [a for a in anchors if a not in ids]
    cross = re.findall(r'href="(index\.html#[^"]+)"', html)
    if cross:
        idx_ids = set(re.findall(r'id="([^"]+)"', (root / "index.html").read_text(encoding="utf-8")))
        bad += [c for c in cross if c.split("#")[1] not in idx_ids]
    check(not bad, f"{page} 앵커 " + (f"문제: {bad}" if bad else "정상"))

print("\n[G] SEO 기본 요소")
for page in pages:
    html = (root / page).read_text(encoding="utf-8")
    t = re.search(r"<title>(.*?)</title>", html, re.S)
    d = re.search(r'<meta name="description" content="([^"]*)"', html)
    c = re.search(r'<link rel="canonical" href="([^"]*)"', html)
    og = re.search(r'property="og:title"', html)
    h1 = len(re.findall(r"<h1[ >]", html))
    check(bool(t) and bool(d) and bool(c) and bool(og) and h1 == 1,
          f"{page} title/description/canonical/og/h1(1개) — h1={h1}, desc {len(d.group(1)) if d else 0}자")
    check(t and len(t.group(1)) <= 70 if t else False, f"  title 길이 {len(t.group(1))}자 (70자 이하 권장)")
    check(d and 60 <= len(d.group(1)) <= 200 if d else False,
          f"  description 길이 {len(d.group(1)) if d else 0}자 (60~200자)")

print("\n[H] 내비게이션·푸터 일관성 (모든 페이지에 %d종 링크)" % len(CALCS))
for page in pages:
    html = (root / page).read_text(encoding="utf-8")
    nav = re.search(r'<nav class="nav"[^>]*>(.*?)</nav>', html, re.S)
    foot = re.search(r'<ul class="footer-links">(.*?)</ul>', html, re.S)
    nav_missing = [c for c in CALCS if not nav or (c not in nav.group(1))]
    foot_missing = [c for c in CALCS if not foot or (c not in foot.group(1))]
    check(not nav_missing, f"{page} 상단 내비 {len(CALCS)}종" + (f" (없음: {nav_missing})" if nav_missing else ""))
    check(not foot_missing, f"{page} 푸터 {len(CALCS)}종" + (f" (없음: {foot_missing})" if foot_missing else ""))
    cur = re.findall(r'aria-current="page"', html)
    check(len(cur) <= 1, f"{page} aria-current {len(cur)}개")

print("\n[I] 사이트맵·robots")
sm = (root / "sitemap.xml").read_text(encoding="utf-8")
for page in pages:
    url = "https://cjm3570-dot.github.io/" if page == "index.html" else f"https://cjm3570-dot.github.io/{page}"
    check(url + "<" in sm, f"sitemap.xml 에 {page}")
check("noindex" not in (root / "404.html").read_text(encoding="utf-8").replace('content="noindex"', ""),
      "404 외 noindex 없음")
check("Sitemap: https://cjm3570-dot.github.io/sitemap.xml" in (root / "robots.txt").read_text(encoding="utf-8"),
      "robots.txt 사이트맵 표기")

print("\n[J] 홈 카드·필수 섹션")
html = (root / "index.html").read_text(encoding="utf-8")
for c in CALCS:
    if c == "stock-avg.html":
        continue
    check(f'href="{c}"' in html, f"index.html 카드 → {c}")
for needle in ["2026 연말정산", "실수령액", "연봉 순위", "주휴수당", "퇴직금", "실업급여", "대출이자", "예적금",
               "전월세", "중개수수료", "배당소득", "자동차 취득세", "개인정보처리방침", "이용안내",
               "4대보험료", "국민연금 예상수령액", "청약가점"]:
    check(needle in html, f"index.html 에 '{needle}' 포함")
check("16종" in html or "16개" in html, "index.html 계산기 개수 표기")

print("\n[K] 계산기 페이지별 계산 기준·활용 팁·FAQ 섹션")
NEW_CALCS = ["severance.html", "unemployment.html", "loan.html", "savings.html",
             "rent-convert.html", "brokerage.html", "dividend.html",
             "salary-rank.html", "weekly-holiday.html", "car-tax.html",
             "insurance.html", "pension.html", "housing-point.html"]
for page in CALCS:
    html = (root / page).read_text(encoding="utf-8")
    has_faq = 'class="faq"' in html
    has_basis = ("계산" in html and ("기준" in html or "계산식" in html))
    faq_count = len(re.findall(r"<details[ >]", html))
    need = 5 if page in NEW_CALCS else 3
    check(has_faq and has_basis and faq_count >= need,
          f"{page} FAQ {faq_count}개·계산 기준 포함 (기준 {need}개)")
    check("application/ld+json" in html, f"{page} 구조화 데이터")

print("\n[L] 의견함(오류 제보·새 계산기 요청) — GitHub 이슈 연결")
ISSUE_NEW = "https://github.com/cjm3570-dot/cjm3570-dot.github.io/issues/new"
PAGE_NAMES = {
    "index.html": "홈",
    "salary.html": "월급 실수령액 계산기",
    "year-end-tax.html": "연말정산 계산기",
    "severance.html": "퇴직금 계산기",
    "unemployment.html": "실업급여 계산기",
    "loan.html": "대출이자 계산기",
    "savings.html": "예적금 이자 계산기",
    "rent-convert.html": "전월세 전환 계산기",
    "brokerage.html": "중개수수료 계산기",
    "dividend.html": "배당소득 계산기",
    "stock-avg.html": "주식 평단가 계산기",
    "salary-rank.html": "나이별 연봉 순위 계산기",
    "weekly-holiday.html": "주휴수당 계산기",
    "car-tax.html": "자동차 취득세 계산기",
    "insurance.html": "4대보험료 계산기",
    "pension.html": "국민연금 예상수령액 계산기",
    "housing-point.html": "청약가점 계산기",
}
EMAIL_RE = re.compile(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}")
for page in ["index.html"] + CALCS:
    html = (root / page).read_text(encoding="utf-8")
    m = re.search(r'<section class="feedback".*?</section>', html, re.S)
    body = m.group(0) if m else ""
    links = re.findall(r'href="([^"]*issues/new[^"]*)"', body)
    check(bool(m), f"{page} 의견함 섹션")
    check(len(links) == 3, f"{page} 이슈 버튼 3개 (찾음 {len(links)})")
    check(len(re.findall(r'rel="noopener"', body)) == 3 and len(re.findall(r'target="_blank"', body)) == 3,
          f"{page} 새 창·noopener")
    tag = PAGE_NAMES.get(page, "")
    want = "[" + "오류제보" + "]+" + tag.replace(" ", "+")
    check(all(l.startswith(ISSUE_NEW) for l in links), f"{page} 이슈 주소 형식")
    check(any("labels=bug" in l and want in l for l in links), f"{page} 오류 제보 제목에 페이지명")
    check(any("labels=enhancement" in l and ("[개선요청]+" + tag.replace(" ", "+")) in l for l in links),
          f"{page} 개선 요청 제목에 페이지명")
    check(any("title=[새계산기]+원하는+계산기+이름" in l for l in links), f"{page} 새 계산기 요청 버튼")
    check(not EMAIL_RE.search(body) and "mailto:" not in body, f"{page} 의견함에 이메일 미노출")
    check(m is not None and m.start() < html.find("<footer"), f"{page} 의견함이 푸터 위")
for page in pages + ["404.html"]:
    html = (root / page).read_text(encoding="utf-8")
    check(not EMAIL_RE.search(html) and "mailto:" not in html, f"{page} 개인 이메일 미노출")

print("\n[M] FAQ 화면 문항 == FAQPage JSON-LD 문항")
for page in pages:
    html = (root / page).read_text(encoding="utf-8")
    m = re.search(r'<div class="faq">(.*?)</section>', html, re.S)
    visible = [re.sub(r"<[^>]+>", "", s).strip()
               for s in re.findall(r"<summary>(.*?)</summary>", m.group(1) if m else "", re.S)]
    names = []
    for block in re.findall(r'<script type="application/ld\+json">(.*?)</script>', html, re.S):
        data = json.loads(block)
        for node in (data.get("@graph") or [data]):
            if node.get("@type") == "FAQPage":
                names = [q["name"] for q in node["mainEntity"]]
    if '<div class="faq">' not in html:
        continue
    check(bool(visible) and visible == names,
          f"{page} FAQ {len(visible)}문항 동기화" +
          (f" (불일치: {[s for s in visible if s not in names]} / {[n for n in names if n not in visible]})"
           if visible != names else ""))

print("\n[N] 비교표 숫자 == 계산 모듈 결과")
import quickjs as _qj
_ctx = _qj.Context()
for _a in ["ui.js", "tax-core.js", "salary.js", "loan.js"]:
    _ctx.eval((root / "assets" / _a).read_text(encoding="utf-8"))


def _won(s):
    return int(s.replace(",", "").replace("원", "").strip())


def _sal_man(label):
    if label == "1억원":
        return 10000
    return int(label.replace(",", "").replace("만원", ""))


sal_html = (root / "salary.html").read_text(encoding="utf-8")
sec = sal_html[sal_html.index('id="table-h"'):sal_html.index('id="faq-h"')]
sal_rows = re.findall(
    r'<tr><th scope="row">([\d,]+만원|1억원)</th><td class="num">([\d,]+)</td><td class="num">([\d,]+)</td>'
    r'<td class="num">([\d,]+)</td><td class="num">([\d,]+)</td><td class="num">([\d.]+)%</td></tr>', sec)
check(len(sal_rows) == 10, f"salary.html 비교표 10행 (찾음 {len(sal_rows)})")
for raw, gross, ins, tax, net, rate in sal_rows:
    man = _sal_man(raw)
    r = json.loads(_ctx.eval(
        "JSON.stringify(SalaryCalc.compute({mode:'annual',amount:%d,dependents:0,mealIncluded:true}))" % (man * 10000)))
    calc_gross = round(r["monthlyGross"])
    calc_ins = round(r["pension"]) + round(r["health"]) + round(r["ltc"]) + round(r["employ"])
    calc_tax = round(r["incomeTax"]) + round(r["localTax"])
    calc_net = calc_gross - calc_ins - calc_tax
    ok = (_won(gross) == calc_gross and _won(ins) == calc_ins and _won(tax) == calc_tax
          and _won(net) == calc_net and abs(float(rate) - calc_net / calc_gross * 100) < 0.05)
    check(ok, f"salary.html {man:,}만원 행 → 세전 {calc_gross:,} / 보험 {calc_ins:,} / 세금 {calc_tax:,} / 실수령 {calc_net:,}")

loan_html = (root / "loan.html").read_text(encoding="utf-8")
lsec = loan_html[loan_html.index('id="matrix-h"'):loan_html.index('id="faq-h"')]
cut = lsec.index("<caption>총 이자")
pay_tbl, int_tbl = lsec[:cut], lsec[cut:]


def _loan_rows(tbl):
    return re.findall(
        r'<tr><th scope="row">([\d]+)억원</th>((?:<td class="num">[\d,]+</td>){4})</tr>', tbl)


pay_rows = _loan_rows(pay_tbl)
check(len(pay_rows) == 4, f"loan.html 월 상환액 표 4행 (찾음 {len(pay_rows)})")
for raw, cells in pay_rows:
    man = int(raw) * 10000
    vals = re.findall(r'<td class="num">([\d,]+)</td>', cells)
    for j, rate in enumerate([3.5, 4.0, 4.5, 5.0]):
        r = json.loads(_ctx.eval(
            "JSON.stringify(LoanCalc.compute({principal:%d,annualRate:%s,months:360,method:'equal-payment'}))" % (man * 10000, rate)))
        want = round(r["firstPayment"])
        check(_won(vals[j]) == want, f"loan.html {raw} {rate}% 월 상환액 {_won(vals[j]):,} vs 모듈 {want:,}")

int_rows = _loan_rows(int_tbl)
check(len(int_rows) == 4, f"loan.html 총이자 표 4행 (찾음 {len(int_rows)})")
for raw, cells in int_rows:
    man = int(raw) * 10000
    vals = re.findall(r'<td class="num">([\d,]+)</td>', cells)
    for j, rate in enumerate([3.5, 4.0, 4.5, 5.0]):
        r = json.loads(_ctx.eval(
            "JSON.stringify(LoanCalc.compute({principal:%d,annualRate:%s,months:360,method:'equal-payment'}))" % (man * 10000, rate)))
        want = round(r["totalInterest"] / 10000)
        check(_won(vals[j]) == want, f"loan.html {raw} {rate}% 총이자 {_won(vals[j]):,}만원 vs 모듈 {want:,}만원")

print()
if problems:
    print(f"문제 {len(problems)}건")
    for p in problems:
        print(" -", p)
    sys.exit(1)
print("모든 검증 통과 ✅")
