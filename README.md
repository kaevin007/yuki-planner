# Yuki Craft

A Minecraft-themed planner. Month / week / day calendar, to-do list, repeating tasks, priorities, deadlines,
an XP and level system, an activity heatmap and **33 achievements** in the style of Minecraft advancements.
Everybody signs up with their own account (email + code, or Google) and their tasks sync to every device.
Four color moods (orange, blue, black and white), an animated camp background (night for the dark themes, a bright snowy morning for white), snow and rain.

## Run it on your computer
```
cp .env.example .env     # then run `npm run secret` and paste the value after SESSION_SECRET=
npm run dev              # http://localhost:3000
npm test                 # runs the account-system tests (no setup, no network)
```
No install step (no dependencies). Locally, tasks are saved to a `.data.json` file. With no email provider set,
**the 6-digit codes are printed in the terminal and shown on the page**, so you can try registration and
"forgot password" without sending any real email.

## Can't sign up or sign in? Read this first
Open **`https://YOUR-SITE/api/auth/config`** in the browser. It lists what is still missing (database, session secret,
email). The sign-in screen also shows the same list. The usual causes:

* **"Email sending is not set up"**: signing up needs to email you a code, so the server needs an email account to send
  from. Do step 4 below (Gmail takes about 5 minutes).
* **Your old login (`APP_USER`) stopped working**: the first version had exactly one login, stored in the `APP_USER` and
  `APP_PASS_HASH` environment variables. Accounts replaced that. Keep those two variables in place and sign in with the
  same username and password as before: it turns into a normal account the first time, and your old tasks come with it.
  (Set `LEGACY_EMAIL` to give that account an email too.) Once you have signed in once, you can delete both variables.
* **"The database is not connected"**: connect Upstash Redis (step 2). **"SESSION_SECRET is missing"**: step 3.

Run `npm run doctor` on your computer to check your settings, or `npm run doctor -- you@gmail.com` to also send a real test email.

## Put it online for other people (Vercel, about 20 minutes)
Do these in order.

1. **Code on GitHub, project on Vercel.** Push this folder to a new GitHub repository, then on vercel.com choose
   **Add New -> Project**, import it, Framework Preset **Other**, leave build settings empty, Deploy.
2. **Database.** In the Vercel project open **Storage** (or Marketplace) -> add **Upstash Redis** -> connect it to the
   project. This adds `KV_REST_API_URL` and `KV_REST_API_TOKEN` automatically.
3. **Session secret.** Run `npm run secret` and add the value as `SESSION_SECRET` under **Settings -> Environment Variables**.
4. **Email, for the codes.** Pick one:
   * **Your own Gmail (easiest, no domain):**
     1. Go to your Google Account -> **Security** and switch on **2-Step Verification** (Google requires this first).
     2. Open **myaccount.google.com/apppasswords**, create an app password called "Yuki Craft", and copy the 16 letters (no spaces).
     3. In Vercel add `SMTP_USER` = `yourname@gmail.com` and `SMTP_PASS` = the 16 letters.
     Gmail allows a few hundred emails a day, plenty for a start. The emails come from your Gmail address.
   * **Resend** (best later, needs your own domain): verify the domain at resend.com, then set `RESEND_API_KEY` and
     `EMAIL_FROM="Yuki Craft <no-reply@yourdomain.com>"`.
   * **Brevo** (no domain): verify one sender at brevo.com, then set `BREVO_API_KEY` and `EMAIL_FROM` to that sender.
5. **Redeploy** (Deployments -> ... -> Redeploy), then open `/api/auth/config`. `"problems": []` means you are ready. Create an account.

### Before you share the link: bot protection and your contact address
Every sign-up sends an email from your Gmail (a few hundred a day at most), so a bot could use that up. A free
**Cloudflare Turnstile** check on the sign-up and forgot-password forms prevents that.
1. Create a free account at **dash.cloudflare.com**, open **Turnstile** in the left menu, and press **Add widget**.
2. Name it `Yuki Craft`, add your site's address under **Hostnames** (for example `yuki-craft.vercel.app`; add `localhost` to test locally), choose **Managed**, and Create.
3. Copy the **Site Key** and the **Secret Key** into Vercel as `TURNSTILE_SITE_KEY` and `TURNSTILE_SECRET`.
4. Add `CONTACT_EMAIL` (the address people can write to; it is shown on the Privacy and Terms pages). Redeploy.
The check appears by itself once both keys are set, and the Privacy and Terms pages are live at `/privacy.html` and `/terms.html`.
They are plain-language templates describing what this app does; read them, adjust them to your situation and country,
and have them reviewed if you collect people's data seriously. They are not legal advice.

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
| `SMTP_USER` + `SMTP_PASS` (Gmail) or `RESEND_API_KEY` or `BREVO_API_KEY` | yes (online) | Sends the codes. |
| `EMAIL_FROM` | no | `Name <address>` the emails come from. |
| `APP_USER`, `APP_PASS_HASH`, `LEGACY_EMAIL` | no | Your old single login, if you still have it (see above). |
| `TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET` | recommended | Turns on the Cloudflare bot check (sign-up, forgot password). |
| `CONTACT_EMAIL` | recommended | Contact address shown on the Privacy and Terms pages. |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | no | Turns on the Google button. |
| `APP_URL` | no | The site's public address, if it cannot be detected. |

## What happened to my old single-user data?
The old version stored your tasks under your old username. Register an account here first, then run:
```
node scripts/claim-legacy.js <old username> <your account email>
```
(with the same `KV_...` variables in your `.env` as your deployment) and your tasks are copied to the new account.

## What each person can do in Account
Change email (a code goes to the new address), change or add a password, **two-step sign-in** (after the password,
a code is emailed; switch it on or off), sign out of all devices, **download all their data**, install the app on their
phone, delete the account. Important changes (password, email, two-step) also send a heads-up email.

## How it works
Read **[docs/HOW-ACCOUNTS-WORK.md](docs/HOW-ACCOUNTS-WORK.md)**: where users live, why passwords are hashed, how the
email code, forgot-password and Google flows work, and what is not built yet.

## Features
* **Achievements** (tab, or press `A`): tool tiers from wooden to netherite pickaxe, day-streak lights from torch to
  eternal flame, priority mastery, planning, speed, levels and a secret one. A Minecraft-style "Advancement Made!" toast
  pops up when you earn one, with a short chime (switch it off in the tab). Progress bars show how close you are.
* **XP and levels** for every finished task. **Late tasks give XP but not activity:** a task completed after its
  deadline adds XP, yet does not light up the heatmap, extend your streak or count toward "tasks in one day".
* **Themes** (swatches in the top bar, or `C`): orange, blue (deep navy), black (flat and professional) and **white (Daylight)**:
  ink on frosted glass over a bright snowy morning, with its own sun, clouds and colors for snow and rain.
* **Scene** (`B`): a pixel camp behind the app (night, or morning in the white theme). **Peek** (`V`) hides the app so you can watch it. Drop your own looping
  video at `public/bg/cozy.mp4` to replace it. **Snow / Rain** are drawn above everything.
* Task names are limited to 80 characters and notes to 500 (change `LIM` in `public/app.js`).

Keyboard: `M` month, `W` week, `D` day, `Q` quest, `A` achievements, `T` today, `N` new task, `C` theme, `B` scene, `V` peek,
arrows to move, `Ctrl/Cmd+Z` undo, `Esc` cancel or close.

## Project layout
```
public/    the website: index.html, style.css, app.js (calendar, quests, achievements), auth.js (sign-in screens and
           Account), fx.js (scene, snow, rain), theme.js, privacy.html + terms.html, manifest + sw.js + icons (installable app),
           bg/ (your own video)
api/       auth/[action].js (every account action, one function), data.js (each user's tasks)
lib/       store (database), users, auth (sessions), secure (passwords, codes), mail (SMTP / Resend / Brevo), legacy, validate, http
scripts/   make-secret.js, doctor.js (setup check), claim-legacy.js
tests/     auth.test.js
docs/      HOW-ACCOUNTS-WORK.md
```
