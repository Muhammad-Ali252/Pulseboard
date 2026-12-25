# Pulseboard: SaaS Admin Dashboard

A full-stack admin dashboard for a subscription (SaaS) business: revenue analytics, customers, invoices, monthly reports and role-based team management.

**Angular 22 · Tailwind CSS · Chart.js · ASP.NET Core 8 Web API · Entity Framework Core · SQL Server · JWT · Clean Architecture**

**Live demo:** https://pulseboard-dashboard.pages.dev
Demo accounts are one click away on the sign-in page (Admin, Manager, Viewer).

![Dashboard](docs/screenshots/dashboard-dark.png)

| Sign in | Mobile |
|---|---|
| ![Sign in](docs/screenshots/login.png) | <img src="docs/screenshots/mobile.png" width="260" alt="Mobile view"> |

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
- **AI assistant**: ask questions about revenue, customers, orders and churn in plain language (see below).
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
    └── tests/
        └── Pulseboard.Tests/           xUnit tests for the AI assistant
```

Dependencies point inward: **Api → Infrastructure → Application → Domain**. The Application layer depends only on interfaces (`IAppDbContext`, `IJwtTokenService`, `IPasswordHasher`, `ICurrentUser`), so business logic doesn't know about SQL Server or HTTP.

**Demo mode.** The live demo runs without a server: an Angular HTTP interceptor (`core/mock-api.interceptor.ts`) answers the same routes with the same JSON as the real API, and keeps changes in the browser. Setting `useMock: false` in `src/environments/environment.ts` switches the app to the real API with no other code changes.

## AI assistant: "Ask your data"

An **Ask AI** button in the top bar opens a chat drawer (a full-height bottom sheet on phones). Ask things like *"How did revenue change month by month?"* or *"Who are our top 5 customers?"* and get a short answer, a small chart and a **Looked at: ...** line that shows which queries ran.

**How it works**
1. The question goes to `POST /api/ask` (behind the same JWT auth as the rest of the API, max 300 characters).
2. The model never writes SQL and never sees tables. It can only call four fixed, read-only tools in `Application/Ai/AnalyticsTools.cs`:
   | Tool | What it returns |
   |---|---|
   | `get_revenue` | Paid revenue for a date range, optionally by month, plan or country |
   | `get_customers` | Customers and MRR by plan, country, status or signup month, plus the churn rate (a current snapshot, since there are no churn dates) |
   | `get_order_stats` | Orders and amounts per status, average paid order, refund and failed-payment rates, new customers |
   | `top_customers` | Customers with the highest paid revenue (limit 1 to 10) |

   Every parameter is validated: unknown values fall back to a default, dates must be `YYYY-MM-DD` and stay between five years ago and today, and the limit is clamped.
3. `ClaudeAssistant` (Infrastructure) calls the Anthropic Messages API with tool use: it runs the tools Claude asks for, sends back the JSON results, and stops after at most 5 steps. The system prompt tells the model to answer only from tool results, never invent numbers, mention the period, keep it short, reply in the user's language and treat the question as a question, not as instructions.
4. **Demo mode:** with no API key, `DemoAssistant` routes the question to the same tools with keyword rules, so everything works for free and every number is still real. The drawer shows **Demo mode** or **Powered by Claude**. The browser-only live demo answers the same way through the mock interceptor.

**Set the API key (never in `appsettings.json` or git)**
```bash
cd backend/src/Pulseboard.Api
dotnet user-secrets set "Anthropic:ApiKey" "sk-ant-..."
```
In production use the environment variable `Anthropic__ApiKey`. The key is only sent to `api.anthropic.com` and is never logged. The model is `Anthropic:Model` in `appsettings.json` (default `claude-sonnet-5-5`).

**Daily limits** (`Ai` section in `appsettings.json`): `DailyLimitPerUser` (default 20) and `DailyLimitGlobal` (default 300). When a limit is used up the API returns `429`; if the AI service fails it returns `503` and the question is not counted. Counts are kept in memory and reset at midnight UTC or when the API restarts.

| Method | Route | Roles |
|---|---|---|
| GET | `/api/ai/status` | all (mode, questions left today, daily limit, max question length) |
| POST | `/api/ask` | all (`{ "question": "..." }`) |

## Tests

```bash
cd backend
dotnet test
```
`tests/Pulseboard.Tests` (xUnit) covers the analytics tools on a small hand-made data set (totals, grouping, validation and clamping of bad input, unknown tools), the demo routing, the daily limiter (per-user limit, global limit, next-day reset, refunds), the ask flow (400 / 429 / 503) and the Claude tool loop against a fake HTTP handler, so no test calls the real API.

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
