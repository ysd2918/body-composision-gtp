# MY COACH · Body Recomposition

A Korean-first, mobile-friendly PWA for daily exercise, nutrition, alcohol, body measurement, recovery and coach-assisted plan adjustment.

## What's included

한국어 배포·연결 안내는 [`설치_가이드.md`](설치_가이드.md)를 참고하세요.

- Responsive PC/mobile web app and installable PWA shell
- Daily plan for 2026-11-27 through 2026-12-03, with editable weekly schedule
- Body measurements, sleep, fatigue, soreness, pain and step records
- Meal log with calories/macros and automatic daily protein totals
- Exercise log for strength sets/reps/load/RIR plus running distance/pace, tennis and walking
- Alcohol log with automatic pure alcohol calculation (`ml × ABV × 0.01 × 0.789`)
- Daily close workflow: save a time-stamped snapshot of the day's body, food, exercise, alcohol and subjective reflection; edits after closing mark the day for re-close
- Versioned decision engine in `decision-engine.js`: adjustable recovery thresholds, alcohol/pain handling, protein target, easy-run effort and minimum strength-session spacing
- ChatGPT bridge in `coach-bridge.js`: package the closed day, recent records, active engine rules and change history for the existing conversation; import only validated `[COACH_UPDATE_V2]` updates
- Human approval gate: preview next-day plan and rule changes before applying; engine changes are versioned and audited
- Weekly body-measurement reminders in an `.ics` calendar file (Wednesday 21:30 prep + Thursday 07:30 measure, through 2027-01-07)
- Local-first storage using IndexedDB (with localStorage fallback) and JSON export/import; version 1 data migrates to version 2
- Optional automatic multi-device sync through Supabase Auth + Postgres + RLS
- GitHub Pages deployment workflow

## 1. Run locally

For a quick local preview, serve the folder over HTTP (the PWA service worker requires HTTP/HTTPS; `file://` is not sufficient):

```bash
python -m http.server 8080
```

Open `http://localhost:8080`.

The app works in local-only mode before Supabase is configured. Data stays in the current browser until exported or cloud sync is enabled.

## 2. Configure Supabase automatic sync

1. Create a Supabase project.
2. Open **SQL Editor** and run [`supabase/schema.sql`](supabase/schema.sql).
3. In **Authentication → URL Configuration**, add the eventual GitHub Pages URL to the allowed redirect URLs, for example:
   - `https://YOUR_GITHUB_USERNAME.github.io/YOUR_REPOSITORY/`
   - For local testing: `http://localhost:8080/`
4. Copy the Project URL and the **publishable key** (or legacy `anon` key) from the API settings.
5. Open MY COACH → **설정·동기화** and enter the Project URL and publishable/anon key. Save; the app reloads.
6. Enter your email and request a magic link. Open the email link in the same browser/device. Repeat sign-in on the other device using the same email.

The browser must only receive the Supabase publishable/anon key. **Never put the `service_role` key in `config.js`, the app settings or GitHub.** RLS policies in `schema.sql` restrict each authenticated user to their own rows. The public `anon` role has no table privileges in this schema.

To preconfigure a deployment instead of entering settings in the UI, set values in `config.js`:

```js
window.APP_CONFIG = {
  supabaseUrl: "https://YOUR_PROJECT.supabase.co",
  supabaseAnonKey: "YOUR_PUBLISHABLE_OR_ANON_KEY"
};
```

`config.js` is public client configuration. Do not place server secrets there.

## 3. Publish with GitHub Pages

1. Create a GitHub repository and upload/push the contents of this folder to its `main` branch.
2. In **Repository → Settings → Pages**, set **Build and deployment → Source** to **GitHub Actions**.
3. The workflow at `.github/workflows/pages.yml` deploys the repository root after each push to `main`.
4. After the first successful workflow, your site will be available at `https://YOUR_GITHUB_USERNAME.github.io/YOUR_REPOSITORY/`.
5. Add that exact URL to Supabase Auth's allowed redirect URLs, then sign in.

## 4. Install on phone

Open the deployed HTTPS address in the browser. Use the browser's **Add to Home Screen / Install app** action. The service worker caches the app shell for repeat visits. Cloud sync requires an internet connection; records remain available locally when offline.

## 5. Daily close → ChatGPT review → engine update

The intended coaching loop is:

1. Record morning readiness, each meal, each training session and alcohol honestly.
2. At the end of the day, use **운동·식단 기록 → 하루 마감 · 내 의견 남기기**. Add what went well, what was difficult, questions/concerns, tomorrow's time constraints, appetite, stress and motivation.
3. Click **하루 마감 + 상담 자료 복사**. MY COACH saves a timestamped snapshot and copies a packet with the close reflection, recent records, current rules and tomorrow's assessment. Later edits mark the close as needing re-close.
4. Paste the packet into the existing ChatGPT conversation. Discuss the assessment, evidence, goals and proposed adjustments.
5. Paste the final `[COACH_UPDATE_V2] ... [/COACH_UPDATE_V2]` block into **코치와 조정**.
6. Inspect the preview and explicitly approve. Only then are the next-day plan and approved rule values applied.

### Decision-engine modules

- `decision-engine.js`: executable rules and strict validation of imported changes. It uses the current day's morning readiness/pain, previous-day food/alcohol/training and recent strength-session timing.
- `coach-bridge.js`: packages the daily close, recent history and active criteria for ChatGPT; parses the structured update. It does not call an AI API.
- `app.js`: screens, input, snapshots, local/cloud persistence and approval flow.

### Rule keys available for coaching updates

Unknown keys, arbitrary code and out-of-range values are rejected. Only the following values can be modified through the ChatGPT handoff:

| Key | Allowed range | Meaning |
|---|---:|---|
| `sleepLowHours` | 4–9 | Current-morning sleep threshold |
| `fatigueHigh` | 5–10 | Fatigue threshold on a 10-point scale |
| `sorenessHigh` | 5–10 | Soreness threshold on a 10-point scale |
| `highRpeThreshold` | 7–10 | Previous-session RPE recovery flag |
| `alcoholDowngradeThresholdG` | 0–40 | Previous-day alcohol threshold for reducing intensity |
| `alcoholDowngrade` | boolean | Enable alcohol recovery adjustment |
| `painDowngrade` | boolean | Hold high-intensity exercise when pain is reported |
| `proteinMin`, `proteinMax` | 80–200 / 80–220 | Daily protein target in grams |
| `minimumStrengthRestHours` | 24–96 | Minimum interval between recorded strength sessions |
| `maxEasyRunRpe` | 2–7 | Easy-run effort ceiling |
| `strengthSessionsTarget` | 1–4 | Weekly strength-session target supplied to coaching context |

Every accepted update increments the engine version and saves before/after rules, effective date, explanation and change notes. The current criteria and change history are visible in **코치와 조정**.

Run the rule/packet validation tests with `node tests/decision-engine.test.cjs` (Node.js 18+).

## 6. Cross-device sync and conflict behavior

- Signed-in devices sync per-day records and user settings to Supabase.
- Local edits are retained while offline and uploaded when a connection returns.
- Each day is a separate row. Sync uses a per-day last-updated timestamp; if two devices edit the same day while offline, the most recently timestamped version wins. Export a JSON backup before major edits if you need a manual safety copy.
- JSON export/import is available from Settings.

## 7. Notes

- Initial tennis day is provisionally set to Sunday, 2026-11-29. Change it in Settings if your fixed weekday differs.
- Energy/calorie target is intentionally not hard-coded until activity level and observed intake/weight response are known.
- The app does not calculate visceral fat or infer body composition from scale weight.
- The app currently provides in-app guidance plus a downloadable `.ics` calendar. The `.ics` file is imported into the user's calendar app; no background push service is included.
