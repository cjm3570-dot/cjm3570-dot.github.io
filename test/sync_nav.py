#!/usr/bin/env python3
"""모든 페이지의 상단 내비게이션·푸터 링크를 16종 기준으로 맞춘다."""
import pathlib
import re
import sys

root = pathlib.Path(__file__).resolve().parent.parent

LINKS = [
    ("salary.html", "월급 실수령액", "월급 실수령액"),
    ("insurance.html", "4대보험", "4대보험료"),
    ("salary-rank.html", "연봉 순위", "연봉 순위"),
    ("weekly-holiday.html", "주휴수당", "주휴수당"),
    ("year-end-tax.html", "연말정산", "연말정산"),
    ("severance.html", "퇴직금", "퇴직금"),
    ("unemployment.html", "실업급여", "실업급여"),
    ("pension.html", "국민연금", "국민연금 예상수령액"),
    ("loan.html", "대출이자", "대출이자"),
    ("savings.html", "예적금", "예적금"),
    ("rent-convert.html", "전월세", "전월세 전환"),
    ("brokerage.html", "복비", "중개수수료"),
    ("housing-point.html", "청약가점", "청약가점"),
    ("dividend.html", "배당", "배당소득"),
    ("stock-avg.html", "주식 평단가", "주식 평단가"),
    ("car-tax.html", "취등록세", "자동차 취득세"),
]

PAGES = [
    "index.html", "salary.html", "insurance.html", "salary-rank.html", "weekly-holiday.html",
    "year-end-tax.html", "severance.html", "unemployment.html", "pension.html", "loan.html",
    "savings.html", "rent-convert.html", "brokerage.html", "housing-point.html", "dividend.html",
    "stock-avg.html", "car-tax.html", "privacy.html", "404.html",
]


def nav_html(current):
    out = ['    <nav class="nav" aria-label="주요 계산기">']
    for href, label, _ in LINKS:
        cur = ' aria-current="page"' if href == current else ""
        out.append(f'      <a href="{href}"{cur}>{label}</a>')
    out.append("    </nav>")
    return "\n".join(out)


def footer_html():
    out = ['    <ul class="footer-links">']
    for href, _, label in LINKS:
        out.append(f'      <li><a href="{href}">{label}</a></li>')
    out.append('      <li><a href="index.html#how-h">이용안내</a></li>')
    out.append('      <li><a href="privacy.html">개인정보처리방침</a></li>')
    out.append('      <li><a href="https://github.com/cjm3570-dot/cjm3570-dot.github.io/issues" rel="noopener" target="_blank">오류 제보</a></li>')
    out.append("    </ul>")
    return "\n".join(out)


changed = []
for page in PAGES:
    path = root / page
    if not path.is_file():
        print("skip (없음):", page)
        continue
    html = path.read_text(encoding="utf-8")
    m = re.search(r'<nav class="nav" aria-label="주요 계산기">(.*?)</nav>', html, re.S)
    if not m:
        print("nav 없음:", page)
        continue
    cur = re.search(r'<a href="([^"]+)" aria-current="page">', m.group(1))
    current = cur.group(1) if cur else ""
    html = html[:m.start()] + nav_html(current) + html[m.end():]

    f = re.search(r'<ul class="footer-links">.*?</ul>', html, re.S)
    if f:
        html = html[:f.start()] + footer_html() + html[f.end():]

    path.write_text(html, encoding="utf-8")
    changed.append(page)

print("갱신:", ", ".join(changed))
