/**
 * page-costing.js
 * Controls Page 2 (costing.html): Job Card record, Hierarchical Cost Sheet (with Module 3 stock
 * adjustments), overhead absorption, conversion cost, and Markup / Margin / Fixed profit.
 */
(function (root) {
  'use strict';

  var state = root.JobShopState.load();
  var fmt = root.JobShopState.formatINR;
  var esc = root.JobShopState.escapeHTML;
  var $ = function (id) { return document.getElementById(id); };
  var num = function (id) { return Number($(id).value) || 0; };
  var setVal = function (id, v) { $(id).value = (v === undefined || v === null) ? 0 : v; };

  // ---------------------------------------------------------------------------
  // Cost sheet
  // ---------------------------------------------------------------------------
  function syncInputsFromState() {
    var c = state.costInputs;
    $('jc-job-id').value = state.jobMeta.jobId;
    $('jc-customer').value = state.jobMeta.customerName;
    $('jc-part').value = state.jobMeta.partName;
    $('jc-mrn').value = state.jobMeta.mrnNo;
    $('jc-tt').value = state.jobMeta.timeTicketNo;
    $('jc-machine').value = state.jobMeta.machineCenter;
    $('jc-date').value = state.jobMeta.issueDate;
    setVal('jc-qty', c.quantity);

    setVal('cs-dm', c.directMaterial);
    setVal('cs-scrap', c.scrapCredit);
    setVal('cs-dl-hrs', c.labourHours);
    setVal('cs-dl-rate', c.labourRate);
    setVal('cs-de', c.directExpenses);

    $('cs-foh-mode').value = c.factoryOhMode;
    setVal('cs-mach-hrs', c.machineHours);
    setVal('cs-mhr', c.machineHourRate);
    setVal('cs-foh-pct', c.factoryOhPct);
    setVal('cs-foh-fixed', c.factoryOhFixed);
    $('cs-foh-actual').value = c.actualFactoryOverhead == null ? '' : c.actualFactoryOverhead;

    $('cs-aoh-mode').value = c.adminOhMode;
    setVal('cs-aoh-pct', c.adminOhPct);
    setVal('cs-aoh-fixed', c.adminOhFixed);
    $('cs-soh-mode').value = c.sellingOhMode;
    setVal('cs-soh-pct', c.sellingOhPct);
    setVal('cs-soh-fixed', c.sellingOhFixed);

    setVal('cs-profit-pct', c.profitPct);
    setVal('cs-profit-fixed', c.profitFixed);

    $('cs-use-rm').checked = !!c.useRmStock;
    setVal('cs-rm-open', c.rmOpening);
    setVal('cs-rm-purch', c.rmPurchases);
    setVal('cs-rm-close', c.rmClosing);
    setVal('cs-rm-freight', c.rmFreight);
    setVal('cs-op-wip', c.openingWip);
    setVal('cs-cl-wip', c.closingWip);
    setVal('cs-op-fg', c.openingFg);
    setVal('cs-cl-fg', c.closingFg);
    // Open the adjustments panel automatically if any adjustment is in use
    if (c.useRmStock || c.openingWip || c.closingWip || c.openingFg || c.closingFg) $('adj-details').open = true;

    updateModeFieldsVisibility();
  }

  function updateModeFieldsVisibility() {
    var fMode = $('cs-foh-mode').value;
    $('foh-mhr-fields').style.display = fMode === 'mhr' ? 'grid' : 'none';
    $('foh-pct-field').style.display = fMode === 'pct_dl' ? 'block' : 'none';
    $('foh-fixed-field').style.display = fMode === 'fixed' ? 'block' : 'none';

    var aMode = $('cs-aoh-mode').value;
    $('aoh-pct-field').style.display = aMode === 'pct_works' ? 'block' : 'none';
    $('aoh-fixed-field').style.display = aMode === 'fixed' ? 'block' : 'none';

    var sMode = $('cs-soh-mode').value;
    $('soh-pct-field').style.display = sMode !== 'fixed' ? 'block' : 'none';
    $('soh-fixed-field').style.display = sMode === 'fixed' ? 'block' : 'none';

    var pMode = state.costInputs.profitMode;
    $('btn-profit-markup').classList.toggle('active', pMode === 'markup_cost');
    $('btn-profit-margin').classList.toggle('active', pMode === 'margin_sales');
    $('btn-profit-fixed').classList.toggle('active', pMode === 'fixed');
    $('cs-profit-pct').style.display = pMode === 'fixed' ? 'none' : 'block';
    $('cs-profit-fixed').style.display = pMode === 'fixed' ? 'block' : 'none';

    var useRm = $('cs-use-rm').checked;
    $('rm-fields').style.display = useRm ? 'grid' : 'none';
    $('cs-dm').disabled = useRm;

    // "My Job" only makes sense while a benchmark / blank sheet has replaced the user's job
    var myJobBtn = $('btn-my-job');
    var canRestore = !!state.savedJob && !!state.jobMeta.presetKey;
    myJobBtn.disabled = !canRestore;
    myJobBtn.title = canRestore
      ? 'Brings back the job you set up in Step 1 (' + (state.savedJob.jobMeta.jobId || '') + ')'
      : (state.jobMeta.presetKey ? 'No job from Step 1 has been saved yet' : 'You are already working on your own job');
  }

  function readCostInputs() {
    var c = state.costInputs;
    state.jobMeta.jobId = $('jc-job-id').value.trim() || 'JOB-001';
    state.jobMeta.customerName = $('jc-customer').value.trim() || 'Client';
    state.jobMeta.partName = $('jc-part').value.trim() || 'Custom Job';
    state.jobMeta.mrnNo = $('jc-mrn').value.trim() || 'MRN-01';
    state.jobMeta.timeTicketNo = $('jc-tt').value.trim() || 'TT-01';
    state.jobMeta.machineCenter = $('jc-machine').value.trim() || 'Cell-1';
    state.jobMeta.issueDate = $('jc-date').value || '2026-11-26';

    c.quantity = Math.max(1, num('jc-qty') || 1);
    c.directMaterial = num('cs-dm');
    c.scrapCredit = num('cs-scrap');
    c.labourHours = num('cs-dl-hrs');
    c.labourRate = num('cs-dl-rate');
    c.directExpenses = num('cs-de');

    c.factoryOhMode = $('cs-foh-mode').value;
    c.machineHours = num('cs-mach-hrs');
    c.machineHourRate = num('cs-mhr');
    c.factoryOhPct = num('cs-foh-pct');
    c.factoryOhFixed = num('cs-foh-fixed');
    var actualRaw = $('cs-foh-actual').value;
    c.actualFactoryOverhead = actualRaw === '' ? null : (Number(actualRaw) || 0);

    c.adminOhMode = $('cs-aoh-mode').value;
    c.adminOhPct = num('cs-aoh-pct');
    c.adminOhFixed = num('cs-aoh-fixed');
    c.sellingOhMode = $('cs-soh-mode').value;
    c.sellingOhPct = num('cs-soh-pct');
    c.sellingOhFixed = num('cs-soh-fixed');

    c.profitPct = num('cs-profit-pct');
    c.profitFixed = num('cs-profit-fixed');

    c.useRmStock = $('cs-use-rm').checked;
    c.rmOpening = num('cs-rm-open');
    c.rmPurchases = num('cs-rm-purch');
    c.rmClosing = num('cs-rm-close');
    c.rmFreight = num('cs-rm-freight');
    c.openingWip = num('cs-op-wip');
    c.closingWip = num('cs-cl-wip');
    c.openingFg = num('cs-op-fg');
    c.closingFg = num('cs-cl-fg');
  }

  function row(label, working, total, perUnit, cls) {
    return '<tr' + (cls ? ' class="' + cls + '"' : '') + '><td>' + label +
      (working ? '<span class="working-subline">' + working + '</span>' : '') +
      '</td><td class="num">' + total + '</td><td class="num">' + perUnit + '</td></tr>';
  }
  function less(v) { return '(' + fmt(v) + ')'; }

  function renderCostSheet() {
    var res = root.JobShopCosting.calculateJobCostSheet(state.costInputs);
    var pu = res.perUnit;

    // Direct Materials field mirrors the stock calculation when that option is on
    if (state.costInputs.useRmStock) $('cs-dm').value = res.directMaterial;

    $('kpi-prime').textContent = fmt(res.primeCost);
    $('kpi-works').textContent = fmt(res.worksCost);
    $('kpi-total-cost').textContent = fmt(res.costOfSales);
    $('kpi-quote').textContent = fmt(res.quotationPrice);
    $('kpi-unit-quote').textContent = fmt(pu.quotationPrice) + ' / unit';

    $('job-card-summary').innerHTML = '' +
      '<div class="meta-cell"><label>Job Order No.</label><span>' + esc(state.jobMeta.jobId) + '</span></div>' +
      '<div class="meta-cell"><label>Customer</label><span>' + esc(state.jobMeta.customerName) + '</span></div>' +
      '<div class="meta-cell"><label>Material Req. (MRN)</label><span>' + esc(state.jobMeta.mrnNo) + '</span></div>' +
      '<div class="meta-cell"><label>Time Ticket / Machine</label><span>' + esc(state.jobMeta.timeTicketNo) + ' (' + esc(state.jobMeta.machineCenter) + ')</span></div>';

    var dmWorking = res.rmWorking
      ? esc(res.rmWorking)
      : 'Issued per ' + esc(state.jobMeta.mrnNo) + ' (' + esc(state.costInputs.sourceLabel || '') + ')';

    var html = '' +
      row('Direct Materials Consumed', dmWorking, fmt(res.directMaterial), fmt(pu.directMaterial)) +
      row('Direct Labour Wages', res.labourHours + ' hrs &times; ' + fmt(res.labourRate) + '/hr (' + esc(state.jobMeta.timeTicketNo) + ')', fmt(res.directLabour), fmt(pu.directLabour)) +
      row('Direct Expenses (Tooling / CAD Setup)', '', fmt(res.directExpenses), fmt(pu.directExpenses)) +
      row('PRIME COST', '', fmt(res.primeCost), fmt(pu.primeCost), 'subtotal-row') +
      row('Add: Factory / Works Overheads', esc(res.factoryWorking), fmt(res.factoryOverheads), fmt(pu.factoryOverheads));
    if (res.openingWip > 0) html += row('Add: Opening Work-in-Progress', '', fmt(res.openingWip), fmt(pu.openingWip));
    if (res.closingWip > 0) html += row('Less: Closing Work-in-Progress', '', less(res.closingWip), less(pu.closingWip));
    if (res.scrapCredit > 0) html += row('Less: Sale of Scrap', 'Scrap / chip recovery credited at Works level', less(res.scrapCredit), less(pu.scrapCredit));
    html += row('WORKS COST (FACTORY COST)', '', fmt(res.worksCost), fmt(pu.worksCost), 'subtotal-row') +
      row('Add: Office &amp; Administration Overheads', esc(res.adminWorking), fmt(res.adminOverheads), fmt(pu.adminOverheads)) +
      row('COST OF PRODUCTION', '', fmt(res.costOfProduction), fmt(pu.costOfProduction), 'subtotal-row');
    if (res.openingFg > 0 || res.closingFg > 0) {
      if (res.openingFg > 0) html += row('Add: Opening Finished Goods', '', fmt(res.openingFg), fmt(pu.openingFg));
      if (res.closingFg > 0) html += row('Less: Closing Finished Goods', '', less(res.closingFg), less(pu.closingFg));
      html += row('COST OF GOODS SOLD', '', fmt(res.costOfGoodsSold), fmt(pu.costOfGoodsSold), 'subtotal-row');
    }
    html += row('Add: Selling &amp; Distribution Overheads', esc(res.sellingWorking), fmt(res.sellingOverheads), fmt(pu.sellingOverheads)) +
      row('COST OF SALES (TOTAL COST)', '', fmt(res.costOfSales), fmt(pu.costOfSales), 'subtotal-row') +
      row('Add: Profit', esc(res.profitWorking), fmt(res.profitAmount), fmt(pu.profitAmount)) +
      row('FINAL QUOTATION / SELLING PRICE', '', fmt(res.quotationPrice), fmt(pu.quotationPrice), 'total-row');
    $('cost-sheet-tbody').innerHTML = html;

    $('profit-audit-note').innerHTML = '' +
      '<strong>Pricing Audit:</strong> Profit of <strong>' + fmt(res.profitAmount) + '</strong> = ' +
      '<strong>' + res.effectiveMarkupOnCost.toFixed(2) + '% markup on cost</strong> = ' +
      '<strong>' + res.effectiveMarginOnSales.toFixed(2) + '% margin on sales</strong>.' +
      '<div class="audit-line"><strong>Conversion Cost</strong> = Direct Labour + Factory OH = ' + fmt(res.directLabour) + ' + ' +
      fmt(res.factoryOverheads) + ' = <strong>' + fmt(res.conversionCost) + '</strong> (' + fmt(pu.conversionCost) + ' / unit)</div>';

    var absEl = $('absorption-note');
    if (res.absorption) {
      var a = res.absorption;
      absEl.style.display = 'block';
      absEl.className = 'callout ' + (a.status === 'UNDER-ABSORBED' ? 'callout-rust' : 'callout-forest');
      absEl.innerHTML = '<strong>Overhead Absorption:</strong> Absorbed ' + fmt(a.absorbed) +
        ' vs Actual ' + fmt(a.actual) + ' &rArr; <strong>' + esc(a.status) +
        (a.difference > 0 ? ' by ' + fmt(a.difference) : '') + '</strong>. ' + esc(a.treatment);
    } else {
      absEl.style.display = 'none';
    }
    root.JobShopNav.renderJobStatusBar();
  }

  // ---------------------------------------------------------------------------
  function renderAll() {
    readCostInputs();
    root.JobShopState.save(state);
    updateModeFieldsVisibility();
    renderCostSheet();
  }

  function setProfitMode(mode) {
    state.costInputs.profitMode = mode;
    updateModeFieldsVisibility();
    renderAll();
  }

  function bindEvents() {
    $('btn-profit-markup').addEventListener('click', function () { setProfitMode('markup_cost'); });
    $('btn-profit-margin').addEventListener('click', function () { setProfitMode('margin_sales'); });
    $('btn-profit-fixed').addEventListener('click', function () { setProfitMode('fixed'); });

    ['cs-foh-mode', 'cs-aoh-mode', 'cs-soh-mode', 'cs-use-rm'].forEach(function (id) {
      $(id).addEventListener('change', renderAll);
    });

    document.querySelectorAll('main input').forEach(function (inp) {
      inp.addEventListener('input', renderAll);
    });

    document.querySelectorAll('[data-preset]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        state = root.JobShopState.applyPreset(state, btn.getAttribute('data-preset'));
        syncInputsFromState();
        renderAll();
      });
    });

    $('btn-print-costing').addEventListener('click', function () { root.print(); });
  }

  document.addEventListener('DOMContentLoaded', function () {
    root.JobShopNav.renderHeader('costing');
    syncInputsFromState();
    renderAll();
    bindEvents();
  });
}(window));
