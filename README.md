# 똑똑한 생활계산기

생활 속 돈 계산을 3초 안에 끝내는 무료 계산기 모음입니다. 회원가입 없이, 입력값을 서버로 보내지 않고 브라우저에서만 계산합니다.

**사이트**: https://cjm3570-dot.github.io/

## 계산기

| 페이지 | 내용 |
| --- | --- |
| [`year-end-tax.html`](year-end-tax.html) | 2026년 귀속 연말정산 환급금 미리보기 — 총급여·부양가족·카드·연금저축·월세·의료비·교육비 반영 |
| [`salary.html`](salary.html) | 2026 월급 실수령액 — 식대 20만원 비과세, 4대보험(연금 4.5%·건강 3.545%·장기요양 12.95%·고용 0.9%), 근로소득세·지방소득세 |
| [`stock-avg.html`](stock-avg.html) | 주식 평단가·물타기 — 추가 매수, 분할 매도 후 재매수, 목표 수익률 매도가, 손익분기 매도가(수수료·2026년 거래세 0.20% 반영) |

## 구성

```
index.html            홈(계산기 목록·사용 안내·FAQ)
salary.html           월급 실수령액 계산기
year-end-tax.html     연말정산 환급금 계산기
stock-avg.html        주식 평단가 계산기
privacy.html          개인정보처리방침
robots.txt, sitemap.xml
assets/style.css      디자인 시스템(라이트·다크 모드)
assets/tax-core.js    근로소득공제·기본세율·4대보험 공통 모듈
assets/salary.js      월급 계산 로직
assets/year-end-tax.js 연말정산 계산 로직
assets/stock-avg.js   주식 계산 로직
test/                 계산 로직·사이트 검증 스크립트
```

## 검증

```bash
python3 test/run_quickjs.py   # 계산 로직 100개 검사 (QuickJS)
python3 test/check_site.py    # 인라인 JS 문법·링크·SEO 메타 검사
```

## 기준 자료

- 소득세법상 근로소득공제·기본세율 (국세청)
- 보건복지부 고시 제2025-24호 국민연금 기준소득월액 상·하한 (2025.7~2026.6: 637만원 / 40만원)
- 2026년 1월 2일 시행 증권거래세율 (코스피·코스닥 0.20%)

모든 계산 결과는 예상치이며 세무·투자 자문이 아닙니다. 오류 제보는 [Issues](https://github.com/cjm3570-dot/cjm3570-dot.github.io/issues)로 부탁드립니다.
