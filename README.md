# Midnight Rush

A neon night **circuit racer** for phones, built to be wrapped for Google Play. Race 7 rivals over 2 laps of a curving, hilly night circuit, grab nitro pickups, and race the ghost of your own best time.

**Play:** https://midnight-rush-two.vercel.app

The original endless lane-dodger build is preserved at `/classic`.

## Controls

- Touch: hold the left / right half of the screen to steer; nitro button bottom right.
- Keyboard: arrows or A/D to steer, Space/N for nitro, Enter to start.

## How it works

- Pseudo-3D road engine on HTML5 canvas (segment projection, curves, hills, fog, parallax city skyline). No frameworks, no build step, no assets: every car, pole and skyline is drawn in code.
- Race: countdown start, 7 AI rivals with rubber-banding, live position + lap + progress bar, bump collisions that slow you, overtake popups.
- Nitro: pickups on track charge it (max 3), it multiplies speed for ~3s.
- Modern supercar line-up with car select: VANTA GT (balanced), ION R (top speed), NEON S (launch + grip), EMBER X (double starting nitro). Real stat differences, honest bars.
- Ghost racing: your best race is recorded (time, distance, steering line) and replayed as a translucent ghost car.
- Optional global leaderboard on Supabase (free tier): after a race you can post your name, time, position and car. The Supabase anon key is a public client key protected by row-level security; no secrets ship in the bundle.
- Local records: best time and win count on-device (localStorage). No fake data, no invented users.
- Design: deep midnight navy `#0B1020`, electric lime `#C6F91F`, gold accents. Night sky, moon, twinkling stars, lit city skyline.

## Roadmap

- Set 3: cloud leaderboard (Supabase) so friends compete for real.
- Set 4: Android package (TWA wrap) and Google Play listing. The Play developer account is a one-time $25 fee; new accounts need a 14-day closed test with 20 testers.

## Privacy

See privacy.html. The game collects nothing; scores and ghosts stay on your device.
