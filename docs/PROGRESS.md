# f-tank — Completion Plan & Progress Log

> **Purpose:** Single source of truth for "what's left" across the monorepo (`embedded/`,
> `server/`, `ui/`) and a running log of what got done. Subordinate to
> [REQUIREMENTS.md](REQUIREMENTS.md) — cite `FR-*`/`NFR-*`/`AD-*` IDs when relevant.
>
> **How to use this file:**
> - Each iteration is small enough to finish and verify in one sitting, with a concrete
>   "Definition of Done" (DoD) — no iteration should end in an ambiguous state.
> - Before starting an iteration, flip its status to `In Progress`.
> - When an iteration's DoD is fully checked, flip it to `Done`, fill in **Result**, and add a
>   dated line to the [Log](#log) at the bottom. Don't mark `Done` on partial work — split the
>   remainder into a new iteration instead.
> - Decision-gate iterations (marked ⚠️) require the user's explicit sign-off before code is
>   written — do not proceed past them silently.

## Status legend
`Not Started` · `In Progress` · `Blocked` · `Done`

## Overview table

| ID | Track | Iteration | Status |
|----|-------|-----------|--------|
| E1 | embedded | mDNS advertise (`ftank.local`) | Not Started |
| E2 | embedded | BLE wifi-scan-results characteristic | Not Started |
| E3 | embedded | Physical factory-reset button | Blocked (needs GPIO decision) |
| U1 | ui | Replace stub content (help, support URL) | Not Started |
| U2 | ui | BLE onboarding (I2) | Not Started |
| S0 | server | ⚠️ Approve architecture ADRs | Blocked (needs user review) |
| S1 | server | Repo scaffold + device registry skeleton | Not Started |
| S2 | server | Device identity (mTLS) + registry API | Not Started |
| S3 | server | MQTT ingestion → TimescaleDB telemetry | Not Started |
| S4 | server | Web-facing REST API: auth + remote device access | Not Started |
| S5 | server | OTA management service | Not Started |
| S6 | server | Billing / subscription / entitlements | Not Started |
| U3 | ui | Cloud/remote mode (login, remote access) | Not Started |
| S7+ | server | Premium AI, commerce, community | Backlog (not scoped yet) |
| U4 | ui | Premium feature UI | Backlog (not scoped yet) |

---

## E1 — mDNS advertise
**Goal:** Device advertises `ftank.local` on the LAN so the app can auto-discover it (currently
manual-IP only).
**Scope:** `WiFiManager` (or `main.cpp`) calls `MDNS.begin("ftank")` + `MDNS.addService("http",
"tcp", 80)` once WiFi connects; re-advertise on reconnect.
**Out of scope:** app-side mDNS/zeroconf lookup (already exists per ui memory).
**DoD:**
- [ ] mDNS starts after `WIFI_CONNECTED` transition, not before.
- [ ] Re-advertises after reconnect (survives WiFiManager backoff/retry).
- [ ] `dns-sd -B _http._tcp` (or equivalent) resolves `ftank.local` on a real device.
- [ ] No blocking calls added to the control loop (NFR-1).
**Result:** _pending_

## E2 — BLE wifi-scan-results characteristic
**Goal:** Provisioning GATT exposes nearby SSIDs so onboarding can offer a picker instead of
free-text SSID entry (AD-6).
**Scope:** `BleProvisioner`/`ProvisioningSession` — add a scan-trigger + scan-results
characteristic (bounded list, truncate safely per NFR-8/NFR-9).
**DoD:**
- [ ] New characteristic added without breaking existing SSID/Pass/TZ/Apply/Status/Token flow.
- [ ] Scan results bounded (fixed max SSIDs, fixed-size buffers, no heap `String`).
- [ ] Native test covers the new encode/parse logic (pure header, per repo convention).
- [ ] `pio test -e native` + `pio run` both green.
**Result:** _pending_

## E3 — Physical factory-reset button ⚠️ blocked
**Blocked on:** confirmed GPIO pin (hardware decision, not yet made — see REQUIREMENTS §6 /
memory). Do not start until the user confirms a pin.
**Goal (once unblocked):** Long-press hardware button triggers the existing `ResetScope` path
(`ConfigStore::reset()` already implemented) without needing the API.
**DoD (draft, refine once unblocked):**
- [ ] Debounced, non-blocking button read (no `delay()`).
- [ ] Requires a hold duration (e.g. 5s) to avoid accidental resets; visual/buzzer feedback via
  existing `AlertManager`.
- [ ] Reuses `ConfigStore::reset()` — no duplicated reset logic.
**Result:** _pending_

---

## U1 — Replace UI stub content
**Goal:** Remove the two known placeholders so the local-first app has no dangling stubs.
**Scope:**
- [ ] `ui/src/app/help.tsx` — real help content (or explicit decision to keep "coming soon" for
  schedules help, documented as intentional).
- [ ] `ui/src/constants/app.ts` — real `SUPPORT_FORM_URL` (needs the actual Google Form URL from
  the product owner — ask the user, don't invent one).
- [ ] `ui/README.ftank.md` — update from "Planned / not yet implemented" to reflect actual state.
**DoD:** No `TODO(product)` left in `app.ts`; `npm test` + `npm run typecheck` still green.
**Result:** _pending_

## U2 — BLE onboarding (I2)
**Goal:** In-app BLE pairing (SSID/pass/TZ entry over BLE, matching `BleProvisioner` GATT) so
`connect.tsx` can be pre-filled instead of pure manual entry.
**Scope:** Requires a native BLE module (e.g. `react-native-ble-plx`) — **not available in Expo
Go**, needs a custom dev client / EAS build. Flag this to the user before starting since it
changes the local dev workflow.
**DoD:**
- [ ] BLE scan/connect/write flow implemented against the existing GATT characteristics.
- [ ] Falls back gracefully to manual connect (`I1`) if BLE unsupported/denied.
- [ ] Mocked in tests the same way HTTP client is mocked (msw-equivalent for BLE — likely a fake
  BLE manager under `test-utils/`).
- [ ] Depends on **E2** if the SSID-picker UX is wanted; can ship without it (free-text SSID)
  first.
**Result:** _pending_

---

## S0 — ⚠️ Approve server architecture (decision gate)
**Goal:** Get explicit user sign-off on the proposed ADRs in
[server/ARCHITECTURE.md](../server/ARCHITECTURE.md) §19 before any server code is written. The
doc currently states it is a draft, "awaiting your review — not yet approved."
**Action:** Walk through the ADRs (language: Go, Postgres+TimescaleDB, Redis, MQTT broker choice,
etc.) with the user; record decisions/changes directly in `ARCHITECTURE.md`.
**DoD:** `ARCHITECTURE.md` status line updated from "Draft v1... not yet approved" to "Approved".
**Result:** _pending_

## S1 — Repo scaffold + device registry skeleton
**Goal:** Minimal, runnable Go service skeleton — no business logic yet, just the foundation.
**Scope:** `server/` Go module, health endpoint, Postgres migration for a `devices` table,
Docker Compose for local Postgres/Redis, CI (lint + build + test).
**DoD:**
- [ ] `go build ./...` and `go test ./...` green in CI.
- [ ] `docker compose up` brings up Postgres + the service; `/healthz` returns 200.
- [ ] Migration tool chosen and one migration applied.
**Result:** _pending_

## S2 — Device identity (mTLS) + registry API
**Goal:** Devices can register/authenticate to the cloud per P6 (mutual TLS, X.509), matching the
firmware's existing `CloudClient`/`CloudStore` contract (`embedded/src/cloud/`).
**DoD:**
- [ ] Device cert issuance/validation flow defined and implemented.
- [ ] Registry CRUD (identity, firmware version, last-seen) backed by Postgres.
- [ ] Contract-tested against the firmware's actual `CloudTopics.h` payloads (no drift).
**Result:** _pending_

## S3 — MQTT ingestion → TimescaleDB telemetry
**Goal:** Device telemetry (temp, channel state, alerts) flows from MQTT into TimescaleDB.
**DoD:**
- [ ] MQTT broker deployed/integrated; service subscribes per `CloudTopics.h`.
- [ ] Telemetry hypertable + continuous aggregate for at least temperature history.
- [ ] Backpressure/at-least-once handling documented (P9).
**Result:** _pending_

## S4 — Web-facing REST API: auth + remote device access
**Goal:** The `ui/` app can log in to a cloud account and reach a paired device remotely
(Subscription tier), not just on LAN.
**DoD:**
- [ ] Account signup/login (password or OAuth — decide in S0) issuing session tokens.
- [ ] Device pairing-to-account link.
- [ ] Config/status proxy endpoints matching the same schema the local API already uses (keep UI
  forms unchanged where possible — see `ui/README.ftank.md` contract note).
**Result:** _pending_

## S5 — OTA management service
**Goal:** Cloud can store signed firmware images and trigger fleet OTA rollouts, feeding
`embedded/src/ota/`'s existing signature-verification path.
**DoD:**
- [ ] Signed image storage + version metadata.
- [ ] Rollout API (per-device or fleet), status tracked back into the registry.
- [ ] Never signs on a hot path (P7) — signing stays an offline/CI step.
**Result:** _pending_

## S6 — Billing / subscription / entitlements
**Goal:** Tier (Basic/Premium/Subscription) enforced server-side (P8), independent of hardware
flash SKU.
**DoD:**
- [ ] Entitlement model in Postgres; middleware enforces tier on gated endpoints (SD-log access,
  remote access, AI features placeholder).
- [ ] Payment provider integration (Razorpay per architecture doc) for subscription purchase.
**Result:** _pending_

---

## U3 — Cloud/remote mode in the app
**Goal:** App supports account login and remote (non-LAN) device access.
**Depends on:** S4.
**DoD:**
- [ ] Login/account screens added.
- [ ] Existing device-control screens work unchanged against the remote API (same schema).
- [ ] Local-only users see zero change in behavior (P1 — additive only).
**Result:** _pending_

## S7+ / U4 — Backlog (not yet scoped)
Premium AI features (schedule suggestions, fish/algae/plant-health monitoring, aquascaping
ratings, fish community), commerce (merchandise/orders/payments beyond subscription), and their
UI. Do not start detailed planning here until S0–S6 are done — scope will likely shift once the
core platform is live.

---

## Log
_Newest first. One line per completed iteration: date, ID, one-line result._

- 2026-07-27: Plan created (this file). No iterations completed yet.
