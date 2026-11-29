// Geçici teşhis: mesh birleştirme sonrası tekerlek/kapı düğümlerinin hâlâ
// hareket edebildiğini doğrular. Kullanım: node check-rig.mjs
import { spawn } from 'node:child_process';
import { mkdtemp, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import assert from 'node:assert/strict';

const chromePath = process.env.CHROME_PATH ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const profile = await mkdtemp(join(tmpdir(), 'kepsut-rig-'));
const server = spawn(process.execPath, ['start-game.mjs'], {
  windowsHide: true, env: { ...process.env, KEPSUT_PORT: '0' },
});
const serverUrl = new Promise(resolve => server.stdout.once('data', chunk => resolve(String(chunk).trim())));
const url = (await serverUrl) + '/';
const chrome = spawn(chromePath, [
  '--remote-debugging-port=0', '--user-data-dir=' + profile, '--no-first-run',
  '--no-default-browser-check', '--window-position=-3200,-3200', '--window-size=1280,800',
  '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding',
  '--disable-features=CalculateNativeWinOcclusion', url,
], { windowsHide: true });
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const close = () => {
  try { ws?.close(); } catch {}
  try { chrome.kill(); } catch {}
  try { server.kill(); } catch {}
};
let ws;
try {
  let targets;
  for (let i = 0; i < 80; i++) {
    try {
      const port = (await readFile(join(profile, 'DevToolsActivePort'), 'utf8')).split(/\r?\n/)[0];
      targets = await (await fetch('http://127.0.0.1:' + port + '/json/list')).json();
      if (targets.some(target => target.type === 'page')) break;
    } catch {}
    await wait(250);
  }
  const page = targets?.find(target => target.type === 'page');
  assert.ok(page, 'Chrome debugging endpoint did not start');
  ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
  let id = 0;
  const pending = new Map();
  ws.onmessage = ({ data }) => {
    const message = JSON.parse(data);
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
    const evaluation = await call('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (evaluation.exceptionDetails) throw new Error(evaluation.result.description ?? evaluation.exceptionDetails.text);
    return evaluation.result.value;
  };
  await call('Runtime.enable');
  const pageErrors = [];
  ws.addEventListener('message', ({ data }) => {
    const message = JSON.parse(data);
    if (message.method === 'Runtime.exceptionThrown') {
      pageErrors.push(message.params.exceptionDetails.exception?.description ?? message.params.exceptionDetails.text);
      console.log('EXC', JSON.stringify({ url: message.params.exceptionDetails.url,
        line: message.params.exceptionDetails.lineNumber, column: message.params.exceptionDetails.columnNumber }));
    }
    if (message.method === 'Runtime.consoleAPICalled' && message.params.type === 'error') {
      pageErrors.push(message.params.args.map(arg => arg.value ?? arg.description).join(' '));
    }
  });
  let ready = false;
  for (let i = 0; i < 240 && !ready; i++) {
    ready = await read('Boolean(window.kepsutDebug)').catch(() => false);
    if (!ready) await wait(500);
  }
  if (!ready) {
    console.log(JSON.stringify({ ready, state: await read('document.readyState'),
      url: await read('location.href'), errors: pageErrors.slice(0, 4) }));
    close();
    process.exit(1);
  }
  await wait(2500); // sahne araçları yüklensin

  const snapshot = `(() => {
    const out = [];
    window.kepsutDebug.scene.traverse(object => {
      if (!object.isGroup) return;
      let meshes = 0;
      object.traverse(child => { if (child.isMesh) meshes++; });
      if (!meshes) return;
      out.push({ key: object.id, meshes, rot: [object.rotation.x, object.rotation.y, object.rotation.z] });
    });
    return out;
  })()`;
  const before = await read(snapshot);
  await read(`(() => {
    const press = (type, code) => dispatchEvent(new KeyboardEvent(type, { code, key: code, bubbles: true }));
    press('keydown', 'KeyW');
    setTimeout(() => press('keyup', 'KeyW'), 1400);
  })()`);
  await wait(2200);
  await read(`(() => {
    const press = (type, code) => dispatchEvent(new KeyboardEvent(type, { code, key: code, bubbles: true }));
    press('keydown', 'KeyG');
    press('keyup', 'KeyG');
  })()`);
  await wait(1200);
  const after = await read(snapshot);
  const prev = new Map(before.map(item => [item.key, item]));
  const moved = after.filter(item => {
    const old = prev.get(item.key);
    return old && item.rot.some((value, index) => Math.abs(value - old.rot[index]) > 1e-4);
  }).map(item => ({ meshes: item.meshes, rot: item.rot.map(value => Math.round(value * 1000) / 1000) }));
  console.log(JSON.stringify({
    groups: after.length,
    movedGroups: moved.length,
    emptyMoved: moved.filter(item => item.meshes === 0).length,
    moved,
    interaction: await read('document.querySelector("#interaction").textContent'),
    speed: await read('document.querySelector("#speed").textContent'),
  }));
  close();
} catch (error) {
  close();
  throw error;
}
