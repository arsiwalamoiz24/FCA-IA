/**
 * page-batch.js
 * Controls Page 3 (batch.html): Economic Batch Quantity (EBQ) optimizer,
 * SVG cost curve visualization, sensitivity table, and Make-or-Buy decision comparator.
 */
(function (root) {
  'use strict';

  var state = root.JobShopState.load();
  var fmt = root.JobShopState.formatINR;
  var esc = root.JobShopState.escapeHTML;

  function syncInputs() {
    document.getElementById('ebq-demand').value = state.ebqInputs.annualDemand;
    document.getElementById('ebq-setup').value = state.ebqInputs.setupCost;
    document.getElementById('ebq-holding').value = state.ebqInputs.holdingCost;

    document.getElementById('mob-qty').value = state.makeOrBuyInputs.batchQty;
    document.getElementById('mob-var-cost').value = state.makeOrBuyInputs.makeVariablePerUnit;
    document.getElementById('mob-setup').value = state.makeOrBuyInputs.makeAvoidableSetup;
    document.getElementById('mob-opp').value = state.makeOrBuyInputs.opportunityCost;
    document.getElementById('mob-sunk').value = state.makeOrBuyInputs.sunkFixedExcluded;
    document.getElementById('mob-vendor-price').value = state.makeOrBuyInputs.vendorUnitPrice;
    document.getElementById('mob-vendor-freight').value = state.makeOrBuyInputs.vendorLogistics;

    if (!state.lossInputs) state.lossInputs = lossInputsFromJob(); // first visit: start from this job
    syncFields(LOSS_FIELDS, state.lossInputs);
    syncFields(BE_FIELDS, state.beInputs);
  }

  function renderAll() {
    state.ebqInputs.annualDemand = Number(document.getElementById('ebq-demand').value) || 0;
    state.ebqInputs.setupCost = Number(document.getElementById('ebq-setup').value) || 0;
    state.ebqInputs.holdingCost = Number(document.getElementById('ebq-holding').value) || 0;

    state.makeOrBuyInputs.batchQty = Math.max(1, Number(document.getElementById('mob-qty').value) || 1);
    state.makeOrBuyInputs.makeVariablePerUnit = Number(document.getElementById('mob-var-cost').value) || 0;
    state.makeOrBuyInputs.makeAvoidableSetup = Number(document.getElementById('mob-setup').value) || 0;
    state.makeOrBuyInputs.opportunityCost = Number(document.getElementById('mob-opp').value) || 0;
    state.makeOrBuyInputs.sunkFixedExcluded = Number(document.getElementById('mob-sunk').value) || 0;
    state.makeOrBuyInputs.vendorUnitPrice = Number(document.getElementById('mob-vendor-price').value) || 0;
    state.makeOrBuyInputs.vendorLogistics = Number(document.getElementById('mob-vendor-freight').value) || 0;

    renderLoss();
    renderBreakEven();
    root.JobShopState.save(state);

    // 1. EBQ Calculation & Rendering
    var ebq = root.JobShopBatch.calculateEBQ(
      state.ebqInputs.annualDemand,
      state.ebqInputs.setupCost,
      state.ebqInputs.holdingCost
    );

    if (ebq.valid) {
      document.getElementById('kpi-ebq').textContent = ebq.ebq.toLocaleString('en-IN') + ' units';
      document.getElementById('kpi-batches').textContent = ebq.runsPerYear.toFixed(2) + ' runs/yr';
      document.getElementById('kpi-cycle').textContent = ebq.cycleDays.toFixed(1) + ' days';
      document.getElementById('kpi-ebq-cost').textContent = fmt(ebq.totalInventoryCost);

      document.getElementById('ebq-working').innerHTML = '' +
        '<div><strong>Formula:</strong> EBQ = &radic;((2 &times; D &times; S) / H)</div>' +
        '<div>' + esc(ebq.workingFormula) + '</div>' +
        '<div>At EBQ: Annual Setup (' + fmt(ebq.annualSetupCost) + ') &equiv; Annual Holding (' + fmt(ebq.annualHoldingCost) + ')</div>';

      document.getElementById('ebq-chart-container').innerHTML = root.JobShopBatch.buildEBQChartSVG(ebq);

      var rowsHtml = ebq.sensitivityRows.map(function (r) {
        var cls = r.isOptimal ? ' class="highlight-row"' : '';
        return '<tr' + cls + '>' +
          '<td>' + esc(r.label) + '</td>' +
          '<td class="num">' + r.batchSize.toLocaleString('en-IN') + '</td>' +
          '<td class="num">' + r.batchesPerYear.toFixed(2) + '</td>' +
          '<td class="num">' + fmt(r.annualSetupCost) + '</td>' +
          '<td class="num">' + fmt(r.annualHoldingCost) + '</td>' +
          '<td class="num">' + fmt(r.totalAnnualCost) + '</td>' +
        '</tr>';
      }).join('');
      document.getElementById('ebq-sensitivity-tbody').innerHTML = rowsHtml;
    } else {
      document.getElementById('kpi-ebq').textContent = '—';
      document.getElementById('kpi-batches').textContent = '—';
      document.getElementById('kpi-cycle').textContent = '—';
      document.getElementById('kpi-ebq-cost').textContent = '—';
      document.getElementById('ebq-working').textContent = ebq.error;
      document.getElementById('ebq-chart-container').innerHTML = '';
      document.getElementById('ebq-sensitivity-tbody').innerHTML = '';
    }

    // 2. Make-or-Buy Evaluation
    var mob = root.JobShopBatch.evaluateMakeOrBuy(state.makeOrBuyInputs);
    var mobBody = document.getElementById('mob-table-body');
    mobBody.innerHTML = '' +
      '<tr><td>Variable Manufacturing Cost (' + mob.batchQty + ' &times; ' + fmt(mob.makeVariablePerUnit) + ')</td><td class="num">' + fmt(mob.makeVariableTotal) + '</td><td class="num">&mdash;</td></tr>' +
      '<tr><td>Avoidable Setup &amp; Tooling Cost</td><td class="num">' + fmt(mob.makeAvoidableSetup) + '</td><td class="num">&mdash;</td></tr>' +
      '<tr><td>Opportunity Cost (Forgone Contribution)</td><td class="num">' + fmt(mob.opportunityCost) + '</td><td class="num">&mdash;</td></tr>' +
      '<tr><td>Vendor Purchase Price (' + mob.batchQty + ' &times; ' + fmt(mob.vendorUnitPrice) + ')</td><td class="num">&mdash;</td><td class="num">' + fmt(mob.buyPurchaseTotal) + '</td></tr>' +
      '<tr><td>Inbound Freight &amp; Inspection Charges</td><td class="num">&mdash;</td><td class="num">' + fmt(mob.vendorLogistics) + '</td></tr>' +
      '<tr class="total-row"><td>TOTAL RELEVANT COST</td><td class="num">' + fmt(mob.totalMakeCost) + '</td><td class="num">' + fmt(mob.totalBuyCost) + '</td></tr>' +
      '<tr><td>Effective Relevant Cost per Unit</td><td class="num">' + fmt(mob.makePerUnitEffective) + '</td><td class="num">' + fmt(mob.buyPerUnitEffective) + '</td></tr>';

    var banner = document.getElementById('mob-verdict-banner');
    if (mob.decision === 'MAKE') {
      banner.className = 'callout callout-forest';
      banner.innerHTML = '<strong>Recommendation: MAKE IN-HOUSE</strong> &mdash; Manufacturing internally saves <strong>' + fmt(mob.savingsInr) + '</strong> compared to outsourcing.' +
        (mob.indifferenceQty ? ' (Break-even indifference batch size: <strong>' + mob.indifferenceQty.toLocaleString('en-IN') + ' units</strong>.)' : '');
    } else if (mob.decision === 'BUY') {
      banner.className = 'callout callout-rust';
      banner.innerHTML = '<strong>Recommendation: OUTSOURCE (BUY FROM VENDOR)</strong> &mdash; Buying externally saves <strong>' + fmt(mob.savingsInr) + '</strong> compared to in-house production.' +
        (mob.indifferenceQty ? ' (In-house only breaks even above <strong>' + mob.indifferenceQty.toLocaleString('en-IN') + ' units</strong>.)' : '');
    } else {
      banner.className = 'callout';
      banner.innerHTML = '<strong>Recommendation: COST INDIFFERENT</strong> &mdash; Both alternatives carry equal relevant cost (' + fmt(mob.totalMakeCost) + '). Evaluate quality &amp; lead-time constraints.';
    }

    document.getElementById('mob-sunk-note').textContent =
      'Sunk Cost Rule: Fixed factory rent/allocated salaries of ' + fmt(mob.sunkFixedExcluded) + ' remain unchanged under both options and are excluded from differential decision analysis.';
  }

  // ---------------------------------------------------------------------------
  // Normal & abnormal loss (process costing)
  // ---------------------------------------------------------------------------
  var LOSS_FIELDS = [['loss-input', 'inputUnits'], ['loss-actual', 'actualOutput'], ['loss-mat', 'materialCost'],
    ['loss-lab', 'labourCost'], ['loss-oh', 'overheadCost'], ['loss-nl-pct', 'normalLossPct'], ['loss-scrap', 'scrapValuePerUnit']];
  var BE_FIELDS = [['be-sp', 'sellingPrice'], ['be-vc', 'variableCost'], ['be-fc', 'fixedCost'], ['be-units', 'actualUnits'], ['be-target', 'targetProfit']];
  var n2 = function (v) { return (Number(v) || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 }); };

  /**
   * Treats this job's batch as a process: input = order quantity, costs from the cost sheet,
   * 5% of prints assumed to fail normally, and 92% good output (so 3% is an abnormal loss to show).
   * Every figure can be edited afterwards.
   */
  function lossInputsFromJob() {
    var cs = root.JobShopCosting.calculateJobCostSheet(state.costInputs);
    return {
      inputUnits: cs.quantity,
      materialCost: cs.directMaterial,
      labourCost: cs.directLabour,
      overheadCost: Math.round((cs.directExpenses + cs.factoryOverheads) * 100) / 100,
      normalLossPct: 5,
      scrapValuePerUnit: 0,
      actualOutput: Math.max(0, Math.round(cs.quantity * 0.92))
    };
  }

  function syncFields(fields, obj) {
    fields.forEach(function (f) { document.getElementById(f[0]).value = Number(obj[f[1]]) || 0; });
  }
  function readFields(fields, obj) {
    fields.forEach(function (f) { obj[f[1]] = Number(document.getElementById(f[0]).value) || 0; });
  }

  function renderLoss() {
    readFields(LOSS_FIELDS, state.lossInputs);
    var r = root.JobShopBatch.evaluateProcessLoss(state.lossInputs);
    var w = document.getElementById('loss-working');
    var ac = document.getElementById('loss-process-ac');
    if (!r.valid) {
      w.textContent = r.error;
      ac.innerHTML = '';
      return;
    }
    var isGain = r.abnormalGainUnits > 0;
    var abUnits = isGain ? r.abnormalGainUnits : r.abnormalLossUnits;
    document.getElementById('loss-kpi-rate').textContent = fmt(r.ratePerUnit);
    document.getElementById('loss-kpi-ab-label').textContent = isGain ? 'Abnormal gain' : 'Abnormal loss';
    document.getElementById('loss-kpi-ab').textContent = fmt(isGain ? r.abnormalGainValue : r.abnormalLossValue);
    document.getElementById('loss-kpi-ab-sub').textContent = n2(abUnits) + ' units × ' + fmt(r.ratePerUnit);

    w.innerHTML = '' +
      'Normal loss = ' + n2(r.inputUnits) + ' × ' + n2(r.normalLossPct) + '% = <strong>' + n2(r.normalLossUnits) + ' units</strong><br>' +
      'Expected output = ' + n2(r.inputUnits) + ' − ' + n2(r.normalLossUnits) + ' = ' + n2(r.expectedOutput) + ' units<br>' +
      (isGain
        ? 'Abnormal gain = ' + n2(r.actualOutput) + ' actual − ' + n2(r.expectedOutput) + ' expected = <strong>' + n2(r.abnormalGainUnits) + ' units</strong><br>'
        : 'Abnormal loss = ' + n2(r.expectedOutput) + ' expected − ' + n2(r.actualOutput) + ' actual = <strong>' + n2(r.abnormalLossUnits) + ' units</strong><br>') +
      'Net cost = ' + fmt(r.grossCost) + ' − scrap of normal loss ' + fmt(r.normalLossScrap) + ' = ' + fmt(r.netCost) + '<br>' +
      'Cost per unit = ' + fmt(r.netCost) + ' ÷ ' + n2(r.expectedOutput) + ' = <strong>' + fmt(r.ratePerUnit) + '</strong><br>' +
      'Good output = ' + n2(r.actualOutput) + ' × ' + fmt(r.ratePerUnit) + ' = <strong>' + fmt(r.goodOutputValue) + '</strong>';

    var pa = r.processAccount;
    var rows = Math.max(pa.dr.length, pa.cr.length);
    var html = '';
    for (var i = 0; i < rows; i++) {
      var d = pa.dr[i], c = pa.cr[i];
      html += '<tr>' +
        '<td>' + (d ? esc(d.particulars) : '') + '</td><td class="num">' + (d && d.units != null ? n2(d.units) : '') + '</td><td class="num">' + (d ? fmt(d.amount) : '') + '</td>' +
        '<td class="t-split">' + (c ? esc(c.particulars) : '') + '</td><td class="num">' + (c && c.units != null ? n2(c.units) : '') + '</td><td class="num">' + (c ? fmt(c.amount) : '') + '</td>' +
        '</tr>';
    }
    html += '<tr class="total-row"><td>Total</td><td class="num">' + n2(pa.drUnits) + '</td><td class="num">' + fmt(pa.drTotal) + '</td>' +
      '<td class="t-split">Total</td><td class="num">' + n2(pa.crUnits) + '</td><td class="num">' + fmt(pa.crTotal) + '</td></tr>';
    ac.innerHTML = html;

    document.getElementById('loss-ab-note').innerHTML = isGain
      ? '<strong>Abnormal Gain A/c:</strong> gain ' + fmt(r.abnormalGainValue) + ' − scrap income forgone on ' + n2(abUnits) + ' units (' + fmt(r.abnormalScrapValue) + ') = <strong>' + fmt(r.netToCostingPL) + '</strong> credited to Costing P&amp;L.'
      : (r.abnormalLossUnits > 0
        ? '<strong>Abnormal Loss A/c:</strong> loss ' + fmt(r.abnormalLossValue) + ' − scrap sold ' + fmt(r.abnormalScrapValue) + ' = <strong>' + fmt(r.netToCostingPL) + '</strong> written off to Costing P&amp;L (not charged to good output).'
        : 'No abnormal loss or gain: actual output equals expected output.');
  }

  // ---------------------------------------------------------------------------
  // Marginal costing & break-even
  // ---------------------------------------------------------------------------
  function renderBreakEven() {
    readFields(BE_FIELDS, state.beInputs);
    var b = root.JobShopBatch.evaluateBreakEven(state.beInputs);
    var w = document.getElementById('be-working');
    if (!b.valid) {
      w.textContent = b.error;
      ['be-kpi-c', 'be-kpi-bep', 'be-kpi-mos', 'be-kpi-target'].forEach(function (id) { document.getElementById(id).textContent = '—'; });
      return;
    }
    document.getElementById('be-kpi-c').textContent = fmt(b.contributionPerUnit);
    document.getElementById('be-kpi-pv').textContent = 'P/V ratio ' + n2(b.pvRatio) + '%';
    document.getElementById('be-kpi-bep').textContent = n2(b.bepUnits) + ' units';
    document.getElementById('be-kpi-bep-rs').textContent = fmt(b.bepSales) + ' sales';
    document.getElementById('be-kpi-mos').textContent = n2(b.mosUnits) + ' units';
    document.getElementById('be-kpi-mos-sub').textContent = fmt(b.mosSales) + ' (' + n2(b.mosPct) + '% of sales)';
    document.getElementById('be-kpi-target').textContent = n2(b.targetUnits) + ' units';
    document.getElementById('be-kpi-target-rs').textContent = fmt(b.targetSales) + ' sales';
    w.innerHTML = '' +
      'Contribution = ' + fmt(b.sellingPrice) + ' − ' + fmt(b.variableCost) + ' = <strong>' + fmt(b.contributionPerUnit) + '</strong>; P/V = ' + n2(b.pvRatio) + '%<br>' +
      'BEP = ' + fmt(b.fixedCost) + ' ÷ ' + fmt(b.contributionPerUnit) + ' = <strong>' + n2(b.bepUnits) + ' units</strong> (' + fmt(b.bepSales) + ')<br>' +
      'Margin of safety = ' + n2(b.actualUnits) + ' − ' + n2(b.bepUnits) + ' = <strong>' + n2(b.mosUnits) + ' units</strong><br>' +
      'Target units = (' + fmt(b.fixedCost) + ' + ' + fmt(b.targetProfit) + ') ÷ ' + fmt(b.contributionPerUnit) + ' = <strong>' + n2(b.targetUnits) + ' units</strong><br>' +
      'Profit at ' + n2(b.actualUnits) + ' units = ' + n2(b.actualUnits) + ' × ' + fmt(b.contributionPerUnit) + ' − ' + fmt(b.fixedCost) + ' = <strong>' + fmt(b.profitAtActual) + '</strong>';
  }

  function bindEvents() {
    document.querySelectorAll('input').forEach(function (inp) {
      inp.addEventListener('input', renderAll);
    });

    // Refill the loss panel from the current job (e.g. after changing the cost sheet)
    document.getElementById('loss-use-job').addEventListener('click', function () {
      state.lossInputs = lossInputsFromJob();
      syncFields(LOSS_FIELDS, state.lossInputs);
      renderAll();
    });

    document.querySelectorAll('[data-be-preset]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        state = root.JobShopState.applyPreset(state, btn.getAttribute('data-be-preset'));
        syncFields(BE_FIELDS, state.beInputs);
        document.getElementById('be-job-note').textContent = '';
        renderAll();
      });
    });

    // Job as a CVP problem: prime cost is variable; factory, admin & selling overheads are treated as fixed
    document.getElementById('be-use-job').addEventListener('click', function () {
      var cs = root.JobShopCosting.calculateJobCostSheet(state.costInputs);
      var q = cs.quantity || 1;
      state.beInputs = {
        sellingPrice: cs.perUnit.quotationPrice,
        variableCost: Math.round(((cs.primeCost - cs.scrapCredit) / q) * 100) / 100,
        fixedCost: Math.round((cs.factoryOverheads + cs.adminOverheads + cs.sellingOverheads) * 100) / 100,
        actualUnits: q,
        targetProfit: cs.profitAmount
      };
      syncFields(BE_FIELDS, state.beInputs);
      document.getElementById('be-job-note').textContent =
        'From this job: variable cost = prime cost per unit; factory, admin and selling overheads are treated as fixed for the batch.';
      renderAll();
    });

    document.getElementById('btn-load-ebq-bench').addEventListener('click', function () {
      state = root.JobShopState.applyPreset(state, 'ebq_benchmark');
      syncInputs();
      renderAll();
    });

    document.getElementById('btn-sync-from-costsheet').addEventListener('click', function () {
      var costSummary = root.JobShopCosting.calculateJobCostSheet(state.costInputs);
      document.getElementById('mob-qty').value = costSummary.quantity;
      document.getElementById('mob-var-cost').value = costSummary.variableCostPerUnit;
      renderAll();
    });

    document.getElementById('btn-suggest-holding').addEventListener('click', function () {
      var costSummary = root.JobShopCosting.calculateJobCostSheet(state.costInputs);
      var estHolding = Math.max(0.5, Math.round(costSummary.perUnit.costOfProduction * 0.15 * 100) / 100);
      document.getElementById('ebq-holding').value = estHolding;
      renderAll();
    });

    document.getElementById('btn-print-batch').addEventListener('click', function () {
      root.print();
    });
  }

  document.addEventListener('DOMContentLoaded', function () {
    root.JobShopNav.renderHeader('batch');
    root.JobShopNav.renderJobStatusBar();
    syncInputs();
    renderAll();
    bindEvents();
  });
}(window));
