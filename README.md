# Yuki Craft

A winter-night anime themed planner: month / week / day calendar, to-do list, repeating tasks,
priorities, deadlines, activity heatmap, a reward collection and three color themes
(Ember orange, Midnight blue, Carbon black). Sign in with a username and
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
- Only wrong passwords count toward the rate limit (8 per 15 minutes); a correct sign-in resets it.
- Saves are atomic, so two devices saving at once can never overwrite each other.
- Login sets a signed, HttpOnly, Secure, SameSite cookie valid for 30 days.
- All data routes require that cookie. Failed logins are slowed down and rate limited.
- Strict security headers and a content security policy are set in `vercel.json`.

## Worlds (games)
Open **Worlds** in the top bar (or press `G`) to get the selection wall: five tall panels side by side.
Each panel is live key-art (parallax layers, fog, embers, lighting). Hover one and it widens, the camera pushes in, the light intensifies and the scene follows your mouse while the others dim. Click one and it expands to fill
the screen, then fades into your calendar in that world. The page has its own address (`#worlds`), so the
browser Back button closes it. Arrow keys move between panels, `1`-`5` pick one, `Esc` closes.

Each world changes the fonts, the shape of buttons and panels, the heading style and the animated background:

| World | Look | Background |
|---|---|---|
| Minecraft | pixel font, square bevels | night camp: cabin, campfire, a wanderer with a torch |
| Plants vs. Zombies | Chewy, round chunky panels | lawn lanes: peashooters fire, zombies shamble, sun falls |
| Super Mario | Titan One, hard black outlines | endless pixel run: goombas, ? blocks, pipes, coins |
| Clash of Clans | Luckiest Guy, gold-trim panels | cannon and tower defend a wall against a barbarian |
| Angry Birds | Lilita One, glossy round panels | sling, flight, crash, rebuild, with pigs |

The orange / blue / black swatches recolor whichever world you are in (15 looks in total). Snow and rain
default to on only for Minecraft; pick them yourself and your choice sticks for every world.
Everything for a world lives in three places: its scene in `public/scenes.js` (Minecraft's is in `fx.js`),
its cinematic poster in `public/posters.js` (the panel layout is in `public/games.js`), and its fonts, shapes and colors in the "Worlds" part of `public/style.css`.
Fonts come from Google Fonts, so the first load needs internet.

## Themes and limits
- Pick a theme with the three swatches in the top bar (or press `C`). It is remembered per device.
  Colors live in the three `:root[data-theme]` blocks at the top of `public/style.css`.
- A task name is limited to 80 characters and notes to 500. Change `LIM` near the top of
  `public/app.js`. The server also enforces looser safety limits in `api/data.js`.

## Background scene, snow and rain
- **Scene** (top bar, or `B`) turns on an animated pixel-art night camp behind the app: a cabin with
  glowing windows and chimney smoke, a campfire with sparks, a wanderer who walks around with a torch,
  mountains and pines. It sits under a dark, slightly transparent layer. Midnight adds an aurora.
  It is on by default for Ember and Midnight, and off for Carbon (you can switch it on there too).
- **Peek** (or `V`) fades the app away so you can just watch the scene. `Esc` brings it back.
- **Snow** and **Rain** are drawn above everything, in layers of depth. Rain splashes where it lands.
- Your own video: put a looping, muted-friendly video at `public/bg/cozy.mp4` and it replaces the drawn scene
  (keep it small, ideally under ~15 MB; 1080p, 20-30 seconds loops well). If the file is missing or
  cannot play, the drawn scene is used. Only use footage you have the rights to.
- The scene's colors are in `PAL` at the top of the scene section in `public/fx.js`.

## Keyboard shortcuts
`M` month, `W` week, `D` day, `Q` quest, `T` today, `N` new task, left/right arrows to move,
`G` worlds, `C` change theme, `B` scene on/off, `V` peek, `Ctrl/Cmd + Z` undo, `Esc` cancel a drag or close a window.

## Project layout
```
public/    the website (index.html, style.css, app.js, fx.js, scenes.js, posters.js, games.js, theme.js, bg/ for your own video)
api/       login, logout, me, data  (Vercel serverless functions)
lib/       auth (password + cookies), store (Upstash Redis), http helpers
scripts/   hash.js  (makes a password hash)
```
