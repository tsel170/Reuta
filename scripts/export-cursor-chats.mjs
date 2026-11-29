import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const extRoot = path.join(
  process.env.USERPROFILE,
  ".cursor",
  "extensions",
  "ibrahim317.cursor-chat-transfer-0.0.20-universal",
);
const db = require(path.join(extRoot, "lib", "db.js"));

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, "..");
const outDir = path.join(repoRoot, "chat-export");
const outFile = path.join(outDir, "reuta.cursor-chat.json");
const sqlite3 = "C:\\sqlite3\\sqlite3.exe";
const workspaceName = "SecondHend";
const storageRoot = path.join(process.env.APPDATA, "Cursor", "User", "workspaceStorage");
const globalDb = path.join(process.env.APPDATA, "Cursor", "User", "globalStorage", "state.vscdb");

const match = fs
  .readdirSync(storageRoot)
  .map((hash) => {
    const jsonPath = path.join(storageRoot, hash, "workspace.json");
    if (!fs.existsSync(jsonPath)) return null;
    const text = fs.readFileSync(jsonPath, "utf8");
    if (!text.includes(workspaceName)) return null;
    const dbPath = path.join(storageRoot, hash, "state.vscdb");
    if (!fs.existsSync(dbPath)) return null;
    return { hash, path: dbPath };
  })
  .find(Boolean);
if (!match) {
  throw new Error("Could not find Cursor workspace storage for SecondHend");
}

function sqliteQuery(dbPath, sql) {
  const result = spawnSync(sqlite3, ["-cmd", ".timeout 5000", dbPath, sql], {
    encoding: "utf8",
    maxBuffer: 50 * 1024 * 1024,
  });
  if (result.status !== 0) {
    throw new Error(result.stderr || `sqlite3 failed: ${sql}`);
  }
  return result.stdout.trim();
}

const headerSql = `SELECT value FROM composerHeaders WHERE workspaceId='${match.hash}' AND IFNULL(isSubagent,0)=0;`;
const headerRows = sqliteQuery(globalDb, headerSql)
  .split(/\r?\n/)
  .map((line) => line.trim())
  .filter(Boolean);

const allComposers = headerRows.map((row) => JSON.parse(row));
const ids = allComposers.map((chat) => chat.composerId).filter(Boolean);

const glDb = await db.openSqliteReadOnly(globalDb);
const composers = {};
const bubbles = {};
try {
  for (const id of ids) {
    const data = await db.readCursorDiskKV(glDb, `composerData:${id}`);
    if (data != null) composers[id] = data;
    const composerBubbles = await db.readBubblesForComposer(glDb, id);
    if (composerBubbles?.length) bubbles[id] = composerBubbles;
  }
} finally {
  glDb.closeReadOnly();
}

const exportObj = { allComposers, composers, bubbles };
fs.mkdirSync(outDir, { recursive: true });
let json = JSON.stringify(exportObj, null, 2);
const envPath = path.join(repoRoot, ".env");
const secrets = [];
if (fs.existsSync(envPath)) {
  for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const matchLine = /^(SMTP_PASS|SESSION_SECRET|INGEST_SECRET|RESEND_API_KEY|MONGODB_URI)=(.*)$/.exec(line);
    if (matchLine?.[2]?.trim()) secrets.push(matchLine[2].trim());
  }
}
for (const secret of secrets) {
  json = json.split(secret).join("[REDACTED]");
}
fs.writeFileSync(outFile, json, "utf8");

const titles = allComposers.map((chat) => chat.name || chat.composerId);
fs.writeFileSync(
  path.join(outDir, "README.md"),
  `# Reuta Cursor chat export

Exported with the same library as **Cursor Chat Transfer: Export Chats** (\`ibrahim317.cursor-chat-transfer\`).

Cursor now keeps chat headers in the \`composerHeaders\` table, so this export reads that table plus \`cursorDiskKV\` bubbles.

- Workspace: \`${workspaceName}\`
- Chats: ${allComposers.length}
- File: \`reuta.cursor-chat.json\`

## Import

1. Command Palette (\`Ctrl+Shift+P\`)
2. \`Cursor Chat Transfer: Import Chats\`
3. Select \`reuta.cursor-chat.json\`
4. Fully quit and reopen Cursor (reload is not enough)
`,
);

console.log(
  JSON.stringify(
    {
      workspace: workspaceName,
      workspaceHash: match.hash,
      chats: allComposers.length,
      composersWithData: Object.keys(composers).length,
      composersWithBubbles: Object.keys(bubbles).length,
      output: outFile,
      bytes: fs.statSync(outFile).size,
      titles,
    },
    null,
    2,
  ),
);
