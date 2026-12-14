import test from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { getDailyMissions, getLevel, MISSIONS, resolveMission } from "../public/src/missions.js";
import { getRecipients, isAuthorizedAlertSender, safeEqual, validateTelegramInitData } from "../netlify/functions/shared.mjs";

function signedInitData(botToken, fields) {
  const dataCheckString = Object.entries(fields).sort(([a], [b]) => a.localeCompare(b)).map(([key, value]) => `${key}=${value}`).join("\n");
  const secretKey = createHmac("sha256", "WebAppData").update(botToken).digest();
  const hash = createHmac("sha256", secretKey).update(dataCheckString).digest("hex");
  const params = new URLSearchParams(fields);
  params.set("hash", hash);
  return params.toString();
}

test("daily missions are stable for a day and have resolvable history IDs", () => {
  const first = getDailyMissions("2026-12-14");
  assert.equal(first.length, 3);
  assert.deepEqual(first, getDailyMissions("2026-12-14"));
  assert.equal(resolveMission(first[0].id).title, first[0].title);
  assert.equal(resolveMission("daily:2026-12-14:8"), null);
});

test("level increases every 100 XP", () => {
  assert.equal(getLevel(0), 1);
  assert.equal(getLevel(99), 1);
  assert.equal(getLevel(100), 2);
  assert.equal(MISSIONS.length, 5);
});

test("Telegram init data accepts valid signatures and rejects tampering or expiration", () => {
  const token = "test-token";
  const now = 1_800_000_000_000;
  const fields = {
    auth_date: String(Math.floor(now / 1000)),
    user: JSON.stringify({ id: 12345, first_name: "Agent" })
  };
  const valid = signedInitData(token, fields);
  assert.equal(validateTelegramInitData(valid, token, now).id, 12345);
  assert.equal(validateTelegramInitData(`${valid}&user=${encodeURIComponent('{"id":999}')}`, token, now), null);
  const expired = signedInitData(token, { ...fields, auth_date: String(Math.floor(now / 1000) - 86_401) });
  assert.equal(validateTelegramInitData(expired, token, now), null);
});

test("constant-time comparison and alert sender authorization are exact", () => {
  assert.equal(safeEqual("secret", "secret"), true);
  assert.equal(safeEqual("secret", "secreT"), false);
  assert.equal(isAuthorizedAlertSender(42, { ALERT_ALLOWED_USER_IDS: "11, 42" }), true);
  assert.equal(isAuthorizedAlertSender(142, { ALERT_ALLOWED_USER_IDS: "42" }), false);
  assert.deepEqual(getRecipients({ ALERT_RECIPIENT_IDS: "123, -100456, 123" }), ["123", "-100456"]);
  assert.deepEqual(getRecipients({ ALERT_RECIPIENT_IDS: "123, invalid" }), []);
});
