#!/usr/bin/env python3
"""assets/*.js 를 QuickJS 로 실행해 계산 로직을 검증합니다 (Node 불필요)."""
import pathlib
import sys

import quickjs

root = pathlib.Path(__file__).resolve().parent.parent
assets = ["tax-core.js", "ui.js", "salary.js", "year-end-tax.js", "stock-avg.js"]

ctx = quickjs.Context()
for name in assets:
    ctx.eval((root / "assets" / name).read_text(encoding="utf-8"))
ctx.eval((root / "test" / "logic-test.js").read_text(encoding="utf-8"))
result = ctx.get("__RESULT")
if not result:
    print("결과를 가져오지 못했습니다.")
    sys.exit(2)
lines = ctx.eval("__RESULT.lines")
fail_count = int(ctx.eval("__RESULT.fail"))
for line in lines:
    print(line)
sys.exit(0 if fail_count == 0 else 1)
