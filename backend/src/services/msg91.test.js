
import assert from "node:assert/strict";
import test from "node:test";

import {
  getAccessTokenRequestId,
  sendWidgetOtp,
  verifyWidgetAccessToken
} from "./msg91.js";

import { normalizePhone } from "../utils/phone.js";

test("sends OTP through the configured MSG91 widget", async (t) => {
  const originalFetch = globalThis.fetch;
  const originalWidgetId = process.env.MSG91_WIDGET_ID;
  const originalAuthKey = process.env.MSG91_AUTHKEY;

  process.env.MSG91_WIDGET_ID = "test-widget";
  process.env.MSG91_AUTHKEY = "test-auth-key";

  globalThis.fetch = async (url, options) => {
    assert.equal(
      url,
      "https://api.msg91.com/api/v5/widget/sendOtp"
    );

    assert.equal(options.headers.authkey, "test-auth-key");

    assert.deepEqual(JSON.parse(options.body), {
      widgetId: "test-widget",
      identifier: "919876543210"
    });

    return {
      ok: true,
      status: 200,
      json: async () => ({
        type: "success",
        message: "request-123"
      })
    };
  };

  t.after(() => {
    globalThis.fetch = originalFetch;

    if (originalWidgetId === undefined) {
      delete process.env.MSG91_WIDGET_ID;
    } else {
      process.env.MSG91_WIDGET_ID = originalWidgetId;
    }

    if (originalAuthKey === undefined) {
      delete process.env.MSG91_AUTHKEY;
    } else {
      process.env.MSG91_AUTHKEY = originalAuthKey;
    }
  });

  assert.equal(
    await sendWidgetOtp("919876543210"),
    "request-123"
  );
});

test("extracts request ID from access-token claims", () => {
  const payload = Buffer.from(
    JSON.stringify({ requestId: "request-123" })
  ).toString("base64url");

  assert.equal(
    getAccessTokenRequestId(`header.${payload}.signature`),
    "request-123"
  );
});

test("verifies provider access token using MSG91 Authkey", async (t) => {
  const originalFetch = globalThis.fetch;
  const originalAuthKey = process.env.MSG91_AUTHKEY;

  process.env.MSG91_AUTHKEY = "test-auth-key";

  globalThis.fetch = async (url, options) => {
    assert.equal(
      url,
      "https://api.msg91.com/api/v5/widget/verifyAccessToken"
    );

    assert.equal(options.headers.authkey, "test-auth-key");

    assert.deepEqual(JSON.parse(options.body), {
      "access-token": "provider-access-token"
    });

    return {
      ok: true,
      status: 200,
      json: async () => ({
        type: "success",
        message: "verified"
      })
    };
  };

  t.after(() => {
    globalThis.fetch = originalFetch;

    if (originalAuthKey === undefined) {
      delete process.env.MSG91_AUTHKEY;
    } else {
      process.env.MSG91_AUTHKEY = originalAuthKey;
    }
  });

  const result = await verifyWidgetAccessToken(
    "provider-access-token"
  );

  assert.equal(result.type, "success");
});

test("normalizes Indian phone numbers", () => {
  assert.equal(
    normalizePhone("0091 (98765) 43210"),
    "919876543210"
  );
});
