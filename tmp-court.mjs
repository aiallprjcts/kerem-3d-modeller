// Geçici inceleme: avlu (koop) sahnesinde gaz verildiğinde araç hızlanıyor mu?
import { spawn } from 'node:child_process';
import { mkdtemp, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const profile = await mkdtemp(join(tmpdir(), 'kepsut-court-'));
const chromePath = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const server = spawn(process.execPath, ['start-game.mjs'], {
  windowsHide: true, env: { ...process.env, KEPSUT_PORT: '0' },
});
const url = await new Promise((resolve, reject) => {
  server.stdout.once('data', chunk => resolve(String(chunk).trim()));
  server.once('error', reject);
});
const chrome = spawn(chromePath, [
  '--headless=new', '--enable-unsafe-swiftshader', '--window-size=960,640',
  '--remote-debugging-port=0', '--user-data-dir=' + profile, 'about:blank',
], { windowsHide: true });
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const logs = [];
let ws;
const close = () => { try { ws?.close(); } catch {} try { chrome.kill(); } catch {} try { server.kill(); } catch {} };
try {
  let targets;
  for (let i = 0; i < 40; i++) {
    try {
      const port = (await readFile(join(profile, 'DevToolsActivePort'), 'utf8')).split(/\r?\n/)[0];
      targets = await (await fetch('http://127.0.0.1:' + port + '/json/list')).json();
      if (targets.length) break;
    } catch {}
    await wait(300);
  }
  ws = new WebSocket(targets[0].webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
  let id = 0;
  const pending = new Map();
  ws.onmessage = ({ data }) => {
    const message = JSON.parse(data);
    if (message.method === 'Runtime.consoleAPICalled') {
      logs.push('console.' + message.params.type + ': ' + message.params.args.map(a => a.value ?? a.description).join(' '));
    }
    if (message.method === 'Runtime.exceptionThrown') {
      logs.push('EXCEPTION: ' + (message.params.exceptionDetails.exception?.description ?? message.params.exceptionDetails.text));
    }
    if (!message.id) return;
    const handlers = pending.get(message.id);
    pending.delete(message.id);
    if (message.error) handlers?.reject(new Error(message.error.message));
    else handlers?.resolve(message.result);
  };
  const call = (method, params = {}) => new Promise((resolve, reject) => {
    pending.set(++id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });
  const read = async expression => {
    const result = await call('Runtime.evaluate', { expression, returnByValue: true });
    if (result.exceptionDetails) throw new Error(result.result.description ?? result.exceptionDetails.text);
    return result.result.value;
  };
  await call('Runtime.enable');
  await call('Page.enable');
  await call('Page.navigate', { url: url + '/?alan=koop' });
  let mission = null;
  for (let i = 0; i < 60; i++) {
    await wait(400);
    mission = await read('document.querySelector("#mission")?.textContent').catch(() => null);
    if (mission === 'Avluda serbest sürüş') break;
  }
  console.log('mission:', mission);
  console.log('before:', await read('({ speed: document.querySelector("#speed").textContent, info: window.kepsutDebug?.info?.() })'));
  await call('Input.dispatchKeyEvent', { type: 'keyDown', code: 'KeyW', key: 'w' });
  await wait(1500);
  console.log('after W 1.5s:', await read('({ speed: document.querySelector("#speed").textContent, info: window.kepsutDebug?.info?.() })'));
  await call('Input.dispatchKeyEvent', { type: 'keyUp', code: 'KeyW', key: 'w' });
  console.log('logs:', logs.slice(0, 12));
} finally {
  close();
}
