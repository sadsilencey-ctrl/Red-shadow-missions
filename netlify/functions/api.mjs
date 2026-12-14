import { getStore } from "@netlify/blobs";
import { getDailyMissions, MISSIONS } from "../../public/src/missions.js";
import {
  getRecipients,
  isAuthorizedAlertSender,
  summarizeState,
  validateTelegramInitData
} from "./shared.mjs";

const JSON_HEADERS = { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" };
const STORE_NAME = "red-shadow-missions";

function response(status, body) {
  return new Response(JSON.stringify(body), { status, headers: JSON_HEADERS });
}

function getUserStore() {
  return getStore(STORE_NAME);
}

async function loadUser(store, user) {
  const saved = await store.get(String(user.id), { type: "json" });
  return {
    user: { firstName: user.first_name, username: user.username },
    completions: Array.isArray(saved?.completions) ? saved.completions : [],
    alerts: Array.isArray(saved?.alerts) ? saved.alerts : []
  };
}

async function saveUser(store, user, state) {
  await store.setJSON(String(user.id), {
    user: { firstName: user.first_name, username: user.username },
    completions: state.completions,
    alerts: state.alerts
  });
}

async function sendTelegramMessage(token, chatId, text) {
  const result = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ chat_id: chatId, text, disable_web_page_preview: true })
  });
  const data = await result.json().catch(() => ({}));
  return result.ok && data.ok === true;
}

async function sendAlert(user, state, store, token, recipients) {
  const message = `RED SHADOW check-in requested by ${user.first_name || "an agent"}. Please contact them directly when you can. This is not an emergency-service alert.`;
  const results = await Promise.all(recipients.map((id) => sendTelegramMessage(token, id, message)));
  const delivered = results.filter(Boolean).length;
  state.alerts.push({
    sentAt: new Date().toISOString(),
    delivered,
    total: recipients.length,
    status: delivered === recipients.length ? "delivered" : delivered > 0 ? "partial" : "failed"
  });
  state.alerts = state.alerts.slice(-20);
  await saveUser(store, user, state);
  return { delivered, total: recipients.length };
}

export default async function handler(request) {
  if (request.method !== "POST") return response(405, { error: "Method not allowed." });
  const length = Number(request.headers.get("content-length") || 0);
  if (length > 20_000) return response(413, { error: "Request too large." });

  let body;
  try {
    body = await request.json();
  } catch {
    return response(400, { error: "Request body must be valid JSON." });
  }

  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) return response(503, { error: "Bot authentication is not configured." });
  const user = validateTelegramInitData(body?.initData, token);
  if (!user) return response(401, { error: "Telegram session is invalid or expired. Reopen the Mini App in Telegram." });

  if (!["get_state", "complete_mission", "send_alert"].includes(body.action)) {
    return response(400, { error: "Unsupported action." });
  }

  try {
    const store = getUserStore();
    const state = await loadUser(store, user);

    if (body.action === "complete_mission") {
      if (typeof body.missionId !== "string" || body.missionId.length > 80) {
        return response(400, { error: "Invalid mission." });
      }
      const currentDailyIds = getDailyMissions().map((mission) => mission.id);
      const knownMission = MISSIONS.some((mission) => mission.id === body.missionId);
      if (!knownMission && !currentDailyIds.includes(body.missionId)) {
        return response(400, { error: "That mission is not available today." });
      }
      if (!state.completions.some((item) => item.id === body.missionId)) {
        state.completions.push({ id: body.missionId, completedAt: new Date().toISOString() });
        await saveUser(store, user, state);
      }
      return response(200, { state: summarizeState(state, user) });
    }

    if (body.action === "send_alert") {
      if (body.confirmed !== true) return response(400, { error: "Confirm the alert before sending." });
      if (!isAuthorizedAlertSender(user.id)) return response(403, { error: "This account is not authorized to send alerts." });
      const recipients = getRecipients();
      if (!recipients.length) return response(503, { error: "No trusted alert recipients are configured." });
      const delivery = await sendAlert(user, state, store, token, recipients);
      return response(200, { state: summarizeState(state, user), delivery });
    }

    return response(200, { state: summarizeState(state, user) });
  } catch (error) {
    console.error("Mini App API failed", {
      userId: user.id,
      action: body.action,
      error: error instanceof Error ? error.message : "unknown error"
    });
    return response(500, { error: "The service could not complete that request. Please try again." });
  }
}
