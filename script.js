/**
 * MediFlow — Medicine Supply Intelligence Platform
 * Modular pure calculation engine + state persistence + DOM controller.
 * Dual-compatible: runs directly in browser (file:// or http://) and exportable to Node for automated testing.
 */
(function (root) {
  'use strict';

  const STORAGE_KEY = 'mediflow_state_v1';
  const MS_PER_DAY = 86400000;

  /* ==========================================================================
     1. Date & Number Utilities
     ========================================================================== */

  function getTodayISO() {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  function parseISODate(isoStr) {
    if (typeof isoStr !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(isoStr)) {
      return null;
    }
    const [y, m, d] = isoStr.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d));
    if (
      dt.getUTCFullYear() !== y ||
      dt.getUTCMonth() !== m - 1 ||
      dt.getUTCDate() !== d
    ) {
      return null;
    }
    return dt;
  }

  function addDaysISO(baseISO, offsetDays) {
    const base = parseISODate(baseISO);
    if (!base || !Number.isFinite(offsetDays)) return baseISO;
    const target = new Date(base.getTime() + Math.round(offsetDays) * MS_PER_DAY);
    return target.toISOString().slice(0, 10);
  }

  function diffDays(targetISO, referenceISO) {
    const target = parseISODate(targetISO);
    const ref = parseISODate(referenceISO);
    if (!target || !ref) return null;
    return Math.round((target.getTime() - ref.getTime()) / MS_PER_DAY);
  }

  function isFiniteNonNeg(val) {
    return typeof val === 'number' && Number.isFinite(val) && val >= 0;
  }

  function round1(num) {
    return Math.round(num * 10) / 10;
  }

  function formatNumber(num) {
    if (!Number.isFinite(num)) return '—';
    return num.toLocaleString('en-US');
  }

  /* ==========================================================================
     2. Simulated Healthcare Network & Dataset
     ========================================================================== */

  const FACILITIES = [
    {
      id: 'FAC-01',
      name: 'Metro Central District Hospital',
      type: 'Tertiary Hub',
      zone: 'Urban Center',
    },
    {
      id: 'FAC-02',
      name: 'Riverbend Community Health Centre',
      type: 'Primary Care Clinic',
      zone: 'South River District',
    },
    {
      id: 'FAC-03',
      name: 'Highland Rural Clinic',
      type: 'Remote Rural Outpost',
      zone: 'Northern Ridge',
    },
    {
      id: 'FAC-04',
      name: 'Eastgate Maternal & Child Clinic',
      type: 'Specialty Clinic',
      zone: 'East Zone',
    },
    {
      id: 'FAC-05',
      name: 'Lakeside Sub-District Hospital',
      type: 'Secondary Hospital',
      zone: 'West Basin',
    },
    {
      id: 'FAC-06',
      name: 'Valley Mobile Outreach Unit',
      type: 'Last-Mile Dispensary',
      zone: 'Foothills Corridor',
    },
  ];

  // Symmetric transport time matrix in days between facilities
  const TRANSPORT_MATRIX = {
    'FAC-01': { 'FAC-01': 0, 'FAC-02': 1, 'FAC-03': 2, 'FAC-04': 1, 'FAC-05': 1.5, 'FAC-06': 2 },
    'FAC-02': { 'FAC-01': 1, 'FAC-02': 0, 'FAC-03': 2.5, 'FAC-04': 1.5, 'FAC-05': 2, 'FAC-06': 1.5 },
    'FAC-03': { 'FAC-01': 2, 'FAC-02': 2.5, 'FAC-03': 0, 'FAC-04': 2.5, 'FAC-05': 2, 'FAC-06': 3 },
    'FAC-04': { 'FAC-01': 1, 'FAC-02': 1.5, 'FAC-03': 2.5, 'FAC-04': 0, 'FAC-05': 1.5, 'FAC-06': 2 },
    'FAC-05': { 'FAC-01': 1.5, 'FAC-02': 2, 'FAC-03': 2, 'FAC-04': 1.5, 'FAC-05': 0, 'FAC-06': 2.5 },
    'FAC-06': { 'FAC-01': 2, 'FAC-02': 1.5, 'FAC-03': 3, 'FAC-04': 2, 'FAC-05': 2.5, 'FAC-06': 0 },
  };

  function getTransportDays(fromFacilityId, toFacilityId) {
    if (fromFacilityId === toFacilityId) return 0;
    const row = TRANSPORT_MATRIX[fromFacilityId];
    if (row && typeof row[toFacilityId] === 'number') {
      return row[toFacilityId];
    }
    return 2.5;
  }

  const MEDICINE_CATALOG = [
    { name: 'Paracetamol 500mg', category: 'Analgesic & Antipyretic', unit: 'tablets' },
    { name: 'Amoxicillin 500mg', category: 'Antibiotic', unit: 'capsules' },
    { name: 'Oral Rehydration Salts (ORS)', category: 'Rehydration Therapy', unit: 'sachets' },
    { name: 'Insulin Glargine 100 IU/mL', category: 'Endocrine / Diabetes', unit: 'vials' },
    { name: 'Metformin 500mg', category: 'Endocrine / Diabetes', unit: 'tablets' },
    { name: 'Salbutamol 100mcg Inhaler', category: 'Respiratory', unit: 'inhalers' },
    { name: 'Cefixime 200mg', category: 'Antibiotic', unit: 'tablets' },
    { name: 'Iron & Folic Acid (60mg/400mcg)', category: 'Maternal & Nutritional', unit: 'tablets' },
    { name: 'Amlodipine 5mg', category: 'Cardiovascular', unit: 'tablets' },
    { name: 'Losartan 50mg', category: 'Cardiovascular', unit: 'tablets' },
    { name: 'Epinephrine 1mg/mL', category: 'Emergency & Resuscitation', unit: 'ampoules' },
    { name: 'Oxytocin 10 IU/mL', category: 'Maternal & Nutritional', unit: 'ampoules' },
    { name: 'Azithromycin 500mg', category: 'Antibiotic', unit: 'tablets' },
  ];

  function createInitialDataset(referenceDateISO) {
    const refISO = parseISODate(referenceDateISO) ? referenceDateISO : getTodayISO();

    const rawSeeds = [
      // Amoxicillin 500mg: Riverbend critical (3.0d, below safety), Metro Central has safe surplus
      { id: 'INV-101', medicine: 'Amoxicillin 500mg', category: 'Antibiotic', facilityId: 'FAC-02', unit: 'capsules', quantity: 24, dailyConsumption: 8, safetyStock: 40, expiryOffset: 180, leadTimeDays: 6, batch: 'AMX-2604A' },
      { id: 'INV-102', medicine: 'Amoxicillin 500mg', category: 'Antibiotic', facilityId: 'FAC-01', unit: 'capsules', quantity: 520, dailyConsumption: 12, safetyStock: 100, expiryOffset: 240, leadTimeDays: 4, batch: 'AMX-2605B' },
      { id: 'INV-103', medicine: 'Amoxicillin 500mg', category: 'Antibiotic', facilityId: 'FAC-03', unit: 'capsules', quantity: 140, dailyConsumption: 6, safetyStock: 35, expiryOffset: 195, leadTimeDays: 9, batch: 'AMX-2603C' },

      // Oral Rehydration Salts (ORS): Highland critical (2.0d), Lakeside has safe surplus
      { id: 'INV-104', medicine: 'Oral Rehydration Salts (ORS)', category: 'Rehydration Therapy', facilityId: 'FAC-03', unit: 'sachets', quantity: 30, dailyConsumption: 15, safetyStock: 60, expiryOffset: 210, leadTimeDays: 10, batch: 'ORS-2602A' },
      { id: 'INV-105', medicine: 'Oral Rehydration Salts (ORS)', category: 'Rehydration Therapy', facilityId: 'FAC-05', unit: 'sachets', quantity: 560, dailyConsumption: 10, safetyStock: 90, expiryOffset: 260, leadTimeDays: 5, batch: 'ORS-2606B' },
      { id: 'INV-106', medicine: 'Oral Rehydration Salts (ORS)', category: 'Rehydration Therapy', facilityId: 'FAC-01', unit: 'sachets', quantity: 410, dailyConsumption: 12, safetyStock: 80, expiryOffset: 230, leadTimeDays: 4, batch: 'ORS-2604D' },

      // Insulin Glargine: Highland critical (2.0d) & Metro Central CANNOT safely donate (tests donor safety rule + urgent PO!)
      { id: 'INV-107', medicine: 'Insulin Glargine 100 IU/mL', category: 'Endocrine / Diabetes', facilityId: 'FAC-03', unit: 'vials', quantity: 4, dailyConsumption: 2, safetyStock: 10, expiryOffset: 95, leadTimeDays: 11, batch: 'INS-2601A' },
      { id: 'INV-108', medicine: 'Insulin Glargine 100 IU/mL', category: 'Endocrine / Diabetes', facilityId: 'FAC-01', unit: 'vials', quantity: 36, dailyConsumption: 2, safetyStock: 25, expiryOffset: 120, leadTimeDays: 6, batch: 'INS-2602B' },
      { id: 'INV-109', medicine: 'Insulin Glargine 100 IU/mL', category: 'Endocrine / Diabetes', facilityId: 'FAC-06', unit: 'vials', quantity: 6, dailyConsumption: 1.5, safetyStock: 8, expiryOffset: 110, leadTimeDays: 10, batch: 'INS-2602C' },

      // Salbutamol 100mcg Inhaler: Riverbend zero-stock critical (0.0d), Metro Central safe surplus
      { id: 'INV-110', medicine: 'Salbutamol 100mcg Inhaler', category: 'Respiratory', facilityId: 'FAC-02', unit: 'inhalers', quantity: 0, dailyConsumption: 3, safetyStock: 12, expiryOffset: 150, leadTimeDays: 5, batch: 'SAL-2601R' },
      { id: 'INV-111', medicine: 'Salbutamol 100mcg Inhaler', category: 'Respiratory', facilityId: 'FAC-01', unit: 'inhalers', quantity: 105, dailyConsumption: 3, safetyStock: 20, expiryOffset: 220, leadTimeDays: 4, batch: 'SAL-2604M' },

      // Iron & Folic Acid: Eastgate critical (2.5d), Metro Central safe surplus
      { id: 'INV-112', medicine: 'Iron & Folic Acid (60mg/400mcg)', category: 'Maternal & Nutritional', facilityId: 'FAC-04', unit: 'tablets', quantity: 45, dailyConsumption: 18, safetyStock: 70, expiryOffset: 240, leadTimeDays: 7, batch: 'IFA-2603E' },
      { id: 'INV-113', medicine: 'Iron & Folic Acid (60mg/400mcg)', category: 'Maternal & Nutritional', facilityId: 'FAC-01', unit: 'tablets', quantity: 960, dailyConsumption: 24, safetyStock: 150, expiryOffset: 270, leadTimeDays: 4, batch: 'IFA-2605M' },

      // Cefixime 200mg: Lakeside expiring in 18 days with excess stock -> safe transfer to Eastgate (shortage)!
      { id: 'INV-114', medicine: 'Cefixime 200mg', category: 'Antibiotic', facilityId: 'FAC-05', unit: 'tablets', quantity: 260, dailyConsumption: 4, safetyStock: 40, expiryOffset: 18, leadTimeDays: 6, batch: 'CEF-2501B' },
      { id: 'INV-115', medicine: 'Cefixime 200mg', category: 'Antibiotic', facilityId: 'FAC-04', unit: 'tablets', quantity: 20, dailyConsumption: 8, safetyStock: 30, expiryOffset: 190, leadTimeDays: 7, batch: 'CEF-2603E' },

      // Epinephrine 1mg/mL: Riverbend high risk (5.6d), Lakeside has EXPIRED batch (must NEVER be recommended!), Valley has 0 consumption standby
      { id: 'INV-116', medicine: 'Epinephrine 1mg/mL', category: 'Emergency & Resuscitation', facilityId: 'FAC-02', unit: 'ampoules', quantity: 14, dailyConsumption: 2.5, safetyStock: 10, expiryOffset: 165, leadTimeDays: 8, batch: 'EPI-2602R' },
      { id: 'INV-117', medicine: 'Epinephrine 1mg/mL', category: 'Emergency & Resuscitation', facilityId: 'FAC-05', unit: 'ampoules', quantity: 18, dailyConsumption: 1.5, safetyStock: 8, expiryOffset: -6, leadTimeDays: 7, batch: 'EPI-2409A' },
      { id: 'INV-118', medicine: 'Epinephrine 1mg/mL', category: 'Emergency & Resuscitation', facilityId: 'FAC-06', unit: 'ampoules', quantity: 12, dailyConsumption: 0, safetyStock: 5, expiryOffset: 160, leadTimeDays: 9, batch: 'EPI-2601V' },
      { id: 'INV-119', medicine: 'Epinephrine 1mg/mL', category: 'Emergency & Resuscitation', facilityId: 'FAC-01', unit: 'ampoules', quantity: 96, dailyConsumption: 2, safetyStock: 18, expiryOffset: 210, leadTimeDays: 5, batch: 'EPI-2604M' },

      // Paracetamol 500mg: Valley high risk (6.0d), Metro Central healthy, Riverbend expiring in 52d
      { id: 'INV-120', medicine: 'Paracetamol 500mg', category: 'Analgesic & Antipyretic', facilityId: 'FAC-06', unit: 'tablets', quantity: 90, dailyConsumption: 15, safetyStock: 45, expiryOffset: 145, leadTimeDays: 8, batch: 'PCM-2601V' },
      { id: 'INV-121', medicine: 'Paracetamol 500mg', category: 'Analgesic & Antipyretic', facilityId: 'FAC-01', unit: 'tablets', quantity: 1400, dailyConsumption: 35, safetyStock: 250, expiryOffset: 280, leadTimeDays: 4, batch: 'PCM-2606M' },
      { id: 'INV-122', medicine: 'Paracetamol 500mg', category: 'Analgesic & Antipyretic', facilityId: 'FAC-02', unit: 'tablets', quantity: 220, dailyConsumption: 10, safetyStock: 50, expiryOffset: 52, leadTimeDays: 5, batch: 'PCM-2510R' },

      // Oxytocin 10 IU/mL: Eastgate high risk (5.6d), Metro Central healthy
      { id: 'INV-123', medicine: 'Oxytocin 10 IU/mL', category: 'Maternal & Nutritional', facilityId: 'FAC-04', unit: 'ampoules', quantity: 28, dailyConsumption: 5, safetyStock: 15, expiryOffset: 130, leadTimeDays: 7, batch: 'OXY-2602E' },
      { id: 'INV-124', medicine: 'Oxytocin 10 IU/mL', category: 'Maternal & Nutritional', facilityId: 'FAC-01', unit: 'ampoules', quantity: 150, dailyConsumption: 4, safetyStock: 30, expiryOffset: 185, leadTimeDays: 5, batch: 'OXY-2604M' },

      // Amlodipine 5mg: Lakeside medium risk (11.0d), Eastgate healthy surplus
      { id: 'INV-125', medicine: 'Amlodipine 5mg', category: 'Cardiovascular', facilityId: 'FAC-05', unit: 'tablets', quantity: 110, dailyConsumption: 10, safetyStock: 40, expiryOffset: 200, leadTimeDays: 6, batch: 'AML-2603L' },
      { id: 'INV-126', medicine: 'Amlodipine 5mg', category: 'Cardiovascular', facilityId: 'FAC-04', unit: 'tablets', quantity: 420, dailyConsumption: 8, safetyStock: 60, expiryOffset: 250, leadTimeDays: 5, batch: 'AML-2605E' },

      // Metformin 500mg: Valley medium risk (10.8d), Eastgate expiring within 60d (47d)
      { id: 'INV-127', medicine: 'Metformin 500mg', category: 'Endocrine / Diabetes', facilityId: 'FAC-06', unit: 'tablets', quantity: 130, dailyConsumption: 12, safetyStock: 50, expiryOffset: 175, leadTimeDays: 7, batch: 'MET-2603V' },
      { id: 'INV-128', medicine: 'Metformin 500mg', category: 'Endocrine / Diabetes', facilityId: 'FAC-04', unit: 'tablets', quantity: 380, dailyConsumption: 7, safetyStock: 50, expiryOffset: 47, leadTimeDays: 5, batch: 'MET-2510E' },

      // Losartan 50mg: Metro Central expiring within 30d (24d), Lakeside healthy
      { id: 'INV-129', medicine: 'Losartan 50mg', category: 'Cardiovascular', facilityId: 'FAC-01', unit: 'tablets', quantity: 340, dailyConsumption: 6, safetyStock: 60, expiryOffset: 24, leadTimeDays: 5, batch: 'LOS-2502A' },
      { id: 'INV-130', medicine: 'Losartan 50mg', category: 'Cardiovascular', facilityId: 'FAC-05', unit: 'tablets', quantity: 260, dailyConsumption: 6, safetyStock: 50, expiryOffset: 215, leadTimeDays: 6, batch: 'LOS-2604L' },

      // Azithromycin 500mg: Highland already expired (-2d), Valley short expiry (2d vs 3d transport to Highland -> blocked by transit time!), Metro healthy
      { id: 'INV-131', medicine: 'Azithromycin 500mg', category: 'Antibiotic', facilityId: 'FAC-03', unit: 'tablets', quantity: 18, dailyConsumption: 4, safetyStock: 20, expiryOffset: -2, leadTimeDays: 10, batch: 'AZM-2411C' },
      { id: 'INV-132', medicine: 'Azithromycin 500mg', category: 'Antibiotic', facilityId: 'FAC-06', unit: 'tablets', quantity: 80, dailyConsumption: 2, safetyStock: 15, expiryOffset: 2, leadTimeDays: 8, batch: 'AZM-2501V' },
      { id: 'INV-133', medicine: 'Azithromycin 500mg', category: 'Antibiotic', facilityId: 'FAC-01', unit: 'tablets', quantity: 310, dailyConsumption: 7, safetyStock: 50, expiryOffset: 190, leadTimeDays: 5, batch: 'AZM-2604M' },
    ];

    return rawSeeds.map((item) => ({
      id: item.id,
      medicine: item.medicine,
      category: item.category,
      facilityId: item.facilityId,
      unit: item.unit,
      quantity: item.quantity,
      dailyConsumption: item.dailyConsumption,
      safetyStock: item.safetyStock,
      expiryDate: addDaysISO(refISO, item.expiryOffset),
      leadTimeDays: item.leadTimeDays,
      batch: item.batch,
    }));
  }

  /* ==========================================================================
     3. Validation Helpers
     ========================================================================== */

  function validateInventoryInput(input) {
    const errors = {};
    const medicine = typeof input.medicine === 'string' ? input.medicine.trim() : '';
    const category = typeof input.category === 'string' ? input.category.trim() : '';
    const facilityId = typeof input.facilityId === 'string' ? input.facilityId.trim() : '';
    const unit = typeof input.unit === 'string' ? input.unit.trim() : '';
    const batch = typeof input.batch === 'string' ? input.batch.trim() : '';
    const expiryDate = typeof input.expiryDate === 'string' ? input.expiryDate.trim() : '';

    const quantity = Number(input.quantity);
    const dailyConsumption = Number(input.dailyConsumption);
    const safetyStock = Number(input.safetyStock);
    const leadTimeDays = Number(input.leadTimeDays);

    if (!medicine) errors.medicine = 'Medicine name is required.';
    if (!category) errors.category = 'Category is required.';
    if (!facilityId) errors.facilityId = 'Healthcare facility is required.';
    if (!unit) errors.unit = 'Dispensing unit is required.';

    if (input.quantity === '' || input.quantity === null || !isFiniteNonNeg(quantity)) {
      errors.quantity = 'Enter a valid quantity (0 or greater).';
    }
    if (input.dailyConsumption === '' || input.dailyConsumption === null || !isFiniteNonNeg(dailyConsumption)) {
      errors.dailyConsumption = 'Enter valid daily consumption (0 or greater).';
    }
    if (input.safetyStock === '' || input.safetyStock === null || !isFiniteNonNeg(safetyStock)) {
      errors.safetyStock = 'Enter a valid safety stock (0 or greater).';
    }
    if (input.leadTimeDays === '' || input.leadTimeDays === null || !Number.isFinite(leadTimeDays) || leadTimeDays < 1) {
      errors.leadTimeDays = 'Lead time must be at least 1 day.';
    }
    if (!parseISODate(expiryDate)) {
      errors.expiryDate = 'Enter a valid calendar date (YYYY-MM-DD).';
    }

    return {
      isValid: Object.keys(errors).length === 0,
      errors,
      normalized: {
        id: input.id || null,
        medicine,
        category,
        facilityId,
        unit,
        quantity,
        dailyConsumption,
        safetyStock,
        leadTimeDays: Math.round(leadTimeDays),
        expiryDate,
        batch: batch || 'BATCH-NEW',
      },
    };
  }

  /* ==========================================================================
     4. Predictive Stockout Intelligence
     ========================================================================== */

  function getFacilityName(facilityId, facilities = FACILITIES) {
    const found = facilities.find((f) => f.id === facilityId);
    return found ? found.name : facilityId;
  }

  /**
   * Computes stockout risk dynamically from quantity, dailyConsumption, safetyStock, and leadTimeDays.
   * Formula: Days Until Stockout = Current Stock / Average Daily Consumption.
   * Accounts for safety stock breach and lead time exposure; guards zero/invalid consumption safely.
   */
  function analyzeStockout(record, facilities = FACILITIES, referenceDateISO = null) {
    const facilityName = getFacilityName(record.facilityId, facilities);
    const qty = Number(record.quantity);
    const usage = Number(record.dailyConsumption);
    const safety = Number(record.safetyStock);
    const leadTime = Number(record.leadTimeDays);

    const hasValidNumbers =
      isFiniteNonNeg(qty) &&
      isFiniteNonNeg(usage) &&
      isFiniteNonNeg(safety) &&
      Number.isFinite(leadTime) &&
      leadTime >= 0;

    if (!hasValidNumbers) {
      return {
        isValidData: false,
        isExpiredStock: false,
        hasZeroConsumption: false,
        daysUntilStockout: null,
        daysAboveSafety: null,
        safetyDeficit: 0,
        riskLevel: 'data-issue',
        riskLabel: 'Invalid Data',
        severityRank: 4,
        recommendedAction: 'Audit and correct negative or missing inventory values.',
        explanation: `${facilityName} has invalid or missing numeric fields for ${record.medicine}. Stockout projection is paused until data is verified.`,
      };
    }

    if (referenceDateISO) {
      const daysToExp = diffDays(record.expiryDate, referenceDateISO);
      if (daysToExp !== null && daysToExp <= 0) {
        return {
          isValidData: true,
          isExpiredStock: true,
          hasZeroConsumption: usage === 0,
          daysUntilStockout: 0,
          daysAboveSafety: 0,
          safetyDeficit: safety,
          riskLevel: 'critical',
          riskLabel: 'Critical (Expired)',
          severityRank: 5,
          recommendedAction: 'Quarantine expired batch and trigger immediate replenishment.',
          explanation: `${facilityName} holds ${qty} ${record.unit} of ${record.medicine} (Batch ${record.batch}), which expired on ${record.expiryDate}. 0 usable units remain on hand; immediate safe replenishment is required.`,
        };
      }
    }

    const safetyDeficit = Math.max(0, safety - qty);

    // Zero consumption guard (prevent divide-by-zero / Infinity)
    if (usage === 0) {
      if (qty === 0 || qty <= safety) {
        return {
          isValidData: true,
          isExpiredStock: false,
          hasZeroConsumption: true,
          daysUntilStockout: qty === 0 ? 0 : null,
          daysAboveSafety: null,
          safetyDeficit,
          riskLevel: qty === 0 ? 'critical' : 'medium',
          riskLabel: qty === 0 ? 'Critical Risk' : 'Medium Risk',
          severityRank: qty === 0 ? 5 : 2,
          recommendedAction: qty === 0
            ? 'Replenish emergency standby stock immediately.'
            : 'Standby stock at/below safety buffer; verify demand and restock.',
          explanation: `${facilityName} has ${qty} ${record.unit} of ${record.medicine} with 0 recorded daily consumption (standby/inactive). ${qty <= safety ? `Stock is at or below safety stock (${safety} ${record.unit}).` : 'No active depletion rate to project stockout.'}`,
        };
      }
      return {
        isValidData: true,
        isExpiredStock: false,
        hasZeroConsumption: true,
        daysUntilStockout: null,
        daysAboveSafety: null,
        safetyDeficit: 0,
        riskLevel: 'low',
        riskLabel: 'Low Risk (0/day)',
        severityRank: 1,
        recommendedAction: 'Monitor shelf life and verify whether stock is standby-only.',
        explanation: `${facilityName} holds ${qty} ${record.unit} of ${record.medicine} above safety stock (${safety} ${record.unit}), with 0 average daily consumption. Days until stockout cannot be projected without active consumption.`,
      };
    }

    const daysUntilStockout = qty / usage;
    const daysAboveSafety = (qty - safety) / usage;

    let riskLevel = 'low';
    let riskLabel = 'Low Risk';
    let severityRank = 1;
    let recommendedAction = 'Maintain standard monitoring and routine replenishment cycle.';

    if (qty === 0 || daysUntilStockout <= 3 || qty <= safety) {
      riskLevel = 'critical';
      riskLabel = 'Critical Risk';
      severityRank = 5;
      recommendedAction = 'Trigger immediate safe redistribution or emergency procurement.';
    } else if (daysUntilStockout <= 7 || daysUntilStockout <= leadTime || daysAboveSafety <= 3) {
      riskLevel = 'high';
      riskLabel = 'High Risk';
      severityRank = 4;
      recommendedAction = 'Prioritise inter-facility transfer or expedite purchase order.';
    } else if (daysUntilStockout <= 14 || daysAboveSafety <= 7) {
      riskLevel = 'medium';
      riskLabel = 'Medium Risk';
      severityRank = 3;
      recommendedAction = 'Schedule replenishment before stock crosses reorder point.';
    }

    const daysText = round1(daysUntilStockout).toFixed(1);
    let safetyNote = '';
    if (qty <= safety) {
      safetyNote = ` Inventory has already breached its safety stock of ${safety} ${record.unit} (deficit: ${safetyDeficit} ${record.unit}).`;
    } else if (daysAboveSafety <= 5) {
      safetyNote = ` Only ${round1(daysAboveSafety).toFixed(1)} days remain before falling below safety stock (${safety} ${record.unit}).`;
    } else if (daysUntilStockout <= leadTime) {
      safetyNote = ` Remaining runway is shorter than the ${leadTime}-day supplier lead time.`;
    }

    const explanation = `${facilityName} currently has ${qty} ${record.unit} of ${record.medicine}. Based on average daily consumption of ${usage} ${record.unit}/day, the facility may run out in approximately ${daysText} days.${safetyNote}`;

    return {
      isValidData: true,
      hasZeroConsumption: false,
      daysUntilStockout,
      daysAboveSafety,
      safetyDeficit,
      riskLevel,
      riskLabel,
      severityRank,
      recommendedAction,
      explanation,
    };
  }

  /* ==========================================================================
     5. Expiry Intelligence
     ========================================================================== */

  function analyzeExpiry(record, referenceDateISO) {
    const daysUntilExpiry = diffDays(record.expiryDate, referenceDateISO);
    const qty = isFiniteNonNeg(Number(record.quantity)) ? Number(record.quantity) : 0;
    const usage = isFiniteNonNeg(Number(record.dailyConsumption)) ? Number(record.dailyConsumption) : 0;

    if (daysUntilExpiry === null) {
      return {
        daysUntilExpiry: null,
        bucket: 'invalid',
        bucketLabel: 'Invalid Date',
        wastageRiskLevel: 'data-issue',
        wastageRiskLabel: 'Date Error',
        projectedConsumableUnits: 0,
        estimatedUnusedUnits: 0,
        isExpired: false,
        safeAction: 'Verify and correct expiry date on batch label.',
      };
    }

    if (daysUntilExpiry <= 0) {
      return {
        daysUntilExpiry,
        bucket: 'expired',
        bucketLabel: 'Expired',
        wastageRiskLevel: 'critical',
        wastageRiskLabel: qty > 0 ? `Expired (${qty} ${record.unit} lost)` : 'Expired (0 units)',
        projectedConsumableUnits: 0,
        estimatedUnusedUnits: qty,
        isExpired: true,
        safeAction: 'Quarantine immediately and initiate regulated disposal. Never redistribute or dispense expired stock.',
      };
    }

    const projectedConsumableUnits = Math.floor(usage * daysUntilExpiry);
    const estimatedUnusedUnits = Math.max(0, qty - projectedConsumableUnits);

    if (daysUntilExpiry <= 30) {
      const highWaste = estimatedUnusedUnits > 0;
      return {
        daysUntilExpiry,
        bucket: 'within-30',
        bucketLabel: 'Expiring ≤ 30 Days',
        wastageRiskLevel: highWaste ? 'critical' : 'high',
        wastageRiskLabel: highWaste
          ? `High Wastage (~${estimatedUnusedUnits} ${record.unit} unused)`
          : 'Urgent Window (Fully Consumable)',
        projectedConsumableUnits,
        estimatedUnusedUnits,
        isExpired: false,
        safeAction: highWaste
          ? 'Prioritise FEFO dispensing and check safe redistribution to high-demand facilities with < transport delay.'
          : 'Enforce strict First-Expired-First-Out (FEFO) dispensing; expected to consume before expiry.',
      };
    }

    if (daysUntilExpiry <= 60) {
      const hasSurplusRisk = estimatedUnusedUnits > 0;
      return {
        daysUntilExpiry,
        bucket: 'within-60',
        bucketLabel: 'Expiring ≤ 60 Days',
        wastageRiskLevel: hasSurplusRisk ? 'medium' : 'low',
        wastageRiskLabel: hasSurplusRisk
          ? `Moderate Risk (~${estimatedUnusedUnits} ${record.unit} unused)`
          : 'Watch Window (Consumable)',
        projectedConsumableUnits,
        estimatedUnusedUnits,
        isExpired: false,
        safeAction: hasSurplusRisk
          ? 'Monitor closely and plan proactive rotation to higher-consumption facilities.'
          : 'Keep in FEFO rotation; current consumption will clear batch safely.',
      };
    }

    return {
      daysUntilExpiry,
      bucket: 'safe',
      bucketLabel: 'Sufficient Shelf Life',
      wastageRiskLevel: 'low',
      wastageRiskLabel: 'Low Wastage Risk',
      projectedConsumableUnits,
      estimatedUnusedUnits,
      isExpired: false,
      safeAction: 'Standard storage and FEFO inventory rotation.',
    };
  }

  /* ==========================================================================
     6. Smart Redistribution Engine
     ========================================================================== */

  const TARGET_RECIPIENT_DAYS = 14;
  const DONOR_OPERATING_BUFFER_DAYS = 7;
  const MIN_USABLE_DAYS_ON_ARRIVAL = 3;

  /**
   * Generates safe redistribution recommendations & guardrail exclusions.
   * Strictly enforces:
   * 1. Never transfer expired medicines (daysUntilExpiry <= 0).
   * 2. Never transfer if donor stock after transfer < donor safetyStock (plus operating buffer).
   * 3. Medicine must reach recipient before expiry with usable shelf life remaining.
   */
  function generateRedistributionPlan(
    records,
    facilities,
    referenceDateISO,
    rejectedMap = {},
    approvedLog = []
  ) {
    const analyzed = records.map((rec) => ({
      record: rec,
      facilityName: getFacilityName(rec.facilityId, facilities),
      stockout: analyzeStockout(rec, facilities, referenceDateISO),
      expiry: analyzeExpiry(rec, referenceDateISO),
    }));

    const recommendations = [];
    const blockedCandidates = [];

    // Pre-compute total non-expired usable stock per (facilityId, medicine)
    const facilityMedicineUsable = new Map();
    analyzed.forEach((item) => {
      if (!item.expiry.isExpired && item.stockout.isValidData) {
        const fmKey = `${item.record.facilityId}__${item.record.medicine.toLowerCase()}`;
        facilityMedicineUsable.set(fmKey, (facilityMedicineUsable.get(fmKey) || 0) + Number(item.record.quantity));
      }
    });

    // Recipients: valid records facing critical or high stockout risk whose facility-wide usable stock is below target
    const seenRecipientFacMed = new Set();
    const recipients = analyzed
      .filter((item) => {
        if (!item.stockout.isValidData) return false;
        if (item.stockout.riskLevel !== 'critical' && item.stockout.riskLevel !== 'high') return false;
        const fmKey = `${item.record.facilityId}__${item.record.medicine.toLowerCase()}`;
        if (seenRecipientFacMed.has(fmKey)) return false;
        const usableAtFac = facilityMedicineUsable.get(fmKey) || 0;
        const target = Math.ceil(Number(item.record.dailyConsumption) * TARGET_RECIPIENT_DAYS + Number(item.record.safetyStock));
        if (usableAtFac >= target) return false;
        seenRecipientFacMed.add(fmKey);
        return true;
      })
      .sort((a, b) => b.stockout.severityRank - a.stockout.severityRank);

    // Track remaining donor capacity dynamically across multiple matches in one pass
    const donorRemaining = new Map();
    analyzed.forEach((item) => {
      donorRemaining.set(item.record.id, Number(item.record.quantity));
    });

    for (const recipient of recipients) {
      const rec = recipient.record;
      const recipientUsage = Number(rec.dailyConsumption);
      const fmKey = `${rec.facilityId}__${rec.medicine.toLowerCase()}`;
      const effectiveRecipientQty = facilityMedicineUsable.get(fmKey) || 0;
      const targetStock = Math.ceil(recipientUsage * TARGET_RECIPIENT_DAYS + Number(rec.safetyStock));
      let remainingNeed = Math.max(0, targetStock - effectiveRecipientQty);
      if (remainingNeed <= 0) continue;

      // Find all candidate records for the same medicine at other facilities
      const sameMedPeers = analyzed.filter(
        (peer) =>
          peer.record.medicine.toLowerCase() === rec.medicine.toLowerCase() &&
          peer.record.facilityId !== rec.facilityId
      );

      // Rank valid donors by longest remaining shelf life or largest surplus
      const rankedPeers = [...sameMedPeers].sort((a, b) => {
        const aDays = a.expiry.daysUntilExpiry || 0;
        const bDays = b.expiry.daysUntilExpiry || 0;
        // Prioritise donors with imminent excess (within 30d) if still safely transportable, else highest qty
        const aExpiringExcess = aDays > 0 && aDays <= 30 && a.expiry.estimatedUnusedUnits > 0 ? 1 : 0;
        const bExpiringExcess = bDays > 0 && bDays <= 30 && b.expiry.estimatedUnusedUnits > 0 ? 1 : 0;
        if (bExpiringExcess !== aExpiringExcess) return bExpiringExcess - aExpiringExcess;
        return Number(b.record.quantity) - Number(a.record.quantity);
      });

      for (const donor of rankedPeers) {
        const dRec = donor.record;
        const transportDays = getTransportDays(dRec.facilityId, rec.facilityId);
        const daysToExpiry = donor.expiry.daysUntilExpiry;

        // Guardrail 1: Never recommend expired medicines
        if (daysToExpiry === null || daysToExpiry <= 0) {
          if (Number(dRec.quantity) > 0) {
            blockedCandidates.push({
              medicine: dRec.medicine,
              donorFacility: donor.facilityName,
              recipientFacility: recipient.facilityName,
              rule: 'Expired Batch Guardrail',
              reason: `Batch ${dRec.batch} at ${donor.facilityName} is expired (${daysToExpiry ?? 'invalid'} days). Excluded permanently to protect patient safety.`,
            });
          }
          continue;
        }

        // Guardrail 2: Must reach recipient before expiry with usable clinical window
        const usableOnArrival = daysToExpiry - transportDays;
        if (usableOnArrival < MIN_USABLE_DAYS_ON_ARRIVAL) {
          if (Number(dRec.quantity) > 0) {
            blockedCandidates.push({
              medicine: dRec.medicine,
              donorFacility: donor.facilityName,
              recipientFacility: recipient.facilityName,
              rule: 'Transit & Shelf-Life Guardrail',
              reason: `Batch ${dRec.batch} expires in ${daysToExpiry} days, while transport from ${donor.facilityName} to ${recipient.facilityName} takes ${transportDays} days (${round1(usableOnArrival)} days left on arrival, below ${MIN_USABLE_DAYS_ON_ARRIVAL}-day minimum).`,
            });
          }
          continue;
        }

        if (remainingNeed <= 0) continue;

        // Guardrail 3: Donor must retain >= safety stock AND 7-day operating buffer above safety stock
        const currentDonorStock = donorRemaining.get(dRec.id);
        const donorUsage = Number(dRec.dailyConsumption);
        const donorProtectedFloor = Math.max(
          Number(dRec.safetyStock),
          Math.ceil(Number(dRec.safetyStock) + donorUsage * DONOR_OPERATING_BUFFER_DAYS)
        );
        const safeSurplus = Math.floor(currentDonorStock - donorProtectedFloor);

        if (safeSurplus <= 0) {
          if (currentDonorStock > Number(dRec.safetyStock)) {
            blockedCandidates.push({
              medicine: dRec.medicine,
              donorFacility: donor.facilityName,
              recipientFacility: recipient.facilityName,
              rule: 'Donor Safety Buffer Guardrail',
              reason: `${donor.facilityName} holds ${currentDonorStock} ${dRec.unit} (safety stock ${dRec.safetyStock}, daily usage ${donorUsage}/day). Retaining a ${DONOR_OPERATING_BUFFER_DAYS}-day buffer requires ${donorProtectedFloor} ${dRec.unit}, leaving 0 safe surplus.`,
            });
          }
          continue;
        }

        // Cap by what recipient can safely consume before batch expires on arrival
        const maxConsumableBeforeExpiry =
          recipientUsage > 0 ? Math.floor(recipientUsage * usableOnArrival) : remainingNeed;

        const suggestedQty = Math.min(remainingNeed, safeSurplus, maxConsumableBeforeExpiry);
        if (suggestedQty <= 0) continue;

        const donorStockAfter = currentDonorStock - suggestedQty;
        // Explicit safety invariant check
        if (donorStockAfter < Number(dRec.safetyStock)) {
          continue;
        }

        const recipientStockAfter = effectiveRecipientQty + suggestedQty;
        const recipientDaysBefore = recipient.stockout.daysUntilStockout;
        const recipientDaysAfter =
          recipientUsage > 0 ? recipientStockAfter / recipientUsage : null;

        const recKey = `${dRec.id}__${rec.id}`;
        const status = rejectedMap[recKey] ? 'rejected' : 'pending';

        const expiryNote =
          daysToExpiry <= 30
            ? ` Also rescues short-dated stock expiring in ${daysToExpiry} days (${round1(usableOnArrival)} days usable after ${transportDays}d transit).`
            : ` Batch has ${daysToExpiry} days shelf life remaining (${round1(usableOnArrival)} days usable after ${transportDays}d transit).`;

        const reason = `${recipient.facilityName} faces ${recipient.stockout.riskLabel.toLowerCase()} (${effectiveRecipientQty} usable ${rec.unit} left, ~${recipientDaysBefore !== null ? round1(recipientDaysBefore) : 0} days coverage at ${recipientUsage}/day). ${donor.facilityName} holds a safe surplus above its protected floor (${donorProtectedFloor} ${dRec.unit}), keeping ${donorStockAfter} ${dRec.unit} (>= safety stock ${dRec.safetyStock}).${expiryNote}`;

        recommendations.push({
          key: recKey,
          donorRecordId: dRec.id,
          recipientRecordId: rec.id,
          donorFacilityId: dRec.facilityId,
          donorFacilityName: donor.facilityName,
          recipientFacilityId: rec.facilityId,
          recipientFacilityName: recipient.facilityName,
          medicine: rec.medicine,
          unit: rec.unit,
          batch: dRec.batch,
          donorStockBefore: currentDonorStock,
          donorSafetyStock: Number(dRec.safetyStock),
          donorStockAfter,
          recipientStockBefore: effectiveRecipientQty,
          recipientSafetyStock: Number(rec.safetyStock),
          recipientStockAfter,
          recipientDaysBefore,
          recipientDaysAfter,
          suggestedQty,
          transportDays,
          donorDaysToExpiry: daysToExpiry,
          usableDaysOnArrival: usableOnArrival,
          recipientSeverity: recipient.stockout.severityRank,
          status,
          reason,
        });

        // Deduct from remaining donor pool & recipient need only if pending (not rejected)
        if (status === 'pending') {
          donorRemaining.set(dRec.id, donorStockAfter);
          remainingNeed -= suggestedQty;
        }
      }
    }

    // Include approved historical demo transfers
    const approvedItems = approvedLog.map((entry) => ({
      ...entry,
      status: 'approved',
    }));

    return {
      pending: recommendations.filter((r) => r.status === 'pending'),
      rejected: recommendations.filter((r) => r.status === 'rejected'),
      approved: approvedItems,
      all: [...recommendations, ...approvedItems],
      blockedCandidates,
    };
  }

  /* ==========================================================================
     7. Intelligent Procurement Planning
     ========================================================================== */

  /**
   * Reorder Point = (Average Daily Consumption × Supplier Lead Time) + Safety Stock
   */
  function analyzeProcurement(records, facilities, coverageDays = 30, statusMap = {}, referenceDateISO = null) {
    const validCoverage = Number.isFinite(Number(coverageDays)) && Number(coverageDays) > 0 ? Number(coverageDays) : 30;

    // Track total non-expired stock per (facilityId, medicine) so quarantined expired batches don't double-order after replacement arrives
    const facilityUsableTotals = new Map();
    records.forEach((r) => {
      const qty = Number(r.quantity);
      const expDays = referenceDateISO ? diffDays(r.expiryDate, referenceDateISO) : 1;
      if (isFiniteNonNeg(qty) && (expDays === null || expDays > 0)) {
        const k = `${r.facilityId}__${r.medicine.toLowerCase()}`;
        facilityUsableTotals.set(k, (facilityUsableTotals.get(k) || 0) + qty);
      }
    });

    return records.map((rec) => {
      const facilityName = getFacilityName(rec.facilityId, facilities);
      const stockout = analyzeStockout(rec, facilities, referenceDateISO);
      const qty = Number(rec.quantity);
      const fmKey = `${rec.facilityId}__${rec.medicine.toLowerCase()}`;
      const usableQty = stockout.isExpiredStock
        ? (facilityUsableTotals.get(fmKey) || 0)
        : qty;
      const usage = Number(rec.dailyConsumption);
      const safety = Number(rec.safetyStock);
      const leadTime = Number(rec.leadTimeDays);

      if (!stockout.isValidData) {
        return {
          recordId: rec.id,
          medicine: rec.medicine,
          facilityId: rec.facilityId,
          facilityName,
          unit: rec.unit,
          currentStock: qty,
          dailyConsumption: usage,
          safetyStock: safety,
          leadTimeDays: leadTime,
          leadTimeDemand: 0,
          reorderPoint: 0,
          targetStock: 0,
          suggestedOrderQty: 0,
          needsProcurement: false,
          priority: 'data-issue',
          priorityLabel: 'Verify Data',
          priorityRank: 0,
          workflowStatus: statusMap[rec.id] || 'pending',
          reason: 'Cannot calculate procurement quantities until invalid inventory values are corrected.',
        };
      }

      const leadTimeDemand = usage * leadTime;
      const reorderPoint = Math.ceil(leadTimeDemand + safety);
      const targetStock = Math.ceil(usage * validCoverage + safety);
      const needsProcurement = usableQty <= reorderPoint;
      const suggestedOrderQty = needsProcurement ? Math.max(0, targetStock - usableQty) : 0;

      let priority = 'adequate';
      let priorityLabel = 'Adequate Stock';
      let priorityRank = 1;

      if (needsProcurement) {
        if (usableQty <= safety || (stockout.daysUntilStockout !== null && stockout.daysUntilStockout <= leadTime)) {
          priority = 'urgent';
          priorityLabel = 'Urgent';
          priorityRank = 4;
        } else if (stockout.daysUntilStockout !== null && stockout.daysUntilStockout <= leadTime + 5) {
          priority = 'high';
          priorityLabel = 'High';
          priorityRank = 3;
        } else {
          priority = 'standard';
          priorityLabel = 'Standard';
          priorityRank = 2;
        }
      }

      const workflowStatus = statusMap[rec.id] || 'pending';

      const targetPhrase = usage === 0
        ? `restores standby safety stock (${targetStock} ${rec.unit})`
        : `restores ${validCoverage}-day target coverage (${targetStock} ${rec.unit})`;

      const reason = stockout.isExpiredStock
        ? usableQty > reorderPoint
          ? `Expired batch (${qty} ${rec.unit}) is quarantined, while ${usableQty} usable ${rec.unit} are already active at ${facilityName} above reorder point (${reorderPoint} ${rec.unit}).`
          : `Existing batch (${qty} ${rec.unit}) is expired and quarantined (${usableQty} usable units vs reorder point ${reorderPoint} ${rec.unit}). Ordering ${suggestedOrderQty} ${rec.unit} provides replacement and ${targetPhrase}.`
        : needsProcurement
          ? `Current stock (${qty} ${rec.unit}) is at or below the reorder point of ${reorderPoint} ${rec.unit} (${round1(leadTimeDemand)} lead-time demand over ${leadTime}d + ${safety} safety stock). Ordering ${suggestedOrderQty} ${rec.unit} ${targetPhrase}.`
          : `Current stock (${qty} ${rec.unit}) exceeds the reorder point (${reorderPoint} ${rec.unit}) with sufficient buffer for the ${leadTime}-day supplier lead time.`;

      return {
        recordId: rec.id,
        medicine: rec.medicine,
        facilityId: rec.facilityId,
        facilityName,
        unit: rec.unit,
        currentStock: usableQty,
        dailyConsumption: usage,
        safetyStock: safety,
        leadTimeDays: leadTime,
        leadTimeDemand,
        reorderPoint,
        targetStock,
        suggestedOrderQty,
        needsProcurement,
        priority,
        priorityLabel,
        priorityRank,
        workflowStatus,
        reason,
      };
    });
  }

  /* ==========================================================================
     8. Consumption Trends & Decision Intelligence Centre
     ========================================================================== */

  function buildConsumptionTrend(records, medicineFilter = 'ALL', referenceDateISO) {
    const filtered =
      medicineFilter === 'ALL'
        ? records
        : records.filter((r) => r.medicine === medicineFilter);

    const baselineDaily = filtered.reduce((sum, r) => {
      const u = Number(r.dailyConsumption);
      return sum + (isFiniteNonNeg(u) ? u : 0);
    }, 0);

    // Deterministic daily clinic fluctuation factors across 14 historical + 7 projected days
    const histFactors = [0.91, 0.96, 1.04, 1.08, 0.98, 0.87, 0.84, 0.95, 1.03, 1.11, 1.06, 1.01, 0.92, 1.0];
    const points = [];

    for (let i = -13; i <= 7; i++) {
      const dateISO = addDaysISO(referenceDateISO, i);
      const isProjected = i > 0;
      const idx = i + 13;
      const value = isProjected
        ? Math.round(baselineDaily * (1 + i * 0.008) * 10) / 10
        : Math.round(baselineDaily * (histFactors[idx] ?? 1) * 10) / 10;

      points.push({
        dateISO,
        label: dateISO.slice(5),
        value,
        isProjected,
      });
    }

    return {
      baselineDaily,
      points,
    };
  }

  function buildDecisionIntelligence(analysis) {
    const { enrichedRecords, facilities, redistribution, procurement } = analysis;

    // 1. Highest-Risk Facilities
    const facilityRisk = facilities
      .map((fac) => {
        const items = enrichedRecords.filter((r) => r.facilityId === fac.id);
        const critical = items.filter((r) => r.stockout.riskLevel === 'critical');
        const high = items.filter((r) => r.stockout.riskLevel === 'high');
        const totalDeficit = items.reduce((s, r) => s + r.stockout.safetyDeficit, 0);
        const minDays = items.reduce((min, r) => {
          const d = r.stockout.daysUntilStockout;
          return d !== null && (min === null || d < min) ? d : min;
        }, null);
        return {
          facility: fac,
          criticalCount: critical.length,
          highCount: high.length,
          totalDeficit,
          minDays,
          score: critical.length * 10 + high.length * 4,
          affectedMeds: [...critical, ...high].map((r) => r.medicine),
        };
      })
      .filter((f) => f.score > 0)
      .sort((a, b) => b.score - a.score || (a.minDays ?? 999) - (b.minDays ?? 999));

    // 2. Most Urgently Required Medicines
    const medMap = new Map();
    enrichedRecords.forEach((r) => {
      if (r.stockout.riskLevel === 'critical' || r.stockout.riskLevel === 'high') {
        const existing = medMap.get(r.medicine) || {
          medicine: r.medicine,
          unit: r.unit,
          criticalFacilities: 0,
          highFacilities: 0,
          totalSafetyDeficit: 0,
          lowestDays: null,
          facilities: [],
        };
        if (r.stockout.riskLevel === 'critical') existing.criticalFacilities += 1;
        if (r.stockout.riskLevel === 'high') existing.highFacilities += 1;
        existing.totalSafetyDeficit += r.stockout.safetyDeficit;
        if (
          r.stockout.daysUntilStockout !== null &&
          (existing.lowestDays === null || r.stockout.daysUntilStockout < existing.lowestDays)
        ) {
          existing.lowestDays = r.stockout.daysUntilStockout;
        }
        existing.facilities.push(`${r.facilityName} (${r.stockout.daysUntilStockout !== null ? round1(r.stockout.daysUntilStockout) + 'd' : '0/day'})`);
        medMap.set(r.medicine, existing);
      }
    });
    const urgentMedicines = [...medMap.values()].sort(
      (a, b) => b.criticalFacilities - a.criticalFacilities || (a.lowestDays ?? 999) - (b.lowestDays ?? 999)
    );

    // 3. Available Safe Excess Inventory
    const excessInventory = enrichedRecords
      .map((r) => {
        const protectedFloor = Math.max(
          r.safetyStock,
          Math.ceil(r.safetyStock + r.dailyConsumption * DONOR_OPERATING_BUFFER_DAYS)
        );
        const safeSurplus = Math.floor(r.quantity - protectedFloor);
        return {
          ...r,
          protectedFloor,
          safeSurplus,
        };
      })
      .filter((r) => r.safeSurplus > 0 && !r.expiry.isExpired)
      .sort((a, b) => b.safeSurplus - a.safeSurplus);

    // 4. Expiry & Wastage Risk
    const expiryRisks = enrichedRecords
      .filter((r) => r.expiry.bucket === 'expired' || r.expiry.bucket === 'within-30' || r.expiry.bucket === 'within-60')
      .sort((a, b) => (a.expiry.daysUntilExpiry ?? -999) - (b.expiry.daysUntilExpiry ?? -999));

    // 5. Prioritised Redistribution Opportunities
    const topRedistributions = [...redistribution.pending].sort(
      (a, b) =>
        b.recipientSeverity - a.recipientSeverity ||
        a.donorDaysToExpiry - b.donorDaysToExpiry
    );

    // 6. First Procurement Actions
    const firstProcurements = procurement
      .filter((p) => p.needsProcurement && p.workflowStatus !== 'ordered')
      .sort((a, b) => b.priorityRank - a.priorityRank || a.currentStock - b.currentStock);

    return {
      facilityRisk,
      urgentMedicines,
      excessInventory,
      expiryRisks,
      topRedistributions,
      firstProcurements,
    };
  }

  /* ==========================================================================
     9. Full Network Analysis Aggregator
     ========================================================================== */

  function analyzeNetwork(state) {
    const refISO = state.referenceDateISO;
    const enrichedRecords = state.records.map((rec) => ({
      ...rec,
      facilityName: getFacilityName(rec.facilityId, FACILITIES),
      stockout: analyzeStockout(rec, FACILITIES, refISO),
      expiry: analyzeExpiry(rec, refISO),
    }));

    const redistribution = generateRedistributionPlan(
      state.records,
      FACILITIES,
      refISO,
      state.rejectedRedistributions || {},
      state.approvedRedistributions || []
    );

    const procurement = analyzeProcurement(
      state.records,
      FACILITIES,
      state.coverageDays || 30,
      state.procurementStatuses || {},
      refISO
    );

    const distinctMedicines = new Set(state.records.map((r) => r.medicine.trim().toLowerCase())).size;
    const criticalStockoutCount = enrichedRecords.filter((r) => r.stockout.riskLevel === 'critical').length;
    const highRiskCount = enrichedRecords.filter((r) => r.stockout.riskLevel === 'high').length;
    const mediumRiskCount = enrichedRecords.filter((r) => r.stockout.riskLevel === 'medium').length;
    const lowRiskCount = enrichedRecords.filter((r) => r.stockout.riskLevel === 'low').length;
    const dataIssueCount = enrichedRecords.filter((r) => r.stockout.riskLevel === 'data-issue').length;

    const expiringCount = enrichedRecords.filter(
      (r) => r.expiry.bucket === 'expired' || r.expiry.bucket === 'within-30' || r.expiry.bucket === 'within-60'
    ).length;
    const expiredCount = enrichedRecords.filter((r) => r.expiry.bucket === 'expired').length;
    const pendingProcurementCount = procurement.filter(
      (p) => p.needsProcurement && p.workflowStatus === 'pending'
    ).length;

    const summary = {
      distinctMedicines,
      totalRecords: enrichedRecords.length,
      totalFacilities: FACILITIES.length,
      criticalStockoutCount,
      highRiskCount,
      mediumRiskCount,
      lowRiskCount,
      dataIssueCount,
      expiringCount,
      expiredCount,
      redistributionOpportunitiesCount: redistribution.pending.length,
      redistributionSavableUnits: redistribution.pending.reduce((s, r) => s + r.suggestedQty, 0),
      pendingProcurementCount,
      totalNeedsProcurement: procurement.filter((p) => p.needsProcurement && p.workflowStatus !== 'ordered').length,
    };

    const intelligence = buildDecisionIntelligence({
      enrichedRecords,
      facilities: FACILITIES,
      redistribution,
      procurement,
    });

    return {
      referenceDateISO: refISO,
      facilities: FACILITIES,
      enrichedRecords,
      redistribution,
      procurement,
      summary,
      intelligence,
    };
  }

  /* ==========================================================================
     10. Browser State & Storage Controller
     ========================================================================== */

  const MediFlowEngine = {
    FACILITIES,
    MEDICINE_CATALOG,
    getTodayISO,
    parseISODate,
    addDaysISO,
    diffDays,
    getTransportDays,
    createInitialDataset,
    validateInventoryInput,
    analyzeStockout,
    analyzeExpiry,
    generateRedistributionPlan,
    analyzeProcurement,
    buildConsumptionTrend,
    buildDecisionIntelligence,
    analyzeNetwork,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = MediFlowEngine;
  }

  // Stop here when loaded inside Node test runner
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return;
  }

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function createFreshState() {
    const refISO = getTodayISO();
    return {
      referenceDateISO: refISO,
      coverageDays: 30,
      records: createInitialDataset(refISO),
      rejectedRedistributions: {},
      approvedRedistributions: [],
      procurementStatuses: {},
    };
  }

  function loadState() {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return createFreshState();
      const parsed = JSON.parse(raw);
      if (!parsed || !Array.isArray(parsed.records) || !parseISODate(parsed.referenceDateISO)) {
        return createFreshState();
      }
      return {
        referenceDateISO: parsed.referenceDateISO,
        coverageDays: Number(parsed.coverageDays) || 30,
        records: parsed.records,
        rejectedRedistributions: parsed.rejectedRedistributions || {},
        approvedRedistributions: Array.isArray(parsed.approvedRedistributions)
          ? parsed.approvedRedistributions
          : [],
        procurementStatuses: parsed.procurementStatuses || {},
      };
    } catch (_err) {
      return createFreshState();
    }
  }

  function saveState(state) {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (_err) {
      showToast('Warning: Unable to persist changes to localStorage.', 'warn');
    }
  }

  /* ==========================================================================
     11. UI State & Navigation
     ========================================================================== */

  const SECTION_META = {
    overview: {
      title: 'Overview Dashboard',
      subtitle: 'Predict shortages. Prevent waste. Save lives.',
    },
    inventory: {
      title: 'Medicine Inventory',
      subtitle: 'Facility-level stock visibility, search, sorting, and live updates',
    },
    stockout: {
      title: 'Predictive Stockout Intelligence',
      subtitle: 'Dynamic depletion runway factoring safety stock and supplier lead time',
    },
    expiry: {
      title: 'Expiry Intelligence',
      subtitle: 'Shelf-life monitoring, wastage risk estimation, and quarantine controls',
    },
    redistribution: {
      title: 'Smart Redistribution Engine',
      subtitle: 'Safe inter-facility transfer proposals with human-in-the-loop approval',
    },
    procurement: {
      title: 'Intelligent Procurement Planning',
      subtitle: 'Lead-time reorder point calculation and prioritised purchase orders',
    },
    intelligence: {
      title: 'Decision Intelligence Centre',
      subtitle: 'Explainable network-wide briefing derived from real-time inventory metrics',
    },
  };

  let appState = loadState();
  let currentSection = 'overview';

  const uiFilters = {
    invSearch: '',
    invFacility: 'all',
    invMedicine: 'all',
    invStatus: 'all',
    invSort: 'risk-desc',
    stockoutSearch: '',
    stockoutRisk: 'all',
    expiryBucket: 'all',
    redistStatus: 'all',
    procStatus: 'needs-action',
    trendMedicine: 'ALL',
  };

  function showToast(message, variant = 'info') {
    const container = document.getElementById('toast-container');
    if (!container) return;
    const toast = document.createElement('div');
    toast.className = `toast toast-${variant}`;
    toast.textContent = message;
    container.appendChild(toast);
    setTimeout(() => {
      toast.remove();
    }, 3600);
  }

  function badgeHtml(level, label) {
    const map = {
      critical: 'badge-critical',
      urgent: 'badge-critical',
      high: 'badge-high',
      medium: 'badge-medium',
      standard: 'badge-teal',
      low: 'badge-low',
      adequate: 'badge-low',
      approved: 'badge-low',
      ordered: 'badge-low',
      reviewed: 'badge-teal',
      pending: 'badge-medium',
      rejected: 'badge-neutral',
      'data-issue': 'badge-neutral',
    };
    const cls = map[level] || 'badge-neutral';
    return `<span class="badge ${cls}">${escapeHtml(label)}</span>`;
  }

  function navigateTo(sectionId, optionalFilterPatch = null) {
    if (!SECTION_META[sectionId]) return;
    currentSection = sectionId;

    if (optionalFilterPatch) {
      Object.assign(uiFilters, optionalFilterPatch);
      syncFilterControlsFromState();
    }

    document.querySelectorAll('.view-section').forEach((sec) => {
      const isMatch = sec.id === `section-${sectionId}`;
      sec.hidden = !isMatch;
      sec.classList.toggle('is-active', isMatch);
    });

    document.querySelectorAll('.nav-item').forEach((btn) => {
      const active = btn.dataset.section === sectionId;
      btn.classList.toggle('is-active', active);
      if (active) {
        btn.setAttribute('aria-current', 'page');
      } else {
        btn.removeAttribute('aria-current');
      }
    });

    const meta = SECTION_META[sectionId];
    document.getElementById('page-title').textContent = meta.title;
    document.getElementById('page-subtitle').textContent = meta.subtitle;

    closeMobileSidebar();
    renderAll();
  }

  function openMobileSidebar() {
    document.getElementById('sidebar').classList.add('is-open');
    document.getElementById('sidebar-backdrop').hidden = false;
  }

  function closeMobileSidebar() {
    document.getElementById('sidebar').classList.remove('is-open');
    document.getElementById('sidebar-backdrop').hidden = true;
  }

  function syncFilterControlsFromState() {
    const elMap = {
      'inv-search': 'invSearch',
      'inv-filter-facility': 'invFacility',
      'inv-filter-medicine': 'invMedicine',
      'inv-filter-status': 'invStatus',
      'inv-sort': 'invSort',
      'stockout-search': 'stockoutSearch',
      'stockout-filter-risk': 'stockoutRisk',
      'expiry-filter-bucket': 'expiryBucket',
      'redist-filter-status': 'redistStatus',
      'proc-filter-status': 'procStatus',
      'trend-medicine-select': 'trendMedicine',
    };
    Object.entries(elMap).forEach(([id, key]) => {
      const el = document.getElementById(id);
      if (el && el.value !== uiFilters[key]) {
        el.value = uiFilters[key];
      }
    });
  }

  /* ==========================================================================
     12. Section Renderers
     ========================================================================== */

  function renderAll() {
    const analysis = analyzeNetwork(appState);
    renderShellBadgesAndDropdowns(analysis);
    renderOverview(analysis);
    renderInventory(analysis);
    renderStockout(analysis);
    renderExpiry(analysis);
    renderRedistribution(analysis);
    renderProcurement(analysis);
    renderDecisionCentre(analysis);
  }

  function renderShellBadgesAndDropdowns(analysis) {
    const { summary, referenceDateISO, enrichedRecords } = analysis;
    document.getElementById('topbar-ref-date').textContent = referenceDateISO;
    document.getElementById('sidebar-date-display').textContent = `Ref Date: ${referenceDateISO}`;

    document.getElementById('nav-badge-inventory').textContent = summary.totalRecords;
    document.getElementById('nav-badge-stockout').textContent = summary.criticalStockoutCount;
    document.getElementById('nav-badge-expiry').textContent = summary.expiringCount;
    document.getElementById('nav-badge-redistribution').textContent = summary.redistributionOpportunitiesCount;
    document.getElementById('nav-badge-procurement').textContent = summary.totalNeedsProcurement;

    // Populate Inventory Facility Filter
    const facSel = document.getElementById('inv-filter-facility');
    const prevFac = uiFilters.invFacility;
    facSel.innerHTML =
      '<option value="all">All Facilities</option>' +
      FACILITIES.map((f) => `<option value="${escapeHtml(f.id)}">${escapeHtml(f.name)}</option>`).join('');
    facSel.value = prevFac;

    // Populate Medicine Filters & Datalist
    const medNames = [...new Set(enrichedRecords.map((r) => r.medicine))].sort();
    if (uiFilters.invMedicine !== 'all' && !medNames.includes(uiFilters.invMedicine)) {
      uiFilters.invMedicine = 'all';
    }
    if (uiFilters.trendMedicine !== 'ALL' && !medNames.includes(uiFilters.trendMedicine)) {
      uiFilters.trendMedicine = 'ALL';
    }
    const medSel = document.getElementById('inv-filter-medicine');
    medSel.innerHTML =
      '<option value="all">All Medicines</option>' +
      medNames.map((m) => `<option value="${escapeHtml(m)}">${escapeHtml(m)}</option>`).join('');
    medSel.value = uiFilters.invMedicine;

    const trendSel = document.getElementById('trend-medicine-select');
    trendSel.innerHTML =
      '<option value="ALL">All Essential Medicines</option>' +
      medNames.map((m) => `<option value="${escapeHtml(m)}">${escapeHtml(m)}</option>`).join('');
    trendSel.value = uiFilters.trendMedicine;

    const datalist = document.getElementById('medicine-suggestions');
    const allSuggest = [...new Set([...MEDICINE_CATALOG.map((m) => m.name), ...medNames])].sort();
    datalist.innerHTML = allSuggest.map((m) => `<option value="${escapeHtml(m)}"></option>`).join('');

    const formFac = document.getElementById('form-facility');
    const prevFormFac = formFac.value;
    formFac.innerHTML =
      '<option value="">Select facility...</option>' +
      FACILITIES.map((f) => `<option value="${escapeHtml(f.id)}">${escapeHtml(f.name)}</option>`).join('');
    if (prevFormFac) formFac.value = prevFormFac;

    const covSel = document.getElementById('procurement-coverage-select');
    covSel.value = String(appState.coverageDays || 30);
  }

  function renderOverview(analysis) {
    const { summary, enrichedRecords, redistribution, procurement, facilities, referenceDateISO } = analysis;

    // KPI Cards
    const kpiHtml = [
      {
        label: 'Medicines Tracked',
        value: summary.distinctMedicines,
        foot: `${summary.totalRecords} facility stock records`,
        accent: 'accent-navy',
        goto: 'inventory',
      },
      {
        label: 'Healthcare Facilities',
        value: summary.totalFacilities,
        foot: 'Active last-mile network nodes',
        accent: 'accent-teal',
        goto: 'inventory',
      },
      {
        label: 'Critical Stockout Risk',
        value: summary.criticalStockoutCount,
        foot: `${summary.highRiskCount} additional high-risk items`,
        accent: 'accent-coral',
        goto: 'stockout',
      },
      {
        label: 'Expiry & Shelf-Life Alerts',
        value: summary.expiringCount,
        foot: `${summary.expiringCount - summary.expiredCount} expiring <=60d, ${summary.expiredCount} expired`,
        accent: 'accent-amber',
        goto: 'expiry',
      },
      {
        label: 'Redistribution Opps',
        value: summary.redistributionOpportunitiesCount,
        foot: `${formatNumber(summary.redistributionSavableUnits)} safe units transferable`,
        accent: 'accent-mint',
        goto: 'redistribution',
      },
      {
        label: 'Pending Procurement',
        value: summary.pendingProcurementCount,
        foot: `${summary.totalNeedsProcurement} total orders below ROP`,
        accent: 'accent-teal',
        goto: 'procurement',
      },
    ]
      .map(
        (k) => `
      <div class="kpi-card ${k.accent}" data-goto="${k.goto}" role="button" tabindex="0">
        <div class="kpi-top">
          <span class="kpi-label">${escapeHtml(k.label)}</span>
        </div>
        <div class="kpi-value">${escapeHtml(k.value)}</div>
        <div class="kpi-foot">${escapeHtml(k.foot)}</div>
      </div>`
      )
      .join('');
    document.getElementById('overview-kpis').innerHTML = kpiHtml;

    // Inventory Health & Stockout Risk Distribution
    const total = Math.max(1, summary.totalRecords);
    const pct = (count) => Math.round((count / total) * 100);
    const riskRows = [
      { key: 'critical', label: 'Critical Risk', count: summary.criticalStockoutCount, dot: 'dot-critical', color: 'var(--coral)' },
      { key: 'high', label: 'High Risk', count: summary.highRiskCount, dot: 'dot-high', color: '#E98B5A' },
      { key: 'medium', label: 'Medium Risk', count: summary.mediumRiskCount, dot: 'dot-medium', color: 'var(--amber)' },
      { key: 'low', label: 'Healthy (Low)', count: summary.lowRiskCount, dot: 'dot-low', color: 'var(--mint)' },
    ];

    const totalUnits = enrichedRecords.reduce((s, r) => s + (isFiniteNonNeg(Number(r.quantity)) ? Number(r.quantity) : 0), 0);
    const healthyPct = pct(summary.lowRiskCount);

    document.getElementById('overview-health-panel').innerHTML = `
      <div class="segmented-bar" aria-label="Inventory health distribution">
        <div class="seg seg-critical" style="width:${(summary.criticalStockoutCount / total) * 100}%" title="Critical: ${summary.criticalStockoutCount}"></div>
        <div class="seg seg-high" style="width:${(summary.highRiskCount / total) * 100}%" title="High: ${summary.highRiskCount}"></div>
        <div class="seg seg-medium" style="width:${(summary.mediumRiskCount / total) * 100}%" title="Medium: ${summary.mediumRiskCount}"></div>
        <div class="seg seg-low" style="width:${(summary.lowRiskCount / total) * 100}%" title="Low: ${summary.lowRiskCount}"></div>
        <div class="seg seg-neutral" style="width:${(summary.dataIssueCount / total) * 100}%" title="Data Review: ${summary.dataIssueCount}"></div>
      </div>
      <div class="risk-bars">
        ${riskRows
          .map(
            (row) => `
          <div class="risk-bar-row" data-risk-jump="${row.key}" role="button" tabindex="0" title="View ${row.label} items">
            <div class="risk-bar-label"><span class="dot ${row.dot}"></span>${escapeHtml(row.label)}</div>
            <div class="bar-track"><div class="bar-fill" style="width:${(row.count / total) * 100}%; background:${row.color};"></div></div>
            <div class="risk-bar-count">${row.count} (${pct(row.count)}%)</div>
          </div>`
          )
          .join('')}
      </div>
      <div class="health-summary-strip">
        <div class="strip-item">
          <div class="strip-val">${healthyPct}%</div>
          <div class="strip-lbl">Healthy Stock Rate</div>
        </div>
        <div class="strip-item">
          <div class="strip-val">${formatNumber(totalUnits)}</div>
          <div class="strip-lbl">Total Units on Hand</div>
        </div>
        <div class="strip-item">
          <div class="strip-val">${redistribution.approved.length}</div>
          <div class="strip-lbl">Transfers Approved</div>
        </div>
      </div>
    `;

    // Consumption Trend SVG Chart
    renderConsumptionChart(appState.records, uiFilters.trendMedicine, referenceDateISO);

    // Recent Alerts
    const alerts = [
      ...enrichedRecords
        .filter((r) => r.stockout.riskLevel === 'critical' || r.stockout.riskLevel === 'high')
        .map((r) => ({
          sortWeight: r.stockout.riskLevel === 'critical' ? 10 : 6,
          title: `${r.medicine} — ${r.facilityName}`,
          badge: badgeHtml(r.stockout.riskLevel, r.stockout.riskLabel),
          desc: r.stockout.explanation,
          goto: 'stockout',
        })),
      ...enrichedRecords
        .filter((r) => r.expiry.bucket === 'expired' || r.expiry.bucket === 'within-30')
        .map((r) => ({
          sortWeight: r.expiry.bucket === 'expired' ? 9 : 7,
          title: `Expiry Alert: ${r.medicine} (${r.batch}) — ${r.facilityName}`,
          badge: badgeHtml(r.expiry.bucket === 'expired' ? 'critical' : 'high', r.expiry.bucketLabel),
          desc: `${r.quantity} ${r.unit} (${r.expiry.wastageRiskLabel}). ${r.expiry.safeAction}`,
          goto: 'expiry',
        })),
    ]
      .sort((a, b) => b.sortWeight - a.sortWeight)
      .slice(0, 5);

    document.getElementById('overview-recent-alerts').innerHTML = alerts.length
      ? alerts
          .map(
            (a) => `
          <div class="feed-item">
            <div>
              <div class="feed-item-title">${escapeHtml(a.title)} ${a.badge}</div>
              <div class="feed-item-desc">${escapeHtml(a.desc)}</div>
            </div>
            <button type="button" class="btn btn-secondary btn-sm" data-goto="${a.goto}">Review</button>
          </div>`
          )
          .join('')
      : '<div class="empty-state">No critical stockout or expiry alerts at this time.</div>';

    // Priority Actions
    const actions = [
      ...redistribution.pending.slice(0, 3).map((r) => ({
        title: `Transfer ${r.suggestedQty} ${r.unit} of ${r.medicine}`,
        badge: badgeHtml('standard', `Transit ${r.transportDays}d`),
        desc: `${r.donorFacilityName} -> ${r.recipientFacilityName}. Donor keeps ${r.donorStockAfter} ${r.unit} (>= safety ${r.donorSafetyStock}).`,
        goto: 'redistribution',
        btnLabel: 'Approve / Review',
      })),
      ...procurement
        .filter((p) => p.needsProcurement && p.workflowStatus === 'pending')
        .sort((a, b) => b.priorityRank - a.priorityRank)
        .slice(0, 3)
        .map((p) => ({
          title: `Order ${p.suggestedOrderQty} ${p.unit} of ${p.medicine}`,
          badge: badgeHtml(p.priority, `${p.priorityLabel} PO`),
          desc: `${p.facilityName}: ${p.currentStock} on hand vs reorder point ${p.reorderPoint} (${p.leadTimeDays}d lead time).`,
          goto: 'procurement',
          btnLabel: 'Open PO',
        })),
    ].slice(0, 5);

    document.getElementById('overview-priority-actions').innerHTML = actions.length
      ? actions
          .map(
            (act) => `
          <div class="feed-item">
            <div>
              <div class="feed-item-title">${escapeHtml(act.title)} ${act.badge}</div>
              <div class="feed-item-desc">${escapeHtml(act.desc)}</div>
            </div>
            <button type="button" class="btn btn-primary btn-sm" data-goto="${act.goto}">${escapeHtml(act.btnLabel)}</button>
          </div>`
          )
          .join('')
      : '<div class="empty-state">All priority transfers and procurement orders are addressed.</div>';

    // Facility Summary Table
    document.getElementById('overview-facility-tbody').innerHTML = facilities
      .map((fac) => {
        const items = enrichedRecords.filter((r) => r.facilityId === fac.id);
        const units = items.reduce((s, r) => s + Number(r.quantity || 0), 0);
        const critHigh = items.filter((r) => r.stockout.riskLevel === 'critical' || r.stockout.riskLevel === 'high').length;
        const critOnly = items.filter((r) => r.stockout.riskLevel === 'critical').length;
        const expRisk = items.filter(
          (r) => r.expiry.bucket === 'expired' || r.expiry.bucket === 'within-30' || r.expiry.bucket === 'within-60'
        ).length;

        let healthBadge = badgeHtml('low', 'Stable');
        if (critOnly > 0) healthBadge = badgeHtml('critical', 'Critical Exposure');
        else if (critHigh > 0 || expRisk > 0) healthBadge = badgeHtml('medium', 'Needs Attention');

        return `
          <tr>
            <td class="cell-primary">${escapeHtml(fac.name)}</td>
            <td><span class="cell-sub">${escapeHtml(fac.type)} &bull; ${escapeHtml(fac.zone)}</span></td>
            <td class="num">${items.length}</td>
            <td class="num">${formatNumber(units)}</td>
            <td class="num">${critHigh}</td>
            <td class="num">${expRisk}</td>
            <td>${healthBadge}</td>
          </tr>`;
      })
      .join('');
  }

  function renderConsumptionChart(records, medicineFilter, referenceDateISO) {
    const container = document.getElementById('consumption-chart-wrap');
    const trend = buildConsumptionTrend(records, medicineFilter, referenceDateISO);
    const pts = trend.points;
    if (!pts.length) {
      container.innerHTML = '<div class="empty-state">No consumption data available.</div>';
      return;
    }

    const W = 560;
    const H = 220;
    const pad = { top: 18, right: 16, bottom: 32, left: 44 };
    const plotW = W - pad.left - pad.right;
    const plotH = H - pad.top - pad.bottom;

    const maxVal = Math.max(10, ...pts.map((p) => p.value)) * 1.15;
    const xAt = (idx) => pad.left + (idx / (pts.length - 1)) * plotW;
    const yAt = (val) => pad.top + plotH - (val / maxVal) * plotH;

    const histPts = pts.slice(0, 14);
    const projPts = pts.slice(13); // connects from today (idx 13) into +7d forecast

    const toPath = (arr, startIdx) =>
      arr
        .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${xAt(startIdx + idx).toFixed(1)} ${yAt(p.value).toFixed(1)}`)
        .join(' ');

    const histPath = toPath(histPts, 0);
    const projPath = toPath(projPts, 13);
    const areaPath = `${histPath} L ${xAt(13).toFixed(1)} ${(pad.top + plotH).toFixed(1)} L ${xAt(0).toFixed(1)} ${(pad.top + plotH).toFixed(1)} Z`;

    const gridTicks = [0, 0.25, 0.5, 0.75, 1].map((ratio) => {
      const val = Math.round(maxVal * ratio);
      const y = yAt(val).toFixed(1);
      return `
        <line x1="${pad.left}" y1="${y}" x2="${W - pad.right}" y2="${y}" stroke="#EBF0F5" stroke-width="1" />
        <text x="${pad.left - 8}" y="${Number(y) + 4}" text-anchor="end" font-size="10" fill="#627D98">${val}</text>`;
    });

    const xLabels = [0, 6, 13, 20].map((idx) => {
      const p = pts[idx];
      return `<text x="${xAt(idx).toFixed(1)}" y="${H - 8}" text-anchor="middle" font-size="10" fill="#627D98">${escapeHtml(p.label)}${idx === 13 ? ' (Today)' : ''}</text>`;
    });

    const dots = pts
      .map(
        (p, idx) => `
        <circle
          class="chart-point"
          tabindex="0"
          role="img"
          aria-label="${escapeHtml(p.dateISO)} (${p.isProjected ? 'Projected' : 'Historical'}): ${p.value} units per day"
          cx="${xAt(idx).toFixed(1)}"
          cy="${yAt(p.value).toFixed(1)}"
          r="3.8"
          fill="${p.isProjected ? '#F0B44D' : '#087E8B'}"
          stroke="#FFFFFF"
          stroke-width="1.5"
          data-date="${escapeHtml(p.dateISO)}"
          data-val="${p.value}"
          data-kind="${p.isProjected ? 'Projected' : 'Historical'}"
        />`
      )
      .join('');

    container.innerHTML = `
      <svg class="chart-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Medicine consumption trend chart">
        <defs>
          <linearGradient id="mfAreaGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#087E8B" stop-opacity="0.18" />
            <stop offset="100%" stop-color="#087E8B" stop-opacity="0.01" />
          </linearGradient>
        </defs>
        ${gridTicks.join('')}
        <line x1="${xAt(13).toFixed(1)}" y1="${pad.top}" x2="${xAt(13).toFixed(1)}" y2="${pad.top + plotH}" stroke="#BCCCDC" stroke-dasharray="3 3" />
        <path d="${areaPath}" fill="url(#mfAreaGrad)" />
        <path d="${histPath}" fill="none" stroke="#087E8B" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" />
        <path d="${projPath}" fill="none" stroke="#F0B44D" stroke-width="2.4" stroke-dasharray="5 4" stroke-linecap="round" />
        ${xLabels.join('')}
        ${dots}
      </svg>
      <div class="chart-tooltip" id="chart-tooltip" hidden></div>
      <div class="chart-legend">
        <div class="legend-items">
          <span class="legend-item"><span class="legend-line legend-line-solid"></span>14-Day Simulated Usage</span>
          <span class="legend-item"><span class="legend-line legend-line-dashed"></span>7-Day Baseline Projection</span>
        </div>
        <span>Current baseline: <strong>${round1(trend.baselineDaily)} units/day</strong></span>
      </div>
    `;

    const tooltip = document.getElementById('chart-tooltip');
    const showPointTooltip = (pt) => {
      const rect = container.getBoundingClientRect();
      const ptRect = pt.getBoundingClientRect();
      tooltip.textContent = `${pt.dataset.date} (${pt.dataset.kind}): ${pt.dataset.val} units/day`;
      tooltip.style.left = `${ptRect.left - rect.left + ptRect.width / 2}px`;
      tooltip.style.top = `${ptRect.top - rect.top}px`;
      tooltip.hidden = false;
    };
    const hidePointTooltip = () => {
      tooltip.hidden = true;
    };
    container.querySelectorAll('.chart-point').forEach((pt) => {
      pt.addEventListener('mouseenter', () => showPointTooltip(pt));
      pt.addEventListener('focus', () => showPointTooltip(pt));
      pt.addEventListener('mouseleave', hidePointTooltip);
      pt.addEventListener('blur', hidePointTooltip);
    });
  }

  function renderInventory(analysis) {
    const query = uiFilters.invSearch.trim().toLowerCase();
    let rows = analysis.enrichedRecords.filter((r) => {
      if (uiFilters.invFacility !== 'all' && r.facilityId !== uiFilters.invFacility) return false;
      if (uiFilters.invMedicine !== 'all' && r.medicine !== uiFilters.invMedicine) return false;
      if (uiFilters.invStatus === 'expiring') {
        if (r.expiry.bucket !== 'within-30' && r.expiry.bucket !== 'within-60') return false;
      } else if (uiFilters.invStatus === 'expired') {
        if (r.expiry.bucket !== 'expired') return false;
      } else if (uiFilters.invStatus !== 'all' && r.stockout.riskLevel !== uiFilters.invStatus) {
        return false;
      }
      if (query) {
        const hay = `${r.medicine} ${r.category} ${r.facilityName} ${r.batch}`.toLowerCase();
        if (!hay.includes(query)) return false;
      }
      return true;
    });

    const sortKey = uiFilters.invSort;
    rows = [...rows].sort((a, b) => {
      switch (sortKey) {
        case 'medicine-asc':
          return a.medicine.localeCompare(b.medicine);
        case 'facility-asc':
          return a.facilityName.localeCompare(b.facilityName);
        case 'qty-asc':
          return Number(a.quantity) - Number(b.quantity);
        case 'qty-desc':
          return Number(b.quantity) - Number(a.quantity);
        case 'consumption-desc':
          return Number(b.dailyConsumption) - Number(a.dailyConsumption);
        case 'expiry-asc':
          return (a.expiry.daysUntilExpiry ?? 99999) - (b.expiry.daysUntilExpiry ?? 99999);
        case 'leadtime-desc':
          return Number(b.leadTimeDays) - Number(a.leadTimeDays);
        case 'risk-desc':
        default:
          return b.stockout.severityRank - a.stockout.severityRank || (a.stockout.daysUntilStockout ?? 999) - (b.stockout.daysUntilStockout ?? 999);
      }
    });

    document.getElementById('inv-results-meta').textContent = `Showing ${rows.length} of ${analysis.enrichedRecords.length} facility-medicine records`;

    const tbody = document.getElementById('inventory-tbody');
    if (!rows.length) {
      tbody.innerHTML = '<tr><td colspan="10"><div class="empty-state">No inventory records match the selected filters.</div></td></tr>';
      return;
    }

    tbody.innerHTML = rows
      .map((r) => {
        const expDaysText =
          r.expiry.daysUntilExpiry === null
            ? 'Invalid'
            : r.expiry.daysUntilExpiry <= 0
              ? `Expired (${Math.abs(r.expiry.daysUntilExpiry)}d ago)`
              : `${r.expiry.daysUntilExpiry}d left`;

        const expiryBadge =
          r.expiry.bucket === 'expired'
            ? badgeHtml('critical', 'Expired')
            : r.expiry.bucket === 'within-30'
              ? badgeHtml('high', 'Exp ≤30d')
              : '';

        return `
          <tr>
            <td>
              <div class="cell-primary">${escapeHtml(r.medicine)}</div>
              <div class="cell-sub">Batch ${escapeHtml(r.batch)} &bull; ${escapeHtml(r.unit)}</div>
            </td>
            <td>${escapeHtml(r.category)}</td>
            <td>${escapeHtml(r.facilityName)}</td>
            <td class="num"><strong>${formatNumber(r.quantity)}</strong> ${escapeHtml(r.unit)}</td>
            <td class="num">${r.dailyConsumption}/day</td>
            <td class="num">${formatNumber(r.safetyStock)}</td>
            <td>
              <div>${escapeHtml(r.expiryDate)}</div>
              <div class="cell-sub">${escapeHtml(expDaysText)}</div>
            </td>
            <td class="num">${r.leadTimeDays} days</td>
            <td>
              <div style="display:flex; flex-direction:column; gap:4px; align-items:flex-start;">
                ${badgeHtml(r.stockout.riskLevel, r.stockout.riskLabel)}
                ${expiryBadge}
              </div>
            </td>
            <td>
              <button type="button" class="btn btn-secondary btn-sm" data-edit-id="${escapeHtml(r.id)}">Edit</button>
            </td>
          </tr>`;
      })
      .join('');
  }

  function renderStockout(analysis) {
    const { summary, enrichedRecords } = analysis;
    document.getElementById('stockout-summary-cards').innerHTML = `
      <div class="mini-kpi">
        <div class="mini-kpi-label">Critical Risk (&le;3d or &le;Safety)</div>
        <div class="mini-kpi-value" style="color:var(--coral-text);">${summary.criticalStockoutCount}</div>
        <div class="mini-kpi-sub">Immediate action required</div>
      </div>
      <div class="mini-kpi">
        <div class="mini-kpi-label">High Risk (&le;7d or &le;Lead Time)</div>
        <div class="mini-kpi-value" style="color:#9C4221;">${summary.highRiskCount}</div>
        <div class="mini-kpi-sub">Expedite transfer or PO</div>
      </div>
      <div class="mini-kpi">
        <div class="mini-kpi-label">Medium Risk (&le;14d)</div>
        <div class="mini-kpi-value" style="color:var(--amber-text);">${summary.mediumRiskCount}</div>
        <div class="mini-kpi-sub">Monitor replenishment window</div>
      </div>
      <div class="mini-kpi">
        <div class="mini-kpi-label">Healthy Stock (&gt;14d)</div>
        <div class="mini-kpi-value" style="color:var(--mint-text);">${summary.lowRiskCount}</div>
        <div class="mini-kpi-sub">Above safety &amp; lead-time buffer</div>
      </div>
    `;

    const query = uiFilters.stockoutSearch.trim().toLowerCase();
    const rows = enrichedRecords
      .filter((r) => {
        if (uiFilters.stockoutRisk !== 'all') {
          if (uiFilters.stockoutRisk === 'data-issue') {
            if (!r.stockout.hasZeroConsumption && r.stockout.isValidData) return false;
          } else if (r.stockout.riskLevel !== uiFilters.stockoutRisk) {
            return false;
          }
        }
        if (query) {
          const hay = `${r.medicine} ${r.facilityName}`.toLowerCase();
          if (!hay.includes(query)) return false;
        }
        return true;
      })
      .sort((a, b) => b.stockout.severityRank - a.stockout.severityRank || (a.stockout.daysUntilStockout ?? 999) - (b.stockout.daysUntilStockout ?? 999));

    const tbody = document.getElementById('stockout-tbody');
    if (!rows.length) {
      tbody.innerHTML = '<tr><td colspan="8"><div class="empty-state">No records match this stockout filter.</div></td></tr>';
      return;
    }

    tbody.innerHTML = rows
      .map((r) => {
        const s = r.stockout;
        const daysLabel = s.hasZeroConsumption
          ? r.quantity === 0
            ? '0.0 days'
            : 'N/A (0/day)'
          : s.daysUntilStockout !== null
            ? `${round1(s.daysUntilStockout).toFixed(1)} days`
            : 'Invalid';

        const safetySub =
          s.daysAboveSafety !== null
            ? s.daysAboveSafety <= 0
              ? `Safety breached (-${s.safetyDeficit})`
              : `${round1(s.daysAboveSafety).toFixed(1)}d above safety`
            : `Safety: ${r.safetyStock}`;

        return `
          <tr>
            <td class="cell-primary">${escapeHtml(r.medicine)}</td>
            <td>${escapeHtml(r.facilityName)}</td>
            <td class="num">${formatNumber(r.quantity)} ${escapeHtml(r.unit)}</td>
            <td class="num">${r.dailyConsumption}/day</td>
            <td class="num">${formatNumber(r.safetyStock)}</td>
            <td class="num">
              <div class="cell-primary">${escapeHtml(daysLabel)}</div>
              <div class="cell-sub">${escapeHtml(safetySub)}</div>
            </td>
            <td>${badgeHtml(s.riskLevel, s.riskLabel)}</td>
            <td>
              <div class="cell-primary" style="font-size:12.5px;">${escapeHtml(s.recommendedAction)}</div>
              <div class="explanation-text">${escapeHtml(s.explanation)}</div>
            </td>
          </tr>`;
      })
      .join('');
  }

  function renderExpiry(analysis) {
    const records = analysis.enrichedRecords;
    const expired = records.filter((r) => r.expiry.bucket === 'expired');
    const exp30 = records.filter((r) => r.expiry.bucket === 'within-30');
    const exp60 = records.filter((r) => r.expiry.bucket === 'within-60');
    const safe = records.filter((r) => r.expiry.bucket === 'safe');

    document.getElementById('expiry-summary-cards').innerHTML = `
      <div class="mini-kpi">
        <div class="mini-kpi-label">Already Expired</div>
        <div class="mini-kpi-value" style="color:var(--coral-text);">${expired.length}</div>
        <div class="mini-kpi-sub">Quarantine &amp; never distribute</div>
      </div>
      <div class="mini-kpi">
        <div class="mini-kpi-label">Expiring Within 30 Days</div>
        <div class="mini-kpi-value" style="color:#9C4221;">${exp30.length}</div>
        <div class="mini-kpi-sub">Urgent FEFO / safe transfer</div>
      </div>
      <div class="mini-kpi">
        <div class="mini-kpi-label">Expiring Within 60 Days</div>
        <div class="mini-kpi-value" style="color:var(--amber-text);">${exp60.length}</div>
        <div class="mini-kpi-sub">Monitor &amp; rotate</div>
      </div>
      <div class="mini-kpi">
        <div class="mini-kpi-label">Sufficient Shelf Life (&gt;60d)</div>
        <div class="mini-kpi-value" style="color:var(--mint-text);">${safe.length}</div>
        <div class="mini-kpi-sub">Normal shelf-life margin</div>
      </div>
    `;

    const rows = records
      .filter((r) => {
        if (uiFilters.expiryBucket === 'expired') return r.expiry.bucket === 'expired';
        if (uiFilters.expiryBucket === '30d') return r.expiry.bucket === 'within-30';
        if (uiFilters.expiryBucket === '60d') return r.expiry.bucket === 'within-60';
        if (uiFilters.expiryBucket === 'safe') return r.expiry.bucket === 'safe';
        return true;
      })
      .sort((a, b) => (a.expiry.daysUntilExpiry ?? -9999) - (b.expiry.daysUntilExpiry ?? -9999));

    const tbody = document.getElementById('expiry-tbody');
    if (!rows.length) {
      tbody.innerHTML = '<tr><td colspan="7"><div class="empty-state">No batches in this expiry window.</div></td></tr>';
      return;
    }

    tbody.innerHTML = rows
      .map((r) => {
        const e = r.expiry;
        const bucketBadge =
          e.bucket === 'expired'
            ? badgeHtml('critical', 'Already Expired')
            : e.bucket === 'within-30'
              ? badgeHtml('high', 'Within 30 Days')
              : e.bucket === 'within-60'
                ? badgeHtml('medium', 'Within 60 Days')
                : badgeHtml('low', 'Sufficient Time');

        const daysText =
          e.daysUntilExpiry === null
            ? 'Invalid'
            : e.daysUntilExpiry <= 0
              ? `${e.daysUntilExpiry} days (Expired)`
              : `${e.daysUntilExpiry} days`;

        return `
          <tr>
            <td>
              <div class="cell-primary">${escapeHtml(r.medicine)}</div>
              <div class="cell-sub">Batch ${escapeHtml(r.batch)}</div>
            </td>
            <td>${escapeHtml(r.facilityName)}</td>
            <td class="num">${formatNumber(r.quantity)} ${escapeHtml(r.unit)}</td>
            <td>${escapeHtml(r.expiryDate)}</td>
            <td class="num">
              <div class="cell-primary">${escapeHtml(daysText)}</div>
              <div style="margin-top:4px;">${bucketBadge}</div>
            </td>
            <td>
              ${badgeHtml(e.wastageRiskLevel, e.wastageRiskLabel)}
              <div class="cell-sub">Projected consumption before expiry: ${formatNumber(e.projectedConsumableUnits)} ${escapeHtml(r.unit)}</div>
            </td>
            <td class="explanation-text">${escapeHtml(e.safeAction)}</td>
          </tr>`;
      })
      .join('');
  }

  function renderRedistribution(analysis) {
    const { pending, approved, rejected, all, blockedCandidates } = analysis.redistribution;
    const savable = pending.reduce((s, r) => s + r.suggestedQty, 0);

    document.getElementById('redistribution-summary-cards').innerHTML = `
      <div class="mini-kpi">
        <div class="mini-kpi-label">Pending Safe Proposals</div>
        <div class="mini-kpi-value" style="color:var(--teal);">${pending.length}</div>
        <div class="mini-kpi-sub">Require authorised human approval</div>
      </div>
      <div class="mini-kpi">
        <div class="mini-kpi-label">Units Safely Transferable</div>
        <div class="mini-kpi-value">${formatNumber(savable)}</div>
        <div class="mini-kpi-sub">Donor safety stock strictly preserved</div>
      </div>
      <div class="mini-kpi">
        <div class="mini-kpi-label">Approved Transfers (Demo)</div>
        <div class="mini-kpi-value" style="color:var(--mint-text);">${approved.length}</div>
        <div class="mini-kpi-sub">Simulated stock balances updated</div>
      </div>
      <div class="mini-kpi">
        <div class="mini-kpi-label">Safely Blocked Candidates</div>
        <div class="mini-kpi-value" style="color:var(--slate);">${blockedCandidates.length}</div>
        <div class="mini-kpi-sub">Prevented unsafe/expired transfers</div>
      </div>
    `;

    const visibleList = all.filter((item) => {
      if (uiFilters.redistStatus === 'all') return true;
      return item.status === uiFilters.redistStatus;
    });

    const listEl = document.getElementById('redistribution-list');
    if (!visibleList.length) {
      listEl.innerHTML = '<div class="empty-state" style="grid-column:1/-1;">No redistribution recommendations in this filter view.</div>';
    } else {
      listEl.innerHTML = visibleList
        .map((rec) => {
          const cardStateClass =
            rec.status === 'approved' ? 'is-approved' : rec.status === 'rejected' ? 'is-rejected' : '';
          const statusBadge =
            rec.status === 'approved'
              ? badgeHtml('approved', 'Approved (Demo)')
              : rec.status === 'rejected'
                ? badgeHtml('rejected', 'Rejected (Demo)')
                : badgeHtml('pending', 'Awaiting Authorised Approval');

          const daysBeforeTxt = rec.recipientDaysBefore !== null ? `${round1(rec.recipientDaysBefore).toFixed(1)}d` : '0d';
          const daysAfterTxt = rec.recipientDaysAfter !== null ? `${round1(rec.recipientDaysAfter).toFixed(1)}d` : 'Updated';

          const actionsHtml =
            rec.status === 'pending'
              ? `<div class="action-btn-pair">
                   <button type="button" class="btn btn-danger-outline btn-sm" data-reject-redist="${escapeHtml(rec.key)}">Reject</button>
                   <button type="button" class="btn btn-success btn-sm" data-approve-redist="${escapeHtml(rec.key)}">Approve Transfer</button>
                 </div>`
              : `<span class="cell-sub">${rec.status === 'approved' ? 'Applied to local demo inventory' : 'Marked rejected in demo log'}</span>`;

          return `
            <div class="redist-card ${cardStateClass}">
              <div class="redist-head">
                <div>
                  <div class="cell-primary" style="font-size:14.5px;">${escapeHtml(rec.medicine)}</div>
                  <div class="cell-sub">Batch ${escapeHtml(rec.batch)} &bull; Expires in ${rec.donorDaysToExpiry} days</div>
                </div>
                ${statusBadge}
              </div>

              <div class="redist-route">
                <div>
                  <div class="route-node-label">Donor Facility</div>
                  <div class="route-node-name">${escapeHtml(rec.donorFacilityName)}</div>
                  <div class="route-node-stock">After transfer: <strong>${formatNumber(rec.donorStockAfter)}</strong> ${escapeHtml(rec.unit)} (Safety: ${rec.donorSafetyStock})</div>
                </div>
                <div class="route-arrow">
                  <span>+${formatNumber(rec.suggestedQty)} ${escapeHtml(rec.unit)}</span>
                  <span>&rarr;</span>
                  <span style="font-size:10.5px; color:var(--slate);">${rec.transportDays}d transit</span>
                </div>
                <div>
                  <div class="route-node-label">Recipient Facility</div>
                  <div class="route-node-name">${escapeHtml(rec.recipientFacilityName)}</div>
                  <div class="route-node-stock">After transfer: <strong>${formatNumber(rec.recipientStockAfter)}</strong> ${escapeHtml(rec.unit)} (${daysBeforeTxt} &rarr; ${daysAfterTxt})</div>
                </div>
              </div>

              <div class="redist-metrics">
                <div class="redist-metric">
                  <div class="redist-metric-lbl">Suggested Transfer</div>
                  <div class="redist-metric-val">${formatNumber(rec.suggestedQty)} ${escapeHtml(rec.unit)}</div>
                </div>
                <div class="redist-metric">
                  <div class="redist-metric-lbl">Donor Safety Rule</div>
                  <div class="redist-metric-val" style="color:var(--mint-text);">${rec.donorStockAfter} &ge; ${rec.donorSafetyStock} &check;</div>
                </div>
                <div class="redist-metric">
                  <div class="redist-metric-lbl">Shelf Life on Arrival</div>
                  <div class="redist-metric-val">${round1(rec.usableDaysOnArrival)} days</div>
                </div>
              </div>

              <div class="redist-reason">${escapeHtml(rec.reason)}</div>

              <div class="redist-actions">
                <span class="approval-label">Requires authorised human approval</span>
                ${actionsHtml}
              </div>
            </div>`;
        })
        .join('');
    }

    const blockedEl = document.getElementById('redistribution-blocked-list');
    blockedEl.innerHTML = blockedCandidates.length
      ? blockedCandidates
          .map(
            (b) => `
          <div class="guardrail-item">
            <div>
              <div class="cell-primary">${escapeHtml(b.medicine)}: ${escapeHtml(b.donorFacility)} &rarr; ${escapeHtml(b.recipientFacility)}</div>
              <div class="cell-sub" style="margin-top:3px; color:#334E68;">${escapeHtml(b.reason)}</div>
            </div>
            ${badgeHtml('critical', b.rule)}
          </div>`
          )
          .join('')
      : '<div class="empty-state">No candidate transfers were blocked by safety guardrails.</div>';
  }

  function renderProcurement(analysis) {
    const proc = analysis.procurement;
    const needing = proc.filter((p) => p.needsProcurement);
    const urgent = needing.filter((p) => p.priority === 'urgent');
    const ordered = needing.filter((p) => p.workflowStatus === 'ordered');
    const totalUnits = needing
      .filter((p) => p.workflowStatus !== 'ordered')
      .reduce((s, p) => s + p.suggestedOrderQty, 0);

    document.getElementById('procurement-summary-cards').innerHTML = `
      <div class="mini-kpi">
        <div class="mini-kpi-label">Items Below Reorder Point</div>
        <div class="mini-kpi-value" style="color:var(--navy);">${needing.length}</div>
        <div class="mini-kpi-sub">Across ${analysis.facilities.length} facilities</div>
      </div>
      <div class="mini-kpi">
        <div class="mini-kpi-label">Urgent Priority POs</div>
        <div class="mini-kpi-value" style="color:var(--coral-text);">${urgent.length}</div>
        <div class="mini-kpi-sub">Stockout &le; supplier lead time</div>
      </div>
      <div class="mini-kpi">
        <div class="mini-kpi-label">Units Recommended to Order</div>
        <div class="mini-kpi-value" style="color:var(--teal);">${formatNumber(totalUnits)}</div>
        <div class="mini-kpi-sub">For ${appState.coverageDays}-day coverage</div>
      </div>
      <div class="mini-kpi">
        <div class="mini-kpi-label">Marked Ordered (Demo)</div>
        <div class="mini-kpi-value" style="color:var(--mint-text);">${ordered.length}</div>
        <div class="mini-kpi-sub">Tracked locally in browser</div>
      </div>
    `;

    const rows = proc
      .filter((p) => {
        if (uiFilters.procStatus === 'needs-action') return p.needsProcurement;
        if (uiFilters.procStatus === 'pending') return p.needsProcurement && p.workflowStatus === 'pending';
        if (uiFilters.procStatus === 'reviewed') return p.needsProcurement && p.workflowStatus === 'reviewed';
        if (uiFilters.procStatus === 'ordered') return p.needsProcurement && p.workflowStatus === 'ordered';
        return true;
      })
      .sort((a, b) => b.priorityRank - a.priorityRank || a.currentStock - b.currentStock);

    const tbody = document.getElementById('procurement-tbody');
    if (!rows.length) {
      tbody.innerHTML = '<tr><td colspan="8"><div class="empty-state">No procurement items match this filter.</div></td></tr>';
      return;
    }

    tbody.innerHTML = rows
      .map((p) => {
        const wfBadge = p.needsProcurement
          ? badgeHtml(
              p.workflowStatus,
              p.workflowStatus === 'ordered' ? 'Ordered' : p.workflowStatus === 'reviewed' ? 'Reviewed' : 'Pending'
            )
          : badgeHtml('adequate', 'No Order Needed');

        const actionBtns = p.needsProcurement
          ? `<div style="display:flex; gap:6px; flex-wrap:wrap; margin-top:6px;">
               <button type="button" class="btn btn-secondary btn-sm" data-proc-id="${escapeHtml(p.recordId)}" data-proc-status="reviewed" ${p.workflowStatus === 'reviewed' ? 'disabled' : ''}>Mark Reviewed</button>
               <button type="button" class="btn btn-primary btn-sm" data-proc-id="${escapeHtml(p.recordId)}" data-proc-status="ordered" ${p.workflowStatus === 'ordered' ? 'disabled' : ''}>Mark Ordered</button>
             </div>`
          : '';

        return `
          <tr>
            <td class="cell-primary">${escapeHtml(p.medicine)}</td>
            <td>${escapeHtml(p.facilityName)}</td>
            <td class="num">
              <div class="cell-primary">${formatNumber(p.currentStock)} ${escapeHtml(p.unit)}</div>
              <div class="cell-sub">Safety: ${p.safetyStock} &bull; ${p.leadTimeDays}d lead</div>
            </td>
            <td class="num">
              <div class="cell-primary">${formatNumber(p.reorderPoint)}</div>
              <div class="cell-sub">Lead demand: ${round1(p.leadTimeDemand)}</div>
            </td>
            <td class="num"><strong>${formatNumber(p.suggestedOrderQty)}</strong> ${escapeHtml(p.unit)}</td>
            <td>${badgeHtml(p.priority, p.priorityLabel)}</td>
            <td class="explanation-text">${escapeHtml(p.reason)}</td>
            <td>
              ${wfBadge}
              ${actionBtns}
            </td>
          </tr>`;
      })
      .join('');
  }

  function renderDecisionCentre(analysis) {
    const intel = analysis.intelligence;

    const panel1 = intel.facilityRisk.length
      ? intel.facilityRisk
          .map(
            (f) => `
          <div class="intel-row">
            <div class="intel-row-head">
              <span>${escapeHtml(f.facility.name)}</span>
              ${badgeHtml(f.criticalCount > 0 ? 'critical' : 'high', `${f.criticalCount} Critical / ${f.highCount} High`)}
            </div>
            <div class="intel-row-body">Lowest coverage runway is <strong>${f.minDays !== null ? round1(f.minDays).toFixed(1) + ' days' : 'N/A'}</strong>. Affected essentials: ${escapeHtml(f.affectedMeds.join(', '))}.</div>
            <div class="intel-trace">Total safety-stock deficit across exposed SKUs: ${formatNumber(f.totalDeficit)} units.</div>
          </div>`
          )
          .join('')
      : '<div class="empty-state">No facilities currently face critical or high stockout risks.</div>';

    const panel2 = intel.urgentMedicines.length
      ? intel.urgentMedicines
          .slice(0, 6)
          .map(
            (m) => `
          <div class="intel-row">
            <div class="intel-row-head">
              <span>${escapeHtml(m.medicine)}</span>
              ${badgeHtml(m.criticalFacilities > 0 ? 'critical' : 'high', `${m.criticalFacilities + m.highFacilities} facility alert(s)`)}
            </div>
            <div class="intel-row-body">Shortest remaining runway: <strong>${m.lowestDays !== null ? round1(m.lowestDays).toFixed(1) + ' days' : '0/day'}</strong>. Facilities: ${escapeHtml(m.facilities.join('; '))}.</div>
            <div class="intel-trace">Combined safety-stock deficit: ${formatNumber(m.totalSafetyDeficit)} ${escapeHtml(m.unit)}.</div>
          </div>`
          )
          .join('')
      : '<div class="empty-state">No urgent medicine shortages across the network.</div>';

    const panel3 = intel.excessInventory.length
      ? intel.excessInventory
          .slice(0, 6)
          .map(
            (e) => `
          <div class="intel-row">
            <div class="intel-row-head">
              <span>${escapeHtml(e.medicine)} at ${escapeHtml(e.facilityName)}</span>
              ${badgeHtml('low', `+${formatNumber(e.safeSurplus)} ${e.unit} surplus`)}
            </div>
            <div class="intel-row-body">Holds ${formatNumber(e.quantity)} ${escapeHtml(e.unit)} against protected floor of ${formatNumber(e.protectedFloor)} ${escapeHtml(e.unit)} (safety ${e.safetyStock} + 7d buffer at ${e.dailyConsumption}/day).</div>
            <div class="intel-trace">Batch ${escapeHtml(e.batch)} &bull; Expires in ${e.expiry.daysUntilExpiry} days.</div>
          </div>`
          )
          .join('')
      : '<div class="empty-state">No safe excess inventory available above donor protection buffers.</div>';

    const panel4 = intel.expiryRisks.length
      ? intel.expiryRisks
          .slice(0, 6)
          .map(
            (x) => `
          <div class="intel-row">
            <div class="intel-row-head">
              <span>${escapeHtml(x.medicine)} (${escapeHtml(x.batch)})</span>
              ${badgeHtml(x.expiry.bucket === 'expired' ? 'critical' : x.expiry.bucket === 'within-30' ? 'high' : 'medium', x.expiry.bucketLabel)}
            </div>
            <div class="intel-row-body">${escapeHtml(x.facilityName)} holds ${formatNumber(x.quantity)} ${escapeHtml(x.unit)} expiring ${escapeHtml(x.expiryDate)} (${x.expiry.daysUntilExpiry}d). ${escapeHtml(x.expiry.wastageRiskLabel)}.</div>
            <div class="intel-trace">Guidance: ${escapeHtml(x.expiry.safeAction)}</div>
          </div>`
          )
          .join('')
      : '<div class="empty-state">No batches expiring within 60 days.</div>';

    const panel5 = intel.topRedistributions.length
      ? intel.topRedistributions
          .slice(0, 5)
          .map(
            (r) => `
          <div class="intel-row">
            <div class="intel-row-head">
              <span>${escapeHtml(r.medicine)}: ${escapeHtml(r.donorFacilityName)} &rarr; ${escapeHtml(r.recipientFacilityName)}</span>
              ${badgeHtml('standard', `Move ${formatNumber(r.suggestedQty)} ${r.unit}`)}
            </div>
            <div class="intel-row-body">Extends recipient coverage from ${r.recipientDaysBefore !== null ? round1(r.recipientDaysBefore).toFixed(1) : '0.0'}d to ${r.recipientDaysAfter !== null ? round1(r.recipientDaysAfter).toFixed(1) : '—'}d while donor keeps ${formatNumber(r.donorStockAfter)} ${escapeHtml(r.unit)} (&ge; safety ${r.donorSafetyStock}).</div>
            <div class="intel-trace">Transit: ${r.transportDays}d &bull; Usable shelf life on arrival: ${round1(r.usableDaysOnArrival)}d.</div>
          </div>`
          )
          .join('')
      : '<div class="empty-state">No pending safe redistribution proposals.</div>';

    const panel6 = intel.firstProcurements.length
      ? intel.firstProcurements
          .slice(0, 5)
          .map(
            (p) => `
          <div class="intel-row">
            <div class="intel-row-head">
              <span>${escapeHtml(p.medicine)} — ${escapeHtml(p.facilityName)}</span>
              ${badgeHtml(p.priority, `${p.priorityLabel}: Order ${formatNumber(p.suggestedOrderQty)} ${p.unit}`)}
            </div>
            <div class="intel-row-body">Current stock (${formatNumber(p.currentStock)}) &le; Reorder Point (${formatNumber(p.reorderPoint)}). Lead time is ${p.leadTimeDays} days at ${p.dailyConsumption}/day demand.</div>
            <div class="intel-trace">Target coverage stock (${appState.coverageDays}d + safety): ${formatNumber(p.targetStock)} ${escapeHtml(p.unit)}.</div>
          </div>`
          )
          .join('')
      : '<div class="empty-state">No pending procurement actions required.</div>';

    document.getElementById('decision-intelligence-grid').innerHTML = `
      <article class="intel-card">
        <div class="intel-card-head">
          <h2 class="intel-card-title">1. Highest-Risk Facilities</h2>
          <button type="button" class="btn btn-ghost btn-sm" data-goto="stockout">View Stockouts &rarr;</button>
        </div>
        <div class="intel-list">${panel1}</div>
      </article>

      <article class="intel-card">
        <div class="intel-card-head">
          <h2 class="intel-card-title">2. Most Urgently Required Medicines</h2>
          <button type="button" class="btn btn-ghost btn-sm" data-goto="stockout">Inspect SKUs &rarr;</button>
        </div>
        <div class="intel-list">${panel2}</div>
      </article>

      <article class="intel-card">
        <div class="intel-card-head">
          <h2 class="intel-card-title">3. Available Safe Excess Inventory</h2>
          <button type="button" class="btn btn-ghost btn-sm" data-goto="redistribution">Match Transfers &rarr;</button>
        </div>
        <div class="intel-list">${panel3}</div>
      </article>

      <article class="intel-card">
        <div class="intel-card-head">
          <h2 class="intel-card-title">4. Medicines at Risk of Expiry</h2>
          <button type="button" class="btn btn-ghost btn-sm" data-goto="expiry">Expiry View &rarr;</button>
        </div>
        <div class="intel-list">${panel4}</div>
      </article>

      <article class="intel-card">
        <div class="intel-card-head">
          <h2 class="intel-card-title">5. Prioritised Redistribution Opportunities</h2>
          <button type="button" class="btn btn-ghost btn-sm" data-goto="redistribution">Approve Queue &rarr;</button>
        </div>
        <div class="intel-list">${panel5}</div>
      </article>

      <article class="intel-card">
        <div class="intel-card-head">
          <h2 class="intel-card-title">6. First Procurement Actions</h2>
          <button type="button" class="btn btn-ghost btn-sm" data-goto="procurement">Procurement Plan &rarr;</button>
        </div>
        <div class="intel-list">${panel6}</div>
      </article>
    `;
  }

  /* ==========================================================================
     13. Modal Form & Workflow Actions
     ========================================================================== */

  function clearFormErrors() {
    document.querySelectorAll('.field-error').forEach((el) => {
      el.textContent = '';
    });
    document.querySelectorAll('#inventory-form .is-invalid').forEach((el) => {
      el.classList.remove('is-invalid');
    });
    document.getElementById('form-global-error').hidden = true;
  }

  function openInventoryModal(recordId = null) {
    clearFormErrors();
    const modal = document.getElementById('inventory-modal');
    const titleEl = document.getElementById('inventory-modal-title');
    const form = document.getElementById('inventory-form');
    form.reset();

    if (recordId) {
      const rec = appState.records.find((r) => r.id === recordId);
      if (!rec) return;
      titleEl.textContent = `Update Inventory — ${rec.medicine}`;
      document.getElementById('form-record-id').value = rec.id;
      document.getElementById('form-medicine').value = rec.medicine;
      document.getElementById('form-category').value = rec.category;
      document.getElementById('form-facility').value = rec.facilityId;
      document.getElementById('form-unit').value = rec.unit;
      document.getElementById('form-qty').value = rec.quantity;
      document.getElementById('form-consumption').value = rec.dailyConsumption;
      document.getElementById('form-safety').value = rec.safetyStock;
      document.getElementById('form-leadtime').value = rec.leadTimeDays;
      document.getElementById('form-expiry').value = rec.expiryDate;
      document.getElementById('form-batch').value = rec.batch;
    } else {
      titleEl.textContent = 'Add Medicine Inventory';
      document.getElementById('form-record-id').value = '';
      document.getElementById('form-expiry').value = addDaysISO(appState.referenceDateISO, 180);
      document.getElementById('form-leadtime').value = '7';
    }

    modal.hidden = false;
    document.getElementById('form-medicine').focus();
  }

  function closeInventoryModal() {
    document.getElementById('inventory-modal').hidden = true;
  }

  function handleInventoryFormSubmit(event) {
    event.preventDefault();
    clearFormErrors();

    const payload = {
      id: document.getElementById('form-record-id').value || null,
      medicine: document.getElementById('form-medicine').value,
      category: document.getElementById('form-category').value,
      facilityId: document.getElementById('form-facility').value,
      unit: document.getElementById('form-unit').value,
      quantity: document.getElementById('form-qty').value,
      dailyConsumption: document.getElementById('form-consumption').value,
      safetyStock: document.getElementById('form-safety').value,
      leadTimeDays: document.getElementById('form-leadtime').value,
      expiryDate: document.getElementById('form-expiry').value,
      batch: document.getElementById('form-batch').value,
    };

    const result = validateInventoryInput(payload);
    if (!result.isValid) {
      const errFieldMap = {
        medicine: ['err-medicine', 'form-medicine'],
        category: ['err-category', 'form-category'],
        facilityId: ['err-facility', 'form-facility'],
        unit: ['err-unit', 'form-unit'],
        quantity: ['err-qty', 'form-qty'],
        dailyConsumption: ['err-consumption', 'form-consumption'],
        safetyStock: ['err-safety', 'form-safety'],
        leadTimeDays: ['err-leadtime', 'form-leadtime'],
        expiryDate: ['err-expiry', 'form-expiry'],
      };
      Object.entries(result.errors).forEach(([key, msg]) => {
        const pair = errFieldMap[key];
        if (pair) {
          document.getElementById(pair[0]).textContent = msg;
          document.getElementById(pair[1]).classList.add('is-invalid');
        }
      });
      const globalErr = document.getElementById('form-global-error');
      globalErr.textContent = 'Please fix the highlighted fields before saving.';
      globalErr.hidden = false;
      return;
    }

    const norm = result.normalized;
    if (norm.id) {
      const idx = appState.records.findIndex((r) => r.id === norm.id);
      if (idx !== -1) {
        appState.records[idx] = norm;
        showToast(`Updated ${norm.medicine} at ${getFacilityName(norm.facilityId)}.`, 'success');
      }
    } else {
      // Check if same medicine + facility already exists -> update or create new record
      norm.id = `INV-${Date.now().toString().slice(-6)}`;
      appState.records.unshift(norm);
      showToast(`Added ${norm.medicine} to ${getFacilityName(norm.facilityId)}.`, 'success');
    }

    saveState(appState);
    closeInventoryModal();
    renderAll();
  }

  function handleApproveRedistribution(recKey) {
    const analysis = analyzeNetwork(appState);
    const proposal = analysis.redistribution.pending.find((r) => r.key === recKey);
    if (!proposal) return;

    const donor = appState.records.find((r) => r.id === proposal.donorRecordId);
    const recipient = appState.records.find((r) => r.id === proposal.recipientRecordId);
    if (!donor || !recipient) return;

    // Final safety assertion before mutating state
    if (donor.quantity - proposal.suggestedQty < donor.safetyStock) {
      showToast('Transfer blocked: would reduce donor below safety stock.', 'error');
      return;
    }

    donor.quantity -= proposal.suggestedQty;
    const recipientExpiryDays = diffDays(recipient.expiryDate, appState.referenceDateISO);
    if (recipientExpiryDays !== null && recipientExpiryDays <= 0) {
      // Keep expired batch quarantined; add transferred healthy batch as a fresh active record
      appState.records.unshift({
        id: `INV-T${Date.now().toString().slice(-5)}`,
        medicine: recipient.medicine,
        category: recipient.category,
        facilityId: recipient.facilityId,
        unit: recipient.unit,
        quantity: proposal.suggestedQty,
        dailyConsumption: recipient.dailyConsumption,
        safetyStock: recipient.safetyStock,
        expiryDate: donor.expiryDate,
        leadTimeDays: recipient.leadTimeDays,
        batch: `${donor.batch}-T`,
      });
    } else if (recipient.quantity === 0) {
      recipient.quantity = proposal.suggestedQty;
      recipient.expiryDate = donor.expiryDate;
      recipient.batch = `${donor.batch}-T`;
    } else {
      recipient.quantity += proposal.suggestedQty;
    }

    appState.approvedRedistributions.unshift({
      ...proposal,
      approvedAt: new Date().toISOString(),
    });

    saveState(appState);
    renderAll();
    showToast(
      `Approved (Demo): Moved ${proposal.suggestedQty} ${proposal.unit} of ${proposal.medicine} to ${proposal.recipientFacilityName}.`,
      'success'
    );
  }

  function handleRejectRedistribution(recKey) {
    appState.rejectedRedistributions[recKey] = true;
    saveState(appState);
    renderAll();
    showToast('Redistribution proposal marked rejected (Demo).', 'warn');
  }

  function handleProcurementStatus(recordId, nextStatus) {
    appState.procurementStatuses[recordId] = nextStatus;
    saveState(appState);
    renderAll();
    showToast(
      nextStatus === 'ordered'
        ? 'Purchase recommendation marked as Ordered (Demo).'
        : 'Purchase recommendation marked as Reviewed.',
      'success'
    );
  }

  function handleResetDemoData() {
    window.localStorage.removeItem(STORAGE_KEY);
    appState = createFreshState();
    Object.assign(uiFilters, {
      invSearch: '',
      invFacility: 'all',
      invMedicine: 'all',
      invStatus: 'all',
      invSort: 'risk-desc',
      stockoutSearch: '',
      stockoutRisk: 'all',
      expiryBucket: 'all',
      redistStatus: 'all',
      procStatus: 'needs-action',
      trendMedicine: 'ALL',
    });
    saveState(appState);
    syncFilterControlsFromState();
    renderAll();
    showToast('Demo dataset reset to clean baseline.', 'success');
  }

  /* ==========================================================================
     14. Event Binding
     ========================================================================== */

  function bindEvents() {
    // Sidebar navigation
    document.querySelectorAll('[data-section]').forEach((btn) => {
      btn.addEventListener('click', () => navigateTo(btn.dataset.section));
    });

    // Mobile sidebar controls
    document.getElementById('sidebar-open-btn').addEventListener('click', openMobileSidebar);
    document.getElementById('sidebar-close-btn').addEventListener('click', closeMobileSidebar);
    document.getElementById('sidebar-backdrop').addEventListener('click', closeMobileSidebar);

    // Reset demo data
    document.getElementById('reset-demo-btn').addEventListener('click', handleResetDemoData);

    // Add / Edit modal triggers
    document.getElementById('topbar-add-inventory-btn').addEventListener('click', () => openInventoryModal(null));
    document.getElementById('inventory-add-btn').addEventListener('click', () => openInventoryModal(null));
    document.getElementById('modal-close-btn').addEventListener('click', closeInventoryModal);
    document.getElementById('modal-cancel-btn').addEventListener('click', closeInventoryModal);
    document.getElementById('inventory-modal').addEventListener('click', (e) => {
      if (e.target.id === 'inventory-modal') closeInventoryModal();
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !document.getElementById('inventory-modal').hidden) {
        closeInventoryModal();
      }
    });

    // Auto-fill category/unit when user picks known medicine in Add form
    document.getElementById('form-medicine').addEventListener('change', (e) => {
      const val = e.target.value.trim().toLowerCase();
      const match = MEDICINE_CATALOG.find((m) => m.name.toLowerCase() === val);
      if (match) {
        const catEl = document.getElementById('form-category');
        const unitEl = document.getElementById('form-unit');
        if (!catEl.value) catEl.value = match.category;
        if (!unitEl.value) unitEl.value = match.unit;
      }
    });

    document.getElementById('inventory-form').addEventListener('submit', handleInventoryFormSubmit);

    // Filters & sorting
    document.getElementById('inv-search').addEventListener('input', (e) => {
      uiFilters.invSearch = e.target.value;
      renderInventory(analyzeNetwork(appState));
    });
    document.getElementById('inv-filter-facility').addEventListener('change', (e) => {
      uiFilters.invFacility = e.target.value;
      renderInventory(analyzeNetwork(appState));
    });
    document.getElementById('inv-filter-medicine').addEventListener('change', (e) => {
      uiFilters.invMedicine = e.target.value;
      renderInventory(analyzeNetwork(appState));
    });
    document.getElementById('inv-filter-status').addEventListener('change', (e) => {
      uiFilters.invStatus = e.target.value;
      renderInventory(analyzeNetwork(appState));
    });
    document.getElementById('inv-sort').addEventListener('change', (e) => {
      uiFilters.invSort = e.target.value;
      renderInventory(analyzeNetwork(appState));
    });

    // Clickable table column headers for sorting
    document.querySelectorAll('#section-inventory th[data-sort-col]').forEach((th) => {
      th.addEventListener('click', () => {
        const col = th.dataset.sortCol;
        const map = {
          medicine: 'medicine-asc',
          facility: 'facility-asc',
          qty: uiFilters.invSort === 'qty-asc' ? 'qty-desc' : 'qty-asc',
          consumption: 'consumption-desc',
          expiry: 'expiry-asc',
          leadtime: 'leadtime-desc',
          risk: 'risk-desc',
        };
        if (map[col]) {
          uiFilters.invSort = map[col];
          syncFilterControlsFromState();
          renderInventory(analyzeNetwork(appState));
        }
      });
    });

    document.getElementById('stockout-search').addEventListener('input', (e) => {
      uiFilters.stockoutSearch = e.target.value;
      renderStockout(analyzeNetwork(appState));
    });
    document.getElementById('stockout-filter-risk').addEventListener('change', (e) => {
      uiFilters.stockoutRisk = e.target.value;
      renderStockout(analyzeNetwork(appState));
    });

    document.getElementById('expiry-filter-bucket').addEventListener('change', (e) => {
      uiFilters.expiryBucket = e.target.value;
      renderExpiry(analyzeNetwork(appState));
    });

    document.getElementById('redist-filter-status').addEventListener('change', (e) => {
      uiFilters.redistStatus = e.target.value;
      renderRedistribution(analyzeNetwork(appState));
    });

    document.getElementById('proc-filter-status').addEventListener('change', (e) => {
      uiFilters.procStatus = e.target.value;
      renderProcurement(analyzeNetwork(appState));
    });

    document.getElementById('procurement-coverage-select').addEventListener('change', (e) => {
      appState.coverageDays = Number(e.target.value) || 30;
      saveState(appState);
      renderAll();
      showToast(`Procurement target coverage updated to ${appState.coverageDays} days.`, 'info');
    });

    document.getElementById('trend-medicine-select').addEventListener('change', (e) => {
      uiFilters.trendMedicine = e.target.value;
      renderConsumptionChart(appState.records, uiFilters.trendMedicine, appState.referenceDateISO);
    });

    // Delegated clicks inside main content
    document.getElementById('main-content').addEventListener('click', (e) => {
      const gotoBtn = e.target.closest('[data-goto]');
      if (gotoBtn) {
        navigateTo(gotoBtn.dataset.goto);
        return;
      }
      const riskJump = e.target.closest('[data-risk-jump]');
      if (riskJump) {
        navigateTo('stockout', { stockoutRisk: riskJump.dataset.riskJump });
        return;
      }
      const editBtn = e.target.closest('[data-edit-id]');
      if (editBtn) {
        openInventoryModal(editBtn.dataset.editId);
        return;
      }
      const approveBtn = e.target.closest('[data-approve-redist]');
      if (approveBtn) {
        handleApproveRedistribution(approveBtn.dataset.approveRedist);
        return;
      }
      const rejectBtn = e.target.closest('[data-reject-redist]');
      if (rejectBtn) {
        handleRejectRedistribution(rejectBtn.dataset.rejectRedist);
        return;
      }
      const procBtn = e.target.closest('[data-proc-id]');
      if (procBtn) {
        handleProcurementStatus(procBtn.dataset.procId, procBtn.dataset.procStatus);
      }
    });

    // Keyboard activation for clickable KPI cards and risk bars
    document.getElementById('main-content').addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      const gotoCard = e.target.closest('[data-goto]');
      if (gotoCard && gotoCard.tagName !== 'BUTTON') {
        e.preventDefault();
        navigateTo(gotoCard.dataset.goto);
      }
      const riskBar = e.target.closest('[data-risk-jump]');
      if (riskBar) {
        e.preventDefault();
        navigateTo('stockout', { stockoutRisk: riskBar.dataset.riskJump });
      }
    });

    document.querySelector('.brand').addEventListener('click', (e) => {
      e.preventDefault();
      navigateTo('overview');
    });
  }

  document.addEventListener('DOMContentLoaded', () => {
    bindEvents();
    renderAll();
  });
})(typeof window !== 'undefined' ? window : globalThis);
