# CurrencyXchange - Currency Exchange & Conversion API

## Overview
A RESTful API-based single page web application for currency exchange and conversion.
Built with KOA Node.js framework, MySQL (MariaDB) database, and Vue.js 3 SPA frontend.
Project #15 from the Web API Development (6005CMD) module.

## Tech Stack
- **Backend**: KOA (Node.js) framework
- **Database**: MySQL (MariaDB)
- **Frontend**: Vue.js 3 SPA with Composition API
- **Styling**: Tailwind CSS
- **Auth**: JWT (jsonwebtoken) with scopes + bcryptjs
- **Build**: Vite

## Architecture

### Backend (`server/`)
- `server/index.ts` - KOA app with middleware stack (error handler, logging, CORS, compression, ETags, body parser, content-type validation, security logging)
- `server/db.ts` - MySQL connection pool, table creation (users, currencies, exchange_rates, conversions, security_logs), seed data
- `server/vite.ts` - Vite dev server integration for KOA
- `server/static.ts` - Static file serving for production
- `server/middleware/auth.ts` - JWT auth with scopes (read/write per resource), role-based access
- `server/middleware/validate.ts` - JSON body validation & content-type enforcement
- `server/middleware/security-logger.ts` - Logs auth events (login/register success/failure, unauthorized/forbidden access, resource deletions) to MySQL
- `server/middleware/data-protection.ts` - X-Confirm-Delete header requirement for DELETEs, pagination helpers with Link headers
- `server/routes/auth.ts` - POST /register, /login (returns JWT with scopes), GET /me
- `server/routes/currencies.ts` - Full CRUD with scope+role checks, pagination
- `server/routes/rates.ts` - Full CRUD with scope+role checks, pagination
- `server/routes/conversions.ts` - POST /convert, GET /conversions with pagination

### Frontend (`client/src/`)
- `App.vue` - Root component with Navbar and router-view
- `router/index.ts` - Vue Router with auth guards (return-based, no deprecated next() callback)
- `stores/auth.ts` - Reactive auth state (token, user) with localStorage
- `api/index.ts` - API client with JWT injection, ETag caching (If-None-Match), pagination header parsing, X-Confirm-Delete for deletions
- `views/` - Login, Register, Dashboard, Converter, ExchangeRates, Currencies (admin), ConversionHistory
- `components/Navbar.vue` - Navigation bar with role-based links

### Shared (`shared/`)
- `types.ts` - TypeScript interfaces for User, Currency, ExchangeRate, Conversion

### Tests (`tests/`)
- `tests/api.test.ts` - 114 automated API endpoint tests covering:
  - CRUD on all resources (currencies, rates, conversions)
  - Authentication (register, login, token validation)
  - Authorization (admin vs user, JWT scopes)
  - Status codes (200, 201, 304, 400, 401, 403, 404, 409, 415)
  - Content-Type validation
  - ETag conditional requests (304 Not Modified)
  - Pagination headers (X-Total-Count, X-Page, Link)
  - Data protection (X-Confirm-Delete requirement)
  - CORS headers
  - Edge cases (invalid JSON, case insensitivity, duplicates)

### API Documentation
- `openapi.yaml` - Complete OpenAPI 3.0 specification

## Database Schema (MySQL)
- `users` - id, username, password (hashed), role (admin/user), created_at
- `currencies` - id, code (unique), name, symbol, created_at
- `exchange_rates` - id, base_currency_code, target_currency_code, rate, updated_at (unique pair constraint, FK to currencies)
- `conversions` - id, user_id, from_currency, to_currency, amount, result, rate_used, created_at (FK to users)
- `security_logs` - id, event_type, ip_address, method, path, status_code, user_id, username, detail, created_at

## Middleware Stack (in order)
1. Error handler (catches all errors, returns JSON)
2. Request logger (logs API requests with timing)
3. CORS (origin-specific, exposes custom headers)
4. Compression (gzip/deflate via koa-compress)
5. Conditional GET (koa-conditional-get)
6. ETag generation (koa-etag)
7. Body parser (JSON only)
8. Content-Type validation (enforces application/json for mutations)
9. Security logger (logs auth events to DB)
10. Route handlers (with authenticate, requireAdmin, requireScope, requireDeleteConfirmation middleware)

## JWT Scopes
- **Admin**: read:currencies, write:currencies, read:rates, write:rates, read:conversions, write:conversions, read:users, write:users
- **User**: read:currencies, read:rates, read:conversions, write:conversions, read:users

## Running
- `bash start.sh` starts MariaDB and the KOA server
- `npx tsx tests/api.test.ts` runs the full test suite (114 tests)
- MariaDB runs with skip-grant-tables (dev only), data in `/home/runner/mysql_data`
- App serves on port 5000

## Demo Accounts
- Admin: username `admin`, password `admin123`
- User: username `demo`, password `user123`

## Seed Data
- 15 world currencies (USD, EUR, GBP, JPY, CAD, AUD, CHF, CNY, INR, BRL, MXN, KRW, SGD, HKD, SEK)
- 19 exchange rate pairs with realistic rates
