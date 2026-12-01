# ShareWay Web App

Web application for **passengers** and **drivers** of ShareWay (startup FundaTech): scheduled shared rides with verified drivers in Lima, Peru.

This project is part of the final assignment for the *Fundamentos de Arquitectura de Software* course (UPC). The backend follows a microservices architecture with Domain-Driven Design, and this frontend is organized by the same bounded contexts.

> This repo is **not** the admin panel (`shareway-admin-web`) nor the mobile app (`shareway-mobile-app`).

## Scope

The web is for **self-service and planning**; everything that happens inside the car lives in the mobile app.

| Client | Does |
| --- | --- |
| **Web (this repo)** | Passengers: schedule trips, see proposals, book with a card, my bookings (with the boarding PIN and QR), cards and payments. Drivers: onboarding (documents, vehicles), weekly schedule, published departures ("Mis salidas") with accept/reject of groups, read-only trips and earnings. Public pages: home (`/`) and emergency tracking (`/seguimiento/:token`). |
| **Mobile app** | Real-time trip operation: book on the spot, board with QR or PIN, trip in progress, map and emergency alerts. |
| **Admin web** | Internal management: driver verification, settlements, alerts. |

Both roles have **Mi cuenta** (`/passenger/account`, `/driver/account`) to edit their name and phone, change the password and delete the account.

The web can show a trip but never operates it (no boarding validation, start, finish or cancel).

**Sign-in.** New accounts confirm their email with a 6-digit code, and each login asks for a new code (two-step verification) when the backend has `TWO_FACTOR_ENABLED`. Both steps happen on `/verify`. If the backend returns a token directly (2FA off) or an older backend does not send a code, the web logs in as before.

## Stack

- [Angular](https://angular.dev) 22 — standalone components, signals, new control flow, lazy-loaded features
- [Angular Material](https://material.angular.dev) (Material 3) with a custom ShareWay theme
- TypeScript (strict mode + strict templates)
- [Vitest](https://vitest.dev) via the Angular CLI unit-test builder
- [gts](https://github.com/google/gts) (Google TypeScript Style Guide: ESLint + Prettier)
- [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator) for the boarding QR code

The UI is in Spanish; code, routes and commits are in English.

## Getting started

Requirements: Node.js 24 and npm 11.

```bash
npm ci
npm start          # http://localhost:4200
```

`npm start` runs the dev server with `proxy.conf.json`, which forwards every `/api` request to the API Gateway (`https://shareway-api-gateway.onrender.com`). This avoids CORS issues during local development.

> The backend runs on Render's free tier: the first request after a period of inactivity may take a while (HTTP 503/504) while the services wake up.

### Trying the public tracking page

Until the backend publishes `GET /api/v1/public/tracking/{token}`, the development build answers these tokens with simulated data: `/seguimiento/demo-en-curso`, `/seguimiento/demo-alerta`, `/seguimiento/demo-finalizado` and `/seguimiento/demo-vencido`. Production always calls the backend.

### Scripts

| Script          | Description                                       |
| --------------- | ------------------------------------------------- |
| `npm start`     | Dev server with the API proxy                     |
| `npm run build` | Production build into `dist/shareway-web-app/`    |
| `npm test`      | Unit tests (`npm test -- --watch=false` for CI)   |
| `npm run lint`  | Lint and format check with gts                    |
| `npm run fix`   | Auto-fix lint and formatting issues               |

## Configuration

The only setting is the API base URL, defined in Angular environment files (no secrets are stored in the code):

| File                                          | `apiBaseUrl`                                          |
| --------------------------------------------- | ----------------------------------------------------- |
| `src/environments/environment.development.ts` | `/api/v1` (served through the dev-server proxy)       |
| `src/environments/environment.ts`             | `https://shareway-api-gateway.onrender.com/api/v1`    |

All backend calls go through the **API Gateway**; microservices are never called directly. The aggregated Swagger UI is available at <https://shareway-api-gateway.onrender.com/docs>.

## Project structure

```
src/
  app/
    core/                # singletons: auth, HTTP interceptors, guards, layout (shell, public home page)
    shared/              # style guide components (card, chip, banner, button, empty state, QR, route)
    iam/                 # login, registration, email code and "Mi cuenta" (/login, /register, /verify, account)
    driver-management/   # driver profile, documents, vehicles, weekly schedule
    trip-planning/       # trip requests, match proposals and driver departures (Mis salidas)
    booking/             # fares, bookings (PIN and QR) and cancellations
    payments/            # payment methods, payments, driver earnings
    trip-execution/      # read-only driver trips and the public emergency tracking page
    app.routes.ts        # top-level routes (lazy-loads each bounded context)
  environments/          # apiBaseUrl per environment
  styles/                # style guide tokens, Material palettes and global helpers
  styles.scss            # global styles and Material theme
```

Each bounded context contains `model/` (TypeScript interfaces matching backend DTOs), `services/` (one `*ApiService` per resource, the only place that uses `HttpClient`), `pages/`, and a `*.routes.ts` file loaded lazily from `app.routes.ts`.

## Workflow

- **GitFlow:** `main` and `develop`; `feature/us-XX-short-description` branches start from `develop` and return via pull request; `release/x.y.z` and `hotfix/x.y.z-description` branches. Semantic versioning.
- **Commits:** [Conventional Commits](https://www.conventionalcommits.org) (`feat:`, `fix:`, `test:`, `docs:`, `chore:`, `refactor:`).
- **CI:** GitHub Actions (`.github/workflows/ci.yml`) runs `npm ci`, lint, tests and build on every push and pull request to `develop` and `main`.

## Deployment

The app is deployed as a **Render Static Site** defined in [`render.yaml`](render.yaml) (Blueprint):

- Build command: `npm ci && npm run build`
- Publish directory: `dist/shareway-web-app/browser`
- Rewrite rule: `/*` → `/index.html` so Angular's router handles every route

To deploy, create a new Blueprint in Render pointing to this repository.
