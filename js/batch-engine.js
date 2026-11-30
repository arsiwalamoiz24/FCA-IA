/**
 * batch-engine.js
 * Economic Batch Quantity (EBQ) optimizer, SVG sensitivity curve builder,
 * and Make-or-Buy relevant cost comparator.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.JobShopBatch = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function round2(n) {
    return Math.round((Number(n) + Number.EPSILON) * 100) / 100;
  }

  function calculateEBQ(annualDemand, setupCost, holdingCost) {
    var D = Number(annualDemand) || 0;
    var S = Number(setupCost) || 0;
    var H = Number(holdingCost) || 0;

    if (D <= 0 || S <= 0 || H <= 0) {
      return {
        valid: false,
        error: 'Annual demand (D), setup cost (S), and holding cost (H) must all be strictly greater than zero.'
      };
    }

    var rawEbq = Math.sqrt((2 * D * S) / H);
    var ebq = round2(rawEbq);
    var runsPerYear = round2(D / rawEbq);
    var cycleDays = round2(365 / runsPerYear);
    var annualSetupCost = round2((D / rawEbq) * S);
    var annualHoldingCost = round2((rawEbq / 2) * H);
    var totalInventoryCost = round2(annualSetupCost + annualHoldingCost);

    var multipliers = [0.25, 0.50, 0.75, 1.00, 1.25, 1.50, 2.00];
    var sensitivityRows = multipliers.map(function (m) {
      var q = Math.max(1, Math.round(rawEbq * m));
      var batches = D / q;
      var setup = batches * S;
      var holding = (q / 2) * H;
      var total = setup + holding;
      return {
        label: Math.round(m * 100) + '%' + (m === 1 ? ' (EBQ)' : ''),
        isOptimal: m === 1,
        batchSize: q,
        batchesPerYear: round2(batches),
        annualSetupCost: round2(setup),
        annualHoldingCost: round2(holding),
        totalAnnualCost: round2(total)
      };
    });

    return {
      valid: true,
      annualDemand: D,
      setupCost: S,
      holdingCost: H,
      ebq: ebq,
      ebqRoundedUnits: Math.max(1, Math.round(rawEbq)),
      runsPerYear: runsPerYear,
      cycleDays: cycleDays,
      annualSetupCost: annualSetupCost,
      annualHoldingCost: annualHoldingCost,
      totalInventoryCost: totalInventoryCost,
      sensitivityRows: sensitivityRows,
      workingFormula: 'EBQ = √((2 × ' + D.toLocaleString('en-IN') + ' × ₹' + S + ') / ₹' + H + ') = √(' + ((2 * D * S) / H).toLocaleString('en-IN') + ') = ' + ebq + ' units'
    };
  }

  /**
   * Builds a clean paper-and-ink vector SVG plotting Setup, Holding, and Total Cost curves.
   */
  function buildEBQChartSVG(res) {
    if (!res || !res.valid) {
      return '<div class="muted-note">Enter valid positive values to render the EBQ cost tradeoff curve.</div>';
    }

    var W = 680, H_svg = 270;
    var pad = { top: 24, right: 24, bottom: 42, left: 66 };
    var plotW = W - pad.left - pad.right;
    var plotH = H_svg - pad.top - pad.bottom;

    var minQ = Math.max(1, res.ebq * 0.25);
    var maxQ = Math.max(minQ + 1, res.ebq * 2.15);

    var samples = 48;
    var ptsSetup = [];
    var ptsHold = [];
    var ptsTotal = [];
    var maxCost = 0;

    for (var i = 0; i <= samples; i++) {
      var q = minQ + (maxQ - minQ) * (i / samples);
      var sc = (res.annualDemand / q) * res.setupCost;
      var hc = (q / 2) * res.holdingCost;
      var tc = sc + hc;
      if (tc > maxCost) maxCost = tc;
      ptsSetup.push({ q: q, y: sc });
      ptsHold.push({ q: q, y: hc });
      ptsTotal.push({ q: q, y: tc });
    }

    var yCeiling = maxCost * 1.08;
    function xPos(q) { return pad.left + ((q - minQ) / (maxQ - minQ)) * plotW; }
    function yPos(cost) { return pad.top + plotH - (cost / yCeiling) * plotH; }

    function toPolyline(arr) {
      return arr.map(function (pt) {
        return xPos(pt.q).toFixed(1) + ',' + yPos(pt.y).toFixed(1);
      }).join(' ');
    }

    var optX = xPos(res.ebq).toFixed(1);
    var optCrossY = yPos(res.annualSetupCost).toFixed(1);
    var optTotalY = yPos(res.totalInventoryCost).toFixed(1);

    // Build Y grid ticks (4 steps)
    var gridHtml = '';
    for (var g = 0; g <= 4; g++) {
      var val = (yCeiling * g) / 4;
      var gy = yPos(val).toFixed(1);
      gridHtml += '<line x1="' + pad.left + '" y1="' + gy + '" x2="' + (W - pad.right) + '" y2="' + gy + '" stroke="#E4E0D8" stroke-width="1" />';
      gridHtml += '<text x="' + (pad.left - 8) + '" y="' + (parseFloat(gy) + 3) + '" text-anchor="end" font-size="10" fill="#5C615E" font-family="ui-monospace, Menlo, monospace">₹' + Math.round(val).toLocaleString('en-IN') + '</text>';
    }

    // Build X axis ticks
    var xTicks = [0.5, 1.0, 1.5, 2.0];
    xTicks.forEach(function (m) {
      var qTick = res.ebq * m;
      var tx = xPos(qTick).toFixed(1);
      gridHtml += '<text x="' + tx + '" y="' + (H_svg - pad.bottom + 16) + '" text-anchor="middle" font-size="10" fill="' + (m === 1 ? '#1E3A5F' : '#5C615E') + '" font-weight="' + (m === 1 ? '700' : '400') + '" font-family="ui-monospace, Menlo, monospace">' + Math.round(qTick).toLocaleString('en-IN') + '</text>';
    });

    return '' +
      '<svg viewBox="0 0 ' + W + ' ' + H_svg + '" class="ebq-svg" role="img" aria-label="EBQ Cost Minimization Curve">' +
        '<rect x="' + pad.left + '" y="' + pad.top + '" width="' + plotW + '" height="' + plotH + '" fill="#FFFFFF" stroke="#D8D4CB" stroke-width="1" />' +
        gridHtml +
        '<line x1="' + optX + '" y1="' + pad.top + '" x2="' + optX + '" y2="' + (H_svg - pad.bottom) + '" stroke="#8B3A3A" stroke-width="1.2" stroke-dasharray="4,3" />' +
        '<polyline fill="none" stroke="#1E3A5F" stroke-width="2" points="' + toPolyline(ptsSetup) + '" />' +
        '<polyline fill="none" stroke="#23533A" stroke-width="2" points="' + toPolyline(ptsHold) + '" />' +
        '<polyline fill="none" stroke="#1F2421" stroke-width="2.4" points="' + toPolyline(ptsTotal) + '" />' +
        '<circle cx="' + optX + '" cy="' + optCrossY + '" r="4.5" fill="#8B3A3A" stroke="#FFFFFF" stroke-width="1.5" />' +
        '<circle cx="' + optX + '" cy="' + optTotalY + '" r="4.5" fill="#1F2421" stroke="#FFFFFF" stroke-width="1.5" />' +
        '<text x="' + (parseFloat(optX) + 8) + '" y="' + (parseFloat(optTotalY) - 7) + '" font-size="10" font-weight="700" fill="#1F2421">Min Total: ₹' + res.totalInventoryCost.toLocaleString('en-IN') + '</text>' +
        '<text x="' + (parseFloat(optX) + 8) + '" y="' + (parseFloat(optCrossY) + 15) + '" font-size="10" font-weight="700" fill="#8B3A3A">EBQ Cross: ₹' + res.annualSetupCost.toLocaleString('en-IN') + '</text>' +
        '<text x="' + (pad.left + plotW / 2) + '" y="' + (H_svg - 6) + '" text-anchor="middle" font-size="10.5" font-weight="600" fill="#1F2421">Batch Production Size (Units)</text>' +
      '</svg>';
  }

  /**
   * Make-or-Buy Differential Cost Comparator (Module 3/4 Relevant Costing)
   * Evaluates Variable Manufacturing Cost + Avoidable Setup + Opportunity Cost vs Vendor Price.
   */
  function evaluateMakeOrBuy(params) {
    var p = params || {};
    var batchQty = Math.max(1, Number(p.batchQty) || 1);
    var makeVarPerUnit = Math.max(0, Number(p.makeVariablePerUnit) || 0);
    var makeAvoidableSetup = Math.max(0, Number(p.makeAvoidableSetup) || 0);
    var opportunityCost = Math.max(0, Number(p.opportunityCost) || 0);
    var sunkFixedExcluded = Math.max(0, Number(p.sunkFixedExcluded) || 0);
    var vendorUnitPrice = Math.max(0, Number(p.vendorUnitPrice) || 0);
    var vendorLogistics = Math.max(0, Number(p.vendorLogistics) || 0);

    var makeVariableTotal = round2(batchQty * makeVarPerUnit);
    var totalMakeCost = round2(makeVariableTotal + makeAvoidableSetup + opportunityCost);
    var makePerUnitEffective = round2(totalMakeCost / batchQty);

    var buyPurchaseTotal = round2(batchQty * vendorUnitPrice);
    var totalBuyCost = round2(buyPurchaseTotal + vendorLogistics);
    var buyPerUnitEffective = round2(totalBuyCost / batchQty);

    var diff = round2(totalBuyCost - totalMakeCost);
    var decision = 'INDIFFERENT';
    if (diff > 0.01) decision = 'MAKE';
    else if (diff < -0.01) decision = 'BUY';

    var savingsInr = round2(Math.abs(diff));

    // Break-even indifference quantity where totalMakeCost === totalBuyCost
    var unitSpread = vendorUnitPrice - makeVarPerUnit;
    var fixedDiff = (makeAvoidableSetup + opportunityCost) - vendorLogistics;
    var indifferenceQty = null;
    if (Math.abs(unitSpread) > 0.001) {
      var candidate = fixedDiff / unitSpread;
      if (candidate > 0) indifferenceQty = Math.round(candidate);
    }

    return {
      batchQty: batchQty,
      makeVariablePerUnit: round2(makeVarPerUnit),
      makeVariableTotal: makeVariableTotal,
      makeAvoidableSetup: round2(makeAvoidableSetup),
      opportunityCost: round2(opportunityCost),
      sunkFixedExcluded: round2(sunkFixedExcluded),
      totalMakeCost: totalMakeCost,
      makePerUnitEffective: makePerUnitEffective,
      vendorUnitPrice: round2(vendorUnitPrice),
      buyPurchaseTotal: buyPurchaseTotal,
      vendorLogistics: round2(vendorLogistics),
      totalBuyCost: totalBuyCost,
      buyPerUnitEffective: buyPerUnitEffective,
      decision: decision,
      savingsInr: savingsInr,
      indifferenceQty: indifferenceQty
    };
  }

  /**
   * Process Costing — Normal & Abnormal Loss / Gain (Module 4).
   *   Normal loss units   = Input × Normal loss %
   *   Expected output     = Input − Normal loss
   *   Abnormal loss units = Expected − Actual   (if Actual > Expected → Abnormal GAIN)
   *   Net process cost    = Materials + Labour + Overheads − Scrap value of normal loss
   *   Cost per unit       = Net process cost ÷ Expected output
   *   Good output value   = Actual output × Cost per unit
   *   Abnormal loss value = Abnormal units × Cost per unit  → written off to Costing P&L
   */
  function evaluateProcessLoss(params) {
    var p = params || {};
    var input = Math.max(0, Number(p.inputUnits) || 0);
    var mat = Math.max(0, Number(p.materialCost) || 0);
    var lab = Math.max(0, Number(p.labourCost) || 0);
    var oh = Math.max(0, Number(p.overheadCost) || 0);
    var nlPct = Math.min(100, Math.max(0, Number(p.normalLossPct) || 0));
    var scrapRate = Math.max(0, Number(p.scrapValuePerUnit) || 0);
    var actual = Math.max(0, Number(p.actualOutput) || 0);

    var normalLossUnits = input * nlPct / 100;
    var expectedOutput = input - normalLossUnits;
    if (input <= 0 || expectedOutput <= 0) {
      return { valid: false, error: 'Input units must be positive and the normal loss % below 100.' };
    }
    var diff = expectedOutput - actual;
    var abnormalLossUnits = diff > 1e-9 ? diff : 0;
    var abnormalGainUnits = diff < -1e-9 ? -diff : 0;

    var grossCost = round2(mat + lab + oh);
    var normalLossScrap = round2(normalLossUnits * scrapRate);
    var netCost = round2(grossCost - normalLossScrap);
    var ratePerUnit = netCost / expectedOutput; // full precision, as in the tutorial answers

    var abnormalLossValue = round2(abnormalLossUnits * ratePerUnit);
    var abnormalGainValue = round2(abnormalGainUnits * ratePerUnit);
    // Good output takes the balance so the Process A/c always agrees to the paisa
    var goodOutputValue = abnormalGainUnits > 0 ? round2(netCost + abnormalGainValue) : round2(netCost - abnormalLossValue);

    // Abnormal Loss / Gain A/c: net effect on Costing P&L after scrap
    var abnormalScrap = round2((abnormalLossUnits || abnormalGainUnits) * scrapRate);
    var netToCostingPL = abnormalLossUnits > 0
      ? round2(abnormalLossValue - abnormalScrap)   // debit (loss) to Costing P&L
      : round2(abnormalGainValue - abnormalScrap);  // credit (gain) to Costing P&L

    var dr = [
      { particulars: 'To Direct Materials', units: input, amount: round2(mat) },
      { particulars: 'To Direct Labour', units: null, amount: round2(lab) },
      { particulars: 'To Overheads', units: null, amount: round2(oh) }
    ];
    var cr = [
      { particulars: 'By Normal Loss A/c (scrap)', units: normalLossUnits, amount: normalLossScrap }
    ];
    if (abnormalGainUnits > 0) dr.push({ particulars: 'To Abnormal Gain A/c', units: abnormalGainUnits, amount: abnormalGainValue });
    if (abnormalLossUnits > 0) cr.push({ particulars: 'By Abnormal Loss A/c', units: abnormalLossUnits, amount: abnormalLossValue });
    cr.push({ particulars: 'By Output transferred', units: actual, amount: goodOutputValue });
    var sum = function (arr, k) { return arr.reduce(function (s, r) { return s + (Number(r[k]) || 0); }, 0); };

    return {
      valid: true,
      inputUnits: input,
      normalLossPct: nlPct,
      normalLossUnits: round2(normalLossUnits),
      expectedOutput: round2(expectedOutput),
      actualOutput: actual,
      abnormalLossUnits: round2(abnormalLossUnits),
      abnormalGainUnits: round2(abnormalGainUnits),
      grossCost: grossCost,
      normalLossScrap: normalLossScrap,
      netCost: netCost,
      ratePerUnit: round2(ratePerUnit),
      ratePerUnitExact: ratePerUnit,
      goodOutputValue: goodOutputValue,
      abnormalLossValue: abnormalLossValue,
      abnormalGainValue: abnormalGainValue,
      abnormalScrapValue: abnormalScrap,
      netToCostingPL: netToCostingPL,
      processAccount: {
        dr: dr, cr: cr,
        drUnits: round2(sum(dr, 'units')), crUnits: round2(sum(cr, 'units')),
        drTotal: round2(sum(dr, 'amount')), crTotal: round2(sum(cr, 'amount'))
      }
    };
  }

  /**
   * Marginal Costing & Break-Even Analysis (Module 4).
   *   Contribution / unit = Selling price − Variable cost
   *   P/V ratio           = Contribution ÷ Selling price × 100
   *   BEP (units)         = Fixed cost ÷ Contribution per unit
   *   Margin of safety    = Actual sales − Break-even sales
   *   Units for target    = (Fixed cost + Target profit) ÷ Contribution per unit
   */
  function evaluateBreakEven(params) {
    var p = params || {};
    var sp = Math.max(0, Number(p.sellingPrice) || 0);
    var vc = Math.max(0, Number(p.variableCost) || 0);
    var fc = Math.max(0, Number(p.fixedCost) || 0);
    var units = Math.max(0, Number(p.actualUnits) || 0);
    var target = Math.max(0, Number(p.targetProfit) || 0);
    var c = sp - vc;
    if (sp <= 0 || c <= 0) {
      return { valid: false, error: 'Selling price must exceed variable cost per unit (contribution must be positive).' };
    }
    var bepUnits = fc / c;
    var targetUnits = (fc + target) / c;
    var mosUnits = units - bepUnits;
    return {
      valid: true,
      sellingPrice: round2(sp),
      variableCost: round2(vc),
      fixedCost: round2(fc),
      actualUnits: units,
      contributionPerUnit: round2(c),
      pvRatio: round2(c / sp * 100),
      bepUnits: round2(bepUnits),
      bepSales: round2(bepUnits * sp),
      mosUnits: round2(mosUnits),
      mosSales: round2(mosUnits * sp),
      mosPct: units > 0 ? round2(mosUnits / units * 100) : 0,
      profitAtActual: round2(units * c - fc),
      targetProfit: round2(target),
      targetUnits: round2(targetUnits),
      targetSales: round2(targetUnits * sp)
    };
  }

  return {
    calculateEBQ: calculateEBQ,
    buildEBQChartSVG: buildEBQChartSVG,
    evaluateMakeOrBuy: evaluateMakeOrBuy,
    evaluateProcessLoss: evaluateProcessLoss,
    evaluateBreakEven: evaluateBreakEven
  };
}));
