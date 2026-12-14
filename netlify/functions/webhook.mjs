import { getRecipients, isAuthorizedAlertSender, safeEqual } from "./shared.mjs";
import { getDailyMissions, MISSIONS } from "../../public/src/missions.js";

const APP_URL = () => process.env.APP_URL || "https://timely-cascaron-81e26b.netlify.app";

async function telegram(token, method, payload) {
  const result = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(payload)
  });
  const data = await result.json().catch(() => ({}));
  if (!result.ok || data.ok !== true) {
    throw new Error(`Telegram ${method} failed with status ${result.status}`);
  }
  return data.result;
}

async function reply(token, chatId, text, extra = {}) {
  await telegram(token, "sendMessage", { chat_id: chatId, text, ...extra });
}

async function sendAlert(token, recipients, sender) {
  const message = `RED SHADOW check-in requested by ${sender.first_name || "an agent"}. Please contact them directly when you can. This is not an emergency-service alert.`;
  const results = await Promise.allSettled(recipients.map((chat_id) =>
    telegram(token, "sendMessage", { chat_id, text: message, disable_web_page_preview: true })
  ));
  return {
    delivered: results.filter((result) => result.status === "fulfilled").length,
    total: recipients.length
  };
}

function commandName(text) {
  return /^\/([a-z]+)(?:@[a-z0-9_]+)?(?:\s|$)/i.exec(text || "")?.[1]?.toLowerCase();
}

async function handleMessage(update, token) {
  const message = update.message;
  if (!message?.text || !message.chat?.id) return;
  const command = commandName(message.text);
  if (!command) return;

  switch (command) {
    case "start":
      await reply(token, message.chat.id,
        "Welcome to RED SHADOW MISSIONS. Choose a safe mission, earn XP, and keep your progress in one place.",
        { reply_markup: { inline_keyboard: [[{ text: "Open RED SHADOW", web_app: { url: APP_URL() } }]] } });
      break;
    case "help":
      await reply(token, message.chat.id,
        "RED SHADOW MISSIONS commands:\n/start — welcome and open the Mini App\n/help — show this command guide\n/mission — receive a safe, everyday mission\n/alert — request a check-in from your trusted recipients (confirmation required)\n/status — check bot service status");
      break;
    case "mission": {
      const missions = [...MISSIONS, ...getDailyMissions()];
      const mission = missions[Math.floor(Math.random() * missions.length)];
      await reply(token, message.chat.id, `Your safe mission: ${mission.title}\n${mission.description}\nReward: ${mission.xp} XP`);
      break;
    }
    case "alert": {
      if (message.chat.type !== "private") {
        await reply(token, message.chat.id, "Alerts can only be requested in a private chat with this bot.");
        break;
      }
      if (!isAuthorizedAlertSender(message.from?.id)) {
        await reply(token, message.chat.id, "This account is not authorized to send alerts.");
        break;
      }
      if (!getRecipients().length) {
        await reply(token, message.chat.id, "No trusted alert recipients are configured. Ask the bot administrator to configure them.");
        break;
      }
      await reply(token, message.chat.id,
        "Send a RED SHADOW check-in request to your configured trusted recipients? This is not an emergency-service alert.",
        { reply_markup: { inline_keyboard: [[
          { text: "Confirm alert", callback_data: "alert:confirm" },
          { text: "Cancel", callback_data: "alert:cancel" }
        ]] } });
      break;
    }
    case "status":
      await reply(token, message.chat.id,
        `RED SHADOW bot: online\nWebhook: receiving updates\nMini App: ${APP_URL()}\nMissions: available\nProgress storage: Netlify Blobs`);
      break;
    default:
      break;
  }
}

async function handleCallback(update, token) {
  const query = update.callback_query;
  if (!query?.id || !query.message?.chat?.id) return;
  const senderId = query.from?.id;

  if (query.data === "alert:cancel") {
    await telegram(token, "answerCallbackQuery", { callback_query_id: query.id, text: "Alert cancelled." });
    await telegram(token, "editMessageText", {
      chat_id: query.message.chat.id,
      message_id: query.message.message_id,
      text: "Alert cancelled. No recipients were contacted."
    });
    return;
  }
  if (query.data !== "alert:confirm") return;
  if (query.message.chat.type !== "private" || !isAuthorizedAlertSender(senderId)) {
    await telegram(token, "answerCallbackQuery", { callback_query_id: query.id, text: "Not authorized.", show_alert: true });
    return;
  }
  const recipients = getRecipients();
  if (!recipients.length) {
    await telegram(token, "answerCallbackQuery", { callback_query_id: query.id, text: "No recipients configured.", show_alert: true });
    return;
  }

  const delivery = await sendAlert(token, recipients, query.from);
  const status = delivery.delivered === delivery.total
    ? `Alert delivered to ${delivery.delivered} trusted recipient(s).`
    : `Alert delivery incomplete: ${delivery.delivered} of ${delivery.total} trusted recipient(s) received it.`;
  try {
    await telegram(token, "answerCallbackQuery", { callback_query_id: query.id, text: "Alert request processed." });
    await telegram(token, "editMessageText", {
      chat_id: query.message.chat.id,
      message_id: query.message.message_id,
      text: `${status} This is not an emergency-service alert.`
    });
  } catch (error) {
    console.error("Could not update alert confirmation message", {
      updateId: update.update_id,
      error: error instanceof Error ? error.message : "unknown error"
    });
  }
}

export default async function handler(request) {
  if (request.method !== "POST") return new Response("Method not allowed", { status: 405 });
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const secret = process.env.TELEGRAM_WEBHOOK_SECRET;
  const supplied = request.headers.get("x-telegram-bot-api-secret-token") || "";
  if (!token || !secret || !safeEqual(supplied, secret)) {
    return new Response("Unauthorized", { status: 401 });
  }

  let update;
  try {
    update = await request.json();
  } catch {
    return new Response("Invalid JSON", { status: 400 });
  }
  try {
    if (update.message) await handleMessage(update, token);
    if (update.callback_query) await handleCallback(update, token);
    console.info("Telegram update handled", { updateId: update.update_id, kind: update.message ? "message" : "callback" });
    return new Response("OK", { status: 200 });
  } catch (error) {
    console.error("Telegram update failed", {
      updateId: update?.update_id,
      error: error instanceof Error ? error.message : "unknown error"
    });
    return new Response("Telegram update could not be processed", { status: 500 });
  }
}
