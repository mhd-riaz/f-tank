#include "control/FactoryResetButton.h"

#include <Arduino.h>

#include "control/ControlLogic.h"

namespace control {

void FactoryResetButton::begin() {
    pinMode(pin_, INPUT_PULLUP);
    rawLevel_ = digitalRead(pin_) == LOW;  // active-low: pressed == LOW
    lastChangeMs_ = millis();
    stablePressed_ = false;
    triggered_ = false;
}

void FactoryResetButton::update(uint32_t nowMs) {
    const bool level = digitalRead(pin_) == LOW;
    if (level != rawLevel_) {
        rawLevel_ = level;
        lastChangeMs_ = nowMs;
    }

    const bool debounced = staggerElapsed(nowMs, lastChangeMs_, kFactoryResetDebounceMs);
    const bool nowStable = debounced && rawLevel_;

    if (nowStable && !stablePressed_) {
        stablePressed_ = true;
        pressStartMs_ = nowMs;
    } else if (!nowStable && stablePressed_) {
        stablePressed_ = false;
        alerts_.set(alert::AlertId::kFactoryResetPending, false);  // released early -> cancel
    }

    if (stablePressed_) {
        if (staggerElapsed(nowMs, pressStartMs_, kFactoryResetHoldMs)) {
            triggered_ = true;
            stablePressed_ = false;  // require a fresh release before it can fire again
            alerts_.set(alert::AlertId::kFactoryResetPending, false);
        } else {
            alerts_.set(alert::AlertId::kFactoryResetPending, true);  // counting down
        }
    }
}

}  // namespace control
