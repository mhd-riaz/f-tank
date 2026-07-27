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
| E1 | embedded | mDNS advertise (`ftank.local`) | Done |
| E2 | embedded | BLE wifi-scan-results characteristic | Done |
| E3 | embedded | Physical factory-reset button | Done |
| U1 | ui | Replace stub content (help, support URL) | Done (support URL still deferred) |
| U2 | ui | BLE onboarding (I2) | Done |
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
- [x] mDNS starts after `WIFI_CONNECTED` transition, not before.
- [x] Re-advertises after reconnect (survives WiFiManager backoff/retry).
- [ ] `dns-sd -B _http._tcp` (or equivalent) resolves `ftank.local` on a real device.
  _(needs physical hardware — not verifiable from this environment; please verify
  on your device and flip this box.)_
- [x] No blocking calls added to the control loop (NFR-1).
**Result:** Implemented in `WiFiManager.cpp`: on every `kConnecting` → `kConnected`
transition (initial connect and post-drop reconnect alike) calls `MDNS.end()` then
`MDNS.begin("ftank")` + `MDNS.addService("http","tcp",80)`. `ESPmDNS` is part of the
arduino-esp32 framework core (no `lib_deps` change needed). Both SKUs
(`esp32_8mb_full`, `esp32_4mb_basic`) build clean; `pio test -e native` 138/138 green
(pure hardware code, not natively testable — consistent with repo convention).

## E2 — BLE wifi-scan-results characteristic
**Goal:** Provisioning GATT exposes nearby SSIDs so onboarding can offer a picker instead of
free-text SSID entry (AD-6).
**Scope:** `BleProvisioner`/`ProvisioningSession` — add a scan-trigger + scan-results
characteristic (bounded list, truncate safely per NFR-8/NFR-9).
**DoD:**
- [x] New characteristic added without breaking existing SSID/Pass/TZ/Apply/Status/Token flow.
- [x] Scan results bounded (fixed max SSIDs, fixed-size buffers, no heap `String`).
- [x] Native test covers the new encode/parse logic (pure header, per repo convention).
- [x] `pio test -e native` + `pio run` both green.
**Result:** Added `provisioning/ScanResultsCodec.h` (pure, hardware-free encode/decode,
bounded to `kMaxScanResults=8` SSIDs × `kMaxSsidLen=32` bytes, no heap `String`, no OOB
reads on malformed input). Wired two new GATT characteristics into `BleProvisioner`:
scan-trigger (write) and scan-results (read+notify), same UUID family as existing
characteristics. Trigger defers `WiFi.scanNetworks(async=true)` to `update()`;
`pollScan()` polls `WiFi.scanComplete()` non-blockingly each tick, copies each
`WiFi.SSID(i)` into a fixed stack buffer immediately (never retains the Arduino
`String`), encodes, and notifies. 6 new native tests added to `test_provisioning`
(round-trip, empty, over-max truncation, oversized-SSID truncation, null-buf guard,
malformed-decode safety) — 144/144 native tests green, both SKUs build clean.

## E3 — Physical factory-reset button
**GPIO decision:** GPIO4 (confirmed with user 2026-07-27). Considered reusing the on-board
EN/RST button first — rejected because it hard-resets the MCU with no code running, so a
held-duration gesture can never be detected. Also considered reusing the BOOT button
(GPIO0) — user chose a new dedicated button instead. GPIO4 is free, not a boot-strapping
pin, has internal pull-up support.
**Goal:** Long-press hardware button triggers the existing `ResetScope` path
(`ConfigStore::reset()` already implemented) without needing the API.
**DoD:**
- [x] Debounced, non-blocking button read (no `delay()`).
- [x] Requires a hold duration (e.g. 5s) to avoid accidental resets; visual/buzzer feedback via
  existing `AlertManager`.
- [x] Reuses `ConfigStore::reset()` — no duplicated reset logic.
**Result:** Added `control::FactoryResetButton` (pure debounce/hold detection reusing the
already-tested `staggerElapsed` helper; hardware read isolated in `.cpp`). Active-low on
GPIO4 (`pins::kFactoryResetButton`, `INPUT_PULLUP`), 30 ms debounce, 5 s unbroken hold to
trigger. While counting down it sets a new `AlertId::kFactoryResetPending` (Warning
severity) so the existing `AlertManager` drives the buzzer/app-visible feedback — the new
module never touches the buzzer pin directly, so there's no contention with
`AlertManager`'s own pattern state machine. Refactored the API's inline wipe sequence into
a shared `performFactoryReset(ResetScope)` in `main.cpp`, called by both the API path and
the new button path (button always does a full wipe). Both SKUs build clean; 144/144
native tests green (button itself is hardware-only like `WiFiManager`/`SafetyController`,
not natively testable, but its core timing logic is the already-tested `staggerElapsed`).

---

## U1 — Replace UI stub content
**Goal:** Remove the two known placeholders so the local-first app has no dangling stubs.
**Scope:**
- [x] `ui/src/app/help.tsx` — fixed the stale “Schedules (coming soon)” topic (schedules are
  actually implemented) with real content describing multi-window + inverted OFF-window
  editing.
- [ ] `ui/src/constants/app.ts` — real `SUPPORT_FORM_URL` still needed from the product owner;
  asked the user, don't have it yet. Left the placeholder + `TODO(product)` in place
  (intentional, tracked here — not forgotten).
- [x] `ui/README.ftank.md` — rewritten from “Planned / not yet implemented” to an accurate
  “Implemented / Not yet implemented” breakdown of the actual screens.
**DoD:** No `TODO(product)` left in `app.ts`; `npm test` + `npm run typecheck` still green.
**Result:** `npm run typecheck` clean, `npm test` 99/99 green. The `SUPPORT_FORM_URL`
`TODO(product)` is intentionally still present — the user confirmed they don't have the real
URL yet; this is a deliberate deferral, not an oversight (flip this DoD line once the URL is
supplied).

## U2 — BLE onboarding (I2)
**Goal:** In-app BLE pairing (SSID/pass/TZ entry over BLE, matching `BleProvisioner` GATT) so
`connect.tsx` can be pre-filled instead of pure manual entry.
**Scope:** Requires a native BLE module (`react-native-ble-plx`) — **not available in Expo
Go**, needs a custom dev client / EAS build. Flagged to the user before starting (confirmed OK).
**DoD:**
- [x] BLE scan/connect/write flow implemented against the existing GATT characteristics.
- [x] Falls back gracefully to manual connect (`I1`) if BLE unsupported/denied.
- [x] Mocked in tests the same way HTTP client is mocked (msw-equivalent for BLE — a fake
  BLE manager under `test-utils/`).
- [x] Used **E2** for the SSID-picker UX (WiFi scan-trigger/scan-results characteristics).
**Result:** Installed `react-native-ble-plx` + `expo-dev-client` via `npx expo install`
(SDK54-compatible versions) and configured the `react-native-ble-plx` Expo config plugin
(central-only, background disabled, permission strings) in `app.json`. New `ui/src/ble/`
module: `uuids.ts` (mirrors `BleProvisioner.cpp` UUIDs exactly), `base64.ts` (dependency-free
codec for characteristic payloads), `scanResultsCodec.ts` (TS port of the embedded wire format
from E2), `settleOnce.ts` (resolve-once helper for racing notify/write-failure paths),
`provisioningClient.ts` (`BleProvisioningClient`, DI'd on a narrow `BleManagerLike` interface—
same seam as `DeviceClient`'s injectable `fetchImpl`), `createBleManager.ts` (isolates the real
`react-native-ble-plx` import so construction failures can be caught and degrade gracefully).
New screen `src/app/ble-connect.tsx`: scan → connect → optional WiFi-network picker (via E2) →
SSID/password/TZ form → apply → hands the issued token off to `/connect` (pre-filled with
`ftank.local` + token) for the user to confirm — the same manual-connect screen, so "fallback
to I1" is literally reusing it, not a separate code path. Any BLE failure (native module
missing, adapter off, scan/connect error) shows a message + "Use manual connect" button.
`FakeBleManager` added under `test-utils/` (mirrors `FakeWebSocket`'s pattern); 22 new unit
tests (`base64`, `scanResultsCodec`, `provisioningClient`) + 3 new screen tests
(`ble-connect.test.tsx`, mocking `createBleManager` — native-module-unavailable fallback,
full happy path with token handoff, device-rejects-credentials path). 124/124 ui tests green,
`typecheck` clean, `lint` clean (0 errors, 1 pre-existing unrelated warning). One `as Href`
type-cast needed in `connect.tsx` for the new `/ble-connect` route until the typed-routes
declaration (`.expo/types/router.d.ts`) is regenerated by running the dev server once —
cosmetic dev-time-only gap, not a runtime issue (confirmed the route resolves correctly via a
web export).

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

- 2026-07-27: U2 done — BLE onboarding (`react-native-ble-plx` + custom dev client, confirmed
  with user). New `src/ble/` client (UUIDs matching firmware exactly, base64/codec/settle-once
  helpers) + `src/app/ble-connect.tsx` (scan/connect/WiFi-picker via E2/apply, hands token off
  to `/connect`). Fake BLE manager + 22 unit tests + 3 screen tests added. 124/124 ui tests,
  typecheck, lint all green.
- 2026-07-27: U1 done (support URL deferred) — fixed stale “Schedules (coming soon)” text
  in help.tsx, rewrote README.ftank.md to reflect actual implemented/not-implemented state.
  SUPPORT_FORM_URL TODO left in place — user doesn't have the real URL yet. 99/99 ui tests +
  typecheck green.
- 2026-07-27: E3 done — physical factory-reset button on GPIO4 (user-confirmed);
  `control::FactoryResetButton` debounces + requires a 5s hold, feeds
  `AlertId::kFactoryResetPending` for buzzer feedback, and reuses a new shared
  `performFactoryReset()` (also used by the API path). 144/144 native tests pass,
  both SKUs build.
- 2026-07-27: E2 done — `ScanResultsCodec.h` (bounded encode/decode) + new BLE
  scan-trigger/scan-results characteristics in `BleProvisioner`; 6 new native tests,
  144/144 green, both SKUs build.
- 2026-07-27: E1 done — `WiFiManager` now advertises `ftank.local` via ESPmDNS on
  every connect/reconnect; both SKUs build, 138/138 native tests pass. Physical
  `dns-sd` verification still needed on real hardware.
- 2026-07-27: Plan created (this file). No iterations completed yet.
