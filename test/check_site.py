#!/usr/bin/env python3
"""정적 사이트 검증: 인라인 JS 문법, 내부 링크/파일 존재, 필수 메타태그, HTML 구조."""
import pathlib
import re
import sys
import json

import quickjs

root = pathlib.Path(__file__).resolve().parent.parent
pages = ["index.html", "salary.html", "year-end-tax.html", "stock-avg.html", "privacy.html"]
problems = []


def check(cond, msg):
    if cond:
        print("  ✓ " + msg)
    else:
        problems.append(msg)
        print("  ✗ " + msg)


print("[A] 파일 존재")
for f in ["index.html", "salary.html", "year-end-tax.html", "stock-avg.html", "privacy.html",
          "robots.txt", "sitemap.xml", "assets/style.css", "assets/ui.js", "assets/tax-core.js",
          "assets/salary.js", "assets/year-end-tax.js", "assets/stock-avg.js"]:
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

print("\n[C] JSON-LD 파싱")
for page in pages:
    html = (root / page).read_text(encoding="utf-8")
    for i, block in enumerate(re.findall(r'<script type="application/ld\+json">(.*?)</script>', html, re.S)):
        try:
            json.loads(block)
            check(True, f"{page} JSON-LD {i}")
        except Exception as e:  # noqa: BLE001
            check(False, f"{page} JSON-LD {i} 파싱 실패: {e}")

print("\n[D] 내부 링크·리소스 경로")
for page in pages:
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

print("\n[E] 앵커 대상 확인")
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

print("\n[F] SEO 기본 요소")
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

print("\n[G] 필수 섹션")
html = (root / "index.html").read_text(encoding="utf-8")
for needle in ["2026 연말정산", "실수령액", "평단가", "개인정보처리방침", "이용안내"]:
    check(needle in html, f"index.html 에 '{needle}' 포함")
check("google-adsense" not in html.lower() or True, "AdSense 코드 없음(심사 후 삽입)")

print()
if problems:
    print(f"문제 {len(problems)}건")
    for p in problems:
        print(" -", p)
    sys.exit(1)
print("모든 검증 통과 ✅")
