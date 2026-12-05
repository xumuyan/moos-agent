import assert from 'node:assert/strict';
import { mkdtemp, writeFile, readFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { resolve, join } from 'node:path';

const dir = await mkdtemp(resolve('artifacts/nsh-validation/reconnect.'));
const script = join(dir, 'host.mjs');
const launches = join(dir, 'launches');
await writeFile(script, `import { appendFileSync, readFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
appendFileSync(${JSON.stringify(launches)}, 'launch\\n');
createInterface({input:process.stdin}).on('line', line => {
 const r = JSON.parse(line);
 if(r.method === 'sessions.list' && readFileSync(${JSON.stringify(launches)}, 'utf8').split('launch').length === 2) process.exit(7);
 if(r.method === 'tasks.submit') throw Error('unexpected replay');
 process.stdout.write(JSON.stringify({version:1,id:r.id,ok:true,result:{}})+'\\n');
});
`);
const fixed = join(dir, 'Fixed.swift');
await writeFile(fixed, `enum DesktopFixedLaunch { static let node = ${JSON.stringify(process.execPath)}; static let script = ${JSON.stringify(script)}; static let stalledScript = script }\n`);
const binary = join(dir, 'check');
execFileSync('/usr/bin/xcrun', ['swiftc','-swift-version','5','-D','BRIDGE_CHECK','-parse-as-library',
 resolve('probes/nsh-validation/DesktopPipe.swift'), resolve('probes/nsh-validation/appkit-hostcheck/AppKitPipe.swift'),
 resolve('probes/nsh-validation/DesktopReconnectCheck.swift'), fixed, '-o',binary],{timeout:120000});
const output = execFileSync(binary, [], {encoding:'utf8',timeout:45000});
assert.match(output,/MOOS_RECONNECT_PASS/);
assert.equal(await readFile(launches,'utf8'),'launch\nlaunch\n');
await writeFile(join(dir,'result.json'),JSON.stringify({passed:true,hostStarts:2,submissionReplay:false,output}));
console.log(dir, 'passed');
