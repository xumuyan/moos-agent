import assert from 'node:assert/strict';
import test from 'node:test';
import { desktopViewRefresh } from './desktop-view-refresh.ts';

function fixture() {
  const conversation = id => ({
    task: { id, status: 'running', errorCode: null },
    rows: [{ body: 'answer' }], sequence: 1, busy: true, stopping: false, drained: false, error: '',
  });
  const selected = conversation('current');
  const background = conversation('background');
  const state = {
    projects: [], sessions: [], projectId: 'workspace', sessionId: 'current',
    loading: false, error: '', current: selected, conversations: new Map([
      ['current', selected], ['background', background],
    ]),
  };
  const changed = desktopViewRefresh();
  assert.equal(changed(state), true);
  return { state, selected, background, changed: () => changed(state) };
}

test('empty polls and background text leave the selected transcript alone', () => {
  const { state, selected, background, changed } = fixture();
  assert.equal(changed(), false);
  selected.task = { ...selected.task };
  background.task = { ...background.task };
  assert.equal(changed(), false);
  background.rows[0].body += ' more text';
  background.sequence++;
  assert.equal(changed(), false);
  state.sessionId = 'background';
  state.current = background;
  assert.equal(changed(), true);
  assert.equal(state.current.rows[0].body, 'answer more text');
  assert.equal(changed(), false);
});

test('selected text appended to an existing row and a just-submitted row invalidate the view', () => {
  const { selected, changed } = fixture();
  selected.rows[0].body += ' continued';
  selected.sequence++;
  assert.equal(changed(), true);
  selected.rows.push({ body: 'next message' });
  assert.equal(changed(), true);
  assert.equal(changed(), false);
});

test('background status, terminal drain and errors still invalidate the view', () => {
  const { state, background, changed } = fixture();
  background.stopping = true;
  assert.equal(changed(), true);
  background.task = { ...background.task, status: 'failed', errorCode: 'timeout' };
  assert.equal(changed(), true);
  background.busy = false;
  background.drained = true;
  assert.equal(changed(), true);
  background.error = 'closed';
  assert.equal(changed(), true);
  state.sessions = [{ id: 'current' }];
  assert.equal(changed(), true);
  assert.equal(changed(), false);
});
