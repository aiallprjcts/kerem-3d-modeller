const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const pedal = v => clamp(Number(v) || 0, 0, 1);
const surfaces = { asphalt: 1, cobble: .88, fanCobble: .85, dirt: .68 };
const gravity = 9.81, rpmPerRad = 30 / Math.PI;

function torqueAt(curve, rpm) {
  for (let i = 1; i < curve.length; i++) {
    const [r, t] = curve[i], [prev, base] = curve[i - 1];
    if (rpm <= r) return base + (t - base) * clamp((rpm - prev) / (r - prev), 0, 1);
  }
  return curve.at(-1)[1];
}

function magic(slip, b, c, e) {
  const x = b * slip;
  return Math.sin(c * Math.atan(x - e * (x - Math.atan(x))));
}

// SI units. Wheel order: front left/right, rear left/right. Heading turns toward +X.
// Inputs: throttle/brake/handbrake [0,1], steer [-1,1], reverse, manual,
// shiftUp/shiftDown (rising edge). A collision callback may mutate state after each step.
export function createVehicleSim(spec = {}) {
  const mass = spec.massKg ?? 1550, base = spec.wheelbase ?? 2.65, track = spec.trackWidth ?? 1.56;
  const height = spec.cgHeight ?? .55, radius = spec.wheelRadius ?? .33;
  const idle = spec.idleRpm ?? 800, red = spec.redlineRpm ?? 6800;
  const ratios = spec.gearRatios ?? [3.4, 2.1, 1.5, 1.14, .92, .76], final = spec.finalDrive ?? 3.9;
  const curve = (spec.torqueCurve ?? [[idle, 130], [3600, 260], [red, 175]]).slice().sort((a,b) => a[0]-b[0]);
  const front = spec.driveType === 'RWD' ? 0 : spec.driveType === 'FWD' ? 1 : .5;
  const shares = [front/2, front/2, (1-front)/2, (1-front)/2];
  const spring = spec.springRate ?? 36000, damping = spec.damping ?? 3200;
  const rest = mass * gravity / (4 * spring);
  const wheels = [0,0,0,0], travelRate = [0,0,0,0];
  const s = { id: spec.id, massKg: mass, length: base + 1.45, width: track + .22,
    x: spec.x ?? 0, z: spec.z ?? 0, heading: spec.heading ?? 0, vx: 0, vz: 0, yawRate: 0,
    speed: 0, pitch: 0, roll: 0, chassisHeave: 0, rpm: idle, gear: 1, load: 0, boost: 0,
    wheelSpin: [0,0,0,0], suspension: Array(4).fill(rest), wheelLoads: Array(4).fill(mass*gravity/4),
    slipRatio: 0, slipAngle: 0, steerAngle: 0, brakeLights: false, reverseLights: false, absActive: false };
  const shiftProfile = {
    kodiak: { up: .62, upGas: .16, cut: .24, cooldown: .60 },
    crafter: { up: .64, upGas: .18, cut: .18, cooldown: .50 },
    r34: { up: .78, upGas: .16, cut: .11, cooldown: .36 },
    yeti: { up: .70, upGas: .18, cut: .14, cooldown: .44 },
  }[spec.id] ?? { up: .74, upGas: .18, cut: .14, cooldown: .45 };
  let omega = idle/rpmPerRad, cut = 0, cooldown = 0, ax = 0, az = 0, up = false, down = false;
  function shift(next) {
    if (next === s.gear || next < 1 || next > ratios.length || cut > 0) return;
    s.gear = next;
    cut = shiftProfile.cut;
    cooldown = shiftProfile.cooldown;
  }
  function integrate(h, u, mu, surface) {
    const gas = pedal(u.throttle), brake = pedal(u.brake), hand = pedal(u.handbrake);
    const sin = Math.sin(s.heading), cos = Math.cos(s.heading);
    const lateral = s.vx*cos - s.vz*sin, forward = s.vx*sin + s.vz*cos;
    s.speed = forward;
    if (Math.abs(forward) < .6 && (u.reverse || s.gear < 0)) s.gear = u.reverse ? -1 : 1;
    if (!u.manual && cooldown <= 0 && s.gear > 0) {
      if (s.rpm > red * (shiftProfile.up + shiftProfile.upGas*gas)) shift(s.gear + 1);
      else if (s.gear > 1 && s.rpm < red*.33 && s.rpm*ratios[s.gear-2]/ratios[s.gear-1] < red*.85) shift(s.gear - 1);
    }
    const ratio = (s.gear < 0 ? -ratios[0] : ratios[s.gear-1]) * final;
    const wheelOmega = wheels.reduce((sum, w, i) => sum + w*shares[i], 0);
    const target = Math.max(idle/rpmPerRad, wheelOmega*ratio);
    const boostTarget = (spec.turboBoostBar ?? 0)*gas*clamp((s.rpm-idle)/(red*.43),0,1);
    s.boost += (boostTarget-s.boost)*(1-Math.exp(-h/(boostTarget>s.boost ? .48 : .12)));
    const peak = torqueAt(curve, s.rpm);
    const engine = peak*gas*(1+.65*s.boost)*(s.rpm < red ? 1 : 0);
    const clutch = cut > 0 ? 0 : clamp((omega - wheelOmega*ratio)*9,
      -peak*.8, peak*2.2) * clamp((omega*rpmPerRad-idle+80)/450,0,1);
    const drag = (omega-idle/rpmPerRad)*.085;
    omega += h*((engine-drag-clutch)/.28 + (cut > 0 ? (target-omega)*22 : 0));
    omega = clamp(omega, idle/rpmPerRad, red*1.025/rpmPerRad);
    s.rpm = omega*rpmPerRad;
    s.load = cut > 0 ? 0 : gas;
    cut = Math.max(0, cut-h);
    cooldown -= h;
    s.steerAngle += (clamp(u.steer || 0,-1,1)*.55 - s.steerAngle)*(1-Math.exp(-9*h));
    let fx = 0, fz = 0, moment = 0, slipPeak = 0;
    const fore = clamp(az*height/(base*gravity),-.46,.46);
    const side = clamp(ax*height/(track*gravity),-.46,.46);
    for (let i=0; i<4; i++) {
      const x = (i%2 ? .5 : -.5)*track, z = (i<2 ? .5 : -.5)*base;
      const load = mass*gravity*(.5+(i<2 ? -fore : fore))*(.5+(i%2 ? -side : side));
      s.wheelLoads[i] = load;
      const roughness = surface === 'dirt' ? .018 : surface === 'fanCobble' ? .009 : surface === 'cobble' ? .007 : 0;
      const roadPhase = (s.z+z*cos-x*sin)*7.1+(s.x+x*cos+z*sin)*3.7;
      const bump = roughness*(Math.sin(roadPhase)+.4*Math.sin(roadPhase*1.51));
      travelRate[i] += h*(load+spring*bump-spring*s.suspension[i]-damping*travelRate[i])/(mass/4);
      s.suspension[i] += h*travelRate[i];
      const steer = i<2 ? s.steerAngle : 0, c = Math.cos(steer), n = Math.sin(steer);
      const wx = lateral+s.yawRate*z, wz = forward-s.yawRate*x;
      const long = wz*c+wx*n, lat = wx*c-wz*n;
      const denom = Math.max(2, Math.abs(long));
      const slip = (wheels[i]*radius-long)/denom, angle = Math.atan2(lat,denom);
      const grip = mu*load;
      const abs = brake > .1 && Math.abs(long)>3 && slip*Math.sign(long)<-.17;
      s.absActive ||= abs;
      const brakeTorque = mass*radius*gravity*((abs ? .035 : brake)*(i<2 ? .36 : .24) + (i>=2 ? hand*.8 : 0));
      const inertia = Math.max(1, mass*.0012);
      const drive = clutch*ratio*.93*shares[i];
      // Semi-implicit contact: solve wheel speed with tire reaction and a zero-speed brake constraint.
      const free = wheels[i]+h*drive/inertia;
      const braked = w => Math.sign(w)*Math.max(0,Math.abs(w)-h*brakeTorque/inertia);
      const lateralForce = -grip*magic(angle,6,1.35,.25);
      const forces = k => {
        const f = grip*magic(k,10,1.62,.45);
        return f/Math.max(1,Math.hypot(f,lateralForce)/Math.max(.001,grip));
      };
      let low = braked(free-h*grip*radius/inertia), high = braked(free+h*grip*radius/inertia);
      for (let j=0;j<12;j++) {
        const w = (low+high)/2, f = forces((w*radius-long)/denom);
        if (w > braked(free-h*f*radius/inertia)) high=w; else low=w;
      }
      wheels[i] = Math.abs(free)+Math.abs(long)<1e-9 ? 0 : (low+high)/2;
      const k = (wheels[i]*radius-long)/denom;
      const raw = grip*magic(k,10,1.62,.45);
      const scale = 1/Math.max(1,Math.hypot(raw,lateralForce)/Math.max(.001,grip));
      const tx = (raw*n+lateralForce*c)*scale, tz = (raw*c-lateralForce*n)*scale;
      fx+=tx; fz+=tz; moment+=z*tx-x*tz;
      if (Math.abs(k)>Math.abs(slipPeak)) slipPeak=k;
      s.wheelSpin[i] += h*wheels[i];
    }
    fz -= .43*forward*Math.abs(forward) + mass*.13*Math.tanh(forward*2);
    ax += (fx/mass-ax)*(1-Math.exp(-9*h)); az += (fz/mass-az)*(1-Math.exp(-9*h));
    s.vx += h*(fx*cos+fz*sin)/mass; s.vz += h*(fz*cos-fx*sin)/mass;
    s.yawRate += h*moment/(mass*(s.length**2+s.width**2)/12);
    s.heading+=h*s.yawRate; s.x+=h*s.vx; s.z+=h*s.vz;
    const [fl,fr,rl,rr] = s.suspension;
    s.pitch = Math.atan2(rl+rr-fl-fr,2*base); s.roll = Math.atan2(fl+rl-fr-rr,2*track);
    s.chassisHeave = rest-(fl+fr+rl+rr)/4;
    s.slipRatio=slipPeak; s.slipAngle=Math.atan2(lateral,Math.max(.25,Math.abs(forward)));
    s.brakeLights=brake>.04 || hand>.1; s.reverseLights=s.gear<0;
  }
  return { state: s, step(dt, inputs = {}, surface = 'asphalt', resolveCollisionFn) {
    if (inputs.shiftUp && !up) shift(s.gear+1);
    if (inputs.shiftDown && !down) shift(s.gear-1);
    up=!!inputs.shiftUp; down=!!inputs.shiftDown;
    const elapsed=clamp(dt || 0,0,.25), count=Math.ceil(elapsed*180);
    s.absActive=false;
    for(let i=0;i<count;i++) integrate(elapsed/count,inputs,(surfaces[surface] ?? 1)*(spec.tireGrip ?? 1),surface);
    resolveCollisionFn?.(s);
    s.speed=s.vx*Math.sin(s.heading)+s.vz*Math.cos(s.heading);
    return s;
  }};
}

// Oriented rectangles. A parked body has zero velocity but still accepts momentum.
// Set fixed:true for an immovable obstacle. Both state objects are updated in place.
export function resolveRigidVehicleCollision(a,b,restitution=.32) {
  function box(s) {
    const h=s.heading ?? 0, c=Math.cos(h), n=Math.sin(h);
    const w=(s.width ?? 1.8)/2, l=(s.length ?? 4.4)/2;
    const inv=s.fixed ? 0 : 1/(s.massKg ?? 1550);
    return {s,w,l,inv,ii:3*inv/(w*w+l*l),axes:[[c,-n],[n,c]]};
  }
  const A=box(a), B=box(b), dx=b.x-a.x, dz=b.z-a.z;
  const dot=(u,v)=>u[0]*v[0]+u[1]*v[1];
  const extent=(o,v)=>o.w*Math.abs(dot(o.axes[0],v))+o.l*Math.abs(dot(o.axes[1],v));
  let depth=Infinity, nx=0,nz=0;
  for(const v of [...A.axes,...B.axes]) {
    const d=dx*v[0]+dz*v[1], overlap=extent(A,v)+extent(B,v)-Math.abs(d);
    if(overlap<=0) return false;
    if(overlap<depth) {depth=overlap; nx=v[0]*(d<0?-1:1); nz=v[1]*(d<0?-1:1);}
  }
  if(A.inv+B.inv===0) return true;
  // Midpoint of overlapping support features along the contact tangent.
  const tangent=[nz,-nx];
  function feature(o,sign) {
    let mid=o.s.x*nz-o.s.z*nx, span=0;
    o.axes.forEach((axis,i)=>{
      const normal=(axis[0]*nx+axis[1]*nz)*sign, len=i ? o.l : o.w;
      const projection=len*dot(axis,tangent);
      if(Math.abs(normal)<1e-7) span+=Math.abs(projection);
      else mid+=Math.sign(normal)*projection;
    });
    return [mid-span,mid+span];
  }
  const fa=feature(A,1), fb=feature(B,-1);
  const t=(Math.max(fa[0],fb[0])+Math.min(fa[1],fb[1]))/2;
  const arm=o=>o.s.x*nz-o.s.z*nx-t;
  const ra=arm(A), rb=arm(B);
  const vn=o=>(o.s.vx ?? 0)*nx+(o.s.vz ?? 0)*nz+(o.s.yawRate ?? 0)*arm(o);
  const j=Math.max(0,(1+clamp(restitution,0,1))*(vn(A)-vn(B))/(A.inv+B.inv+ra*ra*A.ii+rb*rb*B.ii));
  for(const [o,sign,r] of [[A,-1,ra],[B,1,rb]]) {
    if(!o.inv) continue;
    const impulse=sign*j, correction=sign*(depth+1e-7)*o.inv/(A.inv+B.inv);
    o.s.x+=nx*correction; o.s.z+=nz*correction;
    o.s.vx=(o.s.vx ?? 0)+impulse*o.inv*nx; o.s.vz=(o.s.vz ?? 0)+impulse*o.inv*nz;
    o.s.yawRate=(o.s.yawRate ?? 0)+impulse*o.ii*r;
  }
  return true;
}
