# Decisions log

Decisions taken by the team during development, when the project specification
did not settle a question. Each entry says what was decided and why.

## Phase 0 — project setup

- **Role home pages.** `/driver/home` lives in `driver-management` (it shows the
  verification checklist). `/passenger/home` is a small page in `core/layout`
  because it summarizes several bounded contexts.
- **Root URL.** `/` redirects to `/login`; logged-in users are sent from there to
  their home by `guestGuard`. (Replaced in phase 6 by the public home page.)

## Phase 1 — auth (US-31, US-32)

- **Branch name.** A `feature/us-32-login` branch already existed with no
  commits of its own; it was left untouched and the work happens in
  `feature/us-32-auth`, the name requested for this phase.
- **No GitHub CLI.** `gh` is not installed, so features are merged locally with
  `git merge --no-ff` and pushed at the end.
- **502 also means "service starting".** While testing the gateway, Render
  answered 502 (not only 503/504) while services were waking up, so the error
  interceptor shows "El servicio está iniciando, intenta en unos segundos" for
  502, 503 and 504.
- **Backend error messages.** The snackbar shows the backend `message` as is
  (we cannot translate free text). When the body has no `message`, a Spanish
  message per status is used.
- **401 on login/register** means wrong credentials, not an expired session: it
  shows the message and does not log out. Any other 401 logs out and goes to
  `/login`.
- **Opt-out of the global snackbar.** `SILENT_STATUSES` (an `HttpContextToken`)
  lets a service handle statuses such as a 404 meaning "not created yet".
- **ADMIN login.** The token is discarded right away and the login page shows a
  notice to use the admin panel, so an admin never keeps a session here.
- **returnUrl.** After login the app only honors a `returnUrl` inside the
  user's own area (`/passenger/...` or `/driver/...`).
- **Tolerant JWT parsing.** `role` may come as `PASSENGER` or `ROLE_PASSENGER`
  (or as a `roles` array); the user id is `userId`, falling back to `sub`.
- **User name in the shell** comes from `GET /users/me`; if it fails, the email
  from the token is shown.
- **`core` uses the IAM API service.** `AuthService` (core) calls
  `AuthApiService` (iam) so all `/auth` and `/users` calls stay in the IAM
  bounded context.
- **Locale.** `es-PE` is registered and the default currency is PEN, so the
  standard `date` and `currency` pipes already format for Peru.

## Phase 2 — driver onboarding (US-16 to US-19, US-30)

- **Re-login after becoming a driver.** We do not keep the password, so after
  the profile is created the page asks the user to confirm their password and
  logs in again to get a DRIVER token. "Ingresar más tarde" logs out instead.
- **Document upload.** `type` is sent as a multipart form field next to the
  `file` part (not also as a query param, to avoid Spring joining both values).
  The client accepts PDF, JPG and PNG up to 10 MB; the backend still decides.
- **Latest document per type.** If a type was uploaded several times, the page
  shows the most recent upload. Approved documents cannot be replaced from the
  UI.
- **Plate format.** `^[A-Z0-9]{3}-\d{3}$`: the specification says `ABC-123`, and real
  Peruvian plates may mix letters and digits in the first block (`A1B-234`).
  The input uppercases and inserts the dash automatically.
- **Vehicle year.** Between 1980 and next year (no backend rule was documented).
- **Availability.** A 404 on `GET /drivers/me/availability` is treated as an
  empty schedule. Times are shown as `HH:mm` even if the backend sends
  `HH:mm:ss`. Slots of the same day cannot overlap and must end after they
  start.
- **Driver home.** Each request (profile, documents, vehicles) fails
  independently, so the checklist still renders if one service is down.

## Phase 3 — payments and earnings (US-25, US-26)

- **DTOs confirmed.** The Payments & Settlement OpenAPI spec (read-only GET of
  `/v3/api-docs/payments-settlement`) matches the API contract. It also defines the
  payment statuses `PENDING | AUTHORIZED | REJECTED | CAPTURED | VOIDED`, the
  `last4` pattern `\d{4}` and `expMonth` 1..12 / `expYear` 2000..2100.
- **Simulated decline.** Outside production the card form shows a "Simular
  tarjeta rechazada" checkbox that sends `tok_declined`, so the rejection flow
  can be demoed without inventing a card number.
- **Expired cards.** The form rejects cards that expired before the current
  month.
- **Delete confirmation** is inline on the card ("¿Eliminar esta tarjeta?")
  instead of a dialog, to keep the page simple.
- **Payment history** shows the captured amount when present, otherwise the
  authorized amount, and sorts by the latest relevant date.
- **Settlement detail** has its own route (`/driver/earnings/:id`) and uses
  `GET /settlements/me/{id}`.
- **Driver home** shows the earnings summary next to the verification
  checklist; if the summary fails, the rest of the page still works.

## Phase 4 — trips and bookings (US-02, US-03, US-04, US-12, US-23, US-24)

- **OpenAPI specs unavailable.** The Driver Management, Trip Planning, Booking
  and Trip Execution specs answered 502/503 for about 25 minutes (Render free
  tier), so these DTOs follow the API contract. Only Payments could be checked.
- **Legacy ids in Trip Planning.** `TripPlanningApiService` is the only place
  that knows `passengerId`/`driverId` are Long: numeric ids are sent as
  numbers, UUIDs as strings, and responses are normalized to string ids.
- **"My trip requests".** `GET /trip-requests` is not filtered by user, so the
  service filters on the client by passenger id and the page shows a
  "Disponible próximamente" notice. Other passengers' requests are never shown.
- **No `GET /trip-requests/{id}`.** The detail page takes the request from the
  list.
- **Match proposals.** "Buscar conductores" calls
  `POST /trip-requests/{id}/match-proposals` with an empty body; the response
  may be one proposal or a list.
- **Places and operationZone.** The selector offers 5 districts and 5
  universities with fixed coordinates. `operationZone` is the district code of
  the origin (for example `PUEBLO_LIBRE`), since no list of zones was
  documented.
- **Seats requested.** Between 1 and 4.
- **Booking flow.** "Reservar" on a proposal opens
  `/passenger/bookings/new?requestId=...`. Fare and booking need a `groupId`
  that no endpoint returns, so that page shows "Disponible próximamente" unless
  a `groupId` query param is present. `/passenger/bookings/:id` shows the
  status, a refresh button and cancellation with the penalty returned by the
  backend.
- **Idempotency-Key.** Created with `crypto.randomUUID()` on the first
  "Reservar" click, reused on retries after an error, and discarded once the
  booking is accepted.
- **Cancellable statuses.** `REQUESTED`, `GROUPED` and `CONFIRMED`.
- **Trip Execution adapter.** Spanish statuses (`PROGRAMADO`, `EN_CURSO`,
  `FINALIZADO`, `CANCELADO` and close variants) map to English ones; anything
  else is `UNKNOWN` and the raw value is displayed. Boarding results map to
  `VALID`, `INVALID` or `LOCKED`.
- **Boarding PIN.** 4 to 6 digits, method `PIN`.
- **Driver trips.** There is no "my trips" endpoint, so `/driver/trips` shows a
  notice and lets the driver open a trip by its code. Because Trip Execution
  has no authentication, the page hides the actions when the trip's
  `driverId` is not the logged-in driver (client-side check only).
- **Placeholder removed.** The phase 0 `ComingSoonPage` was deleted once every
  route had its page.

## Phase 5 — UI style guide (`feature/ui-style-guide`)

Only the look changed: logic, services and routes stay the same.

- **Exact guide colors.** The Material palettes are generated from the guide
  colors (`ng generate @angular/material:theme-color`) and the exact values
  (primary `#0F5F73`, soft `#D9EEF2`, accent `#F2A31B`, error `#C2362B`, ink
  and border greys) are pinned with `mat.theme-overrides`. Material
  "surface" is white (*Superficie*) and the page background is `#F4F7F8`
  (*Fondo*), so cards stand out as in the mockups.
- **Tokens.** `src/styles/_tokens.scss` holds the SCSS variables and emits
  them as `--sw-*` custom properties; components use the custom properties.
- **Pill buttons.** The guide asks for 12-18 px radii, but every button in the
  mockups is fully rounded, so buttons are pills (48 px; 52 px when full
  width) and the 12-18 px radii are used for fields (12), cards (16) and the
  auth card (18).
- **Labels above the fields.** Material's outlined field puts the label inside
  the border, so forms use a plain `<label>` above each `mat-form-field`
  (`.sw-field`) and no `mat-label`. Selects are linked with
  `aria-labelledby`.
- **Icons.** `mat-icon` keeps its default font set class and that class is
  mapped in CSS to *Material Symbols Rounded* (weight 400, no fill), which
  gives a 2 px stroke with rounded ends on a 24 px grid. Registering the font
  set through DI pulled Material code into the initial bundle (+120 kB), so
  it is done in CSS.
- **Shared components.** `app-status-chip` (success shows a check, as in the
  guide), `app-notice-banner` (amber, red, info and grey),
  `app-card`, `app-empty-state` (EME-03 / CON-E4 model, used for every
  empty, not-found and load-error state) and the `appButton` directive
  (principal, secundario, peligro, suave). They replace the old
  `ComingSoonNotice` and the per-page `mat-card`, `.empty` and `.notice`
  styles.
- **Layout.** Desktop (960 px and up) uses the 248 px sidebar in primary dark
  from ADM-02 with the role menu and the user (initials, name, role and
  logout) at the bottom, plus a white top bar with the screen title. Phones
  use a top bar with the screen title and a back arrow; the menu opens as a
  drawer with the same sidebar. The back arrow goes back in the app history,
  or to the role home on a direct visit. On the home screen the arrow is
  replaced by the menu button. The page `h1` is visually hidden on phones
  because the top bar already shows the title. Desktop "back" links on
  detail pages are hidden on phones for the same reason.
- **No bottom navigation.** CON-09 shows a bottom bar with 4 entries, but each
  role has 6 menu entries, so the drawer is kept for both roles.
- **PAS-07 without "Predeterminada".** The backend has no default card, so the
  radio buttons of the mockup are replaced by the delete action (icon only on
  phones). Expiry keeps the existing `MM/YYYY` format.
- **CON-02 checklist.** The chip shows the existing checklist detail (Aprobado,
  En revisión, Rechazado, Sin subir, vehicle count) and a short hint per
  state replaces the file name, which the checklist model does not have.
  The progress text stays "X de Y listos". The "Entendido" button of the
  mockup is not used because the screen is a page, not a step.
- **CON-09 empty agenda.** Until the backend has "my trips", both tabs show the
  empty state, an info banner explains it and the driver can still open a
  trip by its code.
- **Trip requests list** uses the CON-09 date block (day, number, month) for
  each request.
- **Login and register** follow ADM-01: brand panel in primary dark on
  desktop, form card on the right; on phones only the logo and the card.


## Phase 6 — web scope and API sync (`feature/us-21-web-scope-and-api-sync`, US-21)

- **What each client does.** The mobile app (Flutter) handles everything that
  happens during the trip: book on the spot, board with QR or PIN, trip in
  progress, map and the emergency button. The web handles self-service and
  planning: schedule trips, bookings, cards and payments, driver onboarding
  (documents, vehicles), published departures and earnings, plus the public
  pages (home and emergency tracking). The admin web handles internal
  management. Rule: nothing done inside the car lives in the web; the web may
  show a trip but never operates it.
- **OpenAPI specs checked.** Read-only GET of `/v3/api-docs/*` on the gateway
  on 2026-11-29. Trip Planning, Booking and Payments match the contract of
  the plan, with these differences (the spec wins):
  - `GET /driver-availabilities/{id}/match-proposals` exists and returns the
    passengers grouped in a departure (`DriverGroupProposalResponse`). "Mis
    salidas" uses it to show the group before accepting it.
  - `FareEstimateResponse.ruleVersion` is an integer (shown as `v2`).
  - `POST /trip-requests/{id}/match-proposals` answers 200 with a list.
  - `seatsRequested` and `availableSeats` are optional in the requests; the
    web always sends them.
  - Booking also exposes `GET /fare-rules` and `/fare-rules/{id}` (not used).
  Driver Management and Trip Execution answered 502 ("API documentation is
  not available") during the whole session, so the trip DTO (`ViajeDto`)
  follows the plan and the adapter is tolerant (see below).
- **Trip Planning ids.** Ids are UUID strings and the backend takes the user
  from the token, so the Long id adapter, the client-side "my requests"
  filter and their notices were removed.
- **Driver departures.** The `/driver-availabilities` resource is called
  `DriverAvailability` in code (same as the DTO) and "Mis salidas" in the UI
  (`/driver/offers`). The weekly schedule of Driver Management is now
  "Horario habitual", and both pages explain the difference. The zone list
  is the districts of the place selector, so passenger requests and driver
  departures share the same `operationZone` codes. Up to 8 seats.
- **Accepting a group** is disabled while the group has no passengers, and
  rejecting asks for an inline confirmation.
- **Booking a proposal.** "Reservar" passes `requestId` and the proposal
  `groupId` as query params. The page shows the fare and the passenger's
  cards; the default option is "Usar mi última tarjeta activa", which sends
  no `paymentMethodId`. If the passenger has no cards, booking is disabled
  with a link to add one; if the cards cannot be loaded, the backend default
  is used.
- **My bookings.** `GET /bookings` has no trip data, so the list joins each
  booking with the passenger's trip requests to show the route and date (if
  that call fails the list still shows the bookings). Active bookings come
  first, soonest trip first.
- **PIN and QR** are shown only when the booking is `CONFIRMED` and the
  backend sent `boardingPin` or `qrToken`. The QR is drawn as an inline SVG
  with `qrcode-generator` (small, ES module, no dependencies), without
  `innerHTML` or canvas.
- **Driver trips are read only.** Boarding validation, start, finish and
  cancel were removed with their API methods, forms and tests. "Mis viajes"
  uses `GET /trips/mine`: "Próximos" (scheduled or in progress) grouped as
  this week, next week, later and without date; "Historial" latest first.
  The "open a trip by code" form was removed. The notice shows how many
  departures are still open in "Mis salidas".
- **Tolerant trip adapter.** The shape of `ruta.puntos[]` is not documented,
  so a point may be a string or an object (`nombre`, `etiqueta`,
  `descripcion`, `direccion` or `label`, plus `lat`/`lng` or
  `latitud`/`longitud`).
- **Public home page.** `/` is the landing page (guestGuard still sends
  logged-in users to their home) and unknown URLs go to `/`. "Descarga la
  app" points to the app section of the same page until the app is
  published.
- **Public tracking page.** `/seguimiento/:token` is in Spanish because the
  backend builds that URL. Same three states as the mobile app: live, alert
  sent and expired (410 or a finished trip, EME-03 style), plus not found
  (404) and a load error. It refreshes every 30 s while the trip is active
  and stops afterwards; a failed refresh keeps the data on screen with a
  note. The emergency contact text is gender neutral. No map for now (the
  plan makes it optional).
- **Public requests.** A `PUBLIC_REQUEST` HTTP context flag makes the auth
  interceptor skip the token and the error interceptor skip the logout on
  401, so a logged-in user who opens a tracking link keeps their session.
- **Simulated tracking.** The gateway still answers 401 on
  `/api/v1/public/tracking/*`, so outside production the tokens
  `demo-en-curso`, `demo-alerta`, `demo-finalizado` and `demo-vencido`
  answer with simulated data. Real tokens always call the backend.
- **Menus.** Passenger: Inicio, Programar viaje, Mis solicitudes, Mis
  reservas, Tarjetas, Mis pagos, and "Quiero ser conductor" at the end so the
  onboarding stays reachable. Driver: Inicio, Mis salidas, Mis viajes,
  Horario habitual, Documentos, Vehículos, Ganancias.
- **Shared pieces.** The CON-09 date block moved to the global page styles
  (`.sw-date`); `app-route-stops`, `app-qr-code` and `app-public-header` are
  new shared components.

## Phase 7 — email verification and 2FA (`feature/us-xx-email-verification-2fa`)

- **Contract.** Driver Management has the flow programmed but not deployed,
  so the web follows the contract given for this phase and the tests use
  simulated responses. Where it differs from section 4.2 of the plan, the
  given contract wins: register returns `purpose` plus the user fields
  (not `emailVerificationRequired`), resend returns `remainingResends`,
  and every error carries a `code`.
- **Both login modes.** Login accepts 200 with a token (`TWO_FACTOR_ENABLED`
  off) and 202 with a challenge. The response body decides, not the status:
  a body with `challengeId` is a challenge.
- **Older backend.** If register answers without `challengeId` (the
  currently deployed backend), the web logs in right away as before, so
  sign-up keeps working until the new backend is released.
- **One page.** `/verify` serves both purposes. It is not guest-only,
  because a passenger who just became a driver logs in again while still
  holding the old token. The challenge lives in a signal in memory; a reload
  or opening the URL directly goes to `/login`.
- **Code field.** A single field (not six boxes): `inputmode="numeric"`
  and `autocomplete="one-time-code"` let phones fill the code from the
  email, and pasting a full code works. Non-digits are removed and the code
  is sent once it has six digits; the "Verificar" button stays for manual
  sending.
- **Errors by `code`.** A new `HANDLED_ERROR_CODES` HTTP context lists the
  codes a caller shows itself, so the error interceptor skips the snackbar:
  login handles `EMAIL_NOT_VERIFIED`; verify handles `INVALID_CODE`,
  `CODE_EXPIRED`, `CHALLENGE_LOCKED` and `CHALLENGE_UNAVAILABLE`; resend
  handles the resend codes. Other codes, such as `EMAIL_DELIVERY_FAILED` on
  register, show a Spanish text per code in the snackbar, which wins over
  the backend `message`.
- **Error states.** `INVALID_CODE` shows the attempts left when they come,
  and `remainingAttempts: 0` counts as locked. `CODE_EXPIRED` turns the
  amber banner red and enables "Reenviar código". `CHALLENGE_LOCKED` and
  `CHALLENGE_UNAVAILABLE` replace the card with the EME-03 style error state
  and "Volver a iniciar sesión". `RESEND_LIMIT_REACHED` hides the resend
  button but keeps the field, because the last code may still be valid.
- **Cooldown length.** The contract does not name the field of
  `RESEND_COOLDOWN`, so the page reads `resendAvailableIn`, `retryAfter`,
  `retryAfterSeconds` or `secondsRemaining`, then the `Retry-After`
  header, and waits 60 s (the plan's cooldown) if none is present.
- **Session-safe 401.** `/auth/email/verify`, `/auth/2fa/verify` and
  `/auth/challenges/resend` join login and register in the list of
  endpoints whose 401 never logs out.
- **Become a driver.** The new login after creating the driver profile also
  goes through `/verify` when the backend asks for a code, and then lands on
  the driver home. The optional backend change (a new token from
  `POST /users/me/driver-profile`) is not assumed.
- **Admins.** If an admin passes the code, the session is closed with the
  message to use the admin panel, as the login page already does.
- **Bundle budget.** The verification logic in `AuthService` is part of the
  initial bundle (504.89 kB, budget warning at 500 kB). The budget was left
  as is; it is a warning, not an error.

## Phase 8 — account page (`feature/us-36-account-page`, US-36)

- **One page for both roles.** "Mi cuenta" lives in the IAM context and is
  mounted at `/passenger/account` and `/driver/account`, as the last entry
  of both menus. It has three cards: personal data, password and delete.
- **Contract.** `PATCH /users/me`, `PUT /users/me/password` and
  `POST /users/me/deletion` follow the account plan (sections 1.1 to 1.3).
  They are deployed in Driver Management (`main`). A 404 is still shown
  as "Esta opción todavía no está disponible" instead of the generic
  snackbar, only as a fallback if a route goes missing (for example after
  a rollback).
- **Only changed fields.** The profile form sends the fields that differ
  from `/users/me`, so the PATCH always has at least one. The email is
  shown read only.
- **Shared profile.** A new `CurrentProfile` store keeps the `/users/me`
  response. The shell reads it for the name in the sidebar, so an edited
  name shows there right away. The shell clears it when it starts, so a
  new session never shows the previous user.
- **Wrong password keeps the session.** The backend answers 422 with
  `INVALID_CURRENT_PASSWORD` or `PASSWORD_UNCHANGED`; the interceptor only
  logs out on 401, and a 401 with `INVALID_CURRENT_PASSWORD` (sent by
  mistake) does not log out either. The page shows both codes on their
  field, through `HANDLED_ERROR_CODES`, instead of the snackbar.
- **Delete dialog.** A Material dialog asks for the password and calls the
  API itself, so a wrong password or `ADMIN_ACCOUNT` is shown inside the
  dialog, which stays open (and cannot be dismissed while deleting). On
  success the session is closed and the user lands on `/` with "Tu cuenta
  fue eliminada.".
- **Bundle budget.** The initial bundle grows to 507.11 kB (warning at
  500 kB) because the shell now uses the profile store; it stays a warning.
