// Araç seçiciyi ve garaj ekranını gerçek Chrome'da duman testinden geçirir.
// Kullanım: node check-vehicles.mjs [http://127.0.0.1:4173/]
import { spawn } from 'node:child_process';
import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const url = process.argv[2] ?? 'http://127.0.0.1:4173/';
const chromePath = process.env.CHROME_PATH ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const profile = await mkdtemp(join(tmpdir(), 'kepsut-vehicles-'));
const port = 9333 + Math.floor(Math.random() * 300);
const chrome = spawn(chromePath, [
  '--headless=new', '--enable-unsafe-swiftshader', '--window-size=1100,760', '--no-first-run',
  '--remote-debugging-port=' + port, '--user-data-dir=' + profile, 'about:blank',
], { windowsHide: true, stdio: 'ignore' });
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

async function debuggerUrl() {
  for (let i = 0; i < 50; i++) {
    try {
      const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
      const page = targets.find(target => target.type === 'page');
      if (page) return page.webSocketDebuggerUrl;
    } catch {}
    await wait(200);
  }
  throw new Error('Chrome hata ayıklama uç noktası açılmadı');
}

const ws = new WebSocket(await debuggerUrl());
await new Promise((resolve, reject) => {
  ws.onopen = resolve;
  ws.onerror = reject;
});
let id = 0;
const pending = new Map();
const errors = [];
const logs = [];
ws.onmessage = ({ data }) => {
  const message = JSON.parse(data);
  if (message.id) {
    const handler = pending.get(message.id);
    pending.delete(message.id);
    if (message.error) handler.reject(new Error(message.error.message));
    else handler.resolve(message.result);
  }
  if (message.method === 'Runtime.exceptionThrown') {
    errors.push(message.params.exceptionDetails.exception?.description ?? message.params.exceptionDetails.text);
  }
  if (message.method === 'Runtime.consoleAPICalled') {
    const text = message.params.args.map(arg => arg.value ?? arg.description).join(' ');
    logs.push(message.params.type + ': ' + text);
    if (message.params.type === 'error') errors.push(text);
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
let ready = false;
for (let i = 0; i < 80; i++) {
  await wait(250);
  ready = await read(`document.readyState === 'complete' &&
    Boolean(document.querySelector('#vehicle')?.options.length) &&
    Boolean(document.querySelector('#mission')?.textContent)`).catch(() => false);
  if (ready || errors.length) break;
}
console.log('hazır:', ready);
console.log('seçenekler:', await read(`[...document.querySelectorAll('#vehicle option')]
  .map(option => option.value + '=' + option.textContent).join('|')`).catch(error => error.message));
await read(`document.querySelector('#garage-open').click()`);
await wait(700);
console.log('garaj:', await read(`({open: !document.querySelector('#garage').hidden,
  paint: document.querySelector('#paint').value, plate: document.querySelector('#plate').value,
  rackDisabled: document.querySelector('#rack').disabled,
  hint: document.querySelector('#interaction').textContent})`));

await mkdir('shots', { recursive: true });
for (const id of ['r34', 'rvr', 'yeti', 'vaz', 'crafter', 'kodiak']) {
  await read(`(() => {
    const select = document.querySelector('#vehicle');
    select.value = '${id}';
    select.dispatchEvent(new Event('change'));
  })()`);
  for (let i = 0; i < 60; i++) {
    await wait(250);
    if (await read(`!document.querySelector('#vehicle').disabled`)) break;
  }
  await wait(500);
  const state = await read(`({id: document.querySelector('#vehicle').value,
    hint: document.querySelector('#interaction').textContent,
    rackDisabled: document.querySelector('#rack').disabled,
    open: !document.querySelector('#garage').hidden})`);
  console.log('araç:', JSON.stringify(state));
  const shot = await call('Page.captureScreenshot', { format: 'png' });
  await writeFile(join('shots', id + '.png'), Buffer.from(shot.data, 'base64'));

  await read(`document.querySelector('#garage-close').click()`);
  await wait(700);
  const outside = await call('Page.captureScreenshot', { format: 'png' });
  await writeFile(join('shots', id + '-out.png'), Buffer.from(outside.data, 'base64'));
  await read(`document.querySelector('#mode').click()`);
  await wait(500);
  console.log('kokpit:', id, await read(`document.querySelector('#camera').textContent`));
  const cockpit = await call('Page.captureScreenshot', { format: 'png' });
  await writeFile(join('shots', id + '-cockpit.png'), Buffer.from(cockpit.data, 'base64'));
  await read(`document.querySelector('#mode').click(); document.querySelector('#mode').click()`);
  await read(`document.querySelector('#garage-open').click()`);
  await wait(500);
}
console.log('hatalar:', JSON.stringify(errors, null, 2));
console.log('günlük:', JSON.stringify(logs.filter(line => /error|warn/i.test(line)).slice(0, 20), null, 2));
ws.close();
chrome.kill();
process.exit(errors.length ? 1 : 0);
