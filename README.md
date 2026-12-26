# 🧧 土味大管家 Tuwei Butler

A gloriously tacky personal agent for Fly.io Hack-mas 2026, competing for the
**Ugliest Sweater Award**. The ugliness is deliberate. So is the usefulness.

**Live:** https://tuwei-butler-cacum.sprites.app

## What it does (really)
- **记待办 Todos** — add / complete / delete. Every todo is synced to a
  **GitHub Issue** through a **Sprites connector**: the GitHub credential is
  held by Fly.io's gateway and never enters the Sprite. Completing a todo
  closes its issue.
- **查天气 Weather** — live weather + a 3-day forecast + outfit advice via
  Open-Meteo (no API key), defaulting to Yixing.
- **到点提醒 Reminders** — set a time on a todo; when it's due you get a
  blinking popup, a browser notification, and a 土味情话 (cheesy love line).
- **跟管家说话 Chat** — a zero-cost rule-engine brain: try `记待办 买奶茶`,
  `宜兴天气`, `待办清单`, `土味情话`.

## The look (also really)
Big red + big green, scrolling marquee, blinking festival lights, rainbow
gradient title, northeastern floral-jacket （东北大花袄） background, and
elderly-phone-sized buttons. 90s Chinese website energy, unapologetically.

## Tech
- Runs on a **Fly.io Sprite** (`tuwei-butler`), single zero-dependency
  Node.js file (`server.js`), state persisted on the Sprite's disk.
- **Sprites connector:** GitHub (OAuth). The app discovers it at runtime via
  `http://sprite.internal/v1/gateway/list` and calls the GitHub API through
  the connector gateway — todos become issues in a private
  `tuwei-butler-todos` repo.
- No model subscription, no API keys, no paid services: rule engine +
  template romance. 土味情话 was always template territory.

## Run it
```sh
node server.js        # PORT env optional, default 8080
```
