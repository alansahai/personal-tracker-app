# Google Calendar Live Sync Setup Guide (`Option A`)

This guide explains the one-time setup required to enable automatic real-time Google Calendar & Contacts Birthdays syncing for `alansahai123@gmail.com`.

## 1. Enable Google Calendar API (Free Quota)
1. Open [Google Cloud Console](https://console.cloud.google.com/) and select your project **`alan-personal-tracker`**.
2. Go to **APIs & Services -> Library**, search for **`Google Calendar API`**, and click **Enable**.

## 2. Configure Your Existing OAuth 2.0 Web Client
1. Go to **APIs & Services -> Credentials** -> open your existing OAuth 2.0 Web Application client.
2. Under **Authorized redirect URIs**, add:
   - `https://alan-personal-tracker-app.vercel.app/api/gcal/callback`
   - `http://localhost:3000/api/gcal/callback` *(for local development)*
3. Save and copy your **Client ID** (`GOOGLE_OAUTH_CLIENT_ID`) and **Client Secret** (`GOOGLE_OAUTH_CLIENT_SECRET`).
4. Go to **OAuth consent screen**:
   - Ensure **`https://www.googleapis.com/auth/calendar.readonly`** is added to Scopes (or Google accepts it cleanly on personal consent), and **`alansahai123@gmail.com`** is listed under Test Users.
   - **Important for "all-time" sync**: While an OAuth app is in **Testing** mode, Google expires refresh tokens every **7 days**. Click **Publish App** (setting status to **In production**) so your refresh token stays valid indefinitely for your personal account. On your first connect, Google will show an "App isn't verified" notice — click **Advanced -> Go to alan-personal-tracker-app.vercel.app (unsafe)** once for your own personal project.

## 3. Add Environment Variables in Vercel
In **Vercel Project Settings -> Environment Variables**, add:

| Variable | Value |
|---|---|
| `GOOGLE_OAUTH_CLIENT_ID` | Your Google Cloud OAuth Client ID |
| `GOOGLE_OAUTH_CLIENT_SECRET` | Your Google Cloud OAuth Client Secret |
| `FIREBASE_SERVICE_ACCOUNT_JSON` | Full JSON contents of your Firebase Admin SDK file from local `keys/` *(so `/api/gcal/*` can store encrypted/server-only OAuth tokens and write webhook updates to Firestore)* |
| `CRON_SECRET` *(optional)* | Any random secret string; Vercel passes it automatically to `/api/gcal/cron` daily (`vercel.json`) to renew push webhooks |

## 4. Deploy & Connect
1. Push `main` cleanly (`git push origin main`) so Vercel deploys the new `/api/gcal/*` routes and UI.
2. Publish updated security rules (`npx firebase deploy --only firestore:rules`), which adds client-blocked `privateIntegrations/`, `serverGcalChannels/`, `serverGcalUsers/`, plus owner-only `calendarEvents/` and `calendarMeta/`.
3. Open your live app -> **Settings -> Google Calendar Live Sync** -> click **Connect Google Calendar**.
4. Grant Calendar read-only access for `alansahai123@gmail.com`. Events (-60 days to +365 days) and Google Contacts **Birthdays** will immediately sync and stay updated via push webhooks + automatic open/focus sync + daily Vercel Cron channel renewal.
