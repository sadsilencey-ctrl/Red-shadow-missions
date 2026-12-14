import { timingSafeEqual, createHmac } from "node:crypto";
import { DAILY_TEMPLATES, MISSIONS, resolveMission } from "../../public/src/missions.js";

export function safeEqual(left, right) {
  const a = Buffer.from(String(left));
  const b = Buffer.from(String(right));
  return a.length === b.length && timingSafeEqual(a, b);
}

export function validateTelegramInitData(initData, botToken, now = Date.now()) {
  if (!initData || !botToken || typeof initData !== "string" || initData.length > 10_000) {
    return null;
  }

  const params = new URLSearchParams(initData);
  const receivedHash = params.get("hash");
  if (!receivedHash || !/^[a-f0-9]{64}$/i.test(receivedHash)) return null;
  params.delete("hash");

  const dataCheckString = [...params.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, value]) => `${key}=${value}`)
    .join("\n");
  const secretKey = createHmac("sha256", "WebAppData").update(botToken).digest();
  const expectedHash = createHmac("sha256", secretKey).update(dataCheckString).digest("hex");
  if (!safeEqual(receivedHash.toLowerCase(), expectedHash)) return null;

  const authDate = Number(params.get("auth_date"));
  const currentSeconds = Math.floor(now / 1000);
  if (!Number.isInteger(authDate) || authDate > currentSeconds + 60 || currentSeconds - authDate > 86_400) {
    return null;
  }

  try {
    const user = JSON.parse(params.get("user") || "");
    if (!Number.isSafeInteger(user.id) || user.id < 1) return null;
    return {
      id: user.id,
      first_name: typeof user.first_name === "string" ? user.first_name.slice(0, 80) : "Agent",
      username: typeof user.username === "string" ? user.username.slice(0, 64) : undefined
    };
  } catch {
    return null;
  }
}

export function getRecipients(env = process.env) {
  const configured = (env.ALERT_RECIPIENT_IDS || "")
    .split(",")
    .map((id) => id.trim())
    .filter(Boolean);
  if (!configured.length || configured.some((id) => !/^-?\d{1,20}$/.test(id))) return [];
  return [...new Set(configured)];
}

export function isAuthorizedAlertSender(userId, env = process.env) {
  return (env.ALERT_ALLOWED_USER_IDS || "")
    .split(",")
    .map((id) => id.trim())
    .filter(Boolean)
    .includes(String(userId));
}

export function missionXp(id) {
  return resolveMission(id)?.xp ?? 0;
}

export function summarizeState(state, user) {
  const completions = Array.isArray(state?.completions)
    ? state.completions.filter((item) => item && typeof item.id === "string" && resolveMission(item.id))
    : [];
  const alerts = Array.isArray(state?.alerts) ? state.alerts.slice(-20) : [];
  const xp = completions.reduce((total, item) => total + missionXp(item.id), 0);
  return {
    user: {
      id: user.id,
      firstName: user.first_name || state?.user?.firstName || "Agent",
      username: user.username
    },
    completions,
    alerts,
    xp,
    level: Math.floor(xp / 100) + 1,
    missions: MISSIONS.length,
    dailyMissions: DAILY_TEMPLATES.length
  };
}
