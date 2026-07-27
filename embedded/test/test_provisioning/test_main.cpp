#include <unity.h>

#include "provisioning/ProvisioningSession.h"
#include "provisioning/ScanResultsCodec.h"

using provisioning::ProvisioningSession;
using provisioning::SessionState;

namespace {

void test_idle_after_reset() {
    ProvisioningSession s;
    s.reset();
    TEST_ASSERT_EQUAL(static_cast<int>(SessionState::kIdle), static_cast<int>(s.state()));
    TEST_ASSERT_FALSE(s.isReady());
}

void test_collecting_then_ready() {
    ProvisioningSession s;
    s.reset();
    TEST_ASSERT_TRUE(s.setSsid("MyNetwork"));
    TEST_ASSERT_EQUAL(static_cast<int>(SessionState::kCollecting), static_cast<int>(s.state()));
    TEST_ASSERT_TRUE(s.setPassword("secretpass"));
    TEST_ASSERT_EQUAL(static_cast<int>(SessionState::kReady), static_cast<int>(s.state()));
    TEST_ASSERT_TRUE(s.isReady());
    TEST_ASSERT_EQUAL_STRING("MyNetwork", s.ssid());
    TEST_ASSERT_EQUAL_STRING("secretpass", s.password());
}

void test_open_network_empty_password_ok() {
    ProvisioningSession s;
    s.reset();
    s.setSsid("OpenNet");
    TEST_ASSERT_TRUE(s.setPassword(""));  // open network
    TEST_ASSERT_TRUE(s.isReady());
}

void test_empty_ssid_rejected() {
    ProvisioningSession s;
    s.reset();
    TEST_ASSERT_FALSE(s.setSsid(""));
    TEST_ASSERT_EQUAL(static_cast<int>(SessionState::kInvalid), static_cast<int>(s.state()));
}

void test_oversized_ssid_rejected() {
    ProvisioningSession s;
    s.reset();
    char big[40];
    for (int i = 0; i < 39; ++i)
        big[i] = 'A';
    big[39] = '\0';
    TEST_ASSERT_FALSE(s.setSsid(big));
}

void test_invalid_tz_rejected() {
    ProvisioningSession s;
    s.reset();
    s.setSsid("Net");
    s.setPassword("pass");
    TEST_ASSERT_FALSE(s.setTz(""));
    TEST_ASSERT_EQUAL(static_cast<int>(SessionState::kInvalid), static_cast<int>(s.state()));
}

void test_oversized_password_rejected() {
    ProvisioningSession s;
    s.reset();
    s.setSsid("Net");
    char big[80];
    for (int i = 0; i < 79; ++i)
        big[i] = 'p';
    big[79] = '\0';  // exceeds kPasswordSize (64)
    TEST_ASSERT_FALSE(s.setPassword(big));
    TEST_ASSERT_EQUAL(static_cast<int>(SessionState::kInvalid), static_cast<int>(s.state()));
    TEST_ASSERT_FALSE(s.isReady());
}

void test_invalid_field_after_ready_drops_out() {
    // Becoming ready then receiving a bad field must drop back out of ready
    // (a half-valid session must never be committed).
    ProvisioningSession s;
    s.reset();
    s.setSsid("Net");
    s.setPassword("pass");
    TEST_ASSERT_TRUE(s.isReady());
    TEST_ASSERT_FALSE(s.setSsid(""));  // invalid SSID overwrite
    TEST_ASSERT_FALSE(s.isReady());
    TEST_ASSERT_EQUAL(static_cast<int>(SessionState::kInvalid), static_cast<int>(s.state()));
}

void test_reset_recovers_after_invalid() {
    ProvisioningSession s;
    s.reset();
    TEST_ASSERT_FALSE(s.setSsid(""));  // -> kInvalid
    s.reset();                         // start over
    TEST_ASSERT_EQUAL(static_cast<int>(SessionState::kIdle), static_cast<int>(s.state()));
    TEST_ASSERT_TRUE(s.setSsid("Net2"));
    TEST_ASSERT_TRUE(s.setPassword("pw"));
    TEST_ASSERT_TRUE(s.isReady());
}

void test_valid_tz_keeps_ready() {
    ProvisioningSession s;
    s.reset();
    s.setSsid("Net");
    s.setPassword("pass");
    TEST_ASSERT_TRUE(s.setTz("IST-5:30"));
    TEST_ASSERT_TRUE(s.isReady());
    TEST_ASSERT_EQUAL_STRING("IST-5:30", s.tz());
}

void test_scan_results_round_trip() {
    const char* ssids[] = {"NetworkOne", "NetworkTwo", "OpenGuest"};
    uint8_t buf[provisioning::kScanResultsBufferSize];
    size_t len = provisioning::encodeScanResults(ssids, 3, buf, sizeof(buf));
    TEST_ASSERT_TRUE(len > 0);

    char decoded[provisioning::kMaxScanResults][network::kSsidSize];
    size_t count = provisioning::decodeScanResults(buf, len, decoded, provisioning::kMaxScanResults);
    TEST_ASSERT_EQUAL(3, count);
    TEST_ASSERT_EQUAL_STRING("NetworkOne", decoded[0]);
    TEST_ASSERT_EQUAL_STRING("NetworkTwo", decoded[1]);
    TEST_ASSERT_EQUAL_STRING("OpenGuest", decoded[2]);
}

void test_scan_results_empty() {
    uint8_t buf[provisioning::kScanResultsBufferSize];
    size_t len = provisioning::encodeScanResults(nullptr, 0, buf, sizeof(buf));
    TEST_ASSERT_EQUAL(1, len);  // just the count byte
    TEST_ASSERT_EQUAL(0, buf[0]);
}

void test_scan_results_drops_extra_entries_beyond_max() {
    const char* ssids[provisioning::kMaxScanResults + 3];
    char names[provisioning::kMaxScanResults + 3][8];
    for (int i = 0; i < provisioning::kMaxScanResults + 3; ++i) {
        snprintf(names[i], sizeof(names[i]), "N%d", i);
        ssids[i] = names[i];
    }
    uint8_t buf[provisioning::kScanResultsBufferSize];
    size_t len = provisioning::encodeScanResults(ssids, provisioning::kMaxScanResults + 3, buf,
                                                  sizeof(buf));
    TEST_ASSERT_TRUE(len > 0);
    TEST_ASSERT_EQUAL(provisioning::kMaxScanResults, buf[0]);
}

void test_scan_results_truncates_oversized_ssid() {
    char big[64];
    for (int i = 0; i < 63; ++i)
        big[i] = 'A';
    big[63] = '\0';
    const char* ssids[] = {big};
    uint8_t buf[provisioning::kScanResultsBufferSize];
    size_t len = provisioning::encodeScanResults(ssids, 1, buf, sizeof(buf));
    TEST_ASSERT_TRUE(len > 0);
    TEST_ASSERT_EQUAL(1, buf[0]);
    TEST_ASSERT_EQUAL(provisioning::kMaxSsidLen, buf[1]);  // truncated, not overflowed

    char decoded[provisioning::kMaxScanResults][network::kSsidSize];
    size_t count = provisioning::decodeScanResults(buf, len, decoded, provisioning::kMaxScanResults);
    TEST_ASSERT_EQUAL(1, count);
    TEST_ASSERT_EQUAL(provisioning::kMaxSsidLen, strlen(decoded[0]));
}

void test_scan_results_rejects_null_outbuf() {
    const char* ssids[] = {"Net"};
    TEST_ASSERT_EQUAL(0, provisioning::encodeScanResults(ssids, 1, nullptr, 16));
}

void test_scan_results_decode_malformed_stops_safely() {
    uint8_t buf[3] = {1, 200, 0};  // claims a 200-byte SSID in a 3-byte buffer
    char decoded[provisioning::kMaxScanResults][network::kSsidSize];
    size_t count = provisioning::decodeScanResults(buf, sizeof(buf), decoded,
                                                    provisioning::kMaxScanResults);
    TEST_ASSERT_EQUAL(0, count);  // malformed entry rejected, no OOB read
}

}  // namespace

int main(int, char**) {
    UNITY_BEGIN();
    RUN_TEST(test_idle_after_reset);
    RUN_TEST(test_collecting_then_ready);
    RUN_TEST(test_open_network_empty_password_ok);
    RUN_TEST(test_empty_ssid_rejected);
    RUN_TEST(test_oversized_ssid_rejected);
    RUN_TEST(test_oversized_password_rejected);
    RUN_TEST(test_invalid_field_after_ready_drops_out);
    RUN_TEST(test_reset_recovers_after_invalid);
    RUN_TEST(test_invalid_tz_rejected);
    RUN_TEST(test_valid_tz_keeps_ready);
    RUN_TEST(test_scan_results_round_trip);
    RUN_TEST(test_scan_results_empty);
    RUN_TEST(test_scan_results_drops_extra_entries_beyond_max);
    RUN_TEST(test_scan_results_truncates_oversized_ssid);
    RUN_TEST(test_scan_results_rejects_null_outbuf);
    RUN_TEST(test_scan_results_decode_malformed_stops_safely);
    return UNITY_END();
}
