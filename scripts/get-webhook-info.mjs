const token = process.env.TELEGRAM_BOT_TOKEN;
if (!token) {
  console.error("Set TELEGRAM_BOT_TOKEN in your local environment first.");
  process.exit(1);
}

try {
  const response = await fetch(`https://api.telegram.org/bot${token}/getWebhookInfo`);
  const result = await response.json();
  if (!response.ok || !result.ok) throw new Error(result.description || `HTTP ${response.status}`);
  const info = result.result;
  console.log(JSON.stringify({
    configured: Boolean(info.url),
    url: info.url,
    pendingUpdateCount: info.pending_update_count,
    lastErrorDate: info.last_error_date,
    lastErrorMessage: info.last_error_message
  }, null, 2));
} catch (error) {
  console.error(error instanceof Error ? error.message : "Webhook status unavailable.");
  process.exit(1);
}
