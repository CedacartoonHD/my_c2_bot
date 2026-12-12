# my_c2_bot

## Reel Setter Layer (LAST LAYER)

Bot menu → OVERRIDE LAYER → 🎬 REEL SETTER

- **Set Global Reel** — সব link এর জন্য default reel set
- **View mappings** — কোন mode কোন reel এ যাচ্ছে
- **Clear overrides** — সব mode override মুছে ফেলে

## Two ways to set reel

1. **REEL SETTER menu** → Set Global Reel → paste reel URL/ID
2. **Anywhere in chat** → paste reel URL/ID → bot asks which mode → generates link

## Bot workflow

1. `/start` → menu
2. Paste reel URL/ID anywhere → mode picker → masked link
3. Or pick any mode from menu → link uses global reel (or per-mode override)

## Link format

`https://myc2bot.vercel.app/reel/<reelId>?t=<token>#<base64-mode>`

## Preview flow

1. Telegram/WhatsApp/FB crawler hits URL → Vercel rewrites to `index.html`
2. `index.html` inline script injects OG meta (real reel thumbnail)
3. `/api/thumb?id=<reelId>` — proxy real FB image OR SVG fallback (never broken)
4. `/api/preview?id=<reelId>` — scrapes real reel OG (cached 30 min)
5. Human clicks → `app.js` fires payload → redirect to `https://www.facebook.com/reel/<reelId>`

## Env vars
