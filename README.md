# Yuki Planner

A winter-night anime themed planner: month / week / day calendar, to-do list, repeating tasks,
priorities, deadlines, activity heatmap and a reward collection. Sign in with a username and
password, and your data is stored in the cloud so it follows you to every device.

## Run it on your computer
```
cp .env.example .env      # then fill in the three values (see ENV-VALUES.txt)
npm run dev               # http://localhost:3000
```
Locally, data is saved to a `.data.json` file. No install step is needed (no dependencies).

## Deploy to Vercel (about 5 minutes)
1. Put this folder in a new GitHub repository (the `.gitignore` keeps secrets out).
2. Go to vercel.com -> **Add New -> Project** -> import the repository.
   Framework Preset: **Other**. Leave the build settings empty. Click **Deploy**.
3. In the project, open **Storage** (or the Marketplace) -> add **Upstash Redis** -> connect it to
   the project. This adds `KV_REST_API_URL` and `KV_REST_API_TOKEN` automatically.
4. Open **Settings -> Environment Variables** and add:
   - `APP_USER`
   - `APP_PASS_HASH`
   - `SESSION_SECRET`
   (copy the values from `ENV-VALUES.txt`)
5. Open **Deployments** -> the three dots on the latest one -> **Redeploy**.
6. Visit your `.vercel.app` address and sign in.

### Without GitHub (Vercel CLI)
```
npm i -g vercel
vercel            # follow the prompts, framework: Other
vercel --prod
```
Add the Storage and the environment variables in the dashboard, then run `vercel --prod` again.

## Change the password
```
npm run hash -- "my new password"
```
Paste the printed `APP_PASS_HASH` into Vercel's environment variables and redeploy.
Changing `SESSION_SECRET` signs everyone out.

## How it is protected
- The password is never stored. Only a salted scrypt hash lives in an environment variable.
- Login sets a signed, HttpOnly, Secure, SameSite cookie valid for 30 days.
- All data routes require that cookie. Failed logins are slowed down and rate limited.
- Strict security headers and a content security policy are set in `vercel.json`.

## Keyboard shortcuts
`M` month, `W` week, `D` day, `Q` quest, `T` today, `N` new task, left/right arrows to move,
`Ctrl/Cmd + Z` undo, `Esc` cancel a drag or close a window.

## Project layout
```
public/    the website (index.html, style.css, app.js)
api/       login, logout, me, data  (Vercel serverless functions)
lib/       auth (password + cookies), store (Upstash Redis), http helpers
scripts/   hash.js  (makes a password hash)
```
