# MediFlow

### Predict shortages. Prevent waste. Save lives.

**MediFlow** is an intelligent medicine supply management and decision-support platform designed to help healthcare facilities anticipate shortages, reduce medicine wastage, and make safer, data-driven inventory decisions across last-mile healthcare networks.

 **Live Demo:** [View MediFlow](https://mediflow-silk-psi.vercel.app/)
---

## 2. The Problem

Last-mile healthcare facilities frequently struggle with medicine availability due to fragmented tracking and reactive replenishment workflows:

- **Unexpected medicine stockouts:** Clinics often discover critical shortages only after shelves run empty.
- **Poor cross-facility visibility:** Administrators lack a unified view of stock levels, consumption rates, and safety buffers across facilities.
- **Medicines expiring before use:** Excess stock sits unused in one location while expiring on the shelf.
- **Inefficient redistribution:** Without transit-time, expiry, and safety-stock checks, moving surplus stock between facilities is manual and error-prone.
- **Delayed procurement decisions:** Orders are placed too late because supplier lead times and lead-time demand are not systematically factored into reorder thresholds.

---

## 3. Our Solution

MediFlow transforms static facility stock records into actionable, explainable supply-chain intelligence. Using simulated facility inventory data, daily consumption rates, expiry dates, supplier lead times, and inter-facility transit times, MediFlow applies transparent, rule-based calculations to:

- Forecast stockout timelines before safety buffers are breached.
- Flag expired and short-dated batches with estimated wastage exposure.
- Propose safe, human-approved inter-facility transfers that protect donor stock.
- Calculate reorder points and target purchase quantities ahead of supplier lead-time gaps.
- Present plain-English explanations for every alert and recommendation.

---

## 4. Key Features

- **Predictive Stockout Intelligence:** Calculates estimated days remaining from current usable stock and average daily consumption, incorporates safety stock and supplier lead time into risk tiers (`Critical`, `High`, `Medium`, `Low`), and safely handles zero-consumption or invalid records.
- **Expiry Intelligence:** Classifies batches into `Already Expired`, `Expiring ≤ 30 Days`, `Expiring ≤ 60 Days`, and `Sufficient Shelf Life (>60d)`, estimates projected unused units before expiry, and enforces quarantine guidance on expired stock.
- **Smart Redistribution Engine:** Matches critical/high-risk recipient shortages against verified donor surpluses while enforcing donor safety-stock, expiry, and transportation-time guardrails. Includes **Approve Transfer** and **Reject** demo actions alongside a **Blocked / Excluded Transfer Candidates** guardrail log.
- **Intelligent Procurement Planning:** Computes lead-time demand, reorder points, and suggested order quantities across configurable `21`, `30`, or `45`-day coverage windows, with **Mark Reviewed** and **Mark Ordered** workflow tracking.
- **Decision Intelligence Centre:** Synthesizes network-wide findings into six transparent, rule-based briefings covering highest-risk facilities, most urgently required medicines, safe excess inventory, expiry exposure, prioritized transfers, and first procurement actions.
- **Medicine Inventory Management:** Provides full search, filtering (by facility, medicine, and risk/expiry status), multi-column sorting, an **Overview Dashboard** with interactive SVG consumption trends, and a validated **Add / Update Medicine Inventory** modal form.

---

## 5. What Makes MediFlow Different?

Rather than acting as a passive inventory ledger, MediFlow is built around **preventive decision-making**:

- **Early identification of shortages:** Flags runway exposure before stock falls below safety buffers or supplier lead times.
- **Safety-aware redistribution:** Prevents transfers that would leave a donor facility below its protected buffer or deliver unusable short-dated stock.
- **Expiry-conscious decisions:** Excludes expired stock from usable coverage and prioritizes safe movement of short-dated surpluses before they become waste.
- **Explainable recommendations:** Every risk label, transfer proposal, and purchase order includes the exact numbers and reasoning behind it.
- **Unified multi-facility view:** Consolidates tertiary hubs, community clinics, rural outposts, and mobile outreach units into one operational workspace.

---

## 6. Technology Stack

- **HTML5:** Semantic application shell, accessible tables, ARIA landmarks, and modal form structure.
- **CSS3:** Custom enterprise healthcare SaaS design system with responsive desktop, tablet, and mobile layouts (`1280px`, `1024px`, and `680px` breakpoints).
- **Vanilla JavaScript:** Modular pure calculation engine (`MediFlowEngine`), client-side DOM rendering, inline SVG consumption trend chart, and input validation with zero frontend frameworks or external JS libraries.
- **`localStorage`:** Client-side state persistence (`mediflow_state_v1`) for inventory edits, workflow statuses, coverage settings, and demo reset (`Reset Demo Data`).
- **External Resources:** Google Fonts (`Inter`) loaded via `<link>` in `index.html` with local system font fallbacks.

---

## 7. How It Works

1. **Load Network Data:** Initializes 6 healthcare facilities, 13 essential medicines, and 33 facility-medicine stock records (or restores saved state from `localStorage`).
2. **Calculate Stockout Timelines:** Computes usable stock, days until stockout, and safety-stock buffers for every record.
3. **Evaluate Expiry Risks:** Compares batch expiry dates against the reference date and estimates units at risk of expiring unused.
4. **Detect Surpluses & Shortages:** Separates facilities facing critical/high shortages from facilities holding stock above their protected operating floor.
5. **Generate Safe Redistributions:** Evaluates candidate donor-to-recipient pairs against expiry, transit duration, and donor safety-stock guardrails.
6. **Compute Procurement Plans:** Calculates reorder points and recommended order quantities for records at or below reorder thresholds.
7. **Deliver Explainable Insights:** Aggregates all calculations into dashboard KPIs, priority queues, and human-readable summaries in the Decision Intelligence Centre.

---

## 8. Important Logic and Safety Rules

### Stockout Prediction
```text
Days Until Stockout = Current Stock / Average Daily Consumption
Days Above Safety Stock = (Current Stock - Safety Stock) / Average Daily Consumption
```
- **Expired batches (`daysUntilExpiry <= 0`)** are treated as having `0` usable stock (`Critical (Expired)`), preventing expired units from masking a shortage.
- **Zero consumption (`0/day`)** and invalid/negative values are guarded safely without division-by-zero (`Infinity`/`NaN`) errors.
- Risk classification accounts for both runway and buffers:
  - **Critical:** `quantity === 0`, `daysUntilStockout <= 3`, `quantity <= safetyStock`, or expired batch.
  - **High:** `daysUntilStockout <= 7`, `daysUntilStockout <= leadTimeDays`, or `daysAboveSafety <= 3`.
  - **Medium:** `daysUntilStockout <= 14` or `daysAboveSafety <= 7`.
  - **Low:** Above all warning thresholds.

### Smart Redistribution Guardrails
Before proposing a transfer from a donor facility to a recipient facility (targeting `14` days of recipient coverage plus recipient safety stock), MediFlow enforces three strict rules:
1. **Expired Batch Guardrail:** Expired batches (`daysUntilExpiry <= 0`) are never recommended for redistribution.
2. **Transit & Shelf-Life Guardrail:** Using the inter-facility transport-time matrix (`1` to `3` days), batches must retain at least `3` usable days after arrival (`daysUntilExpiry - transportDays >= 3`), and transfer quantity is capped by what the recipient can consume before expiry.
3. **Donor Safety Buffer Guardrail:** Donors must retain a protected floor of `max(safetyStock, ceil(safetyStock + dailyConsumption × 7))`, ensuring donor stock after transfer never drops below its safety stock (`donorStockAfter >= donorSafetyStock`).

### Intelligent Procurement
```text
Lead-Time Demand = Average Daily Consumption × Supplier Lead Time
Reorder Point = ceil(Lead-Time Demand + Safety Stock)
Target Stock = ceil((Average Daily Consumption × Target Coverage Days) + Safety Stock)
Suggested Order Quantity = max(0, Target Stock - Usable Stock)   [when Usable Stock <= Reorder Point]
```
- **Urgent:** `Usable Stock <= Safety Stock` or `Days Until Stockout <= Supplier Lead Time`.
- **High:** `Usable Stock <= Reorder Point` and `Days Until Stockout <= Supplier Lead Time + 5`.
- **Standard:** `Usable Stock <= Reorder Point`.

---

## 9. Project Structure

```text
mediflow/
├── index.html   # Semantic dashboard layout, navigation, views, and inventory modal
├── style.css    # Healthcare SaaS styling, color palette, and responsive breakpoints
├── script.js    # Simulated dataset, calculation engine, localStorage state, and UI logic
└── README.md    # Project documentation
```

---

## 10. Getting Started

1. **Clone the repository:**
   ```bash
   git clone https://github.com/janhavicodes11/mediflow.git
   ```
2. **Open the project folder:**
   ```bash
   cd mediflow
   ```
3. **Run the application:**
   - Open `index.html` directly in any modern browser (Chrome, Edge, or Firefox), **or**
   - Serve the folder using any local static server (for example, `npx serve .` or VS Code Live Server) and visit the local URL.

---

## 11. Demo Data and Limitations

- **Simulated Data Only:** MediFlow runs entirely on simulated inventory, consumption, lead-time, and transport data for hackathon demonstration purposes.
- **No Live Integrations:** It is not connected to real hospitals, electronic medical records, suppliers, patients, or physical distribution systems.
- **Human-in-the-Loop Decision Support:** All redistribution proposals and procurement quantities are advisory recommendations that require review and approval by authorised healthcare administrators and pharmacists.
- **Client-Side Persistence:** Demo edits are stored locally in browser `localStorage` and can be restored to baseline anytime via **Reset Demo Data**.

---

## 12. Future Scope

- Real-time integrations with hospital pharmacy and ERP inventory systems.
- Historical time-series and seasonal demand forecasting models.
- Direct supplier APIs and cold-chain logistics tracking.
- Role-based access control (RBAC) and audit trails for multi-facility teams.
- Secure multi-facility cloud synchronization and automated alert notifications.

---

## 13. Hackathon Project

Developed for **PromptWars × Technical Community University (TCU)**.
