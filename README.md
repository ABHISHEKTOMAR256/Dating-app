# VelvetCampus (Phase 2) — Campus-Exclusive Meme-Driven Dating Platform

**Live Demo:** [https://datingapp123421.vercel.app/](https://datingapp123421.vercel.app/)

VelvetCampus is a verified-student-only (18+) campus dating platform built with **Next.js (TypeScript)**, **Tailwind CSS**, **Framer Motion**, **Lucide React**, **Firebase** (Authentication, Cloud Firestore, Cloud Storage, Admin SDK, Cloud Messaging, App Check), **Google Gemini API (`@google/genai`)**, **MapLibre GL JS**, and **Razorpay (Sandbox & Production)**.

---

## Phase 2 Feature Highlights

- **Subscription & Trial (`₹99/month` after 3-Month Free Trial):**
  - First 3 calendar months of Campus Premium are free per unique email (`trialClaims` prevents duplicate trials across account deletions).
  - Razorpay UPI AutoPay & Card checkout (`/api/subscription`), verified HMAC SHA-256 webhook (`/api/subscription/webhook`), transaction receipts (`payments`), cancellation, and pre-expiry reminders (`notifications`).
  - Core matching, messaging, reporting, blocking, and permanent account deletion remain free without a subscription.
- **Profile Promotion (`/api/boosts`):**
  - Configurable boost duration & monthly allowance; tracks impressions and likes generated while strictly respecting mutual preferences, dealbreakers, privacy settings, and blocks.
- **155+ Prompts & Inclusive Preferences:**
  - 155 unique prompts across 6 categories (`prompts-catalog.ts`), supporting **text, photo, and voice** prompt answers.
  - Full LGBTQIA+ gender identity & sexual orientation options, public identity visibility toggles, personality traits, love languages, lifestyle preferences, campus zones, and strict dealbreaker flags.
- **Meme Vibes & Meme-Driven Matching (`/vibes`, `/api/memes`):**
  - 24 meme categories, 10 reaction types, pinned profile memes, explainable **Vibe Match %** compatibility scores, and 20+ meme-based match notifications.
- **Instagram-Inspired Messaging (`/messages`):**
  - **Primary** (mutual matches: text, emoji reactions, curated memes, photos, voice messages, reply-to, message deletion, typing indicators, optional read receipts).
  - **General** (Incognito alias conversations requiring mutual consent before identity reveal).
  - **Requests** (1 text-only intro message until accepted; silent decline/ignore & report/block).
- **Incognito Mode, Live Gemini Face Verification & IP Security:**
  - Real-time live webcam 1-to-1 face recognition and anti-spoof verification powered by the **Google Gemini API (`@google/genai`)** (`/verification`, `/api/verification`), plus accessible manual verification and server-side approximate IP region alerts (`securityEvents`).
- **Online/Offline Presence & MapLibre GL JS Campus Map (`/map`):**
  - Toggle Online/Offline profile presence, discover offline and online profiles with quick filters (`All Eligible`, `Online Now`, `Video Verified`), opt in to public campus spot check-ins, and share curated campus spots directly in chat.
- **Permanent Account Deletion (`Settings → Privacy & Account → Delete Account`):**
  - Requires recent authentication, hides profile immediately, cancels subscription, deletes Auth/Firestore/Storage media, and anonymizes message sender identifiers.

---

## Step-by-Step Setup & Deployment

1. **Copy Environment Variables:**
   Copy [`.env.example`](.env.example) to `.env.local` and fill in your Firebase Web App and Service Account credentials.
   - **Google Gemini API:** Set server-only `GEMINI_API_KEY` (and optional `GEMINI_FACE_MODEL=gemini-3.5-flash-lite`) for live camera face verification.
   - **MapLibre GL JS:** Uses Carto Voyager / Dark Matter styles (`NEXT_PUBLIC_CARTO_API_KEY`, `NEXT_PUBLIC_MAPLIBRE_STYLE_LIGHT`, `NEXT_PUBLIC_MAPLIBRE_STYLE_DARK`).
   - **Razorpay Sandbox:** Defaults to `RAZORPAY_SANDBOX_MODE=true`. Add Razorpay Test keys (`RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, `NEXT_PUBLIC_RAZORPAY_KEY_ID`) when ready to test live Razorpay modal & webhooks.
   - **IP Geolocation (Optional):** Set `IPINFO_TOKEN` for IPinfo Lite server-side region checks.
   - **App Check & FCM (Optional):** Set `NEXT_PUBLIC_FIREBASE_APP_CHECK_SITE_KEY` and `NEXT_PUBLIC_FIREBASE_VAPID_KEY`.

2. **Deploy Security Rules & Indexes:**
   ```bash
   npx firebase-tools login
   npx firebase-tools use <your-project-id>
   npx firebase-tools deploy --only firestore:rules,firestore:indexes,storage
   ```

3. **Run Tests, Seed Dev Data & Start Localhost:**
   ```bash
   node --experimental-strip-types scripts/verify-core-logic.ts
   npm run seed:dev
   npm run dev
   ```

4. **Production Deployment (Firebase App Hosting):**
   - Push to GitHub (never commit `.env.local` or service account JSON files).
   - Connect repo in **Firebase Console → App Hosting**, set secrets (`ADMIN_EMAILS`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, `IPINFO_TOKEN`), and deploy `firestore.rules`, `firestore.indexes.json`, and `storage.rules`.
