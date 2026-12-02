import { test } from 'node:test';
import assert from 'node:assert/strict';
import { editorDrafts, editorDraftByteLimit } from './desktop-editor-drafts.ts';
const entry = (text = '', files = []) => ({ text, files, goal: false, edit: null });
test('editor drafts isolate chats and projects, take transfers ownership without copying bytes', () => {
 const drafts = editorDrafts(), file = { size: 16, name: 'photo.png' }, files = [file];
 drafts.save('["p","a"]', entry('a', files)); files.length = 0;
 drafts.save('["q","a"]', entry('q')); drafts.save('["p",null]', entry('new'));
 assert.equal(drafts.take('["p","b"]'), undefined);
 const restored = drafts.take('["p","a"]'); assert.equal(restored.text, 'a'); assert.equal(restored.files[0], file);
 assert.equal(drafts.take('["p","a"]'), undefined);
 assert.equal(drafts.take('["q","a"]').text, 'q'); assert.equal(drafts.take('["p",null]').text, 'new');
});
test('empty and sent drafts do not resurrect attachments and clear releases references', () => {
 const drafts = editorDrafts(); drafts.save('a', entry('x', [{ size: 4 }])); drafts.save('a', entry());
 assert.equal(drafts.take('a'), undefined); drafts.save('a', entry('x', [{ size: 4 }])); drafts.clear();
 assert.equal(drafts.take('a'), undefined); assert.equal(drafts.remaining([]), editorDraftByteLimit);
});
test('draft memory accounting includes inactive and active files without evicting accepted drafts', () => {
 const drafts = editorDrafts(), large = { size: editorDraftByteLimit - 12 };
 drafts.save('a', entry('saved', [large])); assert.equal(drafts.remaining([{ size: 10 }]), 2);
 assert.equal(drafts.remaining([{ size: 20 }]), 0); assert.equal(drafts.take('a').files[0], large);
 assert.equal(drafts.remaining([]), editorDraftByteLimit);
});
test('goal, queued edit and model selection remain scoped with their unsent text', () => {
 const drafts = editorDrafts(), value = { ...entry('next'), goal: true, edit: { id: 2, text: 'old' }, choice: { modelId: 'local', reasoningEffort: 'high' } };
 drafts.save('new-project-a', value); assert.deepEqual(drafts.take('new-project-a'), value);
 assert.equal(drafts.take('new-project-b'), undefined);
});
