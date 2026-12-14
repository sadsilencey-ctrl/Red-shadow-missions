# RED SHADOW MISSIONS

A Telegram bot and mobile-first Telegram Mini App for safe, everyday missions. The bot and Mini App run on Netlify Functions; progress and Mini App alert history are stored with Netlify Blobs.

The GitHub repository was empty when this project was inspected. The app is therefore a new implementation, not a modification of existing source. The supplied current URL, `https://timely-cascaron-81e26b.netlify.app`, could not be resolved during setup. Set that URL as `APP_URL` only if the existing Netlify site becomes available; otherwise deploy the project to a Netlify site and use its new URL.

## Features

- `/start`, `/help`, `/mission`, `/alert`, and `/status` are handled by the webhook function.
- `/start` and the Telegram chat menu open the Mini App.
- Safe daily and field missions, completion history, XP, levels, profile, and a trusted-contact alert center.
- `/alert` and the Mini App alert center both require explicit confirmation. Alerts go only to configured Telegram IDs; there are no public alerts or emergency-service claims.
- Telegram Web App `initData` is signature- and age-verified by the backend before account state is read or changed.
- Netlify Blobs stores per-user mission completion and Mini App alert history. Function memory is not used as storage.

## Deploy on Netlify

1. Push this repository to GitHub. In Netlify, choose **Add new site → Import an existing project**, select `sadsilencey-ctrl/Red-shadow-missions`, and deploy the default branch. Netlify reads `netlify.toml`; no build command or paid add-on is required.
2. In **Site configuration → Environment variables**, add the variables in the next section. Use **Functions** scope (or all scopes); never put a bot token in source code or a `VITE_`/frontend variable. Redeploy after changing variables.
3. Use the Netlify site URL as `APP_URL` and `PUBLIC_BASE_URL` (the origin only, with no path). For the URL supplied with this project, use `https://timely-cascaron-81e26b.netlify.app` if it resolves and is the site you deployed.
4. Configure the Telegram commands/menu and webhook using the steps below.

Netlify Functions are deployed from `netlify/functions`. `/webhook` routes to the Telegram webhook handler and `/api` routes to the authenticated Mini App API. Netlify Blobs is provisioned by the runtime when the first user operation runs; progress survives function cold starts. Blob storage is not a transactional database: simultaneous updates to one user's record may race, so this implementation is intended for a small free-tier app rather than high-volume or regulated records.

## Environment variables

| Variable | Required | Description |
| --- | --- | --- |
| `TELEGRAM_BOT_TOKEN` | Yes | Token from BotFather. Netlify function runtime only. |
| `TELEGRAM_WEBHOOK_SECRET` | Yes | Random webhook secret, 1–256 letters, numbers, `_` or `-`. Must match the value used when setting the webhook. |
| `APP_URL` | Yes | Public HTTPS URL of this Mini App. Defaults in code to the supplied current URL. |
| `ALERT_RECIPIENT_IDS` | For alerts | Comma-separated Telegram user or group chat IDs that should receive check-in requests. Each recipient must have started the bot or otherwise made the bot able to message them. |
| `ALERT_ALLOWED_USER_IDS` | For alerts | Comma-separated Telegram user IDs allowed to request alerts. Do not treat this list as the recipient list. |

Use the bot token only in Netlify's environment-variable settings and in a private local shell when running the Telegram setup scripts. Do not commit `.env` files, put secrets into frontend configuration, or paste credentials into chat. `.env.example` contains placeholders only.

To find a Telegram numeric ID, use a trusted Telegram ID lookup method or inspect an update delivered to your own webhook. Verify every ID before adding it. Avoid public ID lookup bots for sensitive accounts.

## Set up the bot and webhook

In BotFather, create/configure `@CrimeMissionBot` and retain its token privately. Once deployed, configure the local shell with the token and webhook secret without saving them in the repository. For example, in Bash, enter the token at the hidden prompt:

```bash
read -rsp "Telegram bot token: " TELEGRAM_BOT_TOKEN; export TELEGRAM_BOT_TOKEN; printf '\n'
```

Set `TELEGRAM_WEBHOOK_SECRET` in the same shell to the exact secret configured on Netlify. Generate a strong value locally with `openssl rand -hex 32`, then add it to Netlify and the local environment. Set `APP_URL` to the deployed Mini App URL and `PUBLIC_BASE_URL` to the Netlify site's origin.

From the project directory, run:

```bash
npm install
npm run telegram:configure
npm run webhook:set
npm run webhook:info
```

`telegram:configure` registers the five BotFather command-menu entries and the chat's Mini App menu button. The webhook script calls Telegram's `setWebhook` with the `TELEGRAM_WEBHOOK_SECRET` and enables message and callback updates. `webhook:info` reports status without printing the bot token.

Alternatively, set the webhook manually through Telegram's Bot API using `https://<netlify-site>/webhook` and the same webhook secret. Keep the token out of command history and logs. The endpoint rejects requests without Telegram's `X-Telegram-Bot-Api-Secret-Token` header.

## Configure the Mini App in BotFather

Run `npm run telegram:configure` after `APP_URL` points to the deployed HTTPS site. It configures the chat menu button and command list. Also open BotFather:

1. Send `/mybots` and select `@CrimeMissionBot`.
2. Choose **Bot Settings → Configure Mini App** (or **Menu Button**, depending on BotFather's current menu).
3. Set the Web App URL to the deployed HTTPS `APP_URL`.
4. If BotFather offers a Main Mini App setting, configure the same URL there.

The `/start` response also includes a Mini App launch button.

## Test

Run automated checks locally:

```bash
npm test
```

After deployment and bot configuration, test each command in a private chat with `@CrimeMissionBot`:

| Test | Expected result |
| --- | --- |
| `/start` | Welcome and **Open RED SHADOW** Mini App button. |
| `/help` | Lists all five commands and their behavior. |
| `/mission` | One safe everyday mission and XP reward. |
| `/alert` as an allowed user | Confirmation and cancel buttons. Cancel must contact nobody; confirm reports delivered/total. |
| `/alert` as an unlisted user | Authorization refusal and no alert sent. |
| `/status` | Bot, webhook, Mini App, missions, and storage status. |
| Mini App | Complete a daily and field mission, then verify XP, level, history, and profile update; reload to verify persistence. |
| Alert center | Request a check-in, cancel the confirmation, then confirm one and inspect delivery status/history. |

The page can also be opened in an ordinary browser for a local-only preview; its preview progress uses that browser's local storage and is not synced to Telegram. Bot-backed accounts only load and change through the authenticated API.

## Local checks

Requirements: Node.js 20+ and npm. `npm test` does not need Telegram credentials. To run locally with Netlify Functions, use Netlify Dev and provide the environment variables above. Never expose a bot token in client-side environment variables.
