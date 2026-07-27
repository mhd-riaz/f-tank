#ifndef CONTROL_FACTORY_RESET_BUTTON_H
#define CONTROL_FACTORY_RESET_BUTTON_H

#include <cstdint>

#include "alert/AlertManager.h"

/**
 * @file FactoryResetButton.h
 * @brief Debounced long-press physical factory-reset button (E3, FR-10).
 *
 * Reads a single active-low GPIO (internal pull-up — no external wiring
 * required) and requires an unbroken `kFactoryResetHoldMs` press before
 * signaling a reset. Fully non-blocking; all timing is millis()-based via the
 * same `staggerElapsed` helper the rest of the control layer uses (NFR-1).
 *
 * While the press is being counted it raises `AlertId::kFactoryResetPending`
 * so the existing AlertManager drives the buzzer/app-visible feedback — this
 * class never touches the buzzer pin directly, avoiding any contention with
 * AlertManager's own pattern state machine.
 *
 * This class only DETECTS the gesture. The control loop (main.cpp) owns the
 * actual NVS wipe + reboot, exactly like the API-triggered reset path, so the
 * wipe logic exists in exactly one place.
 */
namespace control {

constexpr uint32_t kFactoryResetDebounceMs = 30;    ///< contact-bounce settle time
constexpr uint32_t kFactoryResetHoldMs = 5000;       ///< required unbroken hold

class FactoryResetButton {
  public:
    FactoryResetButton(uint8_t pin, alert::AlertManager& alerts) : pin_(pin), alerts_(alerts) {}

    /// Configure the pin. Call once from setup().
    void begin();

    /// Cooperative servicing; non-blocking. Call frequently from loop().
    void update(uint32_t nowMs);

    /// True exactly once when a full hold completes; clears itself on read
    /// (same one-shot pattern as BleProvisioner::justProvisioned()).
    bool consumeTriggered() {
        const bool t = triggered_;
        triggered_ = false;
        return t;
    }

  private:
    uint8_t pin_;
    alert::AlertManager& alerts_;

    bool rawLevel_ = false;      ///< last-seen (possibly bouncy) pressed level
    bool stablePressed_ = false;  ///< debounced press currently in progress
    uint32_t lastChangeMs_ = 0;
    uint32_t pressStartMs_ = 0;
    bool triggered_ = false;
};

}  // namespace control

#endif  // CONTROL_FACTORY_RESET_BUTTON_H
