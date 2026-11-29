import * as T from 'three';

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')];
}

function toTexture(canvas) {
  const tex = new T.CanvasTexture(canvas);
  tex.colorSpace = T.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

// 1. Kiremit Çatı Dokusu (Oluklu Marsilya Kiremiti)
export function createRoofTexture() {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#6e382b';
  ctx.fillRect(0, 0, 256, 256);

  const tileW = 16;
  const tileH = 32;
  for (let y = 0; y < 256; y += tileH) {
    for (let x = 0; x < 256; x += tileW) {
      const grad = ctx.createLinearGradient(x, 0, x + tileW, 0);
      grad.addColorStop(0, '#53281e');
      grad.addColorStop(0.45, '#8c4838');
      grad.addColorStop(0.85, '#9d5240');
      grad.addColorStop(1, '#472118');
      ctx.fillStyle = grad;
      ctx.fillRect(x, y + 1, tileW, tileH - 2);

      // Kiremit bindirme gölgesi
      ctx.fillStyle = 'rgba(25, 10, 5, 0.45)';
      ctx.fillRect(x, y + tileH - 3, tileW, 3);
    }
  }
  const tex = toTexture(c);
  tex.wrapS = tex.wrapT = T.RepeatWrapping;
  tex.repeat.set(8, 8);
  return tex;
}

// 2. Kepsut Eczane Panoları (Kırmızı-Beyaz LED 'E' Tabelası)
export function createPharmacySign(scene, name, position, angle) {
  const group = new T.Group();
  group.position.set(position.x, position.y, position.z);
  group.rotation.y = angle;

  // Çift taraflı ışıklı E panosu (kare konsol)
  const [ec, ectx] = makeCanvas(128, 128);
  ectx.fillStyle = '#f5f5f5';
  ectx.fillRect(0, 0, 128, 128);
  ectx.fillStyle = '#d31b1b';
  ectx.font = 'bold 96px system-ui, Arial';
  ectx.textAlign = 'center';
  ectx.textBaseline = 'middle';
  ectx.fillText('E', 64, 68);

  const eTex = toTexture(ec);
  const signGeo = new T.BoxGeometry(0.65, 0.65, 0.12);
  const signMat = new T.MeshStandardMaterial({
    map: eTex,
    emissive: 0xff3333,
    emissiveIntensity: 0.35,
    roughness: 0.3,
  });
  const eSign = new T.Mesh(signGeo, signMat);
  eSign.position.set(0.4, 0, 0);
  group.add(eSign);

  // Demir askı kolu
  const arm = new T.Mesh(
    new T.CylinderGeometry(0.02, 0.02, 0.5, 6).rotateZ(Math.PI / 2),
    new T.MeshStandardMaterial({ color: 0x333333, metalness: 0.8 }),
  );
  arm.position.set(0.1, 0, 0);
  group.add(arm);

  // İsimli ana cephe tabelası
  const [nc, nctx] = makeCanvas(512, 128);
  nctx.fillStyle = '#ffffff';
  nctx.fillRect(0, 0, 512, 128);
  nctx.fillStyle = '#cc1818';
  nctx.fillRect(10, 10, 492, 108);
  nctx.fillStyle = '#ffffff';
  nctx.font = 'bold 44px system-ui, Arial';
  nctx.textAlign = 'center';
  nctx.textBaseline = 'middle';
  nctx.fillText(name.toUpperCase(), 256, 64, 460);

  const nTex = toTexture(nc);
  const mainSign = new T.Mesh(
    new T.BoxGeometry(2.4, 0.6, 0.08),
    new T.MeshStandardMaterial({ map: nTex, roughness: 0.4 }),
  );
  mainSign.position.set(1.5, 0.6, 0.1);
  group.add(mainSign);

  scene.add(group);
}

// 3. Resmi Kurum / Belediye / Okul Tabelaları (Ayaklı veya Cephe)
export function createCivicSign(scene, title, subtitle, position, angle, width = 3.6) {
  const [c, ctx] = makeCanvas(512, 160);
  ctx.fillStyle = '#103463'; // Koyu mavi kurumsal fon
  ctx.fillRect(0, 0, 512, 160);
  ctx.strokeStyle = '#dfc476'; // Altın yaldız çerçeve
  ctx.lineWidth = 6;
  ctx.strokeRect(6, 6, 500, 148);

  ctx.fillStyle = '#f5e4ba';
  ctx.font = 'bold 30px system-ui, Arial';
  ctx.textAlign = 'center';
  ctx.fillText(title, 256, 55, 480);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 38px system-ui, Arial';
  ctx.fillText(subtitle, 256, 115, 480);

  const tex = toTexture(c);
  const h = width * 0.32;
  const board = new T.Mesh(
    new T.BoxGeometry(width, h, 0.06),
    new T.MeshStandardMaterial({ map: tex, roughness: 0.4 }),
  );
  board.position.set(position.x, position.y + h / 2, position.z);
  board.rotation.y = angle;
  scene.add(board);
}

// 4. Güneş Enerjili Su Isıtıcı (Çatı Deposu - Türkiye İmzası)
export function addRoofSolarHeater(scene, position, angle) {
  const group = new T.Group();
  group.position.set(position.x, position.y, position.z);
  group.rotation.y = angle;

  // Beyaz silindirik su deposu (tank)
  const tank = new T.Mesh(
    new T.CylinderGeometry(0.32, 0.32, 1.6, 12).rotateZ(Math.PI / 2),
    new T.MeshStandardMaterial({ color: 0xeeeeee, metalness: 0.3, roughness: 0.4 }),
  );
  tank.position.set(0, 0.95, -0.4);
  group.add(tank);

  // Siyah güneş panelleri / kollektörler
  const panel = new T.Mesh(
    new T.BoxGeometry(1.5, 0.08, 1.3),
    new T.MeshStandardMaterial({ color: 0x1b2026, metalness: 0.6, roughness: 0.2 }),
  );
  panel.rotation.x = 0.55;
  panel.position.set(0, 0.45, 0.2);
  group.add(panel);

  // Ayaklar
  const legMat = new T.MeshStandardMaterial({ color: 0x666666, metalness: 0.7 });
  for (const x of [-0.65, 0.65]) {
    const leg = new T.Mesh(new T.CylinderGeometry(0.02, 0.02, 0.9, 5), legMat);
    leg.position.set(x, 0.45, -0.4);
    group.add(leg);
  }

  scene.add(group);
}
