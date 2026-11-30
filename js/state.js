/**
 * state.js
 * Persistent cross-page application state backed by localStorage,
 * verified textbook benchmark presets, and clean Indian currency formatters.
 */
(function (root) {
  'use strict';

  var STORAGE_KEY = 'jobshop_quote_engine_state_v2';

  // Normal & abnormal loss benchmarks from the FCA Module 4 slides and Tutorial 9
  var LOSS_PRESETS = {
    apex_chemicals: { label: 'Apex Chemicals (Module 4 slide)', inputUnits: 10000, materialCost: 100000, labourCost: 26000, overheadCost: 20000, normalLossPct: 10, scrapValuePerUnit: 2, actualOutput: 8500 },
    tutorial_9: { label: 'Tutorial 9 (5,000 units)', inputUnits: 5000, materialCost: 100000, labourCost: 30000, overheadCost: 25000, normalLossPct: 10, scrapValuePerUnit: 2, actualOutput: 4000 },
    hydroglow: { label: 'HydroGlow Skincare (Module 4 slide)', inputUnits: 15000, materialCost: 225000, labourCost: 64000, overheadCost: 40000, normalLossPct: 8, scrapValuePerUnit: 3, actualOutput: 13200 }
  };

  function clone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function defaultState() {
    return {
      workshop: {
        name: 'Precision Fab Workshop',
        tagline: 'Additive Prototyping & CNC Machining Services',
        gstin: '27AABCP4920K1Z5'
      },
      jobMeta: {
        jobId: 'JOB-2026-0104',
        quoteId: 'QTN-2026-0104',
        customerName: 'Aegis Robotics Pvt. Ltd.',
        partName: 'mechanical_bracket.stl',
        mrnNo: 'MRN-042',
        timeTicketNo: 'TT-118',
        machineCenter: 'VMC-03 / FDM-01',
        issueDate: '2026-11-26',
        validityDays: 15,
        gstRatePct: 0,
        acceptedQuoteIds: []
      },
      cadInput: {
        inputMode: 'stl', // 'stl' | 'manual'
        selectedSample: 'mechanical_bracket.stl', // a bundled sample, an uploaded file name, or 'custom'
        customPart: { name: 'Custom part', volumeCm3: 36, x: 50, y: 40, z: 30 },
        processMode: 'printing', // 'printing' | 'cnc'
        quantity: 50,
        // 3D print parameters
        printMaterial: 'pla',
        density: 1.24,
        ratePerKg: 1800,
        infillPct: 35,
        supportWastePct: 10,
        depositionRateCm3Hr: 14,
        setupHours: 0.5,
        // CNC parameters
        cncMaterial: 'alu6061',
        cncDensity: 2.70,
        cncRatePerKg: 480,
        cncScrapRatePerKg: 160,
        stockAllowanceMm: 5,
        mrrCm3Hr: 40,
        cncSetupHours: 1.0,
        // Last parsed metrics
        metrics: {
          facetCount: 24,
          bboxMm: { x: 60, y: 45, z: 45 },
          volumeCm3: 48.12,
          surfaceAreaCm2: 119.82,
          bboxVolumeCm3: 121.5
        }
      },
      costInputs: {
        quantity: 50,
        directMaterial: 3411.41,
        scrapCredit: 0,
        labourHours: 6.0,
        labourRate: 250.00,
        directExpenses: 450.00,
        factoryOhMode: 'mhr', // 'mhr' | 'pct_dl' | 'fixed'
        machineHours: 99.75,
        machineHourRate: 120.00,
        factoryOhPct: 50,
        factoryOhFixed: 0,
        adminOhMode: 'pct_works',
        adminOhPct: 10,
        adminOhFixed: 0,
        sellingOhMode: 'pct_cop',
        sellingOhPct: 5,
        sellingOhFixed: 0,
        profitMode: 'markup_cost', // 'markup_cost' | 'margin_sales' | 'fixed'
        profitPct: 20,
        profitFixed: 0,
        // Module 3 cost sheet adjustments (all optional, zero by default)
        useRmStock: false,
        rmOpening: 0,
        rmPurchases: 0,
        rmClosing: 0,
        rmFreight: 0,
        openingWip: 0,
        closingWip: 0,
        openingFg: 0,
        closingFg: 0,
        sourceLabel: 'CAD Derived (mechanical_bracket.stl)'
      },
      ebqInputs: {
        annualDemand: 10000,
        setupCost: 400,
        holdingCost: 2
      },
      makeOrBuyInputs: {
        batchQty: 500,
        makeVariablePerUnit: 180,
        makeAvoidableSetup: 10000,
        opportunityCost: 0,
        sunkFixedExcluded: 25000,
        vendorUnitPrice: 220,
        vendorLogistics: 0
      },
      // Process costing: normal & abnormal loss (default = Apex Chemicals, Module 4 slide)
      lossInputs: Object.assign({}, LOSS_PRESETS.apex_chemicals),
      // Marginal costing & break-even (default = steel water bottles, Module 4 slide)
      beInputs: { sellingPrice: 500, variableCost: 300, fixedCost: 300000, actualUnits: 1600, targetProfit: 60000 },
      // The user's own job, kept aside while a textbook benchmark is loaded
      savedJob: null,
      ledger: {
        nextEntrySeq: 1,
        entries: []
      }
    };
  }

  function loadState() {
    var base = defaultState();
    try {
      var raw = root.localStorage.getItem(STORAGE_KEY);
      if (!raw) return base;
      var parsed = JSON.parse(raw);
      return {
        workshop: Object.assign({}, base.workshop, parsed.workshop || {}),
        jobMeta: Object.assign({}, base.jobMeta, parsed.jobMeta || {}),
        cadInput: Object.assign({}, base.cadInput, parsed.cadInput || {}),
        costInputs: Object.assign({}, base.costInputs, parsed.costInputs || {}),
        ebqInputs: Object.assign({}, base.ebqInputs, parsed.ebqInputs || {}),
        makeOrBuyInputs: Object.assign({}, base.makeOrBuyInputs, parsed.makeOrBuyInputs || {}),
        lossInputs: Object.assign({}, base.lossInputs, parsed.lossInputs || {}),
        beInputs: Object.assign({}, base.beInputs, parsed.beInputs || {}),
        savedJob: parsed.savedJob || null,
        ledger: parsed.ledger && Array.isArray(parsed.ledger.entries) ? parsed.ledger : base.ledger
      };
    } catch (e) {
      return base;
    }
  }

  function saveState(state) {
    try {
      root.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (e) {
      // Ignore storage quota errors cleanly
    }
    return state;
  }

  function resetAllState() {
    var fresh = defaultState();
    saveState(fresh);
    return fresh;
  }

  /**
   * Standard verified textbook presets for quick academic verification.
   */
  var COST_ADJUSTMENTS_ZERO = {
    profitFixed: 0, useRmStock: false, rmOpening: 0, rmPurchases: 0, rmClosing: 0, rmFreight: 0,
    openingWip: 0, closingWip: 0, openingFg: 0, closingFg: 0
  };

  function snapshotJob(state) {
    return { jobMeta: clone(state.jobMeta), cadInput: clone(state.cadInput), costInputs: clone(state.costInputs) };
  }

  /** Marks the current job as the user's own (called when the user edits Step 1 or loads a part). */
  function markOwnJob(state) {
    state.jobMeta.presetKey = null;
    return state;
  }

  function applyPreset(state, presetKey) {
    // Keep the user's own job aside before a textbook benchmark or blank sheet replaces it,
    // so the "My Job" button can bring it back.
    if ((presetKey === 'apex_printers' || presetKey === 'blank_sheet') && !state.jobMeta.presetKey) {
      state.savedJob = snapshotJob(state);
    }

    if (presetKey === 'apex_printers') {
      state.jobMeta.presetKey = 'apex_printers';
      state.jobMeta.jobId = 'JOB-APX-1000';
      state.jobMeta.quoteId = 'QTN-APX-1000';
      state.jobMeta.customerName = 'Corporate Event Client';
      state.jobMeta.partName = '1,000 Custom Event Brochures (Apex Printers Benchmark)';
      state.jobMeta.mrnNo = 'MRN-APX-01';
      state.jobMeta.timeTicketNo = 'TT-APX-01';
      state.jobMeta.machineCenter = 'Offset Press A-1';
      state.cadInput.inputMode = 'manual';
      state.costInputs = {
        quantity: 1000,
        directMaterial: 5000,
        scrapCredit: 0,
        labourHours: 200,
        labourRate: 15,
        directExpenses: 1000,
        factoryOhMode: 'pct_dl',
        machineHours: 0,
        machineHourRate: 0,
        factoryOhPct: 50,
        factoryOhFixed: 0,
        adminOhMode: 'pct_works',
        adminOhPct: 10,
        adminOhFixed: 0,
        sellingOhMode: 'fixed',
        sellingOhPct: 0,
        sellingOhFixed: 0,
        profitMode: 'markup_cost',
        profitPct: 20,
        sourceLabel: 'Textbook Benchmark: Apex Printers (Module 4)'
      };
      Object.assign(state.costInputs, COST_ADJUSTMENTS_ZERO);
    } else if (presetKey === 'blank_sheet') {
      // Empty cost sheet for re-creating any textbook problem by hand
      state.jobMeta.presetKey = 'blank_sheet';
      state.jobMeta.jobId = 'JOB-MANUAL-01';
      state.jobMeta.quoteId = 'QTN-MANUAL-01';
      state.jobMeta.customerName = 'Customer';
      state.jobMeta.partName = 'Manual cost sheet';
      state.jobMeta.mrnNo = 'MRN-01';
      state.jobMeta.timeTicketNo = 'TT-01';
      state.jobMeta.machineCenter = 'Workshop';
      state.cadInput.inputMode = 'manual';
      state.costInputs = Object.assign({
        quantity: 1, directMaterial: 0, scrapCredit: 0, labourHours: 0, labourRate: 0, directExpenses: 0,
        factoryOhMode: 'pct_dl', machineHours: 0, machineHourRate: 0, factoryOhPct: 0, factoryOhFixed: 0,
        adminOhMode: 'pct_works', adminOhPct: 0, adminOhFixed: 0,
        sellingOhMode: 'fixed', sellingOhPct: 0, sellingOhFixed: 0,
        profitMode: 'markup_cost', profitPct: 0,
        sourceLabel: 'Manual entry (blank sheet)'
      }, COST_ADJUSTMENTS_ZERO);
    } else if (presetKey === 'my_job') {
      // Restore the user's own job (from Step 1) that was set aside when a benchmark was loaded
      if (state.savedJob) {
        var keepAccepted = state.jobMeta.acceptedQuoteIds || [];
        var keepGst = state.jobMeta.gstRatePct;
        state.jobMeta = clone(state.savedJob.jobMeta);
        state.jobMeta.acceptedQuoteIds = keepAccepted;
        state.jobMeta.gstRatePct = keepGst;
        state.jobMeta.presetKey = null;
        state.cadInput = clone(state.savedJob.cadInput);
        state.costInputs = clone(state.savedJob.costInputs);
      }
    } else if (presetKey.indexOf('loss_') === 0 && LOSS_PRESETS[presetKey.slice(5)]) {
      state.lossInputs = clone(LOSS_PRESETS[presetKey.slice(5)]);
    } else if (presetKey === 'be_bottles') {
      state.beInputs = { sellingPrice: 500, variableCost: 300, fixedCost: 300000, actualUnits: 1600, targetProfit: 60000 };
    } else if (presetKey === 'ebq_benchmark') {
      state.ebqInputs = {
        annualDemand: 10000,
        setupCost: 400,
        holdingCost: 2
      };
    } else if (presetKey === 'make_buy_benchmark') {
      state.makeOrBuyInputs = {
        batchQty: 500,
        makeVariablePerUnit: 180,
        makeAvoidableSetup: 10000,
        opportunityCost: 0,
        sunkFixedExcluded: 25000,
        vendorUnitPrice: 220,
        vendorLogistics: 0
      };
    }
    saveState(state);
    return state;
  }

  function formatINR(num) {
    var val = Number(num) || 0;
    return '₹' + val.toLocaleString('en-IN', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    });
  }

  function escapeHTML(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  root.JobShopState = {
    load: loadState,
    save: saveState,
    reset: resetAllState,
    applyPreset: applyPreset,
    markOwnJob: markOwnJob,
    formatINR: formatINR,
    escapeHTML: escapeHTML
  };
}(typeof window !== 'undefined' ? window : globalThis));
