// Shared DSP for AudioWorklet and the main-thread fallback. No DOM dependencies.
const tau=2*Math.PI;
const four=[1,3,4,2], six=[1,5,3,6,2,4], eight=[1,8,4,3,6,5,7,2];
const unit=v=>Math.min(1,Math.max(0,Number(v)||0));
export class EngineVoice {
  constructor(rate) {
    this.rate=rate;
    this.delay=new Float32Array(Math.ceil(rate*.018));
    this.seed=14739; this.idx=0; this.phase=1; this.firing=0; this.spacing=1;
    this.rpm=800; this.load=0; this.boost=0; this.pop=0; this.flutter=0;
    this.burn=0; this.snap=0; this.pipe=0; this.bass=0; this.air=0; this.lastAir=0;
    this.turboPhase=0; this.jetA=0; this.jetB=0; this.shock=0; this.slipBand=0;
    this.slipLow=0; this.knockPhase=0; this.faultPhase=0;
    this.t={}; this.configure({id:'rvr'});
  }
  configure(p) {
    const old=this.t; this.t={...old,...p};
    if(old.id!==this.t.id) {
      this.order=this.t.id==='r34' || this.t.id==='kodiak' ? six : four;
      this.diesel=['kodiak','crafter'].includes(this.t.id);
      this.turbo=this.diesel || this.t.id==='r34' || this.t.id==='yeti';
      this.firing=0; this.delay.fill(0); this.burn=this.snap=this.pipe=this.pop=this.flutter=0;
    }
    if((old.load||0)-(this.t.load||0)>.16) {
      this.flutter=this.turbo ? this.boost : 0;
      this.pop=this.diesel ? 0 : unit(old.load)*unit(this.rpm/3500);
    }
  }
  random() {
    this.seed=(Math.imul(this.seed,1664525)+1013904223)>>>0;
    return this.seed/2147483648-1;
  }
  render(buffer) {
    const t=this.t, sr=this.rate, jet=t.id==='kaan';
    const pitch=Math.max(.55,Math.min(1.8,t.doppler || 1));
    const targetRpm=Math.max(0,Math.min(14500,Number(t.rpm) || 800));
    const load=unit(t.load), spool=unit((t.rpmPct ?? 24)/100), ab=unit(t.afterburner);
    const slip=unit((Math.abs(t.slipRatio||0)-.07)*2.8)*unit(Math.abs(t.speed||0)/4);
    const delay=Math.min(this.delay.length-1,Math.round(sr*(t.id==='kodiak' ? .0138 : this.diesel ? .0118 : this.order===six ? .0071 : .0088)));
    const release=Math.exp(-1/(sr*.0038)), attack=Math.exp(-1/(sr*.0006));
    const relax=1-Math.exp(-1/(sr*.035)), bassK=1-Math.exp(-tau*110/sr);
    const slipK=2*Math.sin(Math.PI*(730+slip*570)/sr);
    const road=unit(Math.abs(t.speed||0)/35)*(t.surface==='asphalt' ? .017 : .035);
    for(let i=0;i<buffer.length;i++) {
      const n=this.random();
      this.rpm+=(targetRpm-this.rpm)*relax; this.load+=(load-this.load)*relax;
      this.bass+=(n-this.bass)*bassK; this.air+=(n-this.air)*.23;
      const hiss=this.air-this.lastAir; this.lastAir=this.air;
      let sample;
      if(jet) {
        const freq=(280+spool*3200)*pitch;
        this.jetA=(this.jetA+freq/sr)%1; this.jetB=(this.jetB+freq*1.012/sr)%1;
        this.shock+=(Math.abs(this.bass)-this.shock)*.006;
        sample=(Math.sin(tau*this.jetA)+Math.sin(tau*this.jetB))*(.016+.045*spool)
          +this.air*(.24+.95*spool)+this.bass*(1.7+4*spool)
          +ab*Math.tanh(this.bass*(9+70*this.shock))*.7;
      } else {
        this.phase+=this.rpm*this.order.length*pitch/(120*sr);
        if(this.phase>=this.spacing) {
          this.phase-=this.spacing;
          const cylinder=this.order[this.firing++%this.order.length];
          const rough = t.id==='vaz' ? .028 : .018;
          this.spacing=1+n*(.008+rough*(1-this.load));
          const mivec = (t.id==='rvr' && this.rpm>3800) ? 1 + .16*unit((this.rpm-3800)/2400) : 1;
          const pulse=(.25+.85*this.load)*mivec*(1+.085*Math.cos(cylinder*2.21)+.045*n);
          this.burn+=pulse; this.snap+=pulse; this.knockPhase=0;
          if(this.pop>.12 && n>.12) {this.burn+=this.pop*2; this.pop*=.45;}
        }
        this.burn*=release; this.snap*=attack; this.pop*=1-5/sr;
        const impulse=this.burn-this.snap;
        const past=this.delay[(this.idx+this.delay.length-delay)%this.delay.length];
        this.pipe+=(past-this.pipe)*.35;
        this.delay[this.idx]=impulse+.69*this.pipe;
        this.idx=(this.idx+1)%this.delay.length;
        this.knockPhase=(this.knockPhase+1450*pitch/sr)%1;
        sample=.72*(impulse+.6*this.pipe)+.08*hiss*(1-this.load)
          +(this.diesel ? this.snap*(.55*Math.sin(tau*this.knockPhase)+.42*n) : 0);
        if(this.turbo) {
          this.boost+=(unit(t.boost ?? (this.load*this.rpm/4200))-this.boost)*relax*.18;
          this.turboPhase=(this.turboPhase+(1250+2100*this.boost)*pitch/sr)%1;
          this.flutter*=1-6/sr;
          sample+=.08*this.boost*Math.sin(tau*this.turboPhase)
            +this.flutter*hiss*(1+Math.cos(45*Math.log(Math.max(.001,this.flutter))))*.9;
        }
      }
      this.slipLow+=slipK*this.slipBand;
      this.slipBand+=slipK*(n-this.slipLow-.25*this.slipBand);
      sample+=this.slipBand*slip*.46+this.air*road;
      if(t.fault) {
        const belt=t.fault==='belt_squeal';
        this.faultPhase=(this.faultPhase+(belt ? 1750+this.rpm*.13 : 65+8*Math.abs(t.speed||0))/sr)%1;
        sample+=Math.sin(tau*this.faultPhase)*(belt ? .05 : .032);
      }
      // DC blocking removes the constant component of unipolar combustion pulses.
      this.dc=(this.dc||0)+(sample-(this.dc||0))*18/sr;
      buffer[i]=Math.tanh((sample-this.dc)*(t.walking ? .13 : .84));
    }
  }
}

if(typeof AudioWorkletProcessor!=='undefined') {
  class KepsutEngineProcessor extends AudioWorkletProcessor {
    constructor() {
      super(); this.voice=new EngineVoice(sampleRate);
      this.port.onmessage=e=>this.voice.configure(e.data);
    }
    process(_inputs,outputs) {
      const channels=outputs[0];
      if(channels?.length) {
        this.voice.render(channels[0]);
        for(let i=1;i<channels.length;i++) channels[i].set(channels[0]);
      }
      return true;
    }
  }
  registerProcessor('kepsut-engine-processor',KepsutEngineProcessor);
}
