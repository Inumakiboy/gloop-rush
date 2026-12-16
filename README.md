# Gloop Rush

A real-time multiplayer cell-eating arena (.io style). Phaser 3 client, Node.js + Socket.IO server.

Eat pellets to grow, swallow smaller cells, avoid bigger ones. Bots fill the arena when few people are online.

## What's in Gloop Rush

- **Coins:** gold coins lie around the arena. You also get 3 coins for eating a cell, 25 from a golden jackpot orb, and a bonus after every run.
- **Skins:** spend coins on cool objects (frog, pizza, alien, UFO, dragon and more) in the Menu. Everyone sees your skin.
- **Referral codes:** type a code in the Skins window for free coins. Each code works once per device. The list is at the top of `public/game.js` (`CODES`).
- **Menu button:** the Menu button (top left) has Resume, Skins & coins, How to play, Dark mode, Sound and Leave game.
- **Daily challenges, streaks, levels, combos, troll orbs and the golden jackpot orb** are still here.
- **Phone controls:** touch anywhere and drag to steer.

## Play on your phone (same Wi-Fi)

1. Start the game on your PC with `npm start`. The terminal prints a line like `On your phone (same Wi-Fi): http://192.168.1.5:3000`.
2. If Windows asks about the firewall, click **Allow access**.
3. Open that address in your phone's browser. In the browser menu choose **Add to Home screen** for a full-screen app feel.

## Earlier additions

- **How to play animation:** shows automatically the first time someone opens the game. The "How to play" button replays it.
- **Dark mode:** the "Dark mode" button (top left) switches themes and remembers your choice.
- **Power-up orbs:** glowing orbs appear around the arena.
  - Speed (yellow): faster for 6 seconds.
  - Shield (blue): cannot be eaten for 5 seconds.
  - Magnet (purple): nearby dots fly to you for 7 seconds.
  - Feast (green): instant +25 mass.

## Run it locally

    npm install
    npm start

Open http://localhost:3000 in two browser tabs to see multiplayer.

## Put it online

The server also serves the game page, so you deploy one Node app and get one public URL.

**Render / Railway / Fly.io (easiest)**
1. Push this folder to a GitHub repo.
2. Create a new Web Service from the repo.
3. Build command: `npm install`. Start command: `npm start`.
4. The platform sets `PORT` for you. WebSockets work by default on all three.

**Your own VPS**
1. Install Node 18+, copy the project, run `npm install`.
2. Keep it running with `pm2 start server.js --name petri`.
3. Put nginx or Caddy in front for HTTPS. With nginx, forward the `Upgrade` and `Connection` headers so WebSockets pass through.

## Settings (environment variables)

| Variable | Default | Meaning |
|---|---|---|
| `PORT` | 3000 | Port to listen on |
| `MAX_PLAYERS` | 60 | Human players per server |
| `TARGET_POP` | 12 | Bots fill the arena up to this many cells |
| `MAX_PER_IP` | 4 | Simultaneous connections per IP address |

Gameplay constants (world size, speed, power-up durations) are at the top of `server.js`.

## Before you open it to the public

- **Cheating:** the server is authoritative. Clients only send a steering direction; position, speed, size and eating are all decided on the server, and input is validated and rate-limited.
- **Names:** names are cleaned and checked against `blocklist.txt`, which ships empty. Fill it with your own list. There is no chat, which avoids most moderation work.
- **IP limits:** `MAX_PER_IP` reads `X-Forwarded-For`, which is only trustworthy behind your own proxy or a platform like Render.
- **Capacity:** one Node process comfortably handles one arena of about 60 players. For more, run several instances (for example one per region) and let players pick a server.
- **Costs:** an always-on instance is needed (free tiers that sleep will disconnect players). Bandwidth grows with player count.

## Files

- `server.js`: game simulation, networking, limits
- `public/index.html`: menu, HUD, styling
- `public/game.js`: Phaser scene, smoothing, input, power-up effects
- `public/howto.js`: the how-to-play animation

## What changed in this version
- Skins are now animated art (frog, pizza, alien, pumpkin, octopus, cactus, UFO, unicorn, fire, skull, dragon). "Random colour" is the free default with a small shimmer.
- Pick your skin and your mode (Bots or Friends) on the start screen.
- Bots mode = your own arena, coins on. Friends mode = shared arena, coins off.
- The name ARC is protected: the game asks for the boss code every time it is typed.
- Smoother steering: gentler start speed, eased turning, a dead zone, and a joystick that follows your thumb.

## Music and effects
- Background music is generated live in the browser (no audio files). It starts with your first tap or key press, gets a bit livelier during a match, and pauses when the tab is hidden.
- Menu has separate **Music** and **Sound effects** switches (saved on the device).
- New sounds: eating, speed, shield, magnet, jackpot, combo milestones, level up, button taps.
- New visuals: drifting background bubbles, expanding rings, coin sparkles, confetti on jackpot, speed trail, bigger death burst.
