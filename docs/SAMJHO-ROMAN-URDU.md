# Pulseboard: project ko samjho (interview / client call ke liye)

Ye file sirf tumhare liye hai. GitHub pe rakhna hai ya nahi, tumhari marzi.

## 1. Project ek line mein
"Ye ek SaaS company ka admin dashboard hai. Angular frontend hai, ASP.NET Core 8 API hai jo Clean Architecture pe bani hai, SQL Server database hai, aur JWT ke saath role-based access hai."

## 2. Request ka safar (sab se zyada poocha jata hai)
Jab user Customers page kholta hai:
1. `customers.ts` → `ApiService.customers()` call karta hai.
2. `authInterceptor` request mein `Authorization: Bearer <token>` laga deta hai.
3. API mein `CustomersController.List()` → `CustomerService.ListAsync()`.
4. Service `IAppDbContext` se EF Core query banati hai (search, status filter, paging) → SQL Server.
5. Entity → `CustomerDto` mein convert hoti hai → JSON wapas.
6. Agar token expire ho → API `401` deti hai → `sessionInterceptor` user ko logout karke login page pe bhej deta hai.

## 3. Clean Architecture kyun?
- **Domain**: sirf entities aur rules (jaise plan ki price). Kisi cheez pe depend nahi karta.
- **Application**: business logic (services). Ye sirf interfaces jaanti hai, SQL Server ya HTTP ko nahi.
- **Infrastructure**: asli kaam, yani EF Core, JWT banana, password hash.
- **Api**: controllers, auth setup, error handling.
- Faida: kal database badalna ho ya test likhne hon to business logic ko chhedna nahi parta.

## 4. Security
- Password **hash** hota hai (ASP.NET Identity ka PBKDF2 hasher), plain text kabhi save nahi hota.
- Login fail pe ek hi message aata hai ("Invalid email or password"), taake koi ye pata na laga sake ke kaunsi email register hai.
- Roles **dono jagah** check hote hain: Angular mein guards/buttons hide, aur API mein `[Authorize(Roles = ...)]`. Sirf frontend pe check karna kaafi nahi hota, kyun ke koi bhi seedha API call kar sakta hai.
- JWT key appsettings mein nahi, production mein environment variable mein honi chahiye.

## 5. Angular mein kya modern use kiya
- Standalone components (NgModule nahi).
- **Signals** state ke liye (`signal`, `computed`, `effect`).
- Naya control flow: `@if`, `@for`, `@switch`.
- Lazy-loaded routes: har page ka apna chunk, pehli load fast.
- Functional interceptors aur guards.
- Reactive Forms validation ke saath.

## 6. Demo mode kaise kaam karta hai
`mock-api.interceptor.ts` ek nakli backend hai jo browser mein chalta hai. Ye wahi routes aur wahi JSON deta hai jo asli API deti hai. Is liye live demo bina server ke Cloudflare Pages pe chal jata hai. `environment.ts` mein `useMock: false` karo to app asli API se baat karne lagti hai.

## 7. Mushkil sawal jo aa sakte hain
- **Customer delete hua to uske orders ka kya?** Order mein `CustomerName` ka snapshot save hota hai aur FK `SetNull` hai. Invoice record mein rehta hai.
- **Dashboard ke numbers kaise bante hain?** `DashboardService`: pichle 30 din vs us se pehle ke 30 din. Churn = churned customers / total.
- **Paging kahan hoti hai?** Server pe (`Skip/Take`), taake hazaron records pe bhi tez rahe.
- **Errors ka format?** Har error `{ "message": "..." }`. `ExceptionMiddleware` aur custom exceptions (`NotFoundException` waghera) ye kaam karte hain.
- **Aage kya add karoge?** Refresh tokens, EF migrations, unit tests (xUnit), email invites, Docker.

## 8. Pehli dafa chalane se pehle
Main is code ko .NET pe compile nahi kar saka (us machine pe .NET SDK nahi tha). Angular wala hissa build aur test ho chuka hai. Backend ek dafa Visual Studio mein chala ke dekh lo. Agar koi error aaye to mujhe bhej dena.

## 9. AI assistant ("Ask your data") kaise kaam karta hai
- Top bar mein **Ask AI** button hai. Mobile pe neeche se sheet khulti hai, desktop pe right side drawer.
- User sawal likhta hai, wo `POST /api/ask` pe jata hai (JWT ke peeche, max 300 characters).
- **AI kabhi SQL nahi likhta.** Us ke paas sirf 4 fixed, read-only tools hain (`AnalyticsTools.cs`): revenue, customers, order stats aur top customers. AI tool chunta hai, hum query chalate hain aur sirf JSON result AI ko wapas dete hain.
- Har input check hota hai: galat `group_by` default pe chala jata hai, date sirf `YYYY-MM-DD` mein, aur limit 1 se 10 ke beech.
- System prompt kehta hai: sirf tool ke data se jawab do, apne number mat banao, period batao, chhota jawab do, user ki zubaan mein jawab do.
- **Demo mode:** API key na ho to `DemoAssistant` keywords dekh kar wahi tools chalata hai. Free hai aur number phir bhi asli hote hain.
- **Key kahan rakhni hai:** `dotnet user-secrets set "Anthropic:ApiKey" "..."` (Pulseboard.Api folder mein). Production mein environment variable `Anthropic__ApiKey`. appsettings.json ya git mein kabhi nahi.
- **Daily limit:** har user ke 20 sawal aur sab ke mila kar 300 sawal roz (`Ai` section). Limit khatam ho to `429`, AI band ho to `503` (aur wo sawal count nahi hota).
- **Interview mein kya kehna hai:** "Maine LLM ko database ka direct access nahi diya. Model sirf meri banayi hui validated, read-only functions call kar sakta hai. Is se prompt injection se data change ya leak nahi ho sakta, aur har number asli query se aata hai."

