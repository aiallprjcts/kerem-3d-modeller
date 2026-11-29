import * as T from 'three';

function solid(parent, geometry, color, x, y, z) {
  const mesh = new T.Mesh(geometry,new T.MeshStandardMaterial({color}));
  mesh.position.set(x,y,z);
  parent.add(mesh);
  return mesh;
}

export function outfitCar(model) {
  const hatch = model.getObjectByName('Trunk_door');
  const rest = hatch.rotation.x;
  const turns = [], tires = [], wheelParts = [], glass = [], needles = [];
  model.updateWorldMatrix(true,true);
  model.traverse(mesh => {
    if (!mesh.isMesh) return;
    if (/Wheel_Tire/.test(mesh.name)) tires.push(mesh);
    if (/wheels_3_elements/.test(mesh.name)) wheelParts.push(mesh);
    if (/^(Glass_F\d*|windshield_glass_f)$/i.test(mesh.name)) glass.push(mesh);
    if (mesh.material.name === 'Dash_Icons_TEMP') {
      mesh.material.emissiveIntensity = 0;
      mesh.visible = false;
    }
    if (mesh.material.name === 'GlassLights_Orange') {
      const material = mesh.material.clone();
      mesh.material = material;
      material.emissive.setHex(0xff8505);
      material.emissiveIntensity = 0;
      const side = new T.Box3().setFromObject(mesh).getCenter(new T.Vector3()).x;
      turns.push({material,left:side>0});
    }
  });
  const centerOf = mesh => new T.Box3().setFromObject(mesh).getCenter(new T.Vector3());
  const wheels = tires.map(tire => {
    const center = centerOf(tire), pivot = new T.Group();
    pivot.position.copy(model.worldToLocal(center.clone()));
    model.add(pivot);
    for (const mesh of wheelParts.filter(m=>centerOf(m).distanceTo(center)<0.36)) pivot.attach(mesh);
    pivot.attach(tire);
    return pivot;
  });
  for (const [name,hub] of [['003','002'],['004','005']]) {
    const needle = model.getObjectByName('elements_of_the_speedometer'+name);
    const boss = model.getObjectByName('elements_of_the_speedometer'+hub);
    if (!needle || !boss) continue;
    const pivot = new T.Group();
    pivot.position.copy(model.worldToLocal(centerOf(boss)));
    model.add(pivot); pivot.attach(needle); needles.push(pivot);
  }
  // Cut the same aperture through the painted roof and headliner.
  for (const name of ['Ext_roof_body_color','Ineterior_roof']) {
    const roof = model.getObjectByName(name);
    if (!roof) continue;
    roof.material = roof.material.clone();
    roof.material.onBeforeCompile = shader => {
      shader.vertexShader = 'varying vec3 roofPoint;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nroofPoint=position;');
      shader.fragmentShader = 'varying vec3 roofPoint;\n'+shader.fragmentShader.replace('#include <clipping_planes_fragment>','#include <clipping_planes_fragment>\nif(abs(roofPoint.x)<0.455 && roofPoint.z > -1.10 && roofPoint.z < 0.12) discard;');
    };
  }
  const pane = new T.Mesh(new T.BoxGeometry(0.93,0.014,1.24),new T.MeshPhysicalMaterial({
    color:0x77999f,transparent:true,opacity:0.42,roughness:0.12,depthWrite:false}));
  pane.position.set(0,1.587,-0.49); model.add(pane);
  const cargo = new T.Group(); model.add(cargo);
  for (const x of [-0.21,0.21]) {
    solid(cargo,new T.BoxGeometry(0.38,0.30,0.37),0xb4834f,x,0.78,-1.63);
    solid(cargo,new T.BoxGeometry(0.055,0.304,0.373),0xd3b783,x,0.78,-1.63);
  }
  cargo.visible = false;
  return {cargo, open:false,
    update(dt,speed,steer,rpm,left,right,inside) {
      hatch.rotation.x = T.MathUtils.damp(hatch.rotation.x,rest+(this.open?1.68:0),7,dt);
      for (const wheel of wheels) {
        wheel.rotation.order='YXZ';
        wheel.rotation.x += speed*dt/0.35;
        if(wheel.position.z>0) wheel.rotation.y=steer;
      }
      turns.forEach(({material,left:lampLeft})=>material.emissiveIntensity=(lampLeft?left:right)?3.8:0);
      glass.forEach(mesh=>mesh.visible=!inside);
      if(needles[0]) needles[0].rotation.z=Math.min(1,Math.abs(speed)*3.6/180)*4.25;
      if(needles[1]) needles[1].rotation.z=Math.min(1,rpm/8000)*4.25;
    }};
}

const limb = new T.CapsuleGeometry(0.085, 0.34, 2, 6);
const torso = new T.CapsuleGeometry(0.20, 0.35, 3, 8);
const head = new T.SphereGeometry(0.115, 9, 7);
const shoes = new T.BoxGeometry(0.16, 0.10, 0.24);
const shadow = new T.CircleGeometry(0.29, 12).rotateX(-Math.PI / 2);

export function streetLife(scene, world) {
  if (!world.park) return {update(){}, obstacle(){return false;}};
  const leaves = [], birds = [];
  const trunks = [];
  const {park} = world;
  const route = world.footpaths[0] ?? [park.a,park.b];
  const [a,b] = route;
  const binSite = a.clone().lerp(b,0.6);
  function makeKepsutTree(x, z, typeIndex) {
    const group = new T.Group();
    group.position.set(x, 0, z);
    const kind = typeIndex % 4; // 0: Çınar, 1: Kızılçam, 2: Zeytin, 3: Selvi
    const barkMat = new T.MeshStandardMaterial({ color: kind === 0 ? 0x6c5c4a : 0x564331, roughness: 0.94 });
    if (kind === 1) {
      // Kızılçam / Karaçam (IMG_20240929_143955.jpg park çamları)
      const trunk = new T.Mesh(new T.CylinderGeometry(0.11, 0.20, 2.8, 7), barkMat);
      trunk.position.y = 1.4;
      group.add(trunk);
      const pineCols = [0x2c4829, 0x345530, 0x3b6036];
      for (let tier = 0; tier < 3; tier++) {
        const cone = new T.Mesh(
          new T.ConeGeometry(1.55 - tier * 0.34, 1.9 - tier * 0.25, 8),
          new T.MeshStandardMaterial({ color: pineCols[tier], roughness: 0.9 }),
        );
        cone.position.y = 2.6 + tier * 1.15;
        cone.rotation.y = tier * 0.7;
        group.add(cone);
      }
    } else if (kind === 3) {
      // Selvi (Akdeniz / Marmara geçiş iklimi)
      const trunk = new T.Mesh(new T.CylinderGeometry(0.08, 0.14, 1.8, 7), barkMat);
      trunk.position.y = 0.9;
      group.add(trunk);
      const cypress = new T.Mesh(
        new T.ConeGeometry(0.62, 5.2, 8),
        new T.MeshStandardMaterial({ color: 0x26422a, roughness: 0.92 }),
      );
      cypress.position.y = 3.6;
      group.add(cypress);
    } else if (kind === 2) {
      // Zeytin ağacı (gümüşi yeşil çoklu taç)
      const trunk = new T.Mesh(new T.CylinderGeometry(0.12, 0.21, 1.9, 7), barkMat);
      trunk.position.y = 0.95;
      group.add(trunk);
      const oliveMat = new T.MeshStandardMaterial({ color: 0x677958, roughness: 0.92 });
      for (const [ox, oy, oz, r] of [[0, 2.5, 0, 1.05], [-0.65, 2.25, 0.35, 0.78], [0.65, 2.35, -0.3, 0.82], [0.1, 2.85, -0.45, 0.72]]) {
        const tuft = new T.Mesh(new T.DodecahedronGeometry(r, 1), oliveMat);
        tuft.position.set(ox, oy, oz);
        tuft.scale.y = 0.78;
        group.add(tuft);
      }
    } else {
      // Çınar ağacı (geniş gölgelik taç + dallı gövde)
      const trunk = new T.Mesh(new T.CylinderGeometry(0.15, 0.24, 2.7, 8), barkMat);
      trunk.position.y = 1.35;
      group.add(trunk);
      const leafCols = [0x4c6b36, 0x5a7a3e, 0x436031];
      const puffs = [[0, 3.6, 0, 1.35], [-0.9, 3.25, 0.45, 0.95], [0.95, 3.3, -0.4, 1.0], [0.2, 3.4, 0.85, 0.88], [-0.35, 3.5, -0.8, 0.9]];
      puffs.forEach(([ox, oy, oz, r], k) => {
        const puff = new T.Mesh(new T.DodecahedronGeometry(r, 1), new T.MeshStandardMaterial({ color: leafCols[k % leafCols.length], roughness: 0.9 }));
        puff.position.set(ox, oy, oz);
        puff.scale.y = 0.82;
        group.add(puff);
      });
    }
    scene.add(group);
  }
  for (const [i,path] of world.footpaths.entries()) {
    const p = path[0].clone().lerp(path[1],0.52);
    trunks.push(p);
    makeKepsutTree(p.x, p.y, i);
    for (let n=0;n<5;n++) {
      const leaf = solid(scene,new T.CircleGeometry(0.09,5),0xc99d3b,p.x,0,p.y);
      leaves.push({leaf,p,seed:i*5+n});
    }
  }
  for (let i=0;i<7;i++) {
    const bird = new T.Group(); scene.add(bird);
    const wings = [-1,1].map(side=>solid(bird,new T.SphereGeometry(0.18,5,4),0x383b3c,side*0.16,0,0));
    wings.forEach(w=>w.scale.set(1.3,0.16,0.48));
    birds.push({bird,wings});
  }
  const cleaner=person(0xf69630); scene.add(cleaner.group);
  const broom=new T.Group(); cleaner.group.add(broom); broom.position.set(0.26,1,0.13);
  solid(broom,new T.CylinderGeometry(0.018,0.018,1,6),0x9c764d,0,-0.45,0);
  solid(broom,new T.BoxGeometry(0.43,0.12,0.12),0x815831,0,-0.93,0);
  const bin=new T.Group(); scene.add(bin);
  solid(bin,new T.BoxGeometry(0.56,0.82,0.54),0x385b47,0,0.42,0);
  solid(bin,new T.BoxGeometry(0.61,0.07,0.58),0x263e32,0,0.85,0);
  const truck=new T.Group(); scene.add(truck);
  solid(truck,new T.BoxGeometry(1.85,1.4,1.45),0xe0e6db,0,1.15,1.75);
  solid(truck,new T.BoxGeometry(1.65,0.52,0.05),0x344e54,0,1.42,2.49);
  solid(truck,new T.BoxGeometry(1.98,1.88,3.55),0x497958,0,1.45,-0.72);
  for(const x of [-0.95,0.95]) for(const z of [-1.65,1.65])
    solid(truck,new T.CylinderGeometry(0.40,0.40,0.23,12).rotateZ(Math.PI/2),0x272a29,x,0.4,z);
  const direction=b.clone().sub(a).normalize(), streetSide=new T.Vector2(direction.y,-direction.x);
  if(park.middle.clone().sub(binSite).dot(streetSide)<0) streetSide.negate();
  const truckStop=binSite.clone().addScaledVector(streetSide,1.8);
  let lastSweep=-1;
  function update(t,night,listener,audio,inside){
    const cycle=t%40;
    const walk=cycle<16?cycle/16:cycle<24?1:1-(cycle-24)/16;
    const p=a.clone().lerp(binSite,walk);
    cleaner.group.position.set(p.x,0.03,p.y);
    cleaner.group.rotation.y=Math.atan2(direction.x,direction.y)+(cycle>24?Math.PI:0);
    cleaner.stride(t*4,cycle>=16&&cycle<=24?0:0.35);
    broom.rotation.z=Math.sin(t*5)*0.38;
    const lift=cycle>=17&&cycle<23?Math.sin(Math.PI*(cycle-17)/6):0;
    bin.position.set(binSite.x+streetSide.x*lift,1.9*lift,binSite.y+streetSide.y*lift);
    bin.rotation.z=lift*2.2;
    const travel=cycle<17?(cycle-17)*1.8:cycle<23?0:(cycle-23)*1.8;
    truck.position.set(truckStop.x+direction.x*travel,0,truckStop.y+direction.y*travel);
    truck.rotation.y=Math.atan2(direction.x,direction.y);
    truck.visible=Math.abs(travel)<Math.min(24,a.distanceTo(b)*0.45);
    if(Math.floor(t/1.4)!==lastSweep){
      lastSweep=Math.floor(t/1.4);
      if(listener.distanceTo(p)<14) audio.effect('sweep',inside?0.14:0.55);
      if(lift>0 && listener.distanceTo(binSite)<25) audio.tone(245+70*lift,0.32,inside?0.008:0.024);
    }
    for(const {leaf,p:tree,seed} of leaves){
      const age=(t+seed*1.83)%18, fall=Math.min(1,age/4);
      leaf.position.set(tree.x+Math.sin(seed+fall*3)*0.85,0.055+2.8*(1-fall),tree.y+Math.cos(seed)*0.9);
      leaf.rotation.set(-Math.PI/2+Math.sin(age*4)*(1-fall),0,seed+fall*2);
      if(age<4) leaf.visible=true;
      else if(Math.hypot(leaf.position.x-p.x,leaf.position.z-p.y)<1.25) leaf.visible=false;
    }
    birds.forEach(({bird,wings},i)=>{
      const angle=t*0.22+i*0.37;
      bird.visible=!night;
      bird.position.set(park.middle.x+Math.sin(angle)*(14+i),10+i*0.45,park.middle.y+Math.cos(angle)*(16+i));
      bird.rotation.y=angle+Math.PI/2;
      wings.forEach((wing,k)=>wing.rotation.z=(k?1:-1)*Math.sin(t*8+i)*0.65);
    });
  }
  function obstacle(point){
    if(trunks.some(p=>p.distanceToSquared(point)<0.20**2)) return true;
    if(Math.hypot(point.x-bin.position.x,point.y-bin.position.z)<0.4) return true;
    const dx=point.x-truck.position.x, dz=point.y-truck.position.z;
    return truck.visible && Math.abs(dx*direction.x+dz*direction.y)<2.5 &&
      Math.abs(dx*direction.y-dz*direction.x)<1.04;
  }
  return {update,obstacle};
}

export function person(color, skin = 0xbf8c6c) {
  const group = new T.Group();
  const jacket = new T.MeshStandardMaterial({ color });
  const trousers = new T.MeshStandardMaterial({ color: 0x303742 });
  const face = new T.MeshStandardMaterial({ color: skin });
  const dark = new T.MeshStandardMaterial({ color: 0x24211d });
  const part = (geometry, material, x, y, z, parent = group) => {
    const mesh = new T.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return mesh;
  };
  part(torso, jacket, 0, 1.16, 0);
  part(head, face, 0, 1.59, 0);
  part(head, dark, 0, 1.65, -0.035).scale.set(1.05, 0.55, 0.92);
  part(shadow, new T.MeshBasicMaterial({ color: 0x212821, opacity: 0.22, transparent: true }), 0, 0.034, 0);
  const legs = [], arms = [];
  for (const sign of [-1, 1]) {
    const leg = new T.Group();
    leg.position.set(sign * 0.113, 0.85, 0);
    group.add(leg);
    part(limb, trousers, 0, -0.35, 0, leg).scale.y = 1.36;
    part(shoes, dark, 0, -0.78, 0.055, leg);
    legs.push(leg);
    const arm = new T.Group();
    arm.position.set(sign * 0.236, 1.39, 0);
    group.add(arm);
    part(limb, jacket, 0, -0.24, 0, arm);
    part(head, face, 0, -0.49, 0, arm).scale.setScalar(0.55);
    arms.push(arm);
  }
  return {
    group,
    legs,
    arms,
    stride(phase, strength) {
      const swing = Math.sin(phase) * strength;
      legs[0].rotation.x = swing;
      legs[1].rotation.x = -swing;
      arms[0].rotation.x = -swing * 0.72;
      arms[1].rotation.x = swing * 0.72;
    },
    pose(mode) {
      if (mode === 'sit') {
        group.scale.y = 0.92;
        legs[0].rotation.x = -1.35;
        legs[1].rotation.x = -1.35;
        arms[0].rotation.x = -0.35;
        arms[1].rotation.x = -0.35;
      } else if (mode === 'crouch') {
        group.scale.y = 0.70;
      } else {
        group.scale.y = 1.0;
      }
    },
  };
}

export function vehiclePanels(model) {
  const doors = ['Door_FL', 'Door_FR'].map(name => model.getObjectByName(name));
  const hood = new T.Group();
  const skin = model.getObjectByName('Body_car_hood2');
  const lining = model.getObjectByName('Car_hood_elements');
  if (skin) {
    model.updateWorldMatrix(true, true);
    const limits = new T.Box3().setFromObject(skin);
    const center = limits.getCenter(new T.Vector3());
    hood.position.copy(model.worldToLocal(center.set(center.x, limits.max.y - 0.04, limits.min.z + 0.06)));
    model.add(hood);
    hood.attach(skin);
    if (lining) hood.attach(lining);
  }
  const targets = [0, 0, 0];
  return {
    toggle(index) {
      if ((index < 2 && !doors[index]) || (index === 2 && !skin)) return 'Parça bulunamadı';
      targets[index] = targets[index] ? 0 : [1.04, -1.04, -0.85][index];
      return `${index === 2 ? 'Kaput' : 'Kapı'} ${targets[index] ? 'açıldı' : 'kapandı'}`;
    },
    close() { targets.fill(0); },
    update(dt) {
      doors.forEach((door, index) => {
        if (door) door.rotation.y = T.MathUtils.damp(door.rotation.y, targets[index], 9, dt);
      });
      hood.rotation.x = T.MathUtils.damp(hood.rotation.x, targets[2], 8, dt);
    },
  };
}

const ENGINE_PROFILES = {
  rvr:     { baseDiv: 30, types: ['sine', 'triangle', 'sine', 'sine'],       mults: [1, 2, 3, 4.5],   gains: [0.32, 0.22, 0.13, 0.04], cutoff: 200, turbo: 0.0,  airBrake: false },
  yeti:    { baseDiv: 28, types: ['sine', 'triangle', 'triangle', 'sine'],   mults: [1, 2, 3, 5],     gains: [0.28, 0.20, 0.11, 0.05], cutoff: 230, turbo: 0.06, airBrake: false },
  vaz:     { baseDiv: 26, types: ['sawtooth', 'triangle', 'sawtooth', 'sine'], mults: [1, 2, 2.5, 4], gains: [0.22, 0.24, 0.14, 0.06], cutoff: 290, turbo: 0.0,  airBrake: false },
  crafter: { baseDiv: 34, types: ['sawtooth', 'triangle', 'square', 'sine'], mults: [0.5, 1, 2, 3.5], gains: [0.24, 0.26, 0.09, 0.05], cutoff: 185, turbo: 0.09, airBrake: true  },
  kodiak:  { baseDiv: 44, types: ['sawtooth', 'sawtooth', 'triangle', 'sine'], mults: [0.5, 1, 1.5, 2.5], gains: [0.36, 0.28, 0.16, 0.07], cutoff: 145, turbo: 0.11, airBrake: true },
  kaan:    { baseDiv: 18, types: ['sawtooth', 'sine', 'triangle', 'sine'], mults: [0.5, 1, 2.2, 4.5], gains: [0.22, 0.26, 0.18, 0.14], cutoff: 620, turbo: 0.28, airBrake: false },
};

export function townAudio(button) {
  let context, master, harmonics, engine, engineGain, road, cobbleLfo, cobbleLfoGain, wind, brakeNoise, screechOsc, screechGain, turboOsc, turboGain, faultOsc, faultGain, noise, birdAt = 0;
  let enabled = false;
  let currentProfile = 'rvr';
  let activeFaults = new Set();
  let lastSpeed = 0;

  function applyProfile(id) {
    const p = ENGINE_PROFILES[id] ?? ENGINE_PROFILES.rvr;
    currentProfile = id;
    if (!harmonics) return;
    harmonics.forEach((h, i) => {
      h.oscillator.type = p.types[i] ?? 'sine';
      h.multiple = p.mults[i] ?? (i + 1);
      h.voice.gain.setTargetAtTime(p.gains[i] ?? 0.1, context.currentTime, 0.08);
    });
  }

  button.onclick = async () => {
    try {
      if (!context) {
        context = new AudioContext();
        master = context.createGain();
        master.gain.value = 0;
        const output = context.createDynamicsCompressor();
        master.connect(output).connect(context.destination);
        engine = context.createBiquadFilter();
        engine.type = 'lowpass';
        engineGain = context.createGain();
        engineGain.gain.value = 0;
        engine.connect(engineGain).connect(master);
        const p = ENGINE_PROFILES[currentProfile] ?? ENGINE_PROFILES.rvr;
        harmonics = [0, 1, 2, 3].map(index => {
          const oscillator = context.createOscillator();
          oscillator.type = p.types[index];
          const voice = context.createGain();
          voice.gain.value = p.gains[index];
          oscillator.connect(voice).connect(engine);
          oscillator.start();
          return { oscillator, voice, multiple: p.mults[index] };
        });
        // Turbo ıslığı katmanı (Crafter / Kodiak / Yeti)
        turboOsc = context.createOscillator();
        turboOsc.type = 'sine';
        turboGain = context.createGain();
        turboGain.gain.value = 0;
        turboOsc.connect(turboGain).connect(master);
        turboOsc.start();
        // Lastik kızaklama / sert fren ciyaklaması
        screechOsc = context.createOscillator();
        screechOsc.type = 'triangle';
        const screechFilter = context.createBiquadFilter();
        screechFilter.type = 'bandpass';
        screechFilter.frequency.value = 1150;
        screechFilter.Q.value = 6;
        screechGain = context.createGain();
        screechGain.gain.value = 0;
        screechOsc.connect(screechFilter).connect(screechGain).connect(master);
        screechOsc.start();
        // Tamirhane arıza teşhis katmanı (kayış ciyaklaması / bilya uğultusu)
        faultOsc = context.createOscillator();
        faultOsc.type = 'sawtooth';
        const faultFilter = context.createBiquadFilter();
        faultFilter.type = 'bandpass';
        faultFilter.frequency.value = 2400;
        faultFilter.Q.value = 9;
        faultGain = context.createGain();
        faultGain.gain.value = 0;
        faultOsc.connect(faultFilter).connect(faultGain).connect(master);
        faultOsc.start();

        noise = context.createBuffer(1, context.sampleRate * 3, context.sampleRate);
        const signal = noise.getChannelData(0);
        for (let i = 0; i < signal.length; i++) signal[i] = Math.random() * 2 - 1;
        const noiseLayer = (frequency, type, q = 1) => {
          const source = context.createBufferSource();
          source.buffer = noise;
          source.loop = true;
          const filter = context.createBiquadFilter();
          filter.type = type;
          filter.frequency.value = frequency;
          filter.Q.value = q;
          const gain = context.createGain();
          gain.gain.value = 0;
          source.connect(filter).connect(gain).connect(master);
          source.start();
          return { gain, filter };
        };
        road = noiseLayer(420, 'bandpass', 1.4);
        // Kilit parke / yelpaze taş derz tıkırtısı modülatörü
        cobbleLfo = context.createOscillator();
        cobbleLfo.frequency.value = 12;
        cobbleLfoGain = context.createGain();
        cobbleLfoGain.gain.value = 0;
        cobbleLfo.connect(cobbleLfoGain).connect(road.gain.gain);
        cobbleLfo.start();
        wind = noiseLayer(180, 'lowpass');
        brakeNoise = noiseLayer(1650, 'bandpass', 2.4);
      }
      await context.resume();
      enabled = !enabled;
      master.gain.setTargetAtTime(enabled ? 0.77 : 0, context.currentTime, 0.10);
      button.textContent = enabled ? 'Sesi kapat' : 'Sesi aç';
      button.setAttribute('aria-pressed', String(enabled));
    } catch {
      button.textContent = 'Ses açılamadı';
    }
  };
  return {
    setVehicle(id) {
      if (id && id !== currentProfile) applyProfile(id);
    },
    setFaults(list) {
      activeFaults = new Set(list ?? []);
    },
    gearShift(up = true, inside = false) {
      if (!enabled || !context) return;
      const t = context.currentTime;
      // Mekanik vites geçiş tıkırtısı (clunk) + kısa devir kesme
      const osc = context.createOscillator();
      const g = context.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(up ? 155 : 195, t);
      osc.frequency.exponentialRampToValueAtTime(68, t + 0.085);
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(inside ? 0.16 : 0.09, t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.095);
      osc.connect(g).connect(master);
      osc.start(t);
      osc.stop(t + 0.10);
    },
    airBrakeRelease(inside = false) {
      if (!enabled || !context || !noise) return;
      const t = context.currentTime;
      const src = context.createBufferSource();
      src.buffer = noise;
      const flt = context.createBiquadFilter();
      flt.type = 'highpass';
      flt.frequency.value = 2600;
      const g = context.createGain();
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(inside ? 0.10 : 0.24, t + 0.03);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.42);
      src.connect(flt).connect(g).connect(master);
      src.start(t, Math.random(), 0.45);
    },
    effect(type, strength = 1) {
      if (!enabled) return;
      const step = type === 'step';
      const time = context.currentTime;
      const clip = context.createBufferSource();
      clip.buffer = noise;
      const tone = context.createBiquadFilter();
      tone.type = 'bandpass';
      const sweep = type === 'sweep';
      const duration = sweep ? 0.32 : 0.12;
      tone.frequency.value = sweep ? 1400 : step ? 280 : 670;
      const volume = context.createGain();
      volume.gain.setValueAtTime(0, time);
      volume.gain.linearRampToValueAtTime((step ? 0.19 : 0.36) * strength, time + (sweep ? 0.08 : 0.007));
      volume.gain.exponentialRampToValueAtTime(0.001, time + duration);
      clip.connect(tone).connect(volume).connect(master);
      clip.start(time, Math.random() * 2, duration + 0.01);
    },
    tone(hz, duration, strength = 0.045) {
      if (!enabled) return;
      const oscillator = context.createOscillator(), gain = context.createGain(), t = context.currentTime;
      oscillator.frequency.value = hz;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(strength, t + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
      oscillator.connect(gain).connect(master);
      oscillator.start(t); oscillator.stop(t + duration);
    },
    update(speed, throttle, walking, inside, rpm = 800, night = false, braking = false, surface = 'cobble') {
      if (!enabled) return;
      const now = context.currentTime;
      const p = ENGINE_PROFILES[currentProfile] ?? ENGINE_PROFILES.rvr;
      const absSpeed = Math.abs(speed);
      const frequency = rpm / p.baseDiv;
      harmonics.forEach(({ oscillator, multiple }) =>
        oscillator.frequency.setTargetAtTime(Math.max(18, frequency * multiple), now, 0.09));
      engine.frequency.setTargetAtTime(p.cutoff + frequency * 4.2 + (inside ? -45 : 40), now, 0.11);
      engineGain.gain.setTargetAtTime(walking ? 0.032 : (inside ? 0.14 : 0.21) + Math.abs(throttle) * 0.24, now, 0.11);

      // Turbo ıslığı
      const boost = !walking && p.turbo > 0 ? Math.max(0, (rpm - 1700) / 3800) * Math.abs(throttle) * p.turbo : 0;
      turboOsc.frequency.setTargetAtTime(2200 + rpm * 0.45, now, 0.12);
      turboGain.gain.setTargetAtTime(boost * (inside ? 0.45 : 1), now, 0.12);

      // Yüzeye duyarlı lastik sesi (asfalt / kilit parke / yelpaze taş / toprak)
      const isPaver = surface === 'cobble' || surface === 'fanCobble';
      const roadFreq = isPaver ? 320 + absSpeed * 18 : surface === 'dirt' ? 980 : 440 + absSpeed * 10;
      road.filter.frequency.setTargetAtTime(roadFreq, now, 0.14);
      const roadVol = absSpeed * (inside ? 0.0014 : 0.0085) * (isPaver ? 1.35 : 1.0);
      road.gain.gain.setTargetAtTime(roadVol, now, 0.16);
      cobbleLfo.frequency.setTargetAtTime(Math.max(4, absSpeed * 3.8), now, 0.12);
      cobbleLfoGain.gain.setTargetAtTime(isPaver && absSpeed > 0.6 ? roadVol * 0.42 : 0, now, 0.15);

      // Fren balata ve sert fren lastik ciyaklaması
      const isBraking = !walking && braking && absSpeed > 0.4;
      brakeNoise.gain.gain.setTargetAtTime(isBraking ? Math.min(0.16, absSpeed * 0.015) * (inside ? 0.45 : 1) : 0, now, 0.06);
      const skid = isBraking && absSpeed > 5.5 ? Math.min(0.14, (absSpeed - 5.0) * 0.014) : 0;
      screechOsc.frequency.setTargetAtTime(980 + absSpeed * 22, now, 0.08);
      screechGain.gain.setTargetAtTime(skid * (inside ? 0.5 : 1), now, 0.05);

      // Ağır araç (Kodiak / Crafter) durma anı havalı fren tahliyesi
      if (p.airBrake && lastSpeed > 1.8 && absSpeed < 0.25 && braking) {
        this.airBrakeRelease(inside);
      }
      lastSpeed = absSpeed;

      // Tamir atölyesi arıza teşhis katmanı
      if (activeFaults.has('belt_squeal')) {
        faultOsc.frequency.setTargetAtTime(2550 + rpm * 0.22, now, 0.08);
        faultGain.gain.setTargetAtTime(walking ? 0.04 : 0.075, now, 0.1);
      } else if (activeFaults.has('bearing_hum') && absSpeed > 2) {
        faultOsc.frequency.setTargetAtTime(140 + absSpeed * 14, now, 0.1);
        faultGain.gain.setTargetAtTime(Math.min(0.12, absSpeed * 0.008), now, 0.12);
      } else {
        faultGain.gain.setTargetAtTime(0, now, 0.12);
      }

      wind.gain.gain.setTargetAtTime(inside ? 0 : 0.025 + absSpeed * 0.003, now, 0.25);
      if (now > birdAt) {
        birdAt = now + 3 + Math.random() * 5;
        for (let note = 0; note < 3; note++) {
          const start = now + note * 0.13;
          const tweet = context.createOscillator();
          const envelope = context.createGain();
          tweet.frequency.setValueAtTime(night ? 3900 : 2150 + 400 * note, start);
          tweet.frequency.exponentialRampToValueAtTime(night ? 3970 : 3400 - 160 * note, start + 0.045);
          envelope.gain.setValueAtTime(0, start);
          envelope.gain.linearRampToValueAtTime(inside ? 0.008 : 0.032, start + 0.015);
          envelope.gain.linearRampToValueAtTime(0, start + 0.10);
          tweet.connect(envelope).connect(master);
          tweet.start(start);
          tweet.stop(start + 0.12);
        }
      }
    },
  };
}
