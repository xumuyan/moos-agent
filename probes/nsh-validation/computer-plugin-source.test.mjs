// These source boundaries supplement, and never replace, native AX acceptance.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('background helper has no global input injection, explicit foreground activation or automatic action retries',async()=>{
 const source=await readFile(new URL('../../apps/electron/computer-use-helper.swift',import.meta.url),'utf8');
 assert.doesNotMatch(source,/CGEvent\s*\(|\.post\s*\(|\.activate\s*\(|kAXRaiseAction|kAXFocusedUIElementAttribute/);
 assert.match(source,/config\.activates = false/);assert.match(source,/AXUIElementPerformAction/);assert.match(source,/AXUIElementSetAttributeValue/);
 assert.match(source,/final class ComputerInputBuffer: @unchecked Sendable/);
 assert.match(source,/lock\.lock\(\); defer \{ lock\.unlock\(\) \}/);
 assert.doesNotMatch(source,/var buffered = Data\(\)/);
 assert.match(source,/observation = nil/);assert.match(source,/target-in-use/);assert.match(source,/action-uncertain/);
 assert.match(source,/kAXDocumentAttribute/);assert.match(source,/signature\(describe\(current\.window\)\) == current\.windowSignature/);
});
test('computer helper is a separate bundled application and all new runtime imports ship',async()=>{
 const builder=await readFile(new URL('./desktop-computer-plugin.mjs',import.meta.url),'utf8');
 assert.match(builder,/dev\.muma\.computer-use/);assert.match(builder,/LSUIElement/);
 const manifest=await readFile(new URL('./desktop-package.mjs',import.meta.url),'utf8');
 for(const name of ['skill-store','managed-process','computer-client','computer-tools','desktop-extensions.mjs'])assert.ok(manifest.includes(name),name);
 const wrapper=await readFile(new URL('./desktop-package-stdio.mjs',import.meta.url),'utf8');assert.ok(wrapper.includes('computerHelperPath'));
});
