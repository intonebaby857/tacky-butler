# ★ 土味大管家 Tacky Butler ★
A deliberately tacky 1990s Chinese-website / 东北大花 (Northeast floral) personal agent,
built for the Fly.io Hack-mas ugly-sweater prize. Marquee, blink, rainbow bars,
visitor counter, guestbook — and it actually works.

## Real working features 真能用
- 📋 To-do butler (add / complete / delete, persisted to a Fly volume)
- ⏰ Reminder butler (timer + 土味情话 cheesy-line alarm)
- 🌤️ Weather butler (live Open-Meteo data, no API key)
- 💌 Daily cheesy line generator · 🔮 Fortune draw
- 📖 Guestbook + visitor counter (persisted)

## Run locally 本地运行
    python3 app.py            # http://localhost:8080

## Deploy on Fly.io 部署
    fly launch --no-deploy    # or: fly apps create tacky-butler
    fly volumes create tacky_data --size 1 --region sin
    fly deploy
Stdlib-only Python, 256MB shared CPU, scale-to-zero: runs inside free credits, no card tricks.
