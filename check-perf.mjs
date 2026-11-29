// Sürüş sahnesinin gerçek GPU üzerindeki kare hızını, çizim çağrısı sayısını ve
// çözünürlük ölçeğini ölçer (ısınma / şarj tüketimi incelemesi için).
// Kullanım: node check-perf.mjs [ekQuery]
import { spawn } from 'node:child_process';
import { mkdtemp, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import assert from 'node:assert/strict';

const extra = process.argv[2] ?? '';
const chromePath = process.env.CHROME_PATH ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const profile = await mkdtemp(join(tmpdir(), 'kepsut-perf-'));
const server = spawn(process.execPath, ['start-game.mjs'], {
  windowsHide: true, env: { ...process.env, KEPSUT_PORT: '0' },
});
const serverUrl = new Promise((resolve, reject) => {
  server.stdout.once('data', chunk => resolve(String(chunk).trim()));
  server.once('error', reject);
  server.once('exit', () => reject(new Error('Local server exited early')));
});
server.stderr.pipe(process.stderr);
const url = (await serverUrl) + '/' + extra;
// Görünür pencere gerçek GPU'yu kullanır; ekran dışına konumlandırıp odağı çalmıyoruz.
const chrome = spawn(chromePath, [
  '--remote-debugging-port=0', '--user-data-dir=' + profile, '--no-first-run',
  '--no-default-browser-check', '--window-position=-3200,-3200', '--window-size=1280,800',
  // Pencere ekran dışında kalınca Chrome kare üretmeyi durduruyor; ölçüm için kapatıyoruz.
  '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding',
  '--disable-features=CalculateNativeWinOcclusion',
  url,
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
  let ready = false;
  for (let i = 0; i < 120 && !ready; i++) {
    ready = await read('Boolean(window.kepsutDebug)').catch(() => false);
    if (!ready) await wait(500);
  }
  assert.ok(ready, 'window.kepsutDebug bulunamadı');
  const gpu = await read(`(() => {
    const gl = window.kepsutDebug.renderer.getContext();
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    return {
      vendor: ext ? gl.getParameter(ext.UNMASKED_VENDOR_WEBGL) : 'bilinmiyor',
      renderer: ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : 'bilinmiyor',
      devicePixelRatio,
      screen: [screen.width, screen.height],
      refresh: matchMedia('(min-resolution: 2dppx)').matches,
    };
  })()`);
  await read('window.kepsutDebug.reset()');
  await wait(1000); // ısınma
  await read('window.kepsutDebug.reset()');
  await wait(4000);
  const stats = await read('window.kepsutDebug.info()');
  // Sahne dağılımı: hangi grup kaç çizim çağrısı üretiyor?
  const breakdown = await read(`(() => {
    const scene = window.kepsutDebug.scene;
    const groups = [];
    let meshes = 0, shadowCasters = 0, materials = new Set(), hidden = 0;
    for (const child of scene.children) {
      let count = 0, triangles = 0;
      const names = new Set(), mats = new Set();
      child.traverse(object => {
        if (!object.isMesh) return;
        count++;
        const geometry = object.geometry;
        const per = geometry?.index ? geometry.index.count / 3 : (geometry?.attributes?.position?.count ?? 0) / 3;
        triangles += Math.round(per);
        if (object.castShadow) shadowCasters++;
        if (!object.visible) hidden++;
        for (const material of (Array.isArray(object.material) ? object.material : [object.material])) {
          if (material?.uuid) { materials.add(material.uuid); mats.add(material.name || 'isimsiz'); }
        }
        if (names.size < 4) names.add(object.name || object.parent?.name || '?');
      });
      if (count) groups.push({ label: child.name || child.type, meshes: count, triangles, mats: [...mats].slice(0, 4), names: [...names] });
      meshes += count;
    }
    groups.sort((a, b) => b.meshes - a.meshes);
    // Üçgen yoğunluğu: en ağır gruplar (geometri optimizasyonu için).
    const heavy = [...groups].sort((a, b) => b.triangles - a.triangles).slice(0, 6);
    return { meshes, shadowCasters, materials: materials.size, hidden, groups: groups.slice(0, 8), heavy };

  })()`);
  const sample = async (label, setup) => {
    if (setup) await read(setup);
    await wait(700);
    await read('window.kepsutDebug.reset()');
    await wait(3000);
    return [label, await read('window.kepsutDebug.info()')];
  };
  const results = [];
  results.push(['taban', stats]);
  results.push(await sample('gölge kapalı', 'window.kepsutDebug.renderer.shadowMap.enabled=false'));
  results.push(await sample('gölge kapalı + ölçek 1.0',
    'window.kepsutDebug.renderer.setPixelRatio(1);window.kepsutDebug.renderer.setSize(innerWidth,innerHeight)'));
  results.push(await sample('gölge açık + ölçek 1.0',
    'window.kepsutDebug.renderer.shadowMap.enabled=true'));
  console.log(JSON.stringify({ url, gpu, breakdown, results: Object.fromEntries(results) }));
} finally {
  close();
}
