// Session-local, in-memory drafts. Keep File references, never duplicate image bytes
// or retain decoded preview URLs. Accepted drafts are never silently evicted.
export const editorDraftByteLimit = 64 * 1024 * 1024;
export function editorDrafts<F extends { size: number }, C>() {
  type Draft = { text: string; files: F[]; goal: boolean; choice?: C; edit: { id: number; text: string } | null };
  const saved = new Map<string, Draft>();
  return {
    save(key: string, value: Draft) {
      if (value.text || value.files.length || value.goal || value.edit || value.choice) saved.set(key, { ...value, files: [...value.files] });
      else saved.delete(key);
    },
    take(key: string) { const value = saved.get(key); saved.delete(key); return value; },
    remaining(active: F[]) {
      const bytes = [...saved.values()].reduce((n, d) => n + d.files.reduce((sum, f) => sum + f.size, 0), 0);
      return Math.max(0, editorDraftByteLimit - bytes - active.reduce((n, f) => n + f.size, 0));
    },
    clear() { saved.clear(); },
  };
}
