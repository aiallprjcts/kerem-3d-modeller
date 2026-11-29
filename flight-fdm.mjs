import * as T from 'three';

const clamp = (v,a,b) => Math.min(b,Math.max(a,v));
const axis = v => clamp(Number(v)||0,-1,1);
const deg = 180/Math.PI, gravity = 9.81;

// Entertainment model. Mass, area and nominal thrust use the supplied game spec.
// Aerodynamic coefficients, inertia and rate control are fictional game tuning.
// Position is chassis centre in metres. +Z forward, +Y up, +X right.
// Positive pitch raises the nose, positive roll lowers the right wing.
// throttle, afterburner, brake, gearDown: 0..1. pitch, roll, yaw: -1..1.
export function createKaanFlightSim(spawnX=0, spawnZ=0, headingRad=0) {
  const position=new T.Vector3(spawnX,1.8,spawnZ), velocity=new T.Vector3();
  const quaternion=new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),headingRad);
  const rates=new T.Vector3(), body=new T.Vector3(), force=new T.Vector3();
  const inv=new T.Quaternion(), dq=new T.Quaternion(), rotAxis=new T.Vector3();
  const flow=new T.Vector3(), liftDir=new T.Vector3(), sideDir=new T.Vector3();
  const nose=new T.Vector3(), right=new T.Vector3(), up=new T.Vector3();
  const mass=21000, area=62, inertia=new T.Vector3(110000,135000,39000);
  const state={position,quaternion,velocity,airspeedMs:0,kmh:0,altitude:position.y,verticalSpeed:0,
    aoaDeg:0,betaDeg:0,gLoad:1,mach:0,rpmPct:24,afterburner:0,gearState:1,gearDown:1,
    pitchDeg:0,rollDeg:0,headingRad,fbwFlightPathPitch:0,stalled:false};
  let spool=0, burner=0, gear=1, gearTarget=1, time=0, first=true;
  function sampleFlow() {
    body.copy(velocity).applyQuaternion(inv.copy(quaternion).invert());
    const speed=body.length();
    state.airspeedMs=speed; state.kmh=3.6*speed;
    state.aoaDeg=speed>.5 ? Math.atan2(-body.y,body.z)*deg : 0;
    state.betaDeg=speed>.5 ? Math.asin(clamp(body.x/speed,-1,1))*deg : 0;
    state.altitude=position.y; state.verticalSpeed=velocity.y;
    state.mach=speed/Math.sqrt(1.4*287*Math.max(216.65,288.15-.0065*Math.max(0,position.y)));
    state.stalled=speed>12 && Math.abs(state.aoaDeg)>25;
    return speed;
  }
  function advance(h,u,ground) {
    time+=h;
    const throttle=clamp(Number(u.throttle)||0,0,1), speed=sampleFlow();
    const alpha=state.aoaDeg/deg, beta=state.betaDeg/deg;
    const rho=1.225*Math.exp(-Math.max(0,position.y)/8500), q=.5*rho*speed*speed;
    spool+=(throttle-spool)*(1-Math.exp(-h/.55));
    burner+=(clamp(Number(u.afterburner)||0,0,1)*spool-burner)*(1-Math.exp(-h/.25));
    gear+=clamp(gearTarget-gear,-h/2.5,h/2.5);
    const clearance=.65+1.15*gear, floor=ground(position.x,position.z);
    const grounded=position.y<=floor+clearance+.025 && velocity.y<1;
    const excess=Math.max(0,Math.abs(alpha)-25/deg);
    // İniş takımı açıkken kalkış/iniş flapları ek taşıma (CL0 + eğim) sağlar.
    const flapLift = 0.34 * gear;
    const attached=clamp(.20 + flapLift + (4.8 + 1.1 * gear)*alpha,-1.8,2.45);
    const blend=1-Math.exp(-excess*6);
    const cl=attached*(1-blend)+.75*Math.sin(2*alpha)*blend;
    const cd=.026+.074*cl*cl+.9*Math.sin(alpha)**2+.035*gear;
    flow.copy(body).multiplyScalar(speed>0 ? 1/speed : 0);
    liftDir.set(0,flow.z,-flow.y).normalize();
    sideDir.crossVectors(liftDir,flow).normalize();
    force.copy(flow).multiplyScalar(-q*area*cd)
      .addScaledVector(liftDir,q*area*cl)
      .addScaledVector(sideDir,-q*area*.8*Math.sin(beta));
    force.z+=(152000*spool+110000*burner)*Math.pow(rho/1.225,.68);
    let normal=0;
    force.applyQuaternion(quaternion);
    if(grounded) {
      normal=Math.max(0,mass*gravity-force.y);
      force.y+=normal;
      right.set(1,0,0).applyQuaternion(quaternion); right.y=0; right.normalize();
      nose.set(0,0,1).applyQuaternion(quaternion); nose.y=0; nose.normalize();
      const drag=(v,mu)=>-clamp(v*mass/h,-normal*mu,normal*mu);
      force.addScaledVector(right,drag(velocity.dot(right),.66))
        .addScaledVector(nose,drag(velocity.dot(nose),.015+.72*clamp(Number(u.brake)||0,0,1)));
    }
    up.set(0,1,0).applyQuaternion(quaternion);
    state.gLoad=force.dot(up)/(mass*gravity);
    velocity.addScaledVector(force,h/mass); velocity.y-=gravity*h;
    position.addScaledVector(velocity,h);
    const belly=ground(position.x,position.z)+clearance;
    if(position.y<belly) {position.y=belly; velocity.y=Math.max(0,velocity.y);}
    // Body-axis rate loop and Euler rigid-body cross-coupling. Orientation never uses Euler angles.
    const authority=clamp(q/1200,0,1), buffet=state.stalled ? .15*Math.sin(53*time)*blend : 0;
    // Blend pilot demand with incidence feedback + FBW AoA limiter (prevents runway over-rotation stall).
    const pitchDemand=axis(u.pitch)*clamp(speed*.009,.25,1.25);
    const aoaLimit = grounded || speed < 75 ? 16 / deg : 23 / deg;
    const limitedDemand = pitchDemand > 0 && alpha > aoaLimit ? 0 : pitchDemand;
    const pitchRate=(-limitedDemand+alpha*.75)*authority + buffet;
    const yawRate=grounded ? axis(u.yaw)*clamp(body.z*.11,-.68,.68) : (axis(u.yaw)*.4+beta*.85)*authority;
    const rollRate=grounded ? 0 : -axis(u.roll)*2.5*authority + buffet;
    const {x:p,y:y,z:r}=rates;
    const mx=inertia.x*(pitchRate-p)*4, my=inertia.y*(yawRate-y)*3, mz=inertia.z*(rollRate-r)*5;
    rates.x+=h*(mx+(inertia.y-inertia.z)*y*r)/inertia.x;
    rates.y+=h*(my+(inertia.z-inertia.x)*r*p)/inertia.y;
    rates.z+=h*(mz+(inertia.x-inertia.y)*p*y)/inertia.z;
    if(grounded) {
      nose.set(0,0,1).applyQuaternion(quaternion);
      if(nose.y<0 || (nose.y>0 && speed<35)) rates.x=2*nose.y;
    }
    const rate=rates.length();
    if(rate>1e-9) quaternion.multiply(dq.setFromAxisAngle(rotAxis.copy(rates).divideScalar(rate),rate*h)).normalize();
  }
  return {position,velocity,quaternion,state,step(dt,inputs={},groundHeightFn=()=>0) {
    if(first) {position.y=Math.max(position.y,groundHeightFn(position.x,position.z)+1.8); first=false;}
    if(inputs.gearDown!=null) gearTarget=clamp(Number(inputs.gearDown),0,1);
    const elapsed=clamp(dt||0,0,.25), steps=Math.ceil(elapsed*120);
    for(let i=0;i<steps;i++) advance(elapsed/steps,inputs,groundHeightFn);
    sampleFlow();
    nose.set(0,0,1).applyQuaternion(quaternion);
    right.set(1,0,0).applyQuaternion(quaternion);
    up.set(0,1,0).applyQuaternion(quaternion);
    state.pitchDeg=Math.asin(clamp(nose.y,-1,1))*deg;
    state.rollDeg=Math.atan2(-right.y,up.y)*deg;
    if(Math.hypot(nose.x,nose.z)>1e-7) state.headingRad=Math.atan2(nose.x,nose.z);
    state.fbwFlightPathPitch=Math.atan2(velocity.y,Math.hypot(velocity.x,velocity.z));
    state.gearState=state.gearDown=gear; state.rpmPct=24+76*spool; state.afterburner=burner;
    return state;
  }};
}
