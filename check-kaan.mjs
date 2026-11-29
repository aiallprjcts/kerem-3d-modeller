// GEÇİCİ: KAAN GLB'sinin ölçek/yön doğrulaması için model görüntüleyici testi.
import { spawn } from 'node:child_process';
import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const url = process.argv[2] ?? 'http://127.0.0.1:4174/viewer';
const chromePath = process.env.CHROME_PATH ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const profile = await mkdtemp(join(tmpdir(), 'kepsut-kaan-'));
const port = 9666;
const chrome = spawn(chromePath, [
  '--headless=new', '--enable-unsafe-swiftshader', '--window-size=1200,800', '--no-first-run',
  '--remote-debugging-port=' + port, '--user-data-dir=' + profile, 'about:blank',
], { windowsHide: true, stdio: 'ignore' });
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
let ws;
for (let i = 0; i < 80; i++) {
  try {
    const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
    const page = targets.find(target => target.type === 'page');
    if (page) { ws = new WebSocket(page.webSocketDebuggerUrl); break; }
  } catch {}
  await wait(200);
}
if (!ws) throw new Error('Chrome debug endpoint unavailable');
await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
let id = 0;
const pending = new Map();
const errors = [];
ws.onmessage = ({ data }) => {
  const message = JSON.parse(data);
  if (message.id) {
    const handler = pending.get(message.id);
    pending.delete(message.id);
    if (message.error) handler.reject(new Error(message.error.message));
    else handler.resolve(message.result);
  }
  if (message.method === 'Runtime.exceptionThrown') errors.push(message.params.exceptionDetails.exception?.description ?? message.params.exceptionDetails.text);
  if (message.method === 'Runtime.consoleAPICalled' && message.params.type === 'error') {
    errors.push(message.params.args.map(arg => arg.value ?? arg.description).join(' '));
  }
};
const call = (method, params = {}) => new Promise((resolve, reject) => {
  pending.set(++id, { resolve, reject });
  ws.send(JSON.stringify({ id, method, params }));
});
const read = async expression => {
  const result = await call('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (result.exceptionDetails) throw new Error(result.result?.description ?? result.exceptionDetails.text);
  return result.result.value;
};
await call('Runtime.enable');
await call('Page.enable');
await call('Page.navigate', { url });
let info;
for (let i = 0; i < 120; i++) {
  await wait(500);
  info = await read('window.modelInfo').catch(() => null);
  if (info || errors.length) break;
}
console.log('modelInfo:', JSON.stringify({ ...info, parts: undefined }));
console.log('parts:', (info?.parts ?? []).map(part =>
  `${part.name} y=${part.min[1].toFixed(2)}..${part.max[1].toFixed(2)} x=${part.min[0].toFixed(1)}..${part.max[0].toFixed(1)} z=${part.min[2].toFixed(1)}..${part.max[2].toFixed(1)} ${part.material}`).join('\n'));
console.log('errors:', errors);
for (const view of ['perspective', 'side', 'top', 'front']) {
  if (view !== 'perspective') await read(`window.setView('${view}')`);
  await wait(600);
  const shot = await call('Page.captureScreenshot', { format: 'png' });
  await writeFile(join('shots', 'kaan-' + view + '.png'), Buffer.from(shot.data, 'base64'));
}
chrome.kill();
process.exit(errors.length ? 1 : 0);
