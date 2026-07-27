# f-tank web UI (`ui/`)

Companion app for f-tank. **Local-first control is implemented; cloud/remote mode is
planned.**

Built with Expo SDK 54 (React 19 / RN 0.81), expo-router, react-native-unistyles v3,
zod, TanStack Query, zustand, and expo-secure-store.

## Implemented

- Onboarding/pairing over the local LAN API: manual host entry (the firmware advertises
  `ftank.local` via mDNS — OS-level resolution, the app doesn't browse/enumerate services) or
  BLE pairing (`/ble-connect`) that writes WiFi credentials + timezone to the device and hands
  the issued token off to manual connect to confirm.
- Dashboard: live temperature, per-channel state, and active alerts via WebSocket
  (`useLiveStatus`).
- Schedules: per-channel multi-window editor, including inverted OFF-windows.
- Channel config editor (name, enable, NO/NC polarity, heater-cut flag).
- Maintenance: on-demand event log capture/streaming, OTA update flow.
- Help / About screens.

## Not yet implemented

- Cloud/remote mode: account login and non-LAN device access (depends on the `server/` backend,
  not yet built — see [docs/PROGRESS.md](../docs/PROGRESS.md) S4/U3).
- The real support-form URL is still a placeholder (`src/constants/app.ts`); replace it once
  the product owner provides one.

## BLE onboarding needs a custom dev client

`react-native-ble-plx` has native modules not present in Expo Go. To run/test BLE pairing
locally: `npx expo prebuild` then `npx expo run:ios` / `npx expo run:android` (or an EAS dev
build) instead of the Expo Go QR code. Manual connect (`/connect`) works unchanged in Expo Go —
BLE pairing degrades gracefully to it if the native module or adapter is unavailable.

## Contract

Talks to the device's versioned local API (`/api/v1/...`, bearer token) defined in
[`docs/REQUIREMENTS.md`](../docs/REQUIREMENTS.md) §7.1, and the cloud REST API (planned, `server/`).
Both converge on the same validated config schema — keep the UI forms aligned with that spec.

## Commands (run from `ui/`)

- `npm test` — Jest (jest-expo + RNTL + msw).
- `npm run typecheck` — `tsc --noEmit`.
- `npm run lint` — `expo lint`.

