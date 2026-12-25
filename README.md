# Midnight Rush

A neon night traffic racer for phones. Dodge traffic, chain near misses to earn nitro, and race the ghost of your own best run. Built as a fast, installable web app (PWA), designed to be wrapped into an Android package for Google Play.

## Play

Open the deployed URL on a phone (or any browser). Tap left/right of the road to change lanes, swipe works too, nitro button bottom right. On desktop: arrow keys / A-D, Space or N for nitro, Enter to start.

## How it works

- Pure HTML5 canvas, no frameworks, no build step.
- Endless 3-lane traffic, speed ramps up over time.
- Near misses build a combo and charge nitro (2 near misses = 1 charge, max 3).
- Ghost racing: your best run is recorded (distance + lane over time) and replayed as a translucent ghost car you race every run.
- Local leaderboard: top 5 runs on your device. No fake data, no invented users.
- Scores and ghosts live in localStorage only; the privacy policy reflects that (nothing collected).

## Design

Deep midnight navy (#0B1020) with electric lime (#C6F91F), the PLAFY-family premium dark look. No casino imagery, no real money, no gambling mechanics.

## Roadmap

- Set 2: cloud leaderboard (Supabase), so friends compete for real.
- Set 3: Android package (TWA wrap) and Google Play listing. Play developer account is a one-time $25 fee; new accounts need a 14-day closed test with 20 testers.

## Privacy

See privacy.html. The game collects nothing.
