# Yuki Craft

A Minecraft-themed planner. Month / week / day calendar, to-do list, repeating tasks, priorities, deadlines,
an XP and level system, an activity heatmap and **33 achievements** in the style of Minecraft advancements.
Everybody signs up with their own account (email + code, or Google) and their tasks sync to every device.
Three color moods (orange, blue, black), an animated night-camp background, snow and rain.

## Run it on your computer
```
cp .env.example .env     # then run `npm run secret` and paste the value after SESSION_SECRET=
npm run dev              # http://localhost:3000
npm test                 # runs the account-system tests (no setup, no network)
```
No install step (no dependencies). Locally, tasks are saved to a `.data.json` file. With no email provider set,
**the 6-digit codes are printed in the terminal and shown on the page**, so you can try registration and
"forgot password" without sending any real email.

## Put it online for other people (Vercel, about 20 minutes)
You need four things. Do them in this order.

1. **Code on GitHub, project on Vercel.** Push this folder to a new GitHub repository, then on vercel.com choose
   **Add New -> Project**, import it, Framework Preset **Other**, leave build settings empty, Deploy.
2. **Database.** In the Vercel project open **Storage** (or Marketplace) -> add **Upstash Redis** -> connect it to the
   project. This adds `KV_REST_API_URL` and `KV_REST_API_TOKEN` automatically.
3. **Session secret.** Run `npm run secret` and add the value as `SESSION_SECRET` under **Settings -> Environment Variables**.
4. **Email, for the codes.** Pick one:
   * **Resend** (recommended): create an account at resend.com, add and verify *your own domain* (it gives you a few DNS
     records to paste where you bought the domain), create an API key. Set `RESEND_API_KEY` and
     `EMAIL_FROM="Yuki Craft <no-reply@yourdomain.com>"`. Without a verified domain Resend only delivers to your own address.
   * **Brevo** (works without owning a domain): create an account at brevo.com, verify one sender address, create an
     API key (SMTP & API -> API keys). Set `BREVO_API_KEY` and `EMAIL_FROM` to that verified sender
     (free plan: 300 emails a day; mail from a Gmail sender may land in spam).
5. Redeploy (Deployments -> ... -> Redeploy). Open your `.vercel.app` address and create an account.

### Optional: "Continue with Google"
1. Go to console.cloud.google.com, create a project, then **APIs & Services -> OAuth consent screen**
   (type External, fill in the app name and your email; add your own Gmail under *Test users* while it is in testing).
2. **Credentials -> Create credentials -> OAuth client ID -> Web application.**
3. Under **Authorized redirect URIs** add `https://YOUR-SITE.vercel.app/api/auth/google-callback`
   (and `http://localhost:3000/api/auth/google-callback` for local use).
4. Copy the Client ID and Client secret into `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`, redeploy.
   The button appears on its own once both are set. To let anyone (not just test users) in, press **Publish app** on the consent screen.

If Google says the redirect does not match, set `APP_URL=https://your-exact-address` and use that same address in step 3.

### Environment variables
| Name | Needed | What it is |
|---|---|---|
| `SESSION_SECRET` | yes | Signs session cookies and hashes codes. `npm run secret` makes one. Changing it signs everyone out. |
| `KV_REST_API_URL`, `KV_REST_API_TOKEN` | yes (online) | The Upstash database. Added for you when you connect Upstash. |
| `RESEND_API_KEY` or `BREVO_API_KEY` | yes (online) | Sends the codes. |
| `EMAIL_FROM` | yes (online) | `Name <address>` the emails come from. |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | no | Turns on the Google button. |
| `APP_URL` | no | The site's public address, if it cannot be detected. |

## What happened to my old single-user data?
The old version stored your tasks under your old username. Register an account here first, then run:
```
node scripts/claim-legacy.js <old username> <your account email>
```
(with the same `KV_...` variables in your `.env` as your deployment) and your tasks are copied to the new account.

## How it works
Read **[docs/HOW-ACCOUNTS-WORK.md](docs/HOW-ACCOUNTS-WORK.md)**: where users live, why passwords are hashed, how the
email code, forgot-password and Google flows work, and what is not built yet.

## Features
* **Achievements** (tab, or press `A`): tool tiers from wooden to netherite pickaxe, day-streak lights from torch to
  eternal flame, priority mastery, planning, speed, levels and a secret one. A Minecraft-style "Advancement Made!" toast
  pops up when you earn one, with a short chime (switch it off in the tab). Progress bars show how close you are.
* **XP and levels** for every finished task. **Late tasks give XP but not activity:** a task completed after its
  deadline adds XP, yet does not light up the heatmap, extend your streak or count toward "tasks in one day".
* **Themes** (swatches in the top bar, or `C`): orange, blue (deep navy), black (flat and professional).
* **Scene** (`B`): a pixel night camp behind the app. **Peek** (`V`) hides the app so you can watch it. Drop your own looping
  video at `public/bg/cozy.mp4` to replace it. **Snow / Rain** are drawn above everything.
* Task names are limited to 80 characters and notes to 500 (change `LIM` in `public/app.js`).

Keyboard: `M` month, `W` week, `D` day, `Q` quest, `A` achievements, `T` today, `N` new task, `C` theme, `B` scene, `V` peek,
arrows to move, `Ctrl/Cmd+Z` undo, `Esc` cancel or close.

## Project layout
```
public/    the website: index.html, style.css, app.js (calendar, quests, achievements), auth.js (sign-in screens),
           fx.js (scene, snow, rain), theme.js, bg/ (your own video)
api/       auth.js (every account action, one function), data.js (each user's tasks)
lib/       store (database), users, auth (sessions), secure (passwords, codes), mail, validate, http
scripts/   make-secret.js, claim-legacy.js
tests/     auth.test.js
docs/      HOW-ACCOUNTS-WORK.md
```
