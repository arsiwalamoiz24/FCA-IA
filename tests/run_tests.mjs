/**
 * tests/run_tests.mjs
 * Automated deterministic verification suite against R. L. Gupta / M. N. Arora / Module benchmarks.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const baseDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const Geometry = require(path.join(baseDir, 'js/geometry-engine.js'));
const Costing = require(path.join(baseDir, 'js/cost-engine.js'));
const Batch = require(path.join(baseDir, 'js/batch-engine.js'));
const Ledger = require(path.join(baseDir, 'js/ledger-engine.js'));

let passed = 0;
function test(name, fn) {
  fn();
  passed += 1;
  console.log(`  PASS  ${name}`);
}

console.log('Running JobShop Quote Engine Verification Tests...');

test('1. Geometry Engine parses calibration_cube.stl (20x20x20mm -> 8.00 cm³)', () => {
  const buf = fs.readFileSync(path.join(baseDir, 'sample_models/calibration_cube.stl'));
  const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
  const metrics = Geometry.parseStlBufferToMetrics(ab, null);
  assert.equal(metrics.facetCount, 12);
  assert.equal(metrics.volumeCm3, 8);
  assert.equal(metrics.surfaceAreaCm2, 24);
  assert.equal(metrics.bboxMm.x, 20);
  assert.equal(metrics.bboxMm.y, 20);
  assert.equal(metrics.bboxMm.z, 20);
});

test('2. Geometry Engine parses mechanical_bracket.stl (extruded L-bracket -> 48.12 cm³)', () => {
  const buf = fs.readFileSync(path.join(baseDir, 'sample_models/mechanical_bracket.stl'));
  const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
  const metrics = Geometry.parseStlBufferToMetrics(ab, null);
  assert.equal(metrics.facetCount, 24);
  assert.equal(metrics.volumeCm3, 48.12);
});

test('3. Geometry Engine parses cnc_flange_housing.stl & computes CNC billet + chip scrap credit', () => {
  const buf = fs.readFileSync(path.join(baseDir, 'sample_models/cnc_flange_housing.stl'));
  const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
  const metrics = Geometry.parseStlBufferToMetrics(ab, null);
  assert.equal(metrics.facetCount, 576);
  assert.ok(metrics.volumeCm3 > 28.5 && metrics.volumeCm3 < 28.7, `Unexpected flange vol: ${metrics.volumeCm3}`);

  const cncEst = Geometry.estimateProcessParameters(metrics, {
    mode: 'cnc',
    quantity: 10,
    density: 2.70,
    ratePerKg: 480,
    scrapRatePerKg: 160,
    stockAllowanceMm: 5,
    mrrCm3Hr: 40,
    setupHours: 1
  });
  assert.ok(cncEst.stockVolPerUnit > cncEst.partVolCm3);
  assert.ok(cncEst.scrapCreditTotal > 0);
  assert.ok(cncEst.totalMachineHours > 1);
});

test('4. Cost Engine matches Apex Printers Job Cost Sheet benchmark (Quote ₹13,860.00)', () => {
  const res = Costing.calculateJobCostSheet({
    quantity: 1000,
    directMaterial: 5000,
    labourHours: 200,
    labourRate: 15,
    directExpenses: 1000,
    factoryOhMode: 'pct_dl',
    factoryOhPct: 50,
    adminOhMode: 'pct_works',
    adminOhPct: 10,
    sellingOhMode: 'fixed',
    sellingOhFixed: 0,
    profitMode: 'markup_cost',
    profitPct: 20
  });
  assert.equal(res.primeCost, 9000);
  assert.equal(res.factoryOverheads, 1500);
  assert.equal(res.worksCost, 10500);
  assert.equal(res.adminOverheads, 1050);
  assert.equal(res.costOfProduction, 11550);
  assert.equal(res.costOfSales, 11550);
  assert.equal(res.profitAmount, 2310);
  assert.equal(res.quotationPrice, 13860);
  assert.equal(res.perUnit.quotationPrice, 13.86);
});

test('5. Cost Engine handles 20% Margin on Selling Price accurately (Vibrant Threads benchmark)', () => {
  const res = Costing.calculateJobCostSheet({
    quantity: 10000,
    directMaterial: 8000000,
    labourHours: 10000,
    labourRate: 300,
    directExpenses: 1000000,
    factoryOhMode: 'fixed',
    factoryOhFixed: 2000000,
    adminOhMode: 'fixed',
    adminOhFixed: 1000000,
    sellingOhMode: 'fixed',
    sellingOhFixed: 1000000,
    profitMode: 'margin_sales',
    profitPct: 20
  });
  assert.equal(res.primeCost, 12000000);
  assert.equal(res.worksCost, 14000000);
  assert.equal(res.costOfProduction, 15000000);
  assert.equal(res.costOfSales, 16000000);
  assert.equal(res.profitAmount, 4000000);
  assert.equal(res.quotationPrice, 20000000);
  assert.equal(res.effectiveMarginOnSales, 20);
  assert.equal(res.effectiveMarkupOnCost, 25);
});

test('6. Batch Engine computes EBQ = 2,000 units where Setup Cost === Holding Cost = ₹2,000', () => {
  const ebq = Batch.calculateEBQ(10000, 400, 2);
  assert.equal(ebq.valid, true);
  assert.equal(ebq.ebq, 2000);
  assert.equal(ebq.runsPerYear, 5);
  assert.equal(ebq.annualSetupCost, 2000);
  assert.equal(ebq.annualHoldingCost, 2000);
  assert.equal(ebq.totalInventoryCost, 4000);
  assert.equal(ebq.sensitivityRows.length, 7);
});

test('7. Make-or-Buy Engine evaluates relevant cost + opportunity cost & ignores sunk cost', () => {
  const res = Batch.evaluateMakeOrBuy({
    batchQty: 500,
    makeVariablePerUnit: 180,
    makeAvoidableSetup: 10000,
    opportunityCost: 0,
    sunkFixedExcluded: 25000,
    vendorUnitPrice: 220,
    vendorLogistics: 0
  });
  assert.equal(res.totalMakeCost, 100000);
  assert.equal(res.totalBuyCost, 110000);
  assert.equal(res.decision, 'MAKE');
  assert.equal(res.savingsInr, 10000);
  assert.equal(res.indifferenceQty, 250);

  // If scarce machine capacity creates ₹15,000 opportunity cost, Make becomes ₹1,15,000 -> BUY saves ₹5,000
  const constrained = Batch.evaluateMakeOrBuy({
    batchQty: 500,
    makeVariablePerUnit: 180,
    makeAvoidableSetup: 10000,
    opportunityCost: 15000,
    sunkFixedExcluded: 25000,
    vendorUnitPrice: 220,
    vendorLogistics: 0
  });
  assert.equal(constrained.totalMakeCost, 115000);
  assert.equal(constrained.decision, 'BUY');
  assert.equal(constrained.savingsInr, 5000);
});

test('8. Ledger Engine posts balanced credit sale & payment receipt preserving Trial Balance equilibrium', () => {
  let ledger = Ledger.createEmptyLedger();
  ledger = Ledger.postCreditSale(ledger, {
    date: '2026-11-26',
    quoteId: 'QTN-APX-1000',
    jobId: 'JOB-APX-1000',
    customerName: 'Corporate Event Client',
    taxableAmount: 13860,
    gstRatePct: 0
  });
  ledger = Ledger.postPaymentReceipt(ledger, {
    date: '2026-11-26',
    customerName: 'Corporate Event Client',
    amount: 5000,
    paymentMode: 'NEFT',
    reference: 'NEFT-901'
  });

  const tAccounts = Ledger.computeTAccounts(ledger);
  const tb = Ledger.computeTrialBalance(tAccounts);

  assert.equal(tAccounts['Sundry Debtors'].closingBalance, 8860);
  assert.equal(tAccounts['Sundry Debtors'].closingSide, 'Dr');
  assert.equal(tAccounts['Bank / Cash'].closingBalance, 5000);
  assert.equal(tAccounts['Bank / Cash'].closingSide, 'Dr');
  assert.equal(tAccounts['Sales Revenue'].closingBalance, 13860);
  assert.equal(tAccounts['Sales Revenue'].closingSide, 'Cr');
  assert.equal(tb.totalDebit, 13860);
  assert.equal(tb.totalCredit, 13860);
  assert.equal(tb.isBalanced, true);
});

// ---------------------------------------------------------------------------
// Integration: profit must reach the books
// ---------------------------------------------------------------------------
const APEX_INPUTS = {
  quantity: 1000, directMaterial: 5000, labourHours: 200, labourRate: 15, directExpenses: 1000,
  factoryOhMode: 'pct_dl', factoryOhPct: 50, adminOhMode: 'pct_works', adminOhPct: 10,
  sellingOhMode: 'fixed', sellingOhFixed: 0, profitMode: 'markup_cost', profitPct: 20
};
function acceptApex(ledger, gstRatePct = 0, quoteId = 'QTN-APX-1000') {
  const cs = Costing.calculateJobCostSheet(APEX_INPUTS);
  return Ledger.postCreditSale(ledger, {
    date: '2026-11-26', quoteId, jobId: 'JOB-APX-1000', customerName: 'Corporate Event Client',
    taxableAmount: cs.quotationPrice, gstRatePct,
    costBreakdown: { directMaterial: cs.directMaterial, directLabour: cs.directLabour, totalCost: cs.costOfSales }
  });
}

test('9. Profit reconciliation: ledger Sales − Cost of Sales = cost sheet profit (₹13,860 − ₹11,550 = ₹2,310)', () => {
  const cs = Costing.calculateJobCostSheet(APEX_INPUTS);
  const ledger = acceptApex(Ledger.createEmptyLedger());
  const recon = Ledger.computeProfitReconciliation(ledger);
  assert.equal(recon.sales, 13860);
  assert.equal(recon.costOfSales, 11550);
  assert.equal(recon.profit, 2310);
  assert.equal(recon.profit, cs.profitAmount);
  const t = Ledger.computeTAccounts(ledger);
  assert.equal(t['Job WIP'].closingBalance, 0, 'Job WIP should be fully transferred to Cost of Sales');
  assert.equal(Ledger.computeTrialBalance(t).isBalanced, true);
});

test('10. GST @18%: Dr Debtors ₹16,354.80 / Cr Sales ₹13,860 / Cr Output GST ₹2,494.80', () => {
  const t = Ledger.computeTAccounts(acceptApex(Ledger.createEmptyLedger(), 18));
  assert.equal(t['Sundry Debtors'].closingBalance, 16354.8);
  assert.equal(t['Sales Revenue'].closingBalance, 13860);
  assert.equal(t['Output GST'].closingBalance, 2494.8);
});

// ---------------------------------------------------------------------------
// Ledger edge cases
// ---------------------------------------------------------------------------
test('11. Accepting the same quote twice is rejected (no double posting)', () => {
  const ledger = acceptApex(Ledger.createEmptyLedger());
  assert.throws(() => acceptApex(ledger), /already been accepted/);
});

test('12. Receipt larger than the debtor balance is rejected', () => {
  const ledger = acceptApex(Ledger.createEmptyLedger());
  assert.throws(() => Ledger.postPaymentReceipt(ledger, { customerName: 'X', amount: 20000 }), /exceeds outstanding/);
});

test('13. Receipt before any quote is accepted is rejected', () => {
  assert.throws(() => Ledger.postPaymentReceipt(Ledger.createEmptyLedger(), { customerName: 'X', amount: 100 }), /before a quote is accepted/);
});

// ---------------------------------------------------------------------------
// Costing edge cases
// ---------------------------------------------------------------------------
test('14. Machine Hour Rate absorption: 98.6 hrs × ₹120 = ₹11,832 factory overhead', () => {
  const res = Costing.calculateJobCostSheet({
    quantity: 50, directMaterial: 3440, labourHours: 6, labourRate: 250, directExpenses: 450,
    factoryOhMode: 'mhr', machineHours: 98.6, machineHourRate: 120,
    adminOhMode: 'pct_works', adminOhPct: 10, sellingOhMode: 'pct_cop', sellingOhPct: 5,
    profitMode: 'markup_cost', profitPct: 20
  });
  assert.equal(res.primeCost, 5390);          // 3,440 + 1,500 + 450
  assert.equal(res.factoryOverheads, 11832);  // 98.6 × 120
  assert.equal(res.worksCost, 17222);
  assert.equal(res.adminOverheads, 1722.2);
  assert.equal(res.costOfProduction, 18944.2);
});

test('15. Under- and over-absorption of factory overheads', () => {
  const under = Costing.calculateJobCostSheet({ ...APEX_INPUTS, actualFactoryOverhead: 1800 });
  assert.equal(under.absorption.absorbed, 1500);
  assert.equal(under.absorption.status, 'UNDER-ABSORBED');
  assert.equal(under.absorption.difference, 300);
  assert.equal(under.quotationPrice, 13860, 'Under-absorption must not change the job cost');
  const over = Costing.calculateJobCostSheet({ ...APEX_INPUTS, actualFactoryOverhead: 1200 });
  assert.equal(over.absorption.status, 'OVER-ABSORBED');
  assert.equal(over.absorption.difference, 300);
  assert.equal(Costing.calculateJobCostSheet(APEX_INPUTS).absorption, null);
});

test('16. Margin ≥ 100% is capped (no infinite / negative price)', () => {
  const res = Costing.calculateJobCostSheet({ ...APEX_INPUTS, profitMode: 'margin_sales', profitPct: 150 });
  assert.ok(Number.isFinite(res.quotationPrice));
  assert.ok(res.quotationPrice > res.costOfSales);
  assert.ok(res.effectiveMarginOnSales < 100);
});

test('17. Negative inputs are clamped to zero', () => {
  const res = Costing.calculateJobCostSheet({ quantity: -5, directMaterial: -100, labourHours: -2, labourRate: 10, profitPct: -20 });
  assert.equal(res.quantity, 1);
  assert.equal(res.directMaterial, 0);
  assert.equal(res.directLabour, 0);
  assert.equal(res.profitAmount, 0);
});

test('18. EBQ with H = 0 (or D, S ≤ 0) returns invalid instead of dividing by zero', () => {
  assert.equal(Batch.calculateEBQ(10000, 400, 0).valid, false);
  assert.equal(Batch.calculateEBQ(-1, 400, 2).valid, false);
  assert.equal(Batch.calculateEBQ(10000, 0, 2).valid, false);
});

// ---------------------------------------------------------------------------
// Geometry edge cases
// ---------------------------------------------------------------------------
test('19. Empty file and non-STL file are rejected with a clear error', () => {
  assert.throws(() => Geometry.parseStlBufferToMetrics(new ArrayBuffer(0), null), /empty/);
  const junk = Buffer.from('This is not an STL file. '.repeat(10));
  assert.throws(() => Geometry.parseStlBufferToMetrics(junk.buffer.slice(junk.byteOffset, junk.byteOffset + junk.byteLength), null), /Unable to parse/);
});

test('20. Open mesh (cube with one facet removed) is flagged as not watertight', () => {
  const buf = Buffer.from(fs.readFileSync(path.join(baseDir, 'sample_models/calibration_cube.stl')));
  const open = Buffer.from(buf.subarray(0, 84 + 11 * 50));
  open.writeUInt32LE(11, 80);
  const m = Geometry.parseStlBufferToMetrics(open.buffer.slice(open.byteOffset, open.byteOffset + open.byteLength), null);
  assert.equal(m.isClosed, false);
  assert.equal(m.openEdgeCount, 3);
  assert.ok(m.warnings.some(w => /not watertight/.test(w)));
});

test('21. Closed sample meshes pass the watertight check; STL units are assumed to be mm', () => {
  const buf = fs.readFileSync(path.join(baseDir, 'sample_models/calibration_cube.stl'));
  const m = Geometry.parseStlBufferToMetrics(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), null);
  assert.equal(m.isClosed, true);
  assert.equal(m.unitsAssumed, 'mm');
  // Hand check: 20 mm cube = 2 cm × 2 cm × 2 cm = 8 cm³
  assert.equal(m.volumeCm3, 2 * 2 * 2);
});

test('22. Default workspace values match what the estimator computes for the default L-bracket job', () => {
  require(path.join(baseDir, 'js/state.js'));
  const defaults = globalThis.JobShopState.load(); // no localStorage in Node -> factory defaults
  const cad = defaults.cadInput;
  const buf = fs.readFileSync(path.join(baseDir, 'sample_models/mechanical_bracket.stl'));
  const metrics = Geometry.parseStlBufferToMetrics(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), null);
  assert.equal(cad.metrics.volumeCm3, metrics.volumeCm3);
  assert.equal(cad.metrics.surfaceAreaCm2, metrics.surfaceAreaCm2);
  assert.equal(cad.metrics.bboxVolumeCm3, metrics.bboxVolumeCm3);
  const est = Geometry.estimateProcessParameters(metrics, {
    mode: 'printing', quantity: cad.quantity, density: cad.density, ratePerKg: cad.ratePerKg,
    infillPct: cad.infillPct, supportWastePct: cad.supportWastePct,
    depositionRateCm3Hr: cad.depositionRateCm3Hr, setupHours: cad.setupHours
  });
  assert.equal(defaults.costInputs.directMaterial, est.totalMaterialCost);   // ₹3,411.41
  assert.equal(defaults.costInputs.machineHours, est.totalMachineHours);     // 99.75 hrs
  assert.equal(defaults.costInputs.quantity, est.quantity);
  assert.equal(Costing.calculateJobCostSheet(defaults.costInputs).quotationPrice, 24021.34);
});

// ---------------------------------------------------------------------------
// Syllabus formulas, checked against the FCA slide and tutorial answer keys
// ---------------------------------------------------------------------------
test('23. Normal & abnormal loss: Tutorial 9 (5,000 units, 10% NL, scrap ₹2, 4,000 good)', () => {
  const r = Batch.evaluateProcessLoss({ inputUnits: 5000, materialCost: 100000, labourCost: 30000, overheadCost: 25000,
    normalLossPct: 10, scrapValuePerUnit: 2, actualOutput: 4000 });
  assert.equal(r.normalLossUnits, 500);
  assert.equal(r.expectedOutput, 4500);
  assert.equal(r.abnormalLossUnits, 500);
  assert.equal(r.netCost, 154000);
  assert.equal(r.ratePerUnit, 34.22);
  assert.equal(Math.round(r.goodOutputValue), 136889);   // answer key: 1,36,889
  assert.equal(Math.round(r.abnormalLossValue), 17111);  // answer key: 17,111
  assert.equal(r.processAccount.drTotal, 155000);
  assert.equal(r.processAccount.crTotal, 155000);
  assert.equal(r.processAccount.drUnits, r.processAccount.crUnits);
});

test('24. Normal & abnormal loss: Apex Chemicals (slide) and HydroGlow (slide)', () => {
  const a = Batch.evaluateProcessLoss({ inputUnits: 10000, materialCost: 100000, labourCost: 26000, overheadCost: 20000,
    normalLossPct: 10, scrapValuePerUnit: 2, actualOutput: 8500 });
  assert.equal(a.ratePerUnit, 16);
  assert.equal(a.goodOutputValue, 136000);
  assert.equal(a.abnormalLossValue, 8000);
  const h = Batch.evaluateProcessLoss({ inputUnits: 15000, materialCost: 225000, labourCost: 64000, overheadCost: 40000,
    normalLossPct: 8, scrapValuePerUnit: 3, actualOutput: 13200 });
  assert.equal(h.normalLossUnits, 1200);
  assert.equal(h.expectedOutput, 13800);
  assert.equal(h.abnormalLossUnits, 600);
  assert.equal(h.ratePerUnit, 23.58);
});

test('25. Abnormal GAIN when actual output beats expected output (Process A/c still agrees)', () => {
  const g = Batch.evaluateProcessLoss({ inputUnits: 10000, materialCost: 100000, labourCost: 26000, overheadCost: 20000,
    normalLossPct: 10, scrapValuePerUnit: 2, actualOutput: 9200 });
  assert.equal(g.abnormalGainUnits, 200);
  assert.equal(g.abnormalGainValue, 3200);
  assert.equal(g.goodOutputValue, 147200);
  assert.equal(g.processAccount.drTotal, g.processAccount.crTotal);
  assert.equal(g.netToCostingPL, 2800); // 3,200 gain − 400 scrap income forgone
});

test('26. Cost sheet with WIP, finished goods & scrap: Tutorial 8 (Works ₹9L, COP ₹12L, COS ₹12.5L, Sales ₹13,88,889)', () => {
  const r = Costing.calculateJobCostSheet({ quantity: 1, directMaterial: 1000000, factoryOhMode: 'fixed', factoryOhFixed: 100000,
    openingWip: 100000, closingWip: 200000, scrapCredit: 100000, adminOhMode: 'fixed', adminOhFixed: 300000,
    openingFg: 50000, closingFg: 100000, sellingOhMode: 'fixed', sellingOhFixed: 100000, profitMode: 'margin_sales', profitPct: 10 });
  assert.equal(r.worksCost, 900000);
  assert.equal(r.costOfProduction, 1200000);
  assert.equal(r.costOfGoodsSold, 1150000);
  assert.equal(r.costOfSales, 1250000);
  assert.equal(Math.round(r.quotationPrice), 1388889);
});

test('27. Raw-material stock + full adjustments: Module 3 slide 40 (Sales ₹12,35,000)', () => {
  const r = Costing.calculateJobCostSheet({ quantity: 1000, useRmStock: true, rmOpening: 50000, rmPurchases: 500000,
    rmClosing: 75000, rmFreight: 10000, labourHours: 1, labourRate: 200000, directExpenses: 100000,
    factoryOhMode: 'fixed', factoryOhFixed: 150000, openingWip: 100000, closingWip: 125000, scrapCredit: 50000,
    adminOhMode: 'fixed', adminOhFixed: 100000, openingFg: 150000, closingFg: 100000,
    sellingOhMode: 'fixed', sellingOhFixed: 75000, profitMode: 'fixed', profitFixed: 150000 });
  assert.equal(r.directMaterial, 485000);
  assert.equal(r.primeCost, 785000);
  assert.equal(r.worksCost, 860000);
  assert.equal(r.costOfProduction, 960000);
  assert.equal(r.costOfGoodsSold, 1010000);
  assert.equal(r.costOfSales, 1085000);
  assert.equal(r.quotationPrice, 1235000);
  assert.equal(r.conversionCost, 350000); // DL 2,00,000 + FOH 1,50,000
});

test('28. Break-even & margin of safety: steel bottles (slide) and Tutorial 9 (BEP 10 units)', () => {
  const b = Batch.evaluateBreakEven({ sellingPrice: 500, variableCost: 300, fixedCost: 300000, actualUnits: 1600, targetProfit: 60000 });
  assert.equal(b.contributionPerUnit, 200);
  assert.equal(b.pvRatio, 40);
  assert.equal(b.bepUnits, 1500);
  assert.equal(b.bepSales, 750000);
  assert.equal(b.mosUnits, 100);
  assert.equal(b.targetUnits, 1800);
  assert.equal(b.targetSales, 900000);
  assert.equal(Batch.evaluateBreakEven({ sellingPrice: 9000, variableCost: 6000, fixedCost: 30000 }).bepUnits, 10);
  assert.equal(Batch.evaluateBreakEven({ sellingPrice: 100, variableCost: 120, fixedCost: 1000 }).valid, false);
});

test('29. Apex job: conversion cost = DL + FOH = ₹4,500 and no stock adjustments by default', () => {
  const r = Costing.calculateJobCostSheet(APEX_INPUTS);
  assert.equal(r.conversionCost, 4500);
  assert.equal(r.hasStockAdjustments, false);
  assert.equal(r.costOfGoodsSold, r.costOfProduction);
  assert.equal(r.quotationPrice, 13860);
});

test('30. "My Job" restores the user\'s own job after Apex or a blank sheet replaced it', () => {
  const S = globalThis.JobShopState;
  let st = S.load();
  const ownQuote = Costing.calculateJobCostSheet(st.costInputs).quotationPrice;
  st = S.applyPreset(st, 'apex_printers');
  assert.equal(Costing.calculateJobCostSheet(st.costInputs).quotationPrice, 13860);
  st = S.applyPreset(st, 'apex_printers');      // pressing Apex twice must not overwrite the saved job
  st = S.applyPreset(st, 'blank_sheet');
  assert.equal(Costing.calculateJobCostSheet(st.costInputs).quotationPrice, 0);
  st = S.applyPreset(st, 'my_job');
  assert.equal(Costing.calculateJobCostSheet(st.costInputs).quotationPrice, ownQuote);
  assert.equal(st.jobMeta.jobId, 'JOB-2026-0104');
});

console.log(`\nAll ${passed} automated verification tests passed.`);
