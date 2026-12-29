# ShopSense — Smart Insights. Smarter Decisions.

ShopSense is a business intelligence web application built for small Indian retail and grocery shop owners. Upload billing CSV data (or explore the built-in ~5,000-row Indian retail demo dataset) to view sales trends, 30-day demand forecasts, customer RFM segments, and a single unified action list ranked by estimated ₹ opportunity.

## Tech Stack

- **Backend (`backend/`)**: Python 3.10+ (tested on 3.14), FastAPI, Uvicorn, Pydantic v2, pandas, NumPy, scikit-learn, pytest, httpx.
- **Frontend (`frontend/`)**: React 18, TypeScript, Vite, Tailwind CSS, Recharts, lucide-react, react-router-dom.
- **Local Proxy**: Vite (`http://localhost:5173`) proxies `/api/*` requests to FastAPI (`http://localhost:8000`).

## Prerequisites

- **Python** 3.10 or newer
- **Node.js** 18+ (LTS recommended) and **npm**

## Repository Structure

```text
Project_X/
├── AGENTS.md
├── README.md
├── backend/
│   ├── requirements.txt
│   ├── pytest.ini
│   ├── data/
│   │   └── demo_sales.csv          # Auto-generated on FastAPI startup
│   ├── app/
│   │   ├── main.py                 # FastAPI app, CORS, upload/reset/health endpoints
│   │   ├── store.py                # Shared in-memory active dataset store
│   │   ├── schemas.py              # Pydantic v2 response schemas
│   │   ├── routers/
│   │   │   └── analytics.py        # Dashboard, forecast, RFM, actions & report APIs
│   │   └── services/
│   │       ├── demo_data.py        # Realistic Indian retail dataset generator (~5k rows)
│   │       ├── data_loader.py      # CSV cleaning, GBP→INR conversion & stock simulation
│   │       ├── forecasting.py      # Ridge Regression + WMA / simple average fallbacks
│   │       ├── rfm.py              # Quantile RFM scoring + optional K-Means clustering
│   │       └── actions.py          # Unified Reorder / Win-Back / Slow-Moving engine
│   └── tests/
│       ├── test_data_loader.py
│       └── test_analytics_api.py
└── frontend/
    ├── package.json
    ├── vite.config.ts
    └── src/
        ├── App.tsx
        ├── context/DatasetContext.tsx
        ├── lib/
        │   ├── api.ts              # Typed API client matching backend schemas
        │   └── format.ts           # Indian Rupee (₹) and number formatters
        ├── components/
        │   ├── Layout.tsx
        │   ├── Sidebar.tsx
        │   └── StatusBadge.tsx
        └── pages/
            ├── Dashboard.tsx
            ├── Forecasting.tsx
            ├── Segmentation.tsx
            ├── Actions.tsx
            └── Settings.tsx
```

## Quick Start (Both Servers)

### Terminal 1 — FastAPI Backend (`http://localhost:8000`)

**Windows (PowerShell):**

```powershell
cd backend
python -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements.txt
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

**macOS / Linux:**

```bash
cd backend
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

On startup, ShopSense automatically generates and cleans `backend/data/demo_sales.csv` (~5,000 rows spanning 12 months with realistic billing noise). Interactive API docs are available at `http://localhost:8000/docs`.

### Terminal 2 — Vite Frontend (`http://localhost:5173`)

```bash
cd frontend
npm install
npm run dev
```

Open **`http://localhost:5173`** in your browser.

## API Endpoints

| Method | Endpoint | Purpose |
|---|---|---|
| `GET` | `/api/health` | Backend readiness & active dataset status |
| `GET` | `/api/dataset/status` | Active dataset metadata & cleaning summary |
| `POST` | `/api/dataset/reset-demo` | Regenerate & activate the demo CSV |
| `POST` | `/api/dataset/upload` | Upload CSV with optional `column_map`, `currency`, `gbp_to_inr` |
| `GET` | `/api/dashboard?range=6m&granularity=monthly` | Consolidated KPIs, sales trend, forecasts, RFM, top 3 actions, summary |
| `GET` | `/api/forecast` | Full product-level 30-day demand forecast table |
| `GET` | `/api/forecast/{stock_code}` | Single-product historical sales & 30-day forecast series |
| `GET` | `/api/rfm?use_kmeans=false` | RFM segments, scatter plot points & customer table (`use_kmeans=true` optional) |
| `GET` | `/api/actions?category=all` | Unified actions ranked descending by `estimated_value_inr` |
| `GET` | `/api/report/download` | Downloadable HTML business summary report |

## Running Automated Tests & Production Build

**Backend tests:**

```bash
cd backend
pytest
```

**Frontend production build:**

```bash
cd frontend
npm run build
```

## Dataset Handling & Cleaning Rules

- **Demo Dataset**: ~5,000 Indian retail transactions (Rice, Oil, Tea, Dal, Biscuits, Snacks, Cold Drinks, Soap, Staples, Dairy, Household) with ~5% injected noise (missing `CustomerID`, duplicates, negative return quantities, zero prices).
- **Custom CSV Upload & Column Mapping**: Drag-and-drop CSV upload previews headers locally in the browser and maps custom columns (`Date`, `Product`, `Quantity`, `UnitPrice`, `InvoiceNo`, optional `CustomerID`, `CurrentStock`, `StockCode`, `Category`).
- **Currency Conversion**: Supports `INR ₹` (preserved as-is) and `GBP £ -> INR ₹` with an editable conversion rate (default `105.0`).
- **Missing `CustomerID`**: Rows without `CustomerID` are **retained** for revenue/order totals and **excluded** from RFM segmentation. If no usable `CustomerID` column exists, RFM charts display an unavailable state while sales and forecasting remain active.
- **Missing `CurrentStock`**: When `CurrentStock` is absent, deterministic simulated stock values are generated and flagged across the UI with an amber **`Simulated Stock`** / **`Stock levels are simulated`** badge.

## Known Limitations

- **Limited History (`< 20` rows)**: When an uploaded CSV contains fewer than 20 rows, forecasts fall back to simple daily averages and display `"Limited history: forecasts use simple averages"`. Products with fewer than 4 historical periods use a weighted moving average fallback rather than Ridge Regression.
- **Sudden Events**: Statistical/ML forecasts rely on historical patterns and may not anticipate sudden disruptions such as unscheduled festivals, promotions, or supply shocks.
- **Customer Insights**: RFM segmentation and Win-Back actions require valid `CustomerID` values in the dataset.
- **Simulated Stock**: When actual inventory levels are omitted from the CSV, stockout alerts compare real/forecasted demand against simulated stock estimates rather than physical shelf counts.
- **Opportunity Estimates**: Rupee opportunity values represent estimates from historical pricing and demand models, not guaranteed future revenue.
