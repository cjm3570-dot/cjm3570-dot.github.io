/* 주식 평단가·물타기·스윙 계산 (수수료·증권거래세 반영) */
(function (global) {
  "use strict";

  /**
   * @param {object} input
   *  qty 보유 수량, avg 평균단가(원),
   *  addQty 추가 매수 수량, addPrice 추가 매수 단가,
   *  targetPct 목표 수익률(%), feePct 수수료율(%), taxPct 증권거래세율(%),
   *  sellQty 매도 수량, sellPrice 매도 단가, rebuyPrice 재매수 단가,
   *  targetAvg 목표 평단가(원)
   */
  function compute(input) {
    var it = input || {};
    var qty = Math.max(0, Number(it.qty) || 0);
    var avg = Math.max(0, Number(it.avg) || 0);
    var addQty = Math.max(0, Number(it.addQty) || 0);
    var addPrice = Math.max(0, Number(it.addPrice) || 0);
    var targetPct = Number(it.targetPct) || 0;
    var fee = Math.max(0, Number(it.feePct) || 0) / 100;
    var tax = Math.max(0, Number(it.taxPct) || 0) / 100;
    var sellQty = Math.max(0, Number(it.sellQty) || 0);
    var sellPrice = Math.max(0, Number(it.sellPrice) || 0);
    var rebuyPrice = Math.max(0, Number(it.rebuyPrice) || 0);
    var targetAvg = Math.max(0, Number(it.targetAvg) || 0);

    var baseCost = qty * avg;

    // ── 추가 매수 후 ──────────────────────────────────
    var addCost = addQty * addPrice;
    var newQty = qty + addQty;
    var totalCost = baseCost + addCost;
    var newAvg = newQty > 0 ? totalCost / newQty : 0;
    var avgDelta = avg > 0 ? ((newAvg - avg) / avg) * 100 : 0;
    var breakeven = (newQty > 0 && (1 - fee - tax) > 0)
      ? totalCost / (newQty * (1 - fee - tax))
      : 0;

    // ── 목표 수익률 매도 ──────────────────────────────
    var targetPrice = newAvg * (1 + targetPct / 100);
    var grossProceeds = newQty * targetPrice;
    var sellFee = grossProceeds * fee;
    var sellTax = grossProceeds * tax;
    var netProceeds = grossProceeds - sellFee - sellTax;
    var profit = netProceeds - totalCost;
    var profitPct = totalCost > 0 ? (profit / totalCost) * 100 : 0;

    // ── 분할 매도 후 재매수 ───────────────────────────
    var swing = null;
    if (sellQty > 0 && sellPrice > 0 && sellQty <= newQty) {
      var soldGross = sellQty * sellPrice;
      var soldNet = soldGross * (1 - fee - tax);
      var realized = soldNet - sellQty * newAvg;
      var realizedPct = newAvg > 0 ? (realized / (sellQty * newAvg)) * 100 : 0;
      var remainQty = newQty - sellQty;
      var rebuyCost = sellQty * rebuyPrice * (1 + fee);
      var afterQty = remainQty + sellQty; // 같은 수량 재매수
      var afterCost = remainQty * newAvg + rebuyCost;
      var afterAvg = afterQty > 0 ? afterCost / afterQty : 0;
      swing = {
        soldGross: soldGross,
        soldNet: soldNet,
        realized: realized,
        realizedPct: realizedPct,
        cashAfter: soldNet - rebuyCost,
        rebuyCost: rebuyCost,
        afterQty: afterQty,
        afterCost: afterCost,
        afterAvg: afterAvg,
        afterAvgDelta: newAvg > 0 ? ((afterAvg - newAvg) / newAvg) * 100 : 0
      };
    }

    // ── 목표 평단가까지 추가 매수 ─────────────────────
    var lower = null;
    if (targetAvg > 0 && newQty > 0 && newAvg > 0) {
      if (targetAvg >= newAvg) {
        lower = { possible: false, reason: "목표 평단가가 현재 평단가보다 높습니다. 낮추려면 현재 평단가보다 낮은 목표를 입력하세요." };
      } else if (addPrice >= targetAvg) {
        lower = { possible: false, reason: "매수 단가가 목표 평단가보다 낮아야 평단가를 내릴 수 있습니다." };
      } else {
        var needQty = (newQty * (newAvg - targetAvg)) / (targetAvg - addPrice);
        lower = {
          possible: true,
          needQty: needQty,
          needCost: needQty * addPrice,
          needCostWithFee: needQty * addPrice * (1 + fee),
          finalQty: newQty + needQty,
          finalCost: newQty * newAvg + needQty * addPrice,
          finalAvg: targetAvg,
          multiple: newQty > 0 ? needQty / newQty : 0
        };
      }
    }

    return {
      base: { qty: qty, avg: avg, cost: baseCost },
      afterBuy: {
        addQty: addQty,
        addPrice: addPrice,
        addCost: addCost,
        qty: newQty,
        cost: totalCost,
        avg: newAvg,
        avgDelta: avgDelta,
        breakeven: breakeven
      },
      target: {
        pct: targetPct,
        price: targetPrice,
        grossProceeds: grossProceeds,
        fee: sellFee,
        tax: sellTax,
        netProceeds: netProceeds,
        profit: profit,
        profitPct: profitPct
      },
      swing: swing,
      lower: lower,
      fee: fee * 100,
      tax: tax * 100
    };
  }

  var api = { compute: compute };
  global.StockAvg = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
