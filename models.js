// Procedural geometry: everything is merged flat-shaded triangles with vertex colours.
import * as THREE from 'three';

export function RNG(seed){let a=seed>>>0;const f=()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
  f.r=(a,b)=>a+(b-a)*f();f.i=(a,b)=>Math.floor(f.r(a,b+1));f.pick=a=>a[Math.floor(f()*a.length)];return f}

const _m=new THREE.Matrix4(),_e=new THREE.Euler(),_q=new THREE.Quaternion(),_v=new THREE.Vector3(),_s=new THREE.Vector3(),_c=new THREE.Color();
const cache={};
const unit=(k,f)=>cache[k]||(cache[k]=(()=>{const g=f();return (g.index?g.toNonIndexed():g).attributes.position.array})());
let jr=RNG(7);

export class GB{
  constructor(){this.p=[];this.n=[];this.c=[]}
  // pts: flat triangle soup already transformed. Bottom of each part is tinted darker as cheap AO.
  _push(P,col){
    _c.set(col);const j=.95+jr()*.1;let lo=1e9,hi=-1e9;
    for(let i=1;i<P.length;i+=3){if(P[i]<lo)lo=P[i];if(P[i]>hi)hi=P[i]}
    const h=Math.max(.001,hi-lo),k=Math.min(.3,h*.6);
    for(let i=0;i<P.length;i+=9){
      const ax=P[i+3]-P[i],ay=P[i+4]-P[i+1],az=P[i+5]-P[i+2],bx=P[i+6]-P[i],by=P[i+7]-P[i+1],bz=P[i+8]-P[i+2];
      let nx=ay*bz-az*by,ny=az*bx-ax*bz,nz=ax*by-ay*bx;const l=Math.hypot(nx,ny,nz);if(l<1e-9)continue;nx/=l;ny/=l;nz/=l;
      for(let v=0;v<9;v+=3){this.p.push(P[i+v],P[i+v+1],P[i+v+2]);this.n.push(nx,ny,nz);
        const t=j*(1-k+k*1.15*(P[i+v+1]-lo)/h);this.c.push(_c.r*t,_c.g*t,_c.b*t)}
    }return this}
  mesh(arr,col,x=0,y=0,z=0,rx=0,ry=0,rz=0,sx=1,sy=1,sz=1){
    _m.compose(_v.set(x,y,z),_q.setFromEuler(_e.set(rx,ry,rz)),_s.set(sx,sy,sz));const e=_m.elements,P=new Array(arr.length);
    for(let i=0;i<arr.length;i+=3){const a=arr[i],b=arr[i+1],c=arr[i+2];
      P[i]=e[0]*a+e[4]*b+e[8]*c+e[12];P[i+1]=e[1]*a+e[5]*b+e[9]*c+e[13];P[i+2]=e[2]*a+e[6]*b+e[10]*c+e[14]}
    return this._push(P,col)}
  box(w,h,d,col,x,y,z,rx,ry,rz){return this.mesh(unit('box',()=>new THREE.BoxGeometry(1,1,1)),col,x,y,z,rx,ry,rz,w,h,d)}
  // tapered cylinder between two points
  limb(ax,ay,az,bx,by,bz,r1,r2,col,seg=8){
    const a=new THREE.Vector3(ax,ay,az),b=new THREE.Vector3(bx,by,bz),d=b.clone().sub(a),L=d.length();
    const q=new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),d.normalize());
    const g=new THREE.CylinderGeometry(r2,r1,L,seg);g.applyQuaternion(q);g.translate((ax+bx)/2,(ay+by)/2,(az+bz)/2);
    const P=Array.from(g.toNonIndexed().attributes.position.array);g.dispose();return this._push(P,col)}
  ball(r,col,x,y,z,sx=1,sy=1,sz=1,det=1){return this.mesh(unit('ico'+det,()=>new THREE.IcosahedronGeometry(1,det)),col,x,y,z,0,0,0,r*sx,r*sy,r*sz)}
  rock(r,col,x,y,z,rnd=jr){return this.mesh(unit('dod',()=>new THREE.DodecahedronGeometry(1,0)),col,x,y,z,rnd()*6,rnd()*6,rnd()*6,r*(.7+rnd()*.6),r*(.5+rnd()*.5),r*(.7+rnd()*.6))}
  // convex loft between two rings of [x,y,z]
  loft(A,B,col){
    const cen=[0,0,0];for(const p of [...A,...B])for(let k=0;k<3;k++)cen[k]+=p[k]/(A.length*2);
    const P=[];const T=(a,b,c)=>{const u=[b[0]-a[0],b[1]-a[1],b[2]-a[2]],v=[c[0]-a[0],c[1]-a[1],c[2]-a[2]];
      const n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];
      const d=n[0]*(a[0]-cen[0])+n[1]*(a[1]-cen[1])+n[2]*(a[2]-cen[2]);
      if(d>=0)P.push(...a,...b,...c);else P.push(...a,...c,...b)};
    const N=A.length;for(let i=0;i<N;i++){const j=(i+1)%N;T(A[i],A[j],B[j]);T(A[i],B[j],B[i])}
    for(let i=1;i<N-1;i++){T(A[0],A[i],A[i+1]);T(B[0],B[i],B[i+1])}
    return this._push(P,col)}
  px(prof,x0,x1,col){return this.loft(prof.map(p=>[x0,p[1],p[0]]),prof.map(p=>[x1,p[1],p[0]]),col)} // profile [z,y] along x
  py(bot,y0,top,y1,col){return this.loft(bot.map(p=>[p[0],y0,p[1]]),top.map(p=>[p[0],y1,p[1]]),col)} // plan [x,z]
  geo(){const g=new THREE.BufferGeometry(),n=this.p.length;
    g.setAttribute('position',new THREE.BufferAttribute(new Float32Array(this.p),3));
    const N=new Int8Array(n),C=new Uint8Array(n);for(let i=0;i<n;i++){N[i]=this.n[i]*127;C[i]=Math.max(0,Math.min(255,this.c[i]*255+.5))}
    g.setAttribute('normal',new THREE.BufferAttribute(N,3,true));g.setAttribute('color',new THREE.BufferAttribute(C,3,true));
    g.computeBoundingBox();g.computeBoundingSphere();this.p=this.n=this.c=null;return g}
  centered(){const g=this.geo(),c=g.boundingBox.getCenter(new THREE.Vector3());g.translate(-c.x,-c.y,-c.z);g.userData.c=c;return g}
}

const mir=(half)=>[...half,...half.slice().reverse().map(p=>[-p[0],p[1]])];

/* ---------------- M1 Abrams ---------------- */
export const TRACK=[[-2.45,.04],[2.55,.04],[3.28,.36],[3.52,.62],[3.38,.88],[3.08,.98],[-3.08,.98],[-3.42,.87],[-3.52,.62],[-3.3,.34]];
export function buildAbrams(){
  const T=0xb79c6e,D=0x927b55,K=0x24211e,G=0x4c5038,S=0x6b6047;
  const H=new GB();
  H.px([[-3.1,.5],[3.3,.5],[3.75,.8],[3.75,1.05],[-3.85,1.05],[-3.9,.92]],-1.1,1.1,D);
  H.px([[-3.92,.98],[-3.87,1.08],[-1.95,1.36],[3.8,1.42],[3.8,1.0]],-1.78,1.78,T);
  H.px([[1.25,1.4],[1.5,1.57],[3.66,1.57],[3.8,1.4]],-1.46,1.46,T);
  for(let i=0;i<9;i++)for(const s of[-1,1])H.box(1.1,.035,.1,i%2?D:S,s*.72,1.59,1.78+i*.2);
  H.box(.12,.05,2,D,0,1.59,2.55);
  // rear exhaust louvres, lights, shackles
  H.box(2.5,.46,.04,K,0,1.2,3.81);for(let i=0;i<6;i++)H.box(2.46,.035,.09,D,0,1.02+i*.075,3.85,.5);
  H.box(.06,.5,.1,T,-.42,1.2,3.86);H.box(.06,.5,.1,T,.42,1.2,3.86);
  for(const s of[-1,1]){H.box(.3,.16,.08,D,s*1.5,1.24,3.84);H.box(.12,.08,.04,0xb02a18,s*1.5,1.25,3.89);
    H.box(.16,.2,.2,K,s*.85,.72,3.8);H.limb(s*.85,.62,3.95,s*.85,.82,3.95,.05,.05,K,6);
    H.box(.66,.4,.05,K,s*1.44,.86,3.86);                                   // mud flaps
    H.box(.26,.15,.2,D,s*1.25,1.22,-3.2);H.limb(s*1.25,1.24,-3.3,s*1.25,1.24,-3.36,.06,.06,0xf4ecd0,8); // headlights
    H.box(.14,.14,.2,K,s*.7,.98,-3.95);
    for(let i=0;i<7;i++){const z=-3.12+i*1.0;H.box(.055,i==6?.4:.66,.96,i%3==1?D:T,s*1.83,i==6?1.12:.99,z);
      H.box(.04,.05,.05,K,s*1.87,1.22,z-.3);H.box(.04,.05,.05,K,s*1.87,1.22,z+.3)}
    H.box(.12,.05,7,D,s*1.75,1.36,0);
    H.limb(s*1.55,1.45,1.7,s*1.55,1.45,3.4,.025,.025,K,6);              // tow cable
  }
  H.limb(0,1.34,-2.05,0,1.42,-2.05,.34,.3,D,12);for(const a of[-.2,0,.2])H.box(.16,.08,.06,K,a,1.42,-2.35);
  // turret (origin on turret ring)
  const U=new GB();
  U.limb(0,-.08,0,0,.06,0,1.15,1.15,K,20);
  U.py(mir([[.58,-2.2],[1.7,-1.02],[1.7,1.3],[1.52,2.5]]),.04,mir([[.5,-1.72],[1.42,-.72],[1.42,1.25],[1.34,2.44]]),.84,T);
  U.box(2.3,.05,.95,D,0,.86,1.85);U.box(.03,.07,.95,K,0,.87,1.85);U.box(.03,.07,.95,K,.58,.87,1.85);U.box(.03,.07,.95,K,-.58,.87,1.85);
  U.py([[.42,-1.35],[1.02,-1.2],[1.02,-.5],[.42,-.5]],.82,[[.46,-1.2],[.98,-1.08],[.98,-.5],[.46,-.5]],1.18,T); // gunner sight
  U.box(.4,.2,.05,0x243a44,.72,1.02,-1.27,.25,-.24);
  U.limb(-.72,.82,-.72,-.72,1.18,-.72,.2,.18,D,12);U.box(.26,.16,.1,0x243a44,-.72,1.08,-.88);                  // CITV
  U.limb(.62,.82,.35,.62,.98,.35,.5,.46,D,16);for(let i=0;i<8;i++){const a=i*Math.PI/4;U.box(.17,.09,.05,0x20343c,.62+Math.cos(a)*.44,.97,.35+Math.sin(a)*.44,0,-a+Math.PI/2)}
  U.limb(-.62,.82,.35,-.62,.92,.35,.44,.42,D,16);U.limb(-.62,.92,.35,-.62,.97,.35,.36,.34,T,14);U.box(.1,.05,.3,K,-.62,1.0,.4);
  U.limb(-.62,.95,-.1,-.62,1.2,-.14,.03,.03,K,6);U.box(.08,.12,.5,K,-.62,1.24,-.25);U.limb(-.62,1.25,-.5,-.62,1.25,-1.05,.02,.018,K,6); // loader M240
  for(const s of[-1,1]){
    U.box(.2,.4,1.25,T,s*1.67,.42,.45,0,0,s*.33);U.box(.22,.05,1.28,D,s*1.62,.63,.45,0,0,s*.33);
    U.box(.03,.3,.5,D,s*1.76,.4,-.45,0,0,s*.33);for(let i=0;i<4;i++)U.box(.03,.03,.48,K,s*1.78,.31+i*.065,-.45,0,0,s*.33);
    for(let i=0;i<6;i++){const a=(i%3)*.16,b=(i/3|0)*.17;U.limb(s*(1.5+a*.35),.4+b,-1.12+a*1.1,s*(1.68+a*.35),.52+b,-1.38+a*1.1,.055,.055,K,8)}
    U.limb(s*1.2,.84,2.25,s*1.2,1.05,2.25,.05,.04,K,8);U.limb(s*1.2,1.05,2.25,s*1.28,3.3,2.55,.014,.006,K,4);
  }
  // bustle rack with crew stowage
  for(const y of[.18,.46,.74]){U.limb(-1.5,y,3.12,1.5,y,3.12,.022,.022,S,5);for(const s of[-1,1])U.limb(s*1.5,y,2.5,s*1.5,y,3.12,.022,.022,S,5)}
  for(let i=0;i<8;i++)U.limb(-1.5+i*3/7,.16,3.12,-1.5+i*3/7,.76,3.12,.016,.016,S,4);
  U.box(3,.03,.62,D,0,.16,2.8);
  U.limb(-1.35,.38,2.8,-.3,.38,2.8,.2,.19,G,10);U.limb(-1.2,.7,2.76,-.45,.68,2.8,.15,.15,0x7b6a4a,10);U.box(.62,.44,.44,G,.12,.4,2.8);U.box(.5,.05,.46,0x3b3f2c,.12,.64,2.8);
  U.box(.5,.36,.42,0x75603c,.78,.36,2.8,0,.1);U.limb(1.12,.32,2.8,1.42,.32,2.8,.17,.17,0x565b45,10);U.box(.34,.4,.2,0x3d4a35,1.25,.62,2.84,0,0,.1);
  // wind sensor
  U.limb(0,.84,2.3,0,1.35,2.3,.018,.014,K,5);U.ball(.05,K,0,1.36,2.3);
  // mantlet + barrel
  const M=new GB();M.loft([[-.52,-.32,.1],[.52,-.32,.1],[.52,.32,.1],[-.52,.32,.1]],[[-.24,-.2,-.6],[.24,-.2,-.6],[.24,.2,-.6],[-.24,.2,-.6]],T);
  M.box(.09,.07,.1,K,.33,.05,-.3);
  const B=new GB(),L=(a,b,r1,r2,c,n=14)=>B.limb(0,0,a,0,0,b,r1,r2,c,n);
  L(-.5,-1.1,.15,.135,D);L(-1.1,-2.3,.125,.12,T);L(-1.62,-1.68,.132,.132,D);L(-2.3,-2.42,.12,.175,D);L(-2.42,-3.05,.178,.178,T);L(-3.05,-3.17,.175,.115,D);
  L(-3.17,-4.95,.112,.1,T);L(-3.9,-3.96,.115,.115,D);L(-4.5,-4.56,.112,.112,D);L(-4.95,-5.1,.112,.112,K);L(-5.1,-5.105,.07,.07,0x050505);B.box(.09,.08,.14,K,0,.13,-4.98);
  // remote weapon station: yaw base + tilting M2
  const W=new GB();W.limb(0,0,0,0,.12,0,.26,.22,K,14);W.box(.12,.34,.26,D,-.2,.28,0);W.box(.12,.34,.26,D,.2,.28,0);
  const Q=new GB();Q.box(.17,.2,.78,K,0,0,0);Q.box(.19,.05,.4,0x3a3630,0,.11,.05);Q.limb(0,0,-.38,0,0,-.75,.055,.05,0x35322c,10);
  for(let i=0;i<4;i++)Q.box(.13,.02,.03,0x151311,0,0,-.44-i*.08);
  Q.limb(0,0,-.75,0,0,-1.5,.028,.025,K,8);Q.limb(0,0,-1.5,0,0,-1.62,.045,.045,K,8);
  Q.box(.26,.3,.42,G,-.36,-.02,.05);Q.box(.12,.05,.1,0x8c7434,-.17,.06,-.02);Q.box(.24,.26,.36,D,.38,.04,-.02);Q.box(.16,.16,.02,0x2b5666,.38,.05,-.21);
  Q.box(.06,.12,.12,K,-.06,-.05,.44);Q.box(.06,.12,.12,K,.06,-.05,.44);
  const link=new GB();link.box(.62,.06,.13,0x2b2825,0,0,0);link.box(.2,.05,.1,0x171513,-.16,-.045,0);link.box(.2,.05,.1,0x171513,.16,-.045,0);link.box(.05,.1,.06,0x3a3630,0,.06,0);
  const wh=new GB();wh.limb(-.24,0,0,.24,0,0,.32,.32,K,16);wh.limb(-.26,0,0,.26,0,0,.22,.22,D,12);for(let i=0;i<6;i++)wh.box(.56,.05,.05,K,0,Math.cos(i*1.047)*.14,Math.sin(i*1.047)*.14);
  return {hull:H.geo(),turret:U.geo(),mantlet:M.geo(),barrel:B.geo(),mgBase:W.geo(),mg:Q.geo(),link:link.geo(),wheel:wh.geo()};
}

/* ---------------- T-72 style enemy, built in pieces so it can come apart ---------------- */
export function buildT72(heavy){
  const T=heavy?0x3b3d38:0x4c5636,D=heavy?0x2b2d2a:0x363e28,K=0x1b1a18,E=heavy?0x4a4038:0x59623f;
  const P={};
  let g=new GB();
  g.px([[-3.4,.75],[-2.6,.42],[0,.42],[0,1.18],[-1.9,1.18]],-1.05,1.05,D);g.px([[-3.42,.8],[-3.38,.88],[-1.75,1.24],[0,1.24],[0,.85],[-3.2,.7]],-1.72,1.72,T);
  for(let r=0;r<3;r++)for(let i=0;i<7;i++)g.box(.36,.09,.36,E,-1.2+i*.4,.96+r*.115,-3.02+r*.45,.215);
  for(const s of[-1,1]){g.box(.22,.16,.16,K,s*1.35,1.08,-3.02);g.limb(s*1.35,1.1,-3.1,s*1.35,1.1,-3.13,.06,.06,0xfff0c0,8);g.limb(s*.6,.75,-3.4,s*.6,.75,-3.5,.05,.05,K,6)}
  g.box(1.8,.12,.05,D,0,1.12,-2.2,-.4);P.hullF=g;
  g=new GB();
  g.px([[0,.42],[2.9,.42],[3.25,.75],[3.2,1.18],[0,1.18]],-1.05,1.05,D);g.px([[0,.85],[0,1.24],[3.25,1.3],[3.3,.95]],-1.72,1.72,T);
  for(let i=0;i<6;i++)g.box(1.9,.05,.12,K,0,1.32,1.7+i*.22);
  for(const s of[-1,1])g.limb(s*.15,1.25,3.45,s*1.35,1.25,3.45,.24,.24,D,12);g.limb(-1.3,.95,3.42,1.3,.95,3.42,.12,.12,0x4a3a28,8);P.hullR=g;
  for(const s of[-1,1]){
    g=new GB();for(let i=0;i<5;i++)g.box(.06,.5,1.2,i%2?D:T,s*1.76,1.0,-2.5+i*1.24);if(heavy)for(let i=0;i<8;i++)g.box(.12,.34,.36,E,s*1.83,1.02,-2.9+i*.42);
    P[s<0?'skL':'skR']=g;
    g=new GB();const n=44;let tot=0;const TR=TRACK.map(p=>[p[0]*.93,p[1]*.95]);const seg=TR.map((p,i)=>{const q=TR[(i+1)%TR.length],l=Math.hypot(q[0]-p[0],q[1]-p[1]);tot+=l;return l});
    for(let i=0;i<n;i++){let d=i/n*tot,k=0;while(d>seg[k])d-=seg[k++];const p=TR[k],q=TR[(k+1)%TR.length],f=d/seg[k],a=Math.atan2(q[1]-p[1],q[0]-p[0]);
      g.box(.54,.08,tot/n*.86,i%2?0x2c2926:K,s*1.38,p[1]+(q[1]-p[1])*f,p[0]+(q[0]-p[0])*f,-a)}
    P[s<0?'trL':'trR']=g;
    for(let i=0;i<6;i++){g=new GB();g.limb(s*1.14,.44,-2.35+i*.92,s*1.58,.44,-2.35+i*.92,.37,.37,K,14);g.limb(s*1.1,.44,-2.35+i*.92,s*1.62,.44,-2.35+i*.92,.24,.22,D,10);P['w'+(s<0?'l':'r')+i]=g}
  }
  // cast turret: stacked elliptical rings
  g=new GB();const ring=(rx,rz,z0,n=16)=>Array.from({length:n},(_,i)=>{const a=i/n*Math.PI*2;return[Math.cos(a)*rx,Math.sin(a)*rz+z0]});
  g.py(ring(1.25,1.35,-.1),0,ring(1.42,1.52,-.12),.22,D);g.py(ring(1.42,1.52,-.12),.22,ring(1.2,1.3,-.05),.52,T);g.py(ring(1.2,1.3,-.05),.52,ring(.75,.85,.1),.72,T);
  for(let i=0;i<11;i++){const a=-Math.PI/2+(i-5)*.235;if(i==5)continue;for(let r=0;r<2;r++)g.box(.33,.2,.16,E,Math.cos(a)*(1.5-r*.2),.26+r*.21,Math.sin(a)*(1.6-r*.22)-.1,0,-a+Math.PI/2)}
  g.limb(.5,.68,.2,.5,.9,.2,.34,.3,D,12);g.limb(-.5,.66,.2,-.5,.76,.2,.32,.3,D,12);
  g.box(.1,.12,.7,K,.5,1.02,-.05);g.limb(.5,1.03,-.4,.5,1.05,-1.2,.025,.02,K,6);                                   // NSVT
  g.box(.3,.26,.2,K,-.62,.58,-1.25);g.box(.22,.18,.03,0x641a12,-.62,.58,-1.36);                                       // IR lamp
  for(const s of[-1,1]){g.box(.35,.34,1,D,s*1.32,.36,.75,0,s*.3);for(let i=0;i<4;i++)g.limb(s*(1.28+i*.05),.42,-.5+i*.17,s*(1.45+i*.05),.56,-.78+i*.17,.05,.05,K,6)}
  g.box(1.5,.36,.4,D,0,.36,1.5);g.limb(-1,.5,1.3,-1.05,2.7,1.5,.014,.007,K,4);if(heavy){for(let i=0;i<5;i++)g.box(.4,.3,.12,E,-1+i*.5,.4,1.75)}
  P.turret=g;
  g=new GB();g.limb(.5,.92,.2,.5,.97,.2,.3,.28,T,12);P.hatch=g;
  g=new GB();g.box(.5,.42,.4,D,0,0,-1.4);const L=(a,b,r1,r2,c)=>g.limb(0,0,a,0,0,b,r1,r2,c,12);
  L(-1.5,-3.2,.13,.11,T);L(-2.2,-2.28,.13,.13,D);L(-3.2,-3.8,.155,.155,D);L(-3.8,-5.4,.1,.09,T);L(-4.5,-4.56,.11,.11,D);L(-5.4,-5.5,.1,.1,K);P.barrel=g;
  const out={};for(const k in P)out[k]=P[k].centered();return out;
}

/* ---------------- soldiers ---------------- */
export function buildSoldier({kneel=false,rpg=false,v=0}){
  const U=[0x4a4f3a,0x5a5240,0x42473d][v%3],V=[0x2f3327,0x3a3427,0x292c28][v%3],SK=0x8a6248,K=0x181716,B=0x2b231b,g=new GB();
  const y=kneel?-.44:0,hy=.94+y;
  if(kneel){
    g.limb(-.11,hy,0,-.14,.5,.34,.095,.075,U);g.limb(-.14,.5,.34,-.13,.1,.3,.075,.055,U);g.box(.11,.1,.28,B,-.13,.05,.35);g.box(.14,.13,.06,V,-.14,.5,.42);
    g.limb(.11,hy,0,.14,.1,.1,.095,.075,U);g.limb(.14,.1,.1,.14,.09,-.34,.07,.055,U);g.box(.11,.24,.1,B,.14,.11,-.42);
  }else{
    g.limb(-.11,hy,0,-.16,.5,.16,.095,.075,U);g.limb(-.16,.5,.16,-.15,.1,.12,.075,.055,U);g.box(.11,.1,.28,B,-.15,.05,.17);g.box(.14,.14,.06,V,-.16,.5,.23);
    g.limb(.11,hy,0,.19,.5,-.04,.095,.075,U);g.limb(.19,.5,-.04,.21,.1,-.2,.075,.055,U);g.box(.11,.1,.28,B,.22,.05,-.15,0,.4);g.box(.14,.14,.06,V,.19,.5,.04);
  }
  const L=8,rg=(w,d,z)=>Array.from({length:L},(_,i)=>{const a=(i+.5)/L*Math.PI*2;return[Math.cos(a)*w,Math.sin(a)*d+z]});
  g.py(rg(.17,.12,0),hy-.06,rg(.18,.13,.01),hy+.16,U);g.py(rg(.18,.13,.01),hy+.16,rg(.23,.15,.05),hy+.52,U);
  g.py(rg(.215,.17,.03),hy+.13,rg(.235,.185,.06),hy+.47,V);                                      // plate carrier
  for(let i=0;i<3;i++)g.box(.1,.15,.07,K,-.12+i*.12,hy+.2,.21);g.box(.3,.36,.16,V,0,hy+.32,-.17); // mags, pack
  g.box(.36,.05,.28,K,0,hy+.07,.01);g.box(.12,.14,.09,V,.2,hy+.02,-.04);
  const hx=rpg?-.05:.05,hz=.11,top=hy+.72;
  g.limb(0,hy+.5,.05,hx*.6,hy+.62,.08,.06,.055,SK);g.ball(.1,SK,hx,top,hz,.88,1.1,1);g.ball(.135,V,hx,top+.055,hz-.015,.95,.82,1.1);g.box(.2,.025,.08,V,hx,top+.035,hz+.13);
  g.box(.17,.055,.05,K,hx,top+.01,hz+.09);g.box(.05,.06,.14,K,hx-.12,top-.01,hz);
  const sh=hy+.47,arm=(s,ex,ey,ez,ax,ay,az)=>{g.ball(.08,U,s*.22,sh,.05);g.limb(s*.22,sh,.05,ex,ey,ez,.065,.055,U);g.limb(ex,ey,ez,ax,ay,az,.055,.04,U);g.ball(.045,K,ax,ay,az)};
  if(rpg){
    const ty=sh+.13,tx=.2;arm(1,.34,sh-.2,.22,tx,ty-.12,.22);arm(-1,-.14,sh-.17,.34,tx-.03,ty-.11,.42);
    const l=(a,b,r1,r2,c)=>g.limb(tx,ty,a,tx,ty,b,r1,r2,c,10);
    l(-.72,-.55,.085,.045,K);l(-.55,.6,.045,.045,0x3a3a30);l(-.15,.2,.055,.055,0x6a4726);l(.6,.68,.045,.09,0x55603a);l(.68,.86,.09,.085,0x55603a);l(.86,1.06,.085,.012,0x4a5432);
    g.box(.03,.12,.04,K,tx,ty-.09,.24);g.box(.03,.12,.04,K,tx,ty-.09,.42);g.box(.05,.1,.12,K,tx-.07,ty+.07,.3);
  }else{
    const ry=sh+.05,rx=.1;arm(1,.33,sh-.2,.16,rx,ry-.07,.33);arm(-1,-.12,sh-.18,.36,rx-.02,ry-.03,.62);
    g.box(.045,.09,.36,K,rx,ry,.38);g.box(.04,.1,.2,0x3a2a1c,rx,ry-.02,.12);g.box(.05,.06,.26,0x33302a,rx,ry+.005,.66);g.limb(rx,ry+.01,.78,rx,ry+.01,1.05,.014,.014,K,6);
    g.box(.035,.18,.07,K,rx,ry-.13,.45,-.25);g.box(.035,.055,.13,K,rx,ry+.075,.36);
  }
  const geo=g.geo();geo.userData={head:top,top:top+.17,muzzle:rpg?[.2,sh+.13,1.05]:[.1,sh+.06,1.08]};return geo;
}

/* ---------------- props: write into a shared GB, push colliders ---------------- */
export function jersey(g,bx,x,z,ry,c=0x8d8a82){
  const w=1.55,pr=[[-.32,0],[-.32,.1],[-.13,.42],[-.1,.98],[.1,.98],[.13,.42],[.32,.1],[.32,0]];
  // concave profile split in two convex lofts
  const cs=Math.cos(ry),sn=Math.sin(ry),R=(px,py,pz)=>[x+px*cs+pz*sn,py,z-px*sn+pz*cs];
  const lo=[[-.34,0],[-.34,.14],[-.15,.42],[.15,.42],[.34,.14],[.34,0]],hi=[[-.15,.42],[-.1,.98],[.1,.98],[.15,.42]];
  for(const p of[lo,hi])g.loft(p.map(q=>R(-w,q[1],q[0])),p.map(q=>R(w,q[1],q[0])),c);
  const ex=Math.abs(cs)*w+Math.abs(sn)*.2,ez=Math.abs(sn)*w+Math.abs(cs)*.2;bx.push([x-ex,0,z-ez,x+ex,.95,z+ez]);
}
export function sandbags(g,bx,x,z,r,w=1.6,rows=5){
  for(let j=0;j<rows;j++){const n=Math.round(w*2/.52);for(let i=0;i<n;i++){const u=-w+(i+.5+(j%2?.4:0))*.52;if(u>w)continue;
    g.ball(.3,[0x8c7a57,0x7f6f50,0x968462][i*7%3+0|0],x+u,.13+j*.19,z+Math.pow(u/w,2)*.45+(r()-.5)*.05,.98,.42,.62,1)}}
  bx.push([x-w,0,z-.2,x+w,rows*.19,z+.5]);
}
export function twall(g,bx,x,z,ry){const c=0x9a968c;g.box(1.5,2.6,.22,c,x,1.4,z,0,ry);g.box(1.5,.25,.9,c,x,.12,z,0,ry);g.box(1.2,.3,.03,0x7a4030,x,2.1,z+.12,0,ry);bx.push([x-.75,0,z-.15,x+.75,2.7,z+.15])}
export function hesco(g,bx,x,z,n=2){for(let i=0;i<n;i++){const u=x+(i-(n-1)/2)*1.15;g.box(1.1,1.05,1.0,0x8a7a5c,u,.52,z);for(let k=0;k<4;k++){g.box(.03,1.08,.03,0x4b4a45,u-.52+k*.35,.53,z+.51);}g.box(1.1,.03,.03,0x4b4a45,u,.35,z+.51);g.box(1.1,.03,.03,0x4b4a45,u,.75,z+.51);g.ball(.55,0x7c6c50,u,1.02,z,.95,.22,.85)}bx.push([x-n*.57,0,z-.5,x+n*.57,1.05,z+.5])}
export function car(g,bx,x,z,ry,burnt,r){
  const c=burnt?0x2d2623:r.pick([0x5f6e78,0x7d3a2e,0x9c988c,0x3f5148]),K=0x161514,G=burnt?0x100f0e:0x26343a;
  const cs=Math.cos(ry),sn=Math.sin(ry),W=(a)=>a.map(p=>[x+p[0]*cs+p[2]*sn,p[1],z-p[0]*sn+p[2]*cs]);
  const lf=(p,x0,x1,q,c)=>g.loft(W(p.map(t=>[x0,t[1],t[0]])),W(q.map(t=>[x1,t[1],t[0]])),c);
  const b=[[-2.1,.32],[-2.15,.62],[-1.0,.86],[2.0,.88],[2.15,.6],[2.1,.32]];lf(b,-.84,.84,b,c);
  const cab=(e)=>[[-.95+e,.86],[-.35+e*.6,1.36],[1.05-e*.4,1.38],[1.75-e,.88]];lf(cab(0),-.72,.72,cab(0),G);
  g.loft(W([[-.62,1.36,-.32],[.62,1.36,-.32],[.62,1.38,1.0],[-.62,1.38,1.0]]),W([[-.6,1.42,-.25],[.6,1.42,-.25],[.6,1.43,.95],[-.6,1.43,.95]]),c);
  for(const s of[-1,1]){for(const q of[-1.35,1.35]){const p=W([[s*.62,.3,q],[s*.86,.3,q]]);g.limb(...p[0],...p[1],.3,.3,K,12)}
    const p=W([[s*.71,.86,.35],[s*.63,1.4,.35]]);g.limb(...p[0],...p[1],.04,.04,c,5);const h=W([[s*.6,.62,2.16],[s*.6,.62,2.1]]);g.ball(.1,burnt?K:0xe8e2cc,...h[0],1.2,.7,.5)}
  const e=1+Math.abs(sn)*1.1,f=2.1-Math.abs(sn);bx.push([x-e*.9,0,z-f,x+e*.9,1.3,z+f]);
}
export function hedgehog(g,x,z,r){for(const a of[[1,1,.2],[-1,1,.4],[.2,1,-1]]){const s=.78;g.limb(x-a[0]*s,.02,z-a[2]*s,x+a[0]*s,1.35*a[1],z+a[2]*s,.09,.09,0x4c3a2e,4)}}
export function rubble(g,x,z,w,n,r,c=0x857f75){for(let i=0;i<n;i++){const a=r()*6.28,d=r()*w,s=.12+r()*.42*(1-d/w*.6);if(r()<.35)g.box(s*2.4,s*.5,s*1.5,i%3?c:0x6f5144,x+Math.cos(a)*d,s*.5+(1-d/w)*w*.16*r(),z+Math.sin(a)*d,r()-.5,r()*6,r()-.5);else g.rock(s,i%4?c:0x6b655c,x+Math.cos(a)*d,s*.3+(1-d/w)*w*.16*r(),z+Math.sin(a)*d,r)}
  g.ball(w*.75,0x6e675c,x,0,z,1,.22,1,1)}
export function lamp(g,x,z,s,r){const t=(r()-.5)*.22;g.limb(x,0,z,x+t*5,6.4,z,.1,.06,0x45453f,8);g.limb(x+t*5,6.35,z,x+t*5-s*1.7,6.6,z,.05,.04,0x45453f,6);g.box(.55,.1,.22,0x2c2c29,x+t*5-s*1.8,6.58,z)}
export function deadTree(g,x,z,r){const c=0x2e2721,b=(ax,ay,az,l,w,d,ang,tilt)=>{const bx=ax+Math.cos(ang)*Math.sin(tilt)*l,by=ay+Math.cos(tilt)*l,bz=az+Math.sin(ang)*Math.sin(tilt)*l;g.limb(ax,ay,az,bx,by,bz,w,w*.62,c,5);if(d>0)for(let i=0;i<2+(d>1);i++)b(bx,by,bz,l*r.r(.5,.75),w*.6,d-1,r()*6.28,tilt+r.r(.2,.7))};b(x,0,z,r.r(1.8,2.6),.18,3,r()*6,.08)}

/* Building: street facade + end wall facing the player have real window openings. */
export function building(g,bx,spots,o){
  const {side:s,x0,z0,L,dp,fl,r,gap}=o,FH=3.2,TH=.34,col=r.pick([0x9b9080,0x8d8c86,0xa08468,0x7f8387,0x94806c]),trim=r.pick([0xb0a797,0x6e6860]),dark=0x1d1a17;
  const wall=(axis,fix,out,u0,len,y,n,ruin,f)=>{
    const cell=len/n,ow=Math.min(1.55,cell*.6);
    const put=(u,yc,uw,h,c=col,off=0,th=TH,solid=true)=>{if(axis=='x')g.box(th,h,uw,c,fix+out*off,yc,u);else g.box(uw,h,th,c,u,yc,fix+out*off);
      if(solid)bx.push(axis=='x'?[fix-TH/2,yc-h/2,u-uw/2,fix+TH/2,yc+h/2,u+uw/2]:[u-uw/2,yc-h/2,fix-TH/2,u+uw/2,yc+h/2,fix+TH/2])};
    if(ruin){for(let i=0;i<n*2;i++){const h=r.r(.2,2.6)*(i/(n*2)<.5?1:.6);put(u0+(i+.5)*cell/2,y+h/2,cell/2,h)}return}
    put(u0+len/2,y+.475,len,.95);put(u0+len/2,y+2.77,len,.86);
    for(let i=0;i<=n;i++){const e=(i==0||i==n)?(cell-ow)/2:(cell-ow),u=i==0?u0+e/2:i==n?u0+len-e/2:u0+i*cell;put(u,y+1.645,e,1.39)}
    put(u0+len/2,y+3.12,len+.1,.14,trim,.1,TH,false);
    for(let i=0;i<n;i++){const u=u0+(i+.5)*cell,q=r();
      put(u,y+.97,ow+.2,.09,trim,.12,TH,false);
      if(r()<.2)put(u,y+2.72,ow*r.r(.8,1.1),.62,0x5d564c,.012+r()*.01,TH,false);                 // soot
      if(q<.2){put(u,y+1.64,ow,1.4,0x33302b,-.1,.05);for(let k=0;k<3;k++)put(u,y+1.25+k*.4,ow+.15,.16,0x6b563c,.19,.04,false)}
      else{ if(q<.55){put(u-ow/2+.04,y+1.64,.07,1.38,0x4a4138,0,.1,false);put(u+ow/2-.04,y+1.64,.07,1.38,0x4a4138,0,.1,false);put(u,y+2.3,ow,.07,0x4a4138,0,.1,false)}
        if(axis=='z')spots.push({x:u,y,z:fix-.42,side:s,f,gap,used:false})}
    }};
  const inner=s*x0,outer=s*(x0+dp),xa=Math.min(inner,outer),ruinTop=r()<.6,nz=Math.max(2,Math.round(L/2.9)),nx=Math.max(2,Math.round(dp/2.9));
  for(let f=0;f<fl;f++){const y=f*FH,ru=ruinTop&&f==fl-1;
    wall('x',inner,-s,z0-L,L,y,nz,ru,f);wall('z',z0,1,xa,dp,y,nx,ru,f);
    if(!ru){g.box(TH,FH,L,dark,outer,y+FH/2,z0-L/2);g.box(dp,FH,TH,col,xa+dp/2,y+FH/2,z0-L);bx.push([xa,y,z0-L-.2,xa+dp,y+FH,z0-L+.2]);
      g.box(.15,FH,L*.9,dark,s*(x0+3.4),y+FH/2,z0-L/2);g.box(dp*.9,FH,.15,0xb08c5c,xa+dp/2,y+FH/2,z0-3.2)}
    g.box(dp-.3,.2,L-.3,f?0x2f2a26:0x3a342d,xa+dp/2,y-.02+(f?0:.05),z0-L/2)}
  const ty=(ruinTop?fl-1:fl)*FH;g.box(dp+.2,.22,L+.2,0x6d675e,xa+dp/2,ty,z0-L/2);
  if(!ruinTop){for(const q of[[dp+.3,.5,.22,xa+dp/2,z0],[dp+.3,.5,.22,xa+dp/2,z0-L],[.22,.5,L+.3,inner,z0-L/2]])g.box(q[0],q[1],q[2],trim,q[3],ty+.3,q[4]);
    g.box(1.3,.9,1.1,0x77766f,xa+dp*.4,ty+.55,z0-L*.3);g.limb(xa+dp*.6,ty,z0-2,xa+dp*.6,ty+3,z0-2,.04,.02,0x333,5);if(r()<.5){g.limb(xa+dp*.6,ty+.8,z0-L*.6,xa+dp*.6,ty+2.3,z0-L*.6,.8,.8,0x5b5148,12)}}
  else{for(let i=0;i<10;i++)g.rock(r.r(.2,.5),col,xa+r()*dp,ty+.25,z0-r()*L,r);for(let i=0;i<6;i++){const x=xa+r()*dp,z=z0-r()*L;g.limb(x,ty,z,x+r()-.5,ty+r.r(.8,1.8),z+r()-.5,.025,.02,0x4d3528,4)}
    rubble(g,inner-s*1.2,z0-r()*L,2.2,16,r,col)}
  g.box(.5,.12,L,0x7b776e,inner-s*.4,.06,z0-L/2);
}
