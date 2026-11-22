import { mount } from 'nsh';
import type { Method } from './desktop-contract';
import { DesktopView } from './DesktopView';
import type { DesktopCall } from './desktop-ui-controller';
import { managementFixture } from './desktop-management-fixture';
const localImage = 'iVBORw0KGgoAAAANSUhEUgAAABEAAAANCAIAAADAGxJNAAAAGklEQVR4nGNQSt+CFb2sscKFGEb1jOqhox4Aiis+g/mgDq8AAAAASUVORK5CYII=';
const oldImage = 'iVBORw0KGgoAAAANSUhEUgAAABMAAAALCAIAAAAStyFtAAAAGklEQVR4nGNQSt+CFb2sscKPGEZ1juqkUCcAQvQxLwtUDjsAAAAASUVORK5CYII=';

const { handlers } = managementFixture(false, true);
let sentImage = '';
const call = (async (method: Method, params: Record<string, unknown>) => {
  if (method === 'sessions.history') return {
    projectId: params.projectId, sessionId: params.sessionId, before: null,
    messages: [
      { id: 'old-image', role: 'user', text: '旧会话里的测试图片', truncated: false,
        assets: [{ id: 1, name: '迁移图片.png', mime: 'image/png', bytes: atob(oldImage).length }] },
      { id: 'local-image', role: 'user', text: '新会话里的测试图片', truncated: false,
        localAssets: [{ id: 0, taskId: 'sample-task', name: '本机图片.png', mime: 'image/png', bytes: atob(localImage).length }] },
    ],
  };
  if (method === 'images.stage' && typeof params.data === 'string') sentImage = params.data;
  if (method === 'tasks.submit' && params.imageBatch && sentImage) {
    const submitted = handlers['tasks.submit'](params as Parameters<typeof handlers['tasks.submit']>[0]).result;
    return { ...(submitted as object), assets: [{ id: 0, taskId: 'task', name: '刚发送图片.png',
      mime: 'image/png', bytes: atob(sentImage).length }] };
  }
  if (method === 'sessions.manage' && params.action === 'taskAsset') {
    return { sessions: [], asset: { data: params.taskId === 'task' ? sentImage : localImage, end: true } };
  }
  if (method === 'sessions.manage' && params.action === 'importedAsset') {
    return { sessions: [], asset: { data: oldImage, end: true } };
  }
  const handle = (handlers as Record<string, (data: unknown) => { result: unknown } | Promise<{ result: unknown }>>)[method];
  return (await handle(params)).result;
}) as DesktopCall;
mount(() => <DesktopView persistentHistory call={call} />);
