import { spawn } from 'node:child_process';
import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import assert from 'node:assert/strict';

const profile = await mkdtemp(join(tmpdir(), 'kasapzade-chrome-'));
const chromePath = process.argv[2] ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';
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
  '--headless=new', '--enable-unsafe-swiftshader', '--window-size=960,640',
  '--remote-debugging-port=0', '--user-data-dir=' + profile, 'about:blank',
], { windowsHide: true });
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
let ws;
try {
  let targets;
  for (let i = 0; i < 30; i++) {
    try {
      const port = (await readFile(join(profile, 'DevToolsActivePort'), 'utf8')).split(/\r?\n/)[0];
      targets = await (await fetch('http://127.0.0.1:' + port + '/json/list')).json();
      if (targets.length) break;
    } catch {}
    await wait(300);
  }
  assert.ok(targets?.length, 'Chrome debugging endpoint did not start');
  ws = new WebSocket(targets[0].webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    ws.onopen = resolve;
    ws.onerror = reject;
  });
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
    if (message.method === 'Runtime.exceptionThrown') errors.push(message.params.exceptionDetails.text);
    if (message.method === 'Runtime.consoleAPICalled' && message.params.type === 'error') {
      errors.push(message.params.args.map(arg => arg.description ?? arg.value));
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
  const tap = async (code, value) => {
    await key('keyDown', code, value);
    await key('keyUp', code, value);
  };
  await call('Runtime.enable');
  await call('Page.enable');
  await call('Page.addScriptToEvaluateOnNewDocument', { source: `
    const nativeFrame = window.requestAnimationFrame.bind(window);
    let frameCallbacks = [];
    let manualTime;
    window.requestAnimationFrame = callback => {
      if (manualTime === undefined) return nativeFrame(callback);
      frameCallbacks.push(callback);
      return 0;
    };
    window.startManualFrames = () => { manualTime = performance.now(); };
    window.stepGame = () => {
      const callbacks = frameCallbacks;
      frameCallbacks = [];
      manualTime += 1000 / 60;
      callbacks.forEach(callback => callback(manualTime));
    };
  ` });
  const url = await serverUrl;
  const response = await fetch(url);
  assert.equal(response.status, 200);
  const navigation = await call('Page.navigate', { url });
  assert.equal(navigation.errorText, undefined);
  let loaded;
  for (let i = 0; i < 40; i++) {
    await wait(400);
    loaded = await read('document.querySelector("#mission")?.textContent');
    if (loaded?.includes('paralel') || errors.length) break;
  }
  assert.deepEqual(errors, []);
  assert.match(loaded ?? '', /paralel/, JSON.stringify(await read('({url:location.href, text:document.body?.innerText})')));
  assert.match(await read('document.querySelector("#destination").textContent'), /Kepsut Koop.*m/);
  assert.equal(await read('document.querySelector("#minimap").hidden'), false);
  if (process.env.KEPSUT_DELIVERY_TEST === '1') {
    await read('window.startManualFrames()');
    await wait(300);
    await tap('KeyZ','z');
    assert.equal(await read('document.querySelector("#left-signal").getAttribute("aria-pressed")'),'true');
    await tap('KeyV','v');
    assert.equal(await read('document.querySelector("#hazards").getAttribute("aria-pressed")'),'true');
    await tap('KeyX','x');
    assert.equal(await read('document.querySelector("#right-signal").getAttribute("aria-pressed")'),'true');
    await read('document.querySelector("#dispatch").click()');
    await tap('KeyB','b'); await tap('KeyK','k');
    assert.match(await read('document.querySelector("#delivery").textContent'),/Koliler yüklendi/);
    await tap('KeyB','b');
    await read('document.querySelector("#climate").value="18";document.querySelector("#seat").value="3"');
    await key('keyDown','KeyS','s');
    const trip=await read(`(()=>{
      for(let i=0;i<650;i++){
        window.stepGame();
        const distance=parseInt(document.querySelector('#destination').textContent.split(' · ').at(-1));
        if(distance<=5)break;
      }
      return ['gear','proximity','destination','temperatures'].map(id=>document.getElementById(id).textContent);
    })()`);
    assert.equal(trip[0],'R');assert.match(trip[1],/Arka sensör/);
    assert.ok(await read('document.querySelector("#rpm-bar").value>900 && document.querySelector("#speed-bar").value>0'));
    await key('keyUp','KeyS','s'); await key('keyDown','Space',' ');
    await read('for(let i=0;i<80;i++)window.stepGame()');
    await key('keyUp','Space',' '); await tap('KeyB','b'); await tap('KeyK','k');
    assert.match(await read('document.querySelector("#delivery").textContent'),/Teslim edildi/);
    assert.deepEqual(errors,[]);
    console.log(JSON.stringify({trip,delivered:true,signals:true,errors}));
  } else if (process.env.KEPSUT_PLATE_PHOTOS === '1') {
    const photo = async name => {
      await wait(450);
      const frame = await call('Page.captureScreenshot', {format:'png'});
      await writeFile(name, Buffer.from(frame.data,'base64'));
    };
    await photo('Kepsut-suruste.png');
    await read('document.querySelector("#garage-open").click()');
    await read(`(() => {
      const plate = document.querySelector('#plate');
      plate.focus();
      plate.value = '10 kps 26';
      plate.dispatchEvent(new Event('input'));
    })()`);
    assert.equal(await read('document.querySelector("#plate").value'),'10 KPS 26');
    await photo('Kepsut-plaka.png');
    await read('document.querySelector("#plate").blur()');
    await photo('Kepsut-garaj-genel.png');
    await read('document.querySelector("#garage-close").click()');
    await call('Page.reload');
    for (let i=0;i<80;i++) {
      await wait(250);
      if (await read('document.querySelector("#garage-open")?.disabled === false')) break;
    }
    assert.equal(await read('document.querySelector("#plate").value'),'10 KPS 26');
    assert.deepEqual(errors,[]);
    console.log('Plaka kaydı ve üç oyun görüntüsü doğrulandı.');
  } else {
  await key('keyDown', 'KeyW', 'w');
  await wait(1500);
  const speed = Number(await read('document.querySelector("#speed").textContent'));
  await key('keyUp', 'KeyW', 'w');
  assert.ok(speed > 0, 'Vehicle should accelerate');
  await tap('KeyC', 'c');
  assert.equal(await read('document.querySelector("#camera").textContent'), 'Kokpit');
  await tap('KeyC', 'c');
  assert.equal(await read('document.querySelector("#camera").textContent'), 'Geri görüş');
  await tap('KeyR', 'r');
  await wait(300);
  assert.equal(await read('document.querySelector("#speed").textContent'), '0');
  await key('keyDown', 'KeyS', 's');
  await wait(850);
  const reverseSpeed = Number(await read('document.querySelector("#speed").textContent'));
  await key('keyUp', 'KeyS', 's');
  assert.ok(reverseSpeed > 0, 'Vehicle should accelerate in reverse');
  await key('keyDown', 'Space', ' ');
  await wait(800);
  await key('keyUp', 'Space', ' ');
  assert.equal(await read('document.querySelector("#speed").textContent'), '0');
  await tap('KeyR', 'r');
  await tap('KeyC', 'c');
  await wait(300);
  if (process.env.KEPSUT_CAPTURE === '1') {
    const screenshot = await call('Page.captureScreenshot', { format: 'png' });
    await writeFile('Kasapzade-onizleme.png', Buffer.from(screenshot.data, 'base64'));
  }
  // Deterministik paralel park ve kapı/kaput testi için Mitsubishi RVR'ye geç
  await read('document.querySelector("#garage-open").click()');
  await wait(250);
  await read(`(() => { const s = document.querySelector('#vehicle'); s.value = 'rvr'; s.dispatchEvent(new Event('change')); })()`);
  for (let i = 0; i < 60; i++) {
    await wait(200);
    if (await read('!document.querySelector("#vehicle").disabled')) break;
  }
  await read('document.querySelector("#garage-close").click()');
  await wait(250);
  await read('window.startManualFrames()');
  await wait(200);
  await read(`(() => {
    const input = (code, down) => dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code }));
    input('KeyR', true);
    input('KeyR', false);
    input('KeyA', true);
    for (let frame = 0; frame < 127; frame++) {
      if (frame === 88) { input('KeyA', false); input('KeyD', true); }
      if (frame === 126) input('KeyD', false);
      input('KeyS', frame % 4 < 3);
      window.stepGame();
    }
    input('KeyS', false);
    input('Space', true);
    for (let frame = 0; frame < 90; frame++) window.stepGame();
    input('Space', false);
  })()`);
  const parking = await read('document.querySelector("#mission").textContent');
  assert.match(parking, /Park tamamlandı/);
  await read('document.querySelector("#route").click()');
  let courtyard;
  for (let i = 0; i < 40; i++) {
    await wait(400);
    courtyard = await read('document.querySelector("#mission")?.textContent');
    if (courtyard === 'Avluda serbest sürüş') break;
  }
  assert.equal(courtyard, 'Avluda serbest sürüş');
  // Manuel kare moduna geçildiği için gerçek zamanlı beklemek yerine kareleri
  // kendimiz ilerletiyoruz (yavaş/headless GPU'larda deterministik sonuç).
  await key('keyDown', 'KeyW', 'w');
  await wait(120);
  const courtyardDebug = await read(`(() => {
    const info = window.kepsutDebug.info();
    const before = document.querySelector('#speed').textContent;
    for (let i = 0; i < 70; i++) window.stepGame();
    return {
      before,
      after: document.querySelector('#speed').textContent,
      mission: document.querySelector('#mission').textContent,
      camera: document.querySelector('#camera').textContent,
      info,
    };
  })()`);
  const courtyardSpeed = Number(await read('document.querySelector("#speed").textContent'));
  await key('keyUp', 'KeyW', 'w');
  assert.ok(courtyardSpeed > 0, 'Vehicle should accelerate in the courtyard ' + JSON.stringify(courtyardDebug));
  await tap('KeyR', 'r');
  await wait(300);
  await read('document.querySelector("#audio").click()');
  for (let i = 0; i < 10; i++) {
    if (await read('document.querySelector("#audio").getAttribute("aria-pressed")') === 'true') break;
    await wait(200);
  }
  assert.equal(await read('document.querySelector("#audio").getAttribute("aria-pressed")'), 'true');
  await tap('KeyF', 'f');
  assert.equal(await read('document.querySelector("#camera").textContent'), 'Yaya kamerası');
  await key('keyDown', 'KeyW', 'w');
  await wait(650);
  await key('keyUp', 'KeyW', 'w');
  assert.equal(await read('document.querySelector("#speed").textContent'), '0');
  await tap('KeyG', 'g');
  assert.equal(await read('document.querySelector("#interaction").textContent'), 'Kapı açıldı');
  await tap('KeyH', 'h');
  assert.equal(await read('document.querySelector("#interaction").textContent'), 'Kaput açıldı');
  await wait(450);
  if (process.env.KEPSUT_CAPTURE === '1') {
    const screenshot = await call('Page.captureScreenshot', { format: 'png' });
    await writeFile('Kepsut-yaya-oyun.png', Buffer.from(screenshot.data, 'base64'));
  }
  await tap('KeyH', 'h');
  assert.equal(await read('document.querySelector("#interaction").textContent'), 'Kaput kapandı');
  await tap('KeyG', 'g');
  assert.equal(await read('document.querySelector("#interaction").textContent'), 'Kapı kapandı');
  await tap('KeyF', 'f');
  assert.equal(await read('document.querySelector("#camera").textContent'), 'Takip kamerası');
  await read('document.querySelector("#route").click()');
  let entry;
  for (let i = 0; i < 40; i++) {
    await wait(400);
    entry = await read('document.querySelector("#destination")?.textContent');
    if (entry?.startsWith('E ·')) break;
  }
  assert.match(entry ?? '', /^E · Kepsut Koop avlusuna gir$/);
  await tap('KeyE', 'e');
  for (let i = 0; i < 40; i++) {
    await wait(400);
    if (await read('document.querySelector("#mission")?.textContent') === courtyard) break;
  }
  assert.equal(await read('document.querySelector("#mission")?.textContent'), courtyard);
  await read('document.querySelector("#garage-open").click()');
  assert.equal(await read('document.querySelector("#garage").hidden'), false);
  await read(`(() => {
    const paint = document.querySelector('#paint');
    paint.value = '#8b193b';
    paint.dispatchEvent(new Event('input'));
    document.querySelector('#rack').click();
    document.querySelector('#tune').value = 'sport';
  })()`);
  await wait(350);
  if (process.env.KEPSUT_CAPTURE === '1') {
    const capture = await call('Page.captureScreenshot', { format: 'png' });
    await writeFile('Kepsut-garaj.png', Buffer.from(capture.data, 'base64'));
  }
  await read('document.querySelector("#garage-close").click()');
  assert.equal(await read('document.querySelector("#garage").hidden'), true);
  await call('Page.reload');
  for (let i = 0; i < 60; i++) {
    await wait(250);
    if (await read('document.querySelector("#garage-open")?.disabled === false')) break;
  }
  assert.deepEqual(await read('[document.querySelector("#paint").value,document.querySelector("#rack").checked,document.querySelector("#tune").value]'), ['#8b193b',true,'sport']);
  await key('keyDown', 'KeyW', 'w');
  await wait(800);
  await key('keyUp', 'KeyW', 'w');
  assert.ok(Number(await read('document.querySelector("#speed").textContent')) > 0);
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({ loaded, speed, reverseSpeed, cameras: 3, brakeSpeed: 0,
    resetSpeed: 0, parking, courtyard, courtyardSpeed, entry, foot: true, doors: true, hood: true, audio: true, errors }));
  }
} finally {
  ws?.close();
  chrome.kill();
  server.kill();
}
