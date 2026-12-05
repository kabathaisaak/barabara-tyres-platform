# Express Services Auto Care Westlands Platform

An integrated **tyre sales, spare parts and automotive services management system** for a Kenyan business:
online shop, workshop job cards, spare-parts importation, multi-warehouse inventory, customers, finance and reports.

- **Frontend:** Angular 22 (standalone components, signals) + Tailwind CSS 4
- **Backend:** Python 3.12+, Django 5.2 LTS, Django REST Framework, token auth
- **Payments:** M-Pesa Daraja STK Push (simulation mode built in), card, cash, bank transfer
- **Currency/tax:** KES, prices VAT-inclusive (16%); imports use duty, IDF (3.5%) and RDL (2.5%)

The business name, products, customers and prices in the demo data are samples.

## Quick start

```bash
# 1. Backend
cd backend
python -m venv .venv && source .venv/bin/activate      # Windows: .venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env                                     # optional; defaults work for local dev
python manage.py migrate
python manage.py seed_demo                               # demo catalogue, orders, job cards, imports
python manage.py runserver                               # http://localhost:8000

# 2. Frontend (new terminal)
cd frontend
npm install
npm start                                                # http://localhost:4200
```

- Shop: http://localhost:4200
- Staff back office: http://localhost:4200/admin (demo login **admin / admin12345**, change it)
- Django admin: http://localhost:8000/django-admin/
- Tests: `cd backend && python manage.py test tests`

## Modules

| Module | Backend app | Frontend |
|---|---|---|
| Tyre sales (new, grade, commercial, motorcycle, 4x4, special) | `catalog`, `sales` | `/`, `/product/:id`, `/cart` |
| Grade tyre inspection records (tread mm, condition, sidewall, repairs, grade, photos) | `catalog.TyreInspection` | product page, admin Inventory → Inspection |
| Tyre repairs & workshop (8-step job card) | `workshop` | `/services`, admin Workshop |
| Spare parts (12 categories, make/model/year compatibility) | `catalog.Fitment` | `/parts` |
| Import management (suppliers, POs, documents, shipping, customs, landed cost) | `imports` | admin Imports |
| Inventory (warehouses, reservations, movements, transfers) | `inventory` | admin Inventory |
| Customers (profiles, vehicles, purchase history) | `customers` | admin Customers |
| Finance & payments (M-Pesa, cash, card, bank, invoices, expenses) | `finance`, `sales` | admin Finance, invoices |
| Reports (sales, profit, expenses, stock, workshop, feedback) | `finance.reports` | admin Dashboard, Reports |

## How the workflows run

**Tyre & parts sale:** customer picks a category, searches by size, brand or vehicle (parts are checked against make, model and year) → adds to cart → checkout verifies live stock and **reserves** it → chooses delivery zone or branch collection (optionally books fitting, which opens a job card) → pays. M-Pesa sends an STK push; when the callback confirms, the order is marked paid, an invoice number is issued and the reserved stock is **deducted**. Cash/bank orders stay reserved until staff confirm payment or hand over the goods. Every status change sends an SMS (logged in `Notification`, plug in your SMS gateway), and completed orders invite a rating.

**Workshop job card:** 1 check-in (customer, registration, mileage) → 2 inspection (tread per wheel, findings) → 3 job card with services, parts and estimate → 4 customer approval (staff, or the customer on the tracking page) → 5 technician assignment → 6 service execution (work, alignment readings, rotation; parts issued from stock) → 7 supervisor quality check (fail sends it back) → 8 payment and release with a receipt. Online bookings and roadside calls (with location) enter at step 1.

**Imports:** register supplier → purchase order in supplier currency → documents (commercial invoice, packing list, bill of lading required; IDF, PVoC, customs entry tracked) → shipping & customs status → goods received with counted and damaged quantities → post to warehouse. Landed cost = CIF + duty + IDF + RDL + port, clearing and transport, allocated by FOB value; import VAT is shown as recoverable. Posting updates stock, recalculates weighted-average cost and (optionally) sets selling prices to landed cost × markup + VAT.

## API overview

Public (no login): `GET /api/products/` (filters `kind, tyre_category, part_category, size, brand, q, make, model, year, compatible_only`), `GET /api/store/filters/`, `GET /api/store/config/`, `POST /api/store/checkout/`, `GET /api/store/payments/<id>/`, `POST /api/store/bookings/`, `POST /api/store/quotes/`, `GET /api/store/track/?ref=&phone=`, `POST /api/store/jobs/<no>/decision/`, `POST /api/store/feedback/`, `POST /api/payments/mpesa/callback/`.

Staff (token from `POST /api/auth/login/`): `/api/admin/products|orders|quotations|jobs|technicians|suppliers|purchase-orders|customers|vehicles|payments|expenses|movements/`, plus `admin/stock/adjust|transfer/`, `admin/dashboard/`, `admin/reports/?days=30`. Browse them at http://localhost:8000/api/.

## Before going live

- **Database:** set the `POSTGRES_*` variables (see `backend/.env.example`).
- **M-Pesa:** create a Daraja app, set `MPESA_CONSUMER_KEY/SECRET`, `MPESA_SHORTCODE`, `MPESA_PASSKEY`, a public HTTPS `MPESA_CALLBACK_URL`, and set `MPESA_ENV=production` after testing in sandbox. Restrict the callback URL to Safaricom IPs at your proxy.
- **Cards:** the card form is a placeholder; integrate a gateway (e.g. Pesapal, Flutterwave, DPO) and pass its authorisation reference to checkout.
- **SMS:** wire `finance.services.notify` to an SMS provider (e.g. Africa's Talking).
- **KRA eTIMS:** submit invoices/receipts to eTIMS for tax compliance.
- **Security:** set a strong `DJANGO_SECRET_KEY`, `DJANGO_DEBUG=false`, real `ALLOWED_HOSTS`/CORS origins, and replace the demo admin password.
- **Deploy:** build the frontend (`npm run build`) and serve `dist/frontend/browser` with Nginx, proxying `/api` and `/media` to Gunicorn running `config.wsgi`.
