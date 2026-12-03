# Frontend (Angular + Tailwind CSS)

```bash
npm install
npm start          # http://localhost:4200, proxies /api and /media to Django on :8000
npm run build      # production build in dist/frontend
```

- `src/app/store/` customer storefront: tyres, product + inspection record, spare parts, workshop booking / roadside / quotations, cart & checkout, tracking.
- `src/app/admin/` staff back office: dashboard, orders & quotes, workshop job cards, inventory, imports, customers, finance, reports.
- `src/app/core/` API client, token auth + guard, cart (signals, saved in localStorage), formatting.
- Tailwind v4 theme tokens and shared component classes live in `src/styles.css`.
