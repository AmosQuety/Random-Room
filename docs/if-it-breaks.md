# If it breaks

Short notes for a game night or the Christmas week. Live site: https://random-room.onrender.com (Render web service,
Docker, one instance, manual deploys; database on Neon's free plan). Health checks and the uptime alert are described
in `docs/uptime-monitoring.md`.

## First minute: is it the app or the network?

1. Open `https://random-room.onrender.com/healthz` on your phone.
   - **"Healthy"**: the app is up. Go to "One person has a problem" below.
   - **Slow, then "Healthy"** (up to about a minute): the free instance was asleep. Wait; nothing to fix.
   - **Error or nothing after a minute**: go to "The site is down".
2. Open `/healthz/db`. "Unhealthy" while `/healthz` is fine means the database is asleep or out of reach: wait a
   minute and try again (Neon wakes on the first request).
3. If it loads on your phone but not on someone else's, it is their network or DNS (seen on 28 Nov). Ask them to try
   mobile data instead of Wi-Fi, or the other way round, before changing anything.

## The site is down

- **Render dashboard, the service's Events and Logs.** A failed deploy shows there. To go back, open the last good
  deploy in Events and choose to roll back or redeploy that commit. Deploy in a quiet moment: old and new versions can
  overlap for a short time.
- **The log says the database needs migrations, or the signing key is missing or too short:** the app refuses to start
  on purpose. Check the environment variables `ConnectionStrings__Default`, `Room__JwtSigningKey` (32+ characters) and
  `Database__AutoMigrate=true`.
- **The log shows database connection errors:** open the Neon dashboard. If the database password was changed, put the
  new connection string in Render's `ConnectionStrings__Default` and redeploy.
- **Free hours or compute used up** (Render or Neon): the dashboards say so. Moving to a paid instance is the hosting
  decision below.

## One person has a problem

| What they see | What to do |
|---|---|
| Forgot their PIN, or changed phone | Between games, the host opens "Someone locked out? Reset a seat" in the room and sends the new link privately. |
| The host forgot their PIN | "Use your recovery code" on the join page. The code was shown when the room was made; the host can make a new one from inside the room while signed in. |
| "Too many people are signing in from this network" or "Too many attempts" | Sign-ins and recovery are limited to 20 a minute for each network address. Wait one minute and try again. A whole group on one Wi-Fi can hit this: stagger sign-ins, or let some use mobile data. |
| The room says it has expired, or the seat was reset | Rooms with no activity for 30 days are deleted. A reset seat signs the old device out. Send them a new link. |
| Stuck on an old screen | Reload the page. The room's state is kept on the server and comes back. |
| A game screen looks wrong on a phone | Note the game, the phone and what they tapped. Reload first; if it persists, end the game and start another. |

## A game goes wrong mid-way

- **End game** (host controls at the bottom) stops the game for everyone; scores so far are kept. Then start a new one.
- **Buzzer:** the host judges, so the host can always press "Wrong" or "Skip round" to move on.
- **Bingo, story games:** the host can skip a stuck player or end the game.
- **Last resort:** "Delete room" removes everything in it for everyone. Make a new room and send new links.

## Things to write down on the night

What broke, which game, which phone and browser, roughly what time (so the Render logs can be found), and whether a
reload fixed it. Put the notes in `PROGRESS.md` or tell me, and fixes come after.

## Hosting decision (due 21 Dec)

Agreed rule (owner): pay for an always-on instance only if people are really using it; otherwise stay free. On the free
plan the instance sleeps when idle (the uptime ping on `/healthz` keeps it awake) and Neon's database sleeps too, so
the first request after a quiet spell is slow. Check Render's and Neon's current prices before deciding.
