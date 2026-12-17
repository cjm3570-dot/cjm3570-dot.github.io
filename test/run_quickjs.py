#!/usr/bin/env python3
"""assets/*.js 를 QuickJS 로 실행해 계산 로직을 검증합니다 (Node 불필요).
   기존 3종(logic-test.js) + 추가 7종(logic-test-2.js) 두 벌을 모두 돌립니다."""
import json
import pathlib
import sys

import quickjs

root = pathlib.Path(__file__).resolve().parent.parent
assets = [
    "tax-core.js", "ui.js", "salary.js", "year-end-tax.js", "stock-avg.js",
    "severance.js", "unemployment.js", "loan.js", "savings.js",
    "rent-convert.js", "brokerage.js", "dividend.js",
    "salary-rank.js", "weekly-holiday.js", "car-tax.js",
    "insurance.js", "pension.js", "housing-point.js",
]
suites = [("logic-test.js", "__RESULT"), ("logic-test-2.js", "__RESULT2"), ("logic-test-3.js", "__RESULT3"),
          ("logic-test-4.js", "__RESULT4")]

ctx = quickjs.Context()
for name in assets:
    ctx.eval((root / "assets" / name).read_text(encoding="utf-8"))

failed = 0
checked = 0
for filename, key in suites:
    path = root / "test" / filename
    if not path.is_file():
        continue
    ctx.eval(path.read_text(encoding="utf-8"))
    res = json.loads(ctx.eval("JSON.stringify(%s)" % key))
    print("── %s ──" % filename)
    for line in res["lines"]:
        print(line)
        if line.strip().startswith("✓"):
            checked += 1
    failed += res["fail"]
    print()

print("검사 %d개 통과, 실패 %d개" % (checked, failed))
sys.exit(0 if failed == 0 else 1)
