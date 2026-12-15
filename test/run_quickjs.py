#!/usr/bin/env python3
"""assets/*.js 를 QuickJS 로 실행해 계산 로직을 검증합니다 (Node 불필요)."""
import json
import pathlib
import sys

import quickjs

root = pathlib.Path(__file__).resolve().parent.parent
assets = ["tax-core.js", "ui.js", "salary.js", "year-end-tax.js", "stock-avg.js"]

ctx = quickjs.Context()
for name in assets:
    ctx.eval((root / "assets" / name).read_text(encoding="utf-8"))
ctx.eval((root / "test" / "logic-test.js").read_text(encoding="utf-8"))
res = json.loads(ctx.eval("JSON.stringify(__RESULT)"))
for line in res["lines"]:
    print(line)
sys.exit(0 if res["fail"] == 0 else 1)
