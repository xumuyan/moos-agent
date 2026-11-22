import { DatabaseSync } from 'node:sqlite';

// The boundary is captured before admitting any request. Only previous-process
// messages are read here; live rows (including tools) remain in the controller.
export function openDesktopHistory(dbPath) {
  const db = new DatabaseSync(dbPath, { readOnly: true });
  try {
    const upper = db.prepare('SELECT COALESCE(max(rowid), 0) AS upper FROM messages').get().upper;
    const cursor = db.prepare(`SELECT rowid AS position FROM messages WHERE id = ? AND conversationId = ?
      AND (rowid <= ? OR (? = 1 AND taskId IS NULL)) AND role IN ('user', 'assistant')`);
    const page = db.prepare(`SELECT id, role, taskId, substr(content, 1, 4097) AS text FROM messages
      WHERE conversationId = ? AND (rowid <= ? OR (? = 1 AND taskId IS NULL)) AND rowid < ? AND role IN ('user', 'assistant')
      ORDER BY rowid DESC LIMIT 13`);
    const message = db.prepare(`SELECT substr(content, ? + 1, 16385) AS text FROM messages
      WHERE conversationId = ? AND id = ? AND role IN ('user', 'assistant')`);
    const tasks = db.prepare(`SELECT id, status, errorCode, createdAt, updatedAt FROM tasks
      WHERE conversationId = ? ORDER BY rowid DESC LIMIT 50`);
    const logRows = db.prepare(`SELECT t.id AS taskId, t.status, t.errorCode, t.createdAt, t.updatedAt,
      e.type, e.createdAt AS eventAt,
      CASE WHEN e.type IN ('tool_start','tool_end') THEN json_extract(e.payload, '$.toolName') END AS tool
      FROM tasks t LEFT JOIN events e ON e.taskId = t.id AND e.type IN ('tool_start','tool_end')
      WHERE t.conversationId = ? ORDER BY t.rowid, e.id`);
    return {
      *log(conversationId) {
        for (const row of logRows.iterate(conversationId)) {
          yield { ...row, tool: ['bash','read','write','edit','grep','ls','find','generate_image'].includes(row.tool) ? row.tool : null };
        }
      },
      tasks: conversationId => tasks.all(conversationId),
      message(conversationId, id, offset) {
        const row = message.get(offset, conversationId, id);
        if (!row) return;
        const text = [...row.text];
        return { text: text.slice(0, 16384).join(''), next: offset + Math.min(text.length, 16384), end: text.length <= 16384 };
      },
      close: () => db.close(),
      read({ projectId, sessionId, before }, fork = false) {
        const position = before === null ? (fork ? Number.MAX_SAFE_INTEGER : upper + 1) : cursor.get(before, sessionId, upper, Number(fork))?.position;
        if (position === undefined) return null;
        const rows = page.all(sessionId, upper, Number(fork), position);
        const messages = rows.slice(0, 12).reverse().map(({ id, role, taskId, text }) => {
          const characters = [...text];
          return { id, role, ...(taskId && { taskId }), text: characters.slice(0, 4096).join(''), truncated: characters.length > 4096 };
        });
        return { projectId, sessionId, messages, before: rows.length > 12 ? messages[0].id : null };
      },
    };
  } catch (error) { db.close(); throw error; }
}
