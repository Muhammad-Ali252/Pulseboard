# Pulseboard: SaaS Admin Dashboard

A full-stack admin dashboard for a subscription (SaaS) business: revenue analytics, customers, invoices, monthly reports and role-based team management.

**Angular 22 · Tailwind CSS · Chart.js · ASP.NET Core 8 Web API · Entity Framework Core · SQL Server · JWT · Clean Architecture**

**Live demo:** https://pulseboard-dashboard.pages.dev
Demo accounts are one click away on the sign-in page (Admin, Manager, Viewer).

![Dashboard](docs/screenshots/dashboard-light.png)

| Dark mode | Mobile |
|---|---|
| ![Dark mode](docs/screenshots/dashboard-dark.png) | <img src="docs/screenshots/mobile.png" width="260" alt="Mobile view"> |

| Customers | Reports |
|---|---|
| ![Customers](docs/screenshots/customers.png) | ![Reports](docs/screenshots/reports.png) |

---

## Features

- **Dashboard**: revenue, active subscriptions, new customers and churn rate, each compared with the previous 30 days; a 12-month revenue chart, customers by plan, recent orders and a team activity feed.
- **Customers**: search, status filter, server-side paging, add / edit / delete with validation. Card layout on phones, table on desktop.
- **Orders**: status tabs, search, and inline status changes with optimistic UI and rollback on error.
- **Reports**: 12-month revenue and orders chart, totals, average order value and **CSV export**.
- **Team** (Admin only): invite members, change roles, disable accounts. The main admin is protected from deletion and demotion.
- **Role-based access** enforced on **both** sides: Angular guards hide what a role can't use, and the API rejects it with `403`.
  | Role | Can do |
  |---|---|
  | Admin | Everything, including team management and deletes |
  | Manager | Add and edit customers, change order status |
  | Viewer | Read-only |
- **Audit log**: every change is recorded with who did it and when.
- **Dark mode**, remembered per device; follows the system setting on first visit.
- **Production details**: JWT session expiry with auto sign-out on `401`, loading skeletons, empty and error states with retry, toasts, accessible labels and focus styles, lazy-loaded routes.

## Architecture

```
pulseboard/
├── frontend/                      Angular 22 (standalone components, signals)
│   └── src/app/
│       ├── core/                  auth, API service, guards, interceptors, models, demo backend
│       ├── layout/                app shell: sidebar, top bar, mobile drawer
│       ├── pages/                 dashboard, customers, orders, reports, users, settings
│       └── shared/                chart wrapper, icons, badge, pager, modal
└── backend/                       ASP.NET Core 8, Clean Architecture
    └── src/
        ├── Pulseboard.Domain/          entities, enums, pricing rules (no dependencies)
        ├── Pulseboard.Application/     use-case services, DTOs, interfaces, errors
        ├── Pulseboard.Infrastructure/  EF Core + SQL Server, JWT, password hashing, seed data
        └── Pulseboard.Api/             controllers, auth setup, error middleware, Swagger
```

Dependencies point inward: **Api → Infrastructure → Application → Domain**. The Application layer depends only on interfaces (`IAppDbContext`, `IJwtTokenService`, `IPasswordHasher`, `ICurrentUser`), so business logic doesn't know about SQL Server or HTTP.

**Demo mode.** The live demo runs without a server: an Angular HTTP interceptor (`core/mock-api.interceptor.ts`) answers the same routes with the same JSON as the real API, and keeps changes in the browser. Setting `useMock: false` in `src/environments/environment.ts` switches the app to the real API with no other code changes.

## Run it locally

### Requirements
- Node.js 20+ and npm
- .NET 8 SDK
- SQL Server or SQL Server LocalDB (installed with Visual Studio)

### 1. API
```bash
cd backend/src/Pulseboard.Api
dotnet run --launch-profile https
```
Swagger opens at `https://localhost:7180/swagger`. On first run the database `PulseboardDb` is created and filled with sample data.

- Connection string: `ConnectionStrings:Default` in `appsettings.json` (defaults to LocalDB).
- JWT key: set in `appsettings.Development.json` for local use. For production, set `Jwt__Key` as an environment variable (32+ characters).
- Sign in through Swagger: `POST /api/auth/login` → copy the token → **Authorize**.

### 2. Frontend
```bash
cd frontend
npm install
npm start
```
Open `http://localhost:4200`. To use the real API, set `useMock: false` in `src/environments/environment.ts`.

### Demo accounts
| Email | Password | Role |
|---|---|---|
| admin@pulseboard.dev | Admin@123 | Admin |
| manager@pulseboard.dev | Manager@123 | Manager |
| viewer@pulseboard.dev | Viewer@123 | Viewer |

New team members get the temporary password `Welcome@123`.

## API

All routes except login need `Authorization: Bearer <token>`. Errors always return `{ "message": "..." }`.

| Method | Route | Roles |
|---|---|---|
| POST | `/api/auth/login` | anyone |
| GET | `/api/dashboard/summary` | all |
| GET | `/api/reports/monthly` | all |
| GET | `/api/activity` | all |
| GET | `/api/customers?search=&status=&page=&pageSize=` | all |
| GET | `/api/customers/{id}` | all |
| POST / PUT | `/api/customers`, `/api/customers/{id}` | Admin, Manager |
| DELETE | `/api/customers/{id}` | Admin |
| GET | `/api/orders?search=&status=&page=&pageSize=` | all |
| PATCH | `/api/orders/{id}/status` | Admin, Manager |
| GET / POST | `/api/users` | Admin |
| PUT / DELETE | `/api/users/{id}` | Admin |

## Deploy the demo to Cloudflare Pages

1. Push this repo to GitHub.
2. Cloudflare dashboard → **Workers & Pages → Create → Pages → Connect to Git** → pick the repo.
3. Settings:
   - Root directory: `frontend`
   - Build command: `npm run build`
   - Build output directory: `dist/pulseboard-web/browser`
4. Deploy. `public/_redirects` makes page refreshes on deep links (like `/customers`) work.

## Database notes

The API calls `EnsureCreated` on startup so the first run is one click. For ongoing work, switch to EF Core migrations:
```bash
dotnet tool install --global dotnet-ef
cd backend
dotnet ef migrations add InitialCreate -p src/Pulseboard.Infrastructure -s src/Pulseboard.Api
```
Then replace `EnsureCreatedAsync()` with `MigrateAsync()` in `Program.cs` (drop the existing `PulseboardDb` first).

## Author

**Muhammad Ali**, Full-Stack Developer
[GitHub](https://github.com/Muhammad-Ali252) · muhammadalidev0007@gmail.com
