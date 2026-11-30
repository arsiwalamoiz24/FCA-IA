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

console.log(`\nAll ${passed} automated verification tests passed.`);
