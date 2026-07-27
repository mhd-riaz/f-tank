#ifndef PROVISIONING_SCAN_RESULTS_CODEC_H
#define PROVISIONING_SCAN_RESULTS_CODEC_H

#include <cstddef>
#include <cstdint>
#include <cstring>

#include "network/NetworkStore.h"

/**
 * @file ScanResultsCodec.h
 * @brief Hardware-free encode/decode for the BLE wifi-scan-results characteristic
 * (AD-6).
 *
 * Wire format (no padding, no heap allocation, no Arduino String):
 *   [count:1] { [ssidLen:1][ssid bytes, no null terminator] }  * count
 *
 * Bounded to kMaxScanResults entries and kMaxSsidLen bytes per SSID so a
 * malformed/oversized scan can never overflow the fixed characteristic buffer
 * (NFR-8/NFR-9). Decoded on the peer (app) side; decodeScanResults() here
 * exists purely so the format is round-trip verified by native unit tests.
 */
namespace provisioning {

constexpr uint8_t kMaxScanResults = 8;
constexpr uint8_t kMaxSsidLen = network::kSsidSize - 1;  // 32, no null in wire format
constexpr size_t kScanResultsBufferSize =
    1 + static_cast<size_t>(kMaxScanResults) * (1 + kMaxSsidLen);  // count byte + entries

/// Encodes up to kMaxScanResults SSIDs from `ssids` (an array of `ssidCount`
/// C-string pointers) into `outBuf`. Extra entries beyond kMaxScanResults are
/// dropped (not an error); oversized SSIDs are truncated to kMaxSsidLen.
/// Returns the number of bytes written, or 0 if outBuf can't hold even the
/// count byte.
inline size_t encodeScanResults(const char* const* ssids, size_t ssidCount, uint8_t* outBuf,
                                 size_t outBufSize) {
    if (outBuf == nullptr || outBufSize < 1) {
        return 0;
    }
    size_t written = 1;  // reserve the leading count byte
    uint8_t emitted = 0;
    for (size_t i = 0; i < ssidCount && emitted < kMaxScanResults; ++i) {
        const char* ssid = ssids[i];
        if (ssid == nullptr) {
            continue;
        }
        size_t len = strlen(ssid);
        if (len > kMaxSsidLen) {
            len = kMaxSsidLen;
        }
        if (written + 1 + len > outBufSize) {
            break;  // buffer full; stop early rather than overflow it
        }
        outBuf[written++] = static_cast<uint8_t>(len);
        memcpy(&outBuf[written], ssid, len);
        written += len;
        ++emitted;
    }
    outBuf[0] = emitted;
    return written;
}

/// Decodes a buffer produced by encodeScanResults(). Writes each SSID
/// (null-terminated) into outSsids[i] (each sized network::kSsidSize). Returns
/// the number of entries decoded. Bounds-checked against `len`/`maxOut`;
/// stops (without reading out of bounds) on any malformed input.
inline size_t decodeScanResults(const uint8_t* buf, size_t len,
                                 char outSsids[][network::kSsidSize], size_t maxOut) {
    if (buf == nullptr || len < 1) {
        return 0;
    }
    size_t count = buf[0];
    if (count > kMaxScanResults) {
        count = kMaxScanResults;
    }
    size_t pos = 1;
    size_t decoded = 0;
    for (size_t i = 0; i < count && decoded < maxOut; ++i) {
        if (pos + 1 > len) {
            break;
        }
        size_t ssidLen = buf[pos++];
        if (ssidLen > kMaxSsidLen || pos + ssidLen > len) {
            break;  // malformed; stop rather than read out of bounds
        }
        memcpy(outSsids[decoded], &buf[pos], ssidLen);
        outSsids[decoded][ssidLen] = '\0';
        pos += ssidLen;
        ++decoded;
    }
    return decoded;
}

}  // namespace provisioning

#endif  // PROVISIONING_SCAN_RESULTS_CODEC_H
