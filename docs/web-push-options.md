# Free Web Push Reminder Options (Design Comparison)

Per project decisions, Web Push is **documented only** and not implemented in this phase. Notice that Firebase Cloud Functions + Cloud Scheduler require upgrading to the **Blaze (pay-as-you-go)** billing plan, so if zero-cost / free-tier-only operation is required, choose from the free alternatives below.

## Architecture Overview (Browser Push API + VAPID)
Regardless of scheduler, PWA push delivery works without paid services using standard **Web Push (VAPID)**:
1. Generate a free VAPID keypair (`npx web-push generate-vapid-keys`).
2. Store the public VAPID key as `NEXT_PUBLIC_VAPID_PUBLIC_KEY` and subscribe via `registration.pushManager.subscribe()` in `sw.js`.
3. Save the single user's `PushSubscription` JSON in `users/{uid}/pushSubscriptions/{deviceId}` in Firestore.
4. A scheduled job queries due tasks/habits and sends encrypted Web Push payloads to each endpoint using `web-push`.

## Free Scheduling Options Compared

| Option | Free Quota | Pros | Cons |
| :--- | :--- | :--- | :--- |
| **1. Vercel Cron + Next.js API Route** *(Recommended on Hobby plan)* | 1–2 cron jobs/day free on Vercel Hobby | Zero extra accounts; lives in this repo (`/api/cron/reminders`); reads Firestore via existing Firebase Admin SDK key in Vercel secret env | Vercel Hobby plan only guarantees **daily** cron frequency (within a ~1h window, not exact minute-level reminders) |
| **2. GitHub Actions Scheduled Workflow** | 2,000 mins/month free on private repos (unlimited on public) | Supports multiple triggers/day (`cron: '0 2,14 * * *'`); zero hosting config | GitHub cron triggers can drift 5–30 minutes during peak UTC hours |
| **3. Cloudflare Workers Cron Triggers** | 100,000 req/day free + free Cron Triggers | Exact minute-level cron (`*/15 * * * *`), ultra-low cold start | Requires a separate Cloudflare account and Web Crypto VAPID signing (instead of Node `web-push`) |
| **4. In-App Notification Bar + Local Browser `Notification` API** | Unlimited, $0 | Already built (`NotificationBar.tsx`); zero backend secrets; works offline | Only alerts when the app/browser tab is open |

## Recommendation
When you're ready for background mobile reminders without any billing plan:
- Use **Option 1 (Vercel Cron)** for a reliable once-a-day morning summary (e.g., `07:30 IST`), or **Option 3 (Cloudflare Worker Cron)** if you want exact time-of-day deadline alerts.
