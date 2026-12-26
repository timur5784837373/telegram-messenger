# Snow Global — Native Android

This branch starts the independent Android client. It is a native Kotlin application; it does not load the website in a WebView.

## Current implementation
- Native login and registration using the same Supabase Auth project as the website.
- Native chat list screen.
- Native Global Chat using the existing `global_messages` table.
- Sends and refreshes messages; refresh polling every five seconds.
- Shared user accounts and shared message history with the website.

## Not yet implemented
Private chats, group chats, profiles, media/voice messages, calls, push notifications and the remaining website sections are follow-up development tasks. The first APK is an MVP, not a feature-complete replacement yet.

## Build
GitHub Actions runs on pushes to this branch. Open Actions → **Build Snow Global Native Android** → latest run → Artifacts → `snow-global-native-android`.

The app needs internet access and uses the existing Supabase backend. It does not bypass ISP blocks. A signed release APK/AAB needs a separately protected signing key.
