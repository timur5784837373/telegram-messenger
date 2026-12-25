# Telegram-style Messenger

A standalone, mobile-responsive messenger interface.

## Current status

The first commit contains a working front-end prototype:
- responsive chat list and conversation view;
- search and chat filters;
- create local chats;
- send and locally save demo messages in the current browser;
- light/dark appearance toggle.

**Important:** this is not yet a real multi-user messenger. Messages are stored only in the browser's local storage. Authentication, server database, realtime delivery, file uploads, voice/video calls, and cross-device sync still need a separate backend.

## Run

Open `index.html` in a browser, or enable GitHub Pages:
1. Open repository Settings.
2. Open Pages.
3. Under Build and deployment, choose Deploy from a branch.
4. Select `main` and `/(root)`, then Save.

The published address will be:
`https://timur5784837373.github.io/telegram-messenger/`

## Next step

Connect a separate Supabase project for accounts, profiles, chats, messages, realtime updates, and storage. Never put a Supabase service-role key in browser code.
