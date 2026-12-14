const token = process.env.TELEGRAM_BOT_TOKEN;
const secret = process.env.TELEGRAM_WEBHOOK_SECRET;
const baseUrl = process.env.PUBLIC_BASE_URL || process.env.URL || process.env.DEPLOY_PRIME_URL;

if (!token || !secret || !baseUrl) {
  console.error("Set TELEGRAM_BOT_TOKEN, TELEGRAM_WEBHOOK_SECRET, and PUBLIC_BASE_URL.");
  process.exit(1);
}
if (!/^https:\/\/[a-zA-Z0-9.-]+(?::\d+)?$/.test(baseUrl)) {
  console.error("PUBLIC_BASE_URL must be an HTTPS origin without a path.");
  process.exit(1);
}
if (!/^[A-Za-z0-9_-]{1,256}$/.test(secret)) {
  console.error("TELEGRAM_WEBHOOK_SECRET must be 1-256 characters: letters, numbers, underscores, or hyphens.");
  process.exit(1);
}

try {
  const response = await fetch(`https://api.telegram.org/bot${token}/setWebhook`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      url: `${baseUrl}/webhook`,
      secret_token: secret,
      allowed_updates: ["message", "callback_query"],
      drop_pending_updates: false
    })
  });
  const result = await response.json();
  if (!response.ok || !result.ok) throw new Error(result.description || `HTTP ${response.status}`);
  console.log(`Webhook configured: ${baseUrl}/webhook`);
} catch (error) {
  console.error(error instanceof Error ? error.message : "Webhook setup failed.");
  process.exit(1);
}
