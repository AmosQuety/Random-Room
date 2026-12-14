# Health checks and the uptime alert

## What the app offers

| URL | Answers 200 "Healthy" when | Touches the database |
|---|---|---|
| `/healthz` | the web process is serving requests | no |
| `/healthz/db` | the database accepts a connection within 5 seconds (otherwise 503 "Unhealthy") | yes |

Neither shows error detail, needs a sign-in, or is rate limited.

## What you set up (outside the code)

1. **An external uptime monitor** (UptimeRobot, Better Stack or similar; the free plans of these services change, so check
   the current limits):
   - Monitor `https://<your site>/healthz` every 5 minutes. Alert by email, and by phone push if the service offers it,
     after 2 failed checks in a row (avoids alerts for one slow cold start).
   - Optional second monitor on `/healthz/db`, every 30 minutes at most (see "Costs" below).
2. **Render**: in the service's settings, set the health check path to `/healthz`. Render then holds back a new deploy
   until it answers, and restarts an instance that stops answering.

## Costs and side effects to decide on

- **The ping keeps the free Render instance awake.** Without it the instance spins down when idle and the first visitor
  waits for a cold start. That helps on game night, but it means the instance is always running. One service stays inside
  Render's free monthly hours, but check the current allowance. Remove or slow the monitor if you want the instance to
  sleep again.
- **Do not ping `/healthz/db` every few minutes.** Neon's free database sleeps when idle, and each check wakes it, which
  uses its free compute allowance. Check Neon's current limit before leaving a frequent database monitor running.

## When the alert fires

| Alert | Likely cause | First look |
|---|---|---|
| `/healthz` fails | Render instance down or deploying | Render dashboard: Events and Logs |
| `/healthz` fine, `/healthz/db` fails | Neon asleep and slow to wake, or unreachable | Neon dashboard; try again after a minute |

The fuller "if it breaks" notes are written with the final deploy (21 Dec).
