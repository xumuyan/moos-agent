import {test} from 'node:test';
import assert from 'node:assert/strict';
import {displayedTaskError} from './desktop-theme.ts';
test('shows preserved provider English directly without localization or disclosure prefix',()=>{
 const raw='Our servers are currently overloaded. Please try again later.';
 assert.equal(displayedTaskError('任务因内部错误失败，请使用错误码排查。\n服务端原文：'+raw),raw);
 assert.equal(displayedTaskError('限流\n本次请求触发限制。\n服务端原文：HTTP 429: Rate limit reached'), 'HTTP 429: Rate limit reached');
});
test('keeps raw language and formatting, while local-only and missing-original failures keep their fallback',()=>{
 for(const raw of ['原始中文错误','English\n  second line','任务执行超时，已停止。',''])assert.equal(displayedTaskError(raw),raw);
 assert.equal(displayedTaskError('概要\n服务端原文：  原始文本\n详情'), '  原始文本\n详情');
 assert.equal(displayedTaskError('概要\n服务端原文：'), '概要\n服务端原文：');
});
