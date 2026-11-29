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
  return {toggle,dopplerFactor,suspensionHit,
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
