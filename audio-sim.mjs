const clamp=(n,a,b)=>Math.min(b,Math.max(a,Number(n)||0));
const workletURL=new URL('./engine-worklet.js',import.meta.url);

// Positions and velocities in world metres and metres/second. Works in 2D or 3D.
export function dopplerFactor(source,listener,sourceVelocity={},listenerVelocity={}) {
  const dx=listener.x-source.x, dy=(listener.y??0)-(source.y??0), dz=listener.z-source.z;
  const length=Math.hypot(dx,dy,dz);
  if(length<.01) return 1;
  const radial=v=>clamp((dx*(v.x||0)+dy*(v.y||0)+dz*(v.z||0))/length,-260,260);
  return clamp((343-radial(listenerVelocity))/(343-radial(sourceVelocity)),.55,1.8);
}

export function createSimAudio(buttonElement) {
  let ctx, master, cabin, noise, node, fallback, initializing, enabled=false;
  let id='rvr', fault='', last={}, lastSuspension, lastHit=-1;
  const publish=()=>{
    const data={...last,id,fault};
    if(node?.port) node.port.postMessage(data);
    else fallback?.configure(data);
  };
  async function setup() {
    master=ctx.createGain(); master.gain.value=0;
    cabin=ctx.createBiquadFilter(); cabin.type='lowpass'; cabin.frequency.value=16000;
    cabin.connect(master).connect(ctx.createDynamicsCompressor()).connect(ctx.destination);
    noise=ctx.createBuffer(1,ctx.sampleRate,ctx.sampleRate);
    const samples=noise.getChannelData(0);
    for(let i=0;i<samples.length;i++) samples[i]=Math.random()*2-1;
    try {
      await ctx.audioWorklet.addModule(workletURL);
      node=new AudioWorkletNode(ctx,'kepsut-engine-processor',{numberOfInputs:0,numberOfOutputs:1,outputChannelCount:[1]});
    } catch {
      // Older browsers can render the same pulse model in a ScriptProcessor.
      try {
        const {EngineVoice}=await import('./engine-worklet.js');
        node=ctx.createScriptProcessor(1024,0,1);
        fallback=new EngineVoice(ctx.sampleRate);
        node.onaudioprocess=e=>fallback.render(e.outputBuffer.getChannelData(0));
      } catch { node=null; } // Effects and cabin filter remain available.
    }
    node?.connect(cabin); publish();
  }
  function filterCabin() {
    cabin?.frequency.setTargetAtTime(last.inside ? 1450 : 16000,ctx.currentTime,.08);
  }
  async function toggle() {
    try {
      if(!ctx) ctx=new (globalThis.AudioContext || globalThis.webkitAudioContext)();
      const resumed=ctx.resume();
      initializing??=setup();
      await Promise.all([resumed,initializing]);
      enabled=!enabled;
      master.gain.setTargetAtTime(enabled ? .78 : 0,ctx.currentTime,.035);
      filterCabin();
      if(buttonElement) {
        buttonElement.textContent=enabled ? 'Sesi kapat' : 'Sesi aç';
        buttonElement.setAttribute('aria-pressed',String(enabled));
      }
      return enabled;
    } catch {
      if(buttonElement) buttonElement.textContent='Ses açılamadı';
      return false;
    }
  }
  if(buttonElement) buttonElement.onclick=toggle;
  function burst(hz,duration,strength,type='bandpass',pitched=false) {
    if(!enabled || !(strength>0)) return;
    const when=ctx.currentTime, gain=ctx.createGain(), filter=ctx.createBiquadFilter();
    const src=pitched ? ctx.createOscillator() : ctx.createBufferSource();
    if(pitched) src.frequency.value=clamp(hz,20,16000);
    else {src.buffer=noise; src.loop=true;}
    filter.type=type; filter.frequency.value=clamp(hz,20,16000); filter.Q.value=pitched ? .7 : 1.35;
    gain.gain.setValueAtTime(.00001,when);
    gain.gain.exponentialRampToValueAtTime(clamp(strength,.00002,1.5),when+Math.min(.009,duration*.35));
    gain.gain.exponentialRampToValueAtTime(.00001,when+duration);
    src.connect(filter).connect(gain).connect(cabin);
    src.onended=()=>{src.disconnect();filter.disconnect();gain.disconnect();};
    if(pitched) src.start(when); else src.start(when,Math.random()*.5);
    src.stop(when+duration);
  }
  function suspensionHit(strength=1) { burst(94,.19,clamp(strength,0,1)*1.3,'lowpass'); }
  function horn(vehicleId=id, inside=Boolean(last.inside)) {
    if (!enabled) return;
    const profiles = {
      rvr: { f1: 410, f2: 515, dur: 0.28, wave: 'sawtooth', gain: 0.08, air: 0 },
      r34: { f1: 440, f2: 554, dur: 0.25, wave: 'sawtooth', gain: 0.085, air: 0 },
      crafter: { f1: 392, f2: 494, dur: 0.34, wave: 'sawtooth', gain: 0.095, air: 0 },
      kodiak: { f1: 185, f2: 233, dur: 0.55, wave: 'sawtooth', gain: 0.13, air: 0.06 },
      yeti: { f1: 400, f2: 500, dur: 0.28, wave: 'sawtooth', gain: 0.085, air: 0 },
      vaz: { f1: 350, f2: 445, dur: 0.26, wave: 'square', gain: 0.075, air: 0 },
    };
    const p = profiles[vehicleId] ?? profiles.rvr;
    const vol = p.gain * (inside ? 0.52 : 1.0);
    const when = ctx.currentTime;
    for (const freq of [p.f1, p.f2]) {
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      osc.type = p.wave;
      osc.frequency.value = freq;
      filter.type = 'lowpass';
      filter.frequency.value = vehicleId === 'kodiak' ? 1100 : 2100;
      gain.gain.setValueAtTime(0.0001, when);
      gain.gain.exponentialRampToValueAtTime(vol, when + 0.015);
      gain.gain.setValueAtTime(vol, when + p.dur - 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, when + p.dur);
      osc.connect(filter).connect(gain).connect(cabin);
      osc.onended = () => { osc.disconnect(); filter.disconnect(); gain.disconnect(); };
      osc.start(when);
      osc.stop(when + p.dur);
    }
    if (p.air > 0) burst(2100, p.dur * 0.85, p.air * (inside ? 0.5 : 1), 'bandpass');
  }
  function signalTick(vehicleId=id, on=true, inside=Boolean(last.inside)) {
    const profiles = {
      kodiak: [520, 410, 0.065],
      vaz: [1120, 880, 0.042],
      crafter: [680, 560, 0.048],
      yeti: [700, 580, 0.045],
      r34: [840, 690, 0.040],
      rvr: [790, 660, 0.040],
    };
    const [hzOn, hzOff, vol] = profiles[vehicleId] ?? profiles.rvr;
    burst(on ? hzOn : hzOff, 0.036, vol * (inside ? 1.0 : 0.65), 'bandpass', true);
  }
  function doorSound(vehicleId=id, opening=false, inside=Boolean(last.inside)) {
    const profiles = {
      vaz: { hz: opening ? 420 : 185, dur: opening ? 0.11 : 0.14, gain: 0.42 },
      kodiak: { hz: opening ? 240 : 105, dur: opening ? 0.14 : 0.22, gain: 0.62 },
      crafter: { hz: opening ? 520 : 145, dur: opening ? 0.22 : 0.20, gain: 0.55 },
      r34: { hz: opening ? 340 : 160, dur: opening ? 0.11 : 0.16, gain: 0.48 },
      yeti: { hz: opening ? 290 : 125, dur: opening ? 0.11 : 0.17, gain: 0.50 },
      rvr: { hz: opening ? 310 : 135, dur: opening ? 0.11 : 0.17, gain: 0.48 },
    };
    const p = profiles[vehicleId] ?? profiles.rvr;
    burst(p.hz, p.dur, p.gain * (inside ? 0.72 : 1.0), opening ? 'bandpass' : 'lowpass');
  }
  return {toggle,dopplerFactor,suspensionHit,horn,signalTick,doorSound,
    setVehicle(next) {
      if(next && id!==next) {id=next; lastSuspension=undefined; publish();}
    },
    setFaults(list=[]) {
      const faults=new Set(list??[]);
      fault=faults.has('belt_squeal') ? 'belt_squeal' : faults.has('bearing_hum') ? 'bearing_hum' : '';
      publish();
    },
    gearShift(up=true,inside=false) {burst(up ? 185 : 140,.11,inside ? .62 : .47);},
    airBrakeRelease(inside=false) {burst(2600,.44,inside ? .17 : .33,'highpass');},
    effect(type,strength=1) {
      if(type==='suspensionHit') return suspensionHit(strength);
      burst(type==='step' ? 290 : type==='sweep' ? 1400 : 670,type==='sweep' ? .32 : .12,strength*.4);
    },
    tone(hz,dur=.1,strength=.045) {burst(hz,clamp(dur,.012,10),strength,'allpass',true);},
    update(telemetry={},throttle=0,walking=false,inside=false,rpm=800,night=false,braking=false,surface='cobble') {
      const t=typeof telemetry==='number'
        ? {speed:telemetry,throttle,walking,inside,rpm,night,braking,surface}
        : telemetry;
      if(t.id && id!==t.id) {id=t.id; lastSuspension=undefined;}
      const doppler=t.sourcePosition && t.listenerPosition
        ? dopplerFactor(t.sourcePosition,t.listenerPosition,t.sourceVelocity,t.listenerVelocity) : t.doppler??1;
      last={rpm:t.rpm,rpmPct:t.rpmPct,afterburner:t.afterburner,load:t.load??Math.abs(t.throttle||0),
        walking:!!t.walking,inside:!!t.inside,speed:t.speed??t.airspeedMs??0,slipRatio:t.slipRatio??0,
        boost:t.boost,surface:t.surface??'asphalt',doppler};
      if(enabled && ctx.currentTime-lastHit>.1) {
        let hit=Number(t.suspensionHit)||0;
        if(t.suspension && lastSuspension) {
          const delta=Math.max(...t.suspension.map((v,i)=>v-lastSuspension[i]));
          hit=Math.max(hit,clamp((delta-.022)*18,0,1));
        }
        if(hit>0) {suspensionHit(hit);lastHit=ctx.currentTime;}
      }
      if(t.suspension) lastSuspension=Array.from(t.suspension);
      filterCabin(); publish();
    }
  };
}
