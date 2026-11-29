# Reuta Cursor chat export

Exported with the same library as **Cursor Chat Transfer: Export Chats** (`ibrahim317.cursor-chat-transfer`).

Cursor now keeps chat headers in the `composerHeaders` table, so this export reads that table plus `cursorDiskKV` bubbles.

- Workspace: `SecondHend`
- Chats: 2
- File: `reuta.cursor-chat.json`

## Import

1. Command Palette (`Ctrl+Shift+P`)
2. `Cursor Chat Transfer: Import Chats`
3. Select `reuta.cursor-chat.json`
4. Fully quit and reopen Cursor (reload is not enough)
