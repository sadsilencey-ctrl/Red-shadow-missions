const token = process.env.TELEGRAM_BOT_TOKEN;
const appUrl = process.env.APP_URL;

if (!token || !appUrl) {
  console.error("Set TELEGRAM_BOT_TOKEN and APP_URL in your local environment first.");
  process.exit(1);
}
if (!appUrl.startsWith("https://")) {
  console.error("APP_URL must use HTTPS.");
  process.exit(1);
}

async function call(method, body) {
  const response = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body)
  });
  const result = await response.json();
  if (!response.ok || !result.ok) throw new Error(`${method} failed: ${result.description || response.status}`);
}

try {
  await call("setMyCommands", {
    commands: [
      { command: "start", description: "Open RED SHADOW MISSIONS" },
      { command: "help", description: "Show command help" },
      { command: "mission", description: "Get a safe mission" },
      { command: "alert", description: "Request a confirmed trusted check-in" },
      { command: "status", description: "Check bot status" }
    ]
  });
  await call("setChatMenuButton", {
    menu_button: { type: "web_app", text: "Open RED SHADOW", web_app: { url: appUrl } }
  });
  console.log("Bot command menu and Mini App button configured.");
} catch (error) {
  console.error(error instanceof Error ? error.message : "Telegram configuration failed.");
  process.exit(1);
}
