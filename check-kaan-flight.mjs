// KAAN'ın oyun içinde yüklendiğini, gaz aldığını ve tırmandığını doğrular.
// Kullanım: node check-kaan-flight.mjs
import { spawn } from 'node:child_process';
import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import assert from 'node:assert/strict';

const chromePath = process.env.CHROME_PATH ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const profile = await mkdtemp(join(tmpdir(), 'kepsut-kaan-flight-'));
const server = spawn(process.execPath, ['start-game.mjs'], {
  windowsHide: true, env: { ...process.env, KEPSUT_PORT: '0' },
});
const serverUrl = new Promise((resolve, reject) => {
  server.stdout.once('data', chunk => resolve(String(chunk).trim()));
  server.once('error', reject);
  server.once('exit', () => reject(new Error('Local server exited early')));
});
server.stderr.pipe(process.stderr);
const chrome = spawn(chromePath, [
  '--headless=new', '--enable-unsafe-swiftshader', '--window-size=1200,800',
  '--remote-debugging-port=0', '--user-data-dir=' + profile, 'about:blank',
], { windowsHide: true });
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
let ws;
try {
  let targets;
  for (let i = 0; i < 60; i++) {
    try {
      const port = (await readFile(join(profile, 'DevToolsActivePort'), 'utf8')).split(/\r?\n/)[0];
      targets = await (await fetch('http://127.0.0.1:' + port + '/json/list')).json();
      if (targets.length) break;
    } catch {}
    await wait(250);
  }
  assert.ok(targets?.length, 'Chrome debugging endpoint did not start');
  ws = new WebSocket(targets[0].webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
  let id = 0;
  const pending = new Map(), errors = [];
  ws.onmessage = ({ data }) => {
    const message = JSON.parse(data);
    if (message.id) {
      const handlers = pending.get(message.id);
      pending.delete(message.id);
      if (message.error) handlers?.reject(new Error(message.error.message));
      else handlers?.resolve(message.result);
    }
    if (message.method === 'Runtime.exceptionThrown') {
      errors.push(message.params.exceptionDetails.exception?.description ?? message.params.exceptionDetails.text);
    }
    if (message.method === 'Runtime.consoleAPICalled' && message.params.type === 'error') {
      errors.push(message.params.args.map(arg => arg.value ?? arg.description).join(' '));
    }
  };
  const call = (method, params = {}) => new Promise((resolve, reject) => {
    pending.set(++id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });
  const read = async expression => {
    const evaluation = await call('Runtime.evaluate', { expression, returnByValue: true });
    if (evaluation.exceptionDetails) throw new Error(evaluation.result.description ?? evaluation.exceptionDetails.text);
    return evaluation.result.value;
  };
  const key = (type, code, value) => call('Input.dispatchKeyEvent', { type, code, key: value });
  const snap = async name => {
    const shot = await call('Page.captureScreenshot', { format: 'png' });
    await writeFile(join('shots', name), Buffer.from(shot.data, 'base64'));
  };
  await call('Runtime.enable');
  await call('Page.enable');
  const url = await serverUrl;
  await call('Page.navigate', { url: url + '/' });
  let ready = false;
  for (let i = 0; i < 180; i++) {
    await wait(500);
    if (await read('document.querySelector("#garage-open")?.disabled === false').catch(() => false)) {
      ready = true;
      break;
    }
    if (errors.length) break;
  }
  assert.ok(ready, 'KAAN sahnesi hazırlanamadı: ' + JSON.stringify({ errors }));
  // Gerçek kullanıcı akışı: Garaj → KAAN seç → pistte doğ.
  await read('document.querySelector("#garage-open").click()');
  await wait(300);
  await read(`(() => {
    const select = document.querySelector('#vehicle');
    select.value = 'kaan';
    select.dispatchEvent(new Event('change'));
  })()`);
  for (let i = 0; i < 160; i++) {
    await wait(500);
    if (await read('document.querySelector("#vehicle").value === "kaan" && !document.querySelector("#vehicle").disabled')) break;
    if (errors.length) break;
  }
  const selected = await read('document.querySelector("#vehicle").value');
  assert.equal(selected, 'kaan', 'KAAN araç olarak seçilemedi');
  assert.deepEqual(errors, []);
  await read('document.querySelector("#garage-close").click()');
  await wait(900);
  await snap('kaan-game-start.png');
  await key('keyDown', 'KeyW', 'w');
  await wait(1800);
  const taxiSpeed = Number(await read('document.querySelector("#speed").textContent'));
  assert.ok(taxiSpeed > 0, 'KAAN gaz almıyor');
  await key('keyDown', 'Space', ' ');
  await wait(4200);
  await key('keyUp', 'Space', ' ');
  await key('keyUp', 'KeyW', 'w');
  const mission = await read('document.querySelector("#mission").textContent');
  const altitude = Number((mission.match(/·\s*(\d+)\s*m irtifa/) ?? [])[1]);
  assert.ok(altitude > 0, 'KAAN tırmanmadı: ' + mission);
  await key('keyDown', 'KeyW', 'w');
  await wait(1800);
  await key('keyUp', 'KeyW', 'w');
  await snap('kaan-game-flight.png');
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({ selected, taxiSpeed, mission, altitude, errors }));
} finally {
  chrome.kill();
  server.kill();
}
