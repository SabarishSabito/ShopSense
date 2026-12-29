# Project Rules: ShopSense (React + FastAPI)

## Tech Stack & Structure
- Monorepo layout:
  - `backend/`: Python 3.10+, FastAPI, Uvicorn, Pydantic v2, pandas, numpy, scikit-learn, pytest.
  - `frontend/`: React 18+, Vite, TypeScript, Tailwind CSS, Lucide React icons, Recharts.
- Proxy & Ports:
  - Backend runs on `http://localhost:8000` with all routes prefixed `/api`.
  - Frontend runs on `http://localhost:5173` and proxies `/api` to `http://localhost:8000` in `vite.config.ts`.

## Backend Architecture (`backend/app/`)
- `main.py`: FastAPI app, CORS, router registration, in-memory active dataset store (auto-loads demo dataset on startup).
- `schemas.py`: Strict Pydantic response models for KPIs, time-series, forecasts, RFM segments, and ranked actions.
- `services/demo_data.py`: Generates realistic Indian retail CSV (~5,000 rows, 12 months).
- `services/data_loader.py`: CSV parsing, cleaning, GBP->INR conversion, and simulated stock flagging.
- `services/forecasting.py`: scikit-learn 30-day demand forecasting and stockout alerts.
- `services/rfm.py`: RFM scoring (VIP, Regular, At-Risk) + optional K-Means clustering.
- `services/actions.py`: Unified action engine ranked descending by `estimated_value_inr`.
- `routers/analytics.py`: REST endpoints serving all dashboard and detail views + downloadable report.

## Frontend Architecture (`frontend/src/`)
- `lib/api.ts`: Typed fetch client matching `backend/app/schemas.py`.
- `lib/format.ts`: Indian rupee formatter (`Intl.NumberFormat('en-IN')` -> `₹2,48,750`).
- `components/Sidebar.tsx`: Deep purple/indigo gradient sidebar (`#2D1E5F` to `#4B3494`).
- `pages/`: `Dashboard.tsx`, `Forecasting.tsx`, `Segmentation.tsx`, `Actions.tsx`, `Settings.tsx`.

## UI & Data Constraints
- Match the light card-based dashboard (`#F5F6FA` background, crisp white rounded-xl cards, subtle shadows, green growth badges, amber stock warnings, coral at-risk pills).
- Always badge simulated stock (`Simulated Stock`) and converted demo currency (`Converted to ₹`).
- Never hardcode chart data in React; every card and chart must render from live `/api/*` responses.
- Keep all business and ML logic in `backend/app/services/`; React handles presentation and interaction only.
