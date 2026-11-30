export const ease=t=>{t=Math.max(0,Math.min(1,t)); return t*t*(3-2*t)};
export const blend=(a,b,f)=>a+(b-a)*f;

export function gateDistance(x,z,g,angle) {
  const dx=Math.cos(angle)*g.length, dz=-Math.sin(angle)*g.length;
  const t=Math.max(0,Math.min(1,((x-g.x)*dx+(z-g.z)*dz)/(g.length*g.length)));
  return Math.hypot(x-g.x-dx*t,z-g.z-dz*t);
}
export function canStand(x,z,spec,angle,r=.23) {
  let [l,h,n,f]=spec.bounds;
  if(x<l+r||x>h-r||z<n+r||z>f-r) return false;
  if(gateDistance(x,z,spec.gate,angle)<r+.065) return false;
  return !spec.colliders.some(b=>{
    const dx=Math.max(Math.abs(x-b.x)-b.hx,0), dz=Math.max(Math.abs(z-b.z)-b.hz,0);
    return dx*dx+dz*dz<r*r;
  });
}
export function move(x,z,dx,dz,spec,angle) {
  const count=Math.max(1,Math.ceil(Math.hypot(dx,dz)/.10));
  for(let i=0;i<count;i++){
    if(canStand(x+dx/count,z,spec,angle)) x+=dx/count;
    if(canStand(x,z+dz/count,spec,angle)) z+=dz/count;
  }
  return [x,z];
}
export function floorAt(x,z,spec) {
  let top=0;
  for(const step of spec.supports){
    if(Math.abs(x-step.x)<=step.hx&&Math.abs(z-step.z)<=step.hz)top=Math.max(top,step.top);
  }
  return top;
}
export function filmState(seconds) {
  const gate=ease((seconds-1.05)/1.50);
  const driftA=ease(seconds/1.70), driftB=ease((seconds-1.70)/2.25);
  return {gate, z:3.08-2.43*driftA-1.51*driftB, eye:.87+.05*driftA+.10*driftB,
    witness:-12.23+.28*ease((seconds-1.36)/1.45)+.77*ease((seconds-2.8)/1.15)};
}
