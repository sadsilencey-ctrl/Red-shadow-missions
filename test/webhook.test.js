import test from "node:test";
import assert from "node:assert/strict";
import webhook from "../netlify/functions/webhook.mjs";

test("webhook rejects requests without the configured Telegram secret", async () => {
  process.env.TELEGRAM_BOT_TOKEN = "test-token";
  process.env.TELEGRAM_WEBHOOK_SECRET = "test-secret";
  const response = await webhook(new Request("https://example.test/webhook", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ update_id: 1, message: { text: "/help", chat: { id: 8 } } })
  }));
  assert.equal(response.status, 401);
});

test("bot commands are dispatched through Telegram sendMessage", async () => {
  process.env.TELEGRAM_BOT_TOKEN = "test-token";
  process.env.TELEGRAM_WEBHOOK_SECRET = "test-secret";
  process.env.ALERT_ALLOWED_USER_IDS = "";
  process.env.ALERT_RECIPIENT_IDS = "";
  const calls = [];
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url, options) => {
    calls.push({ url: String(url), body: JSON.parse(options.body) });
    return new Response(JSON.stringify({ ok: true, result: { message_id: calls.length } }), {
      status: 200,
      headers: { "content-type": "application/json" }
    });
  };
  try {
    const commands = ["start", "help", "mission", "alert", "status"];
    for (const [index, command] of commands.entries()) {
      const body = {
        update_id: index + 10,
        message: {
          text: `/${command}`,
          from: { id: 100 + index, first_name: "Test" },
          chat: { id: 200 + index, type: "private" }
        }
      };
      const response = await webhook(new Request("https://example.test/webhook", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-telegram-bot-api-secret-token": "test-secret"
        },
        body: JSON.stringify(body)
      }));
      assert.equal(response.status, 200, `/${command} should be handled`);
    }
    assert.equal(calls.length, 5);
    assert.match(calls[0].body.text, /Welcome to RED SHADOW MISSIONS/);
    assert.ok(calls[0].body.reply_markup.inline_keyboard[0][0].web_app.url.startsWith("https://"));
    assert.match(calls[1].body.text, /\/status/);
    assert.match(calls[2].body.text, /safe mission/i);
    assert.match(calls[3].body.text, /not authorized/i);
    assert.match(calls[4].body.text, /bot: online/i);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
