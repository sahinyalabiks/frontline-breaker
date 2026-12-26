// Particles, debris, decals, shockwaves, lights and synthesised audio.
import * as THREE from 'three';
export const R=(a=1,b)=>b===undefined?Math.random()*a:a+Math.random()*(b-a);

/* 2x2 atlas: 0 smoke, 1 glow, 2 fire, 3 star flash */
function atlas(){
  const S=256,c=document.createElement('canvas');c.width=c.height=S*2;const x=c.getContext('2d');
  const puff=(ox,oy,n,rad,soft,shade)=>{for(let i=0;i<n;i++){const a=Math.random()*6.28,d=Math.sqrt(Math.random())*rad,r=S*R(.07,.17),px=ox+S/2+Math.cos(a)*d*S,py=oy+S/2+Math.sin(a)*d*S;
    const l=shade?Math.round(255*(.62+.38*(1-(py-oy)/S)+R(-.1,.06))):255;const g=x.createRadialGradient(px,py,0,px,py,r);const k=Math.min(255,l);
    g.addColorStop(0,`rgba(${k},${k},${k},${soft})`);g.addColorStop(1,`rgba(${k},${k},${k},0)`);x.fillStyle=g;x.fillRect(px-r,py-r,r*2,r*2)}};
  x.save();x.beginPath();x.rect(0,0,S,S);x.clip();puff(0,0,130,.3,.2,true);x.restore();
  let g=x.createRadialGradient(S*1.5,S/2,0,S*1.5,S/2,S*.49);g.addColorStop(0,'rgba(255,255,255,1)');g.addColorStop(.18,'rgba(255,255,255,.75)');g.addColorStop(.45,'rgba(255,255,255,.2)');g.addColorStop(1,'rgba(255,255,255,0)');x.fillStyle=g;x.fillRect(S,0,S,S);
  x.save();x.beginPath();x.rect(0,S,S,S);x.clip();puff(0,S,70,.27,.42,false);x.globalCompositeOperation='destination-out';for(let i=0;i<26;i++){const a=R(6.28),d=R(.16,.42),px=S/2+Math.cos(a)*d*S,py=S*1.5+Math.sin(a)*d*S,r=S*R(.03,.09);g=x.createRadialGradient(px,py,0,px,py,r);g.addColorStop(0,'rgba(0,0,0,.6)');g.addColorStop(1,'rgba(0,0,0,0)');x.fillStyle=g;x.fillRect(px-r,py-r,r*2,r*2)}x.restore();
  x.save();x.translate(S*1.5,S*1.5);for(let i=0;i<9;i++){const a=i/9*6.28+R(.4),l=S*R(.25,.47),w=S*R(.03,.07);x.save();x.rotate(a);g=x.createLinearGradient(0,0,l,0);g.addColorStop(0,'rgba(255,255,255,.95)');g.addColorStop(1,'rgba(255,255,255,0)');x.fillStyle=g;x.beginPath();x.moveTo(0,-w);x.lineTo(l,0);x.lineTo(0,w);x.fill();x.restore()}
  g=x.createRadialGradient(0,0,0,0,0,S*.2);g.addColorStop(0,'rgba(255,255,255,1)');g.addColorStop(1,'rgba(255,255,255,0)');x.fillStyle=g;x.fillRect(-S/2,-S/2,S,S);x.restore();
  const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.NoColorSpace;t.premultiplyAlpha=true;t.generateMipmaps=true;t.minFilter=THREE.LinearMipmapLinearFilter;return t}

export class FX{
  constructor(scene,cam,fog){
    this.scene=scene;this.cam=cam;const N=this.N=1100;
    // one premultiplied pool: `add` 0 = smoke (alpha), 1 = fire/glow (additive)
    const g=new THREE.InstancedBufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(new Float32Array([-1,-1,0,1,-1,0,1,1,0,-1,1,0]),3));g.setIndex([0,1,2,0,2,3]);
    const at=(n,s)=>{const a=new THREE.InstancedBufferAttribute(new Float32Array(N*s),s);a.setUsage(THREE.DynamicDrawUsage);g.setAttribute(n,a);return a};
    this.aP=at('iP',3);this.aV=at('iV',3);this.aD=at('iD',4);this.aC=at('iC',4);
    const m=new THREE.ShaderMaterial({transparent:true,depthWrite:false,blending:THREE.CustomBlending,blendEquation:THREE.AddEquation,blendSrc:THREE.OneFactor,blendDst:THREE.OneMinusSrcAlphaFactor,
      uniforms:{t:{value:atlas()},fc:{value:new THREE.Vector3(...fog.rgb)},fr:{value:new THREE.Vector2(fog.near,fog.far)}},
      vertexShader:`attribute vec3 iP,iV;attribute vec4 iD,iC;varying vec2 u;varying vec4 c;varying float ad,fz;
      void main(){vec4 v=viewMatrix*vec4(iP,1.);vec2 q=position.xy;vec3 a=(viewMatrix*vec4(iV,0.)).xyz;float al=dot(iV,iV);
        if(al>1e-6){vec3 pr=cross(a,v.xyz);pr=normalize(pr+1e-5);v.xyz+=a*q.y+pr*q.x*iD.x;}
        else{float s=sin(iD.y),k=cos(iD.y);v.xy+=vec2(q.x*k-q.y*s,q.x*s+q.y*k)*iD.x;}
        float f=floor(iD.z+.5);u=(q*.49+.5+vec2(mod(f,2.),1.-floor(f/2.)))*.5;c=iC;ad=iD.w;fz=-v.z;gl_Position=projectionMatrix*v;}`,
      fragmentShader:`uniform sampler2D t;uniform vec3 fc;uniform vec2 fr;varying vec2 u;varying vec4 c;varying float ad,fz;
      void main(){vec4 x=texture2D(t,u);float a=x.a*c.a;if(a<.004)discard;float f=smoothstep(fr.x,fr.y,fz);vec3 r=x.rgb/max(x.a,.01)*c.rgb;
        r=mix(r,fc,f*(1.-ad));float k=a*(1.-f*.45*ad);gl_FragColor=vec4(r*k,k*(1.-ad));}`});
    this.mesh=new THREE.Mesh(g,m);this.mesh.frustumCulled=false;this.mesh.renderOrder=10;scene.add(this.mesh);
    this.ps=[];this.pool=[];this.em=[];
    // chunk debris
    this.dN=150;const dg=new THREE.TetrahedronGeometry(1,1);this.dm=new THREE.InstancedMesh(dg,new THREE.MeshLambertMaterial({flatShading:true}),this.dN);this.dm.frustumCulled=false;this.dm.castShadow=true;
    this.ds=Array.from({length:this.dN},()=>({life:0,p:new THREE.Vector3(),v:new THREE.Vector3(),q:new THREE.Quaternion(),w:new THREE.Vector3(),s:new THREE.Vector3(1,1,1)}));this.di=0;
    const M=new THREE.Matrix4().makeScale(0,0,0);for(let i=0;i<this.dN;i++){this.dm.setMatrixAt(i,M);this.dm.setColorAt(i,new THREE.Color(1,1,1))}scene.add(this.dm);
    // scorch decals
    const dc=document.createElement('canvas');dc.width=dc.height=128;const x=dc.getContext('2d');for(let i=0;i<60;i++){const a=R(6.28),d=Math.pow(Math.random(),1.5)*42,r=R(8,24),g2=x.createRadialGradient(64+Math.cos(a)*d,64+Math.sin(a)*d,0,64+Math.cos(a)*d,64+Math.sin(a)*d,r);g2.addColorStop(0,'rgba(14,11,9,.32)');g2.addColorStop(1,'rgba(14,11,9,0)');x.fillStyle=g2;x.fillRect(0,0,128,128)}
    const pg=new THREE.PlaneGeometry(2,2);pg.rotateX(-Math.PI/2);this.decN=110;this.dec=new THREE.InstancedMesh(pg,new THREE.MeshLambertMaterial({map:new THREE.CanvasTexture(dc),transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2}),this.decN);
    this.dec.frustumCulled=false;this.dec.renderOrder=1;this.dec.count=0;this.deci=0;this.decS=0;scene.add(this.dec);
    // shockwaves
    this.rings=Array.from({length:6},()=>{const m=new THREE.Mesh(pg,new THREE.ShaderMaterial({transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,uniforms:{k:{value:0}},
      vertexShader:'varying vec2 u;void main(){u=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader:'uniform float k;varying vec2 u;void main(){float r=length(u);float a=smoothstep(.62,.95,r)*(1.-smoothstep(.95,1.,r));gl_FragColor=vec4(vec3(1.,.82,.6)*a*(1.-k)*(1.-k)*.75,1.);}'}));m.visible=false;m.userData={t:1,s:1};scene.add(m);return m});
    this.lights=Array.from({length:3},()=>{const l=new THREE.PointLight(0xffa050,0,40,1.6);l.userData={t:0,d:1,i:0};scene.add(l);return l});this.li=0;
    this.rigid=[];
  }
  p(o){if(this.ps.length>=this.N)return;const q=this.pool.pop()||{};
    q.x=o.x;q.y=o.y;q.z=o.z;q.vx=o.vx||0;q.vy=o.vy||0;q.vz=o.vz||0;q.l=q.m=o.life||1;q.s0=o.s0??1;q.s1=o.s1??q.s0;q.rot=o.rot??R(6.28);q.vr=o.vr||0;
    q.c0=o.c0;q.c1=o.c1||o.c0;q.a=o.a??1;q.g=o.g||0;q.dr=o.drag||0;q.f=o.f||0;q.add=o.add||0;q.st=o.st||0;q.pw=o.pw||1;q.dl=o.delay||0;q.fl=o.floor||0;this.ps.push(q)}
  light(x,y,z,c,i,d,dist=40){const l=this.lights[this.li++%3];l.position.set(x,y,z);l.color.set(c);l.distance=dist;l.userData={t:d,d,i};}
  ring(x,z,s,y=.12){const r=this.rings.find(r=>!r.visible)||this.rings[0];r.position.set(x,y,z);r.userData={t:0,s};r.visible=true}
  scorch(x,z,s,stat){const m=new THREE.Matrix4().compose(new THREE.Vector3(x,.03+R(.02),z),new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0),R(6.28)),new THREE.Vector3(s,1,s));
    let i;if(stat){i=this.decS++}else{i=this.decS+(this.deci++%(this.decN-this.decS))}this.dec.setMatrixAt(i,m);this.dec.count=Math.max(this.dec.count,i+1);this.dec.instanceMatrix.needsUpdate=true}
  debris(x,y,z,n,col,sp,s0,s1){const c=new THREE.Color();for(let i=0;i<n;i++){const k=this.di++%this.dN,d=this.ds[k];d.life=R(2.2,4);d.p.set(x+R(-.4,.4),y+R(.4),z+R(-.4,.4));const a=R(6.28),u=R(.35,1);d.v.set(Math.cos(a)*sp*u,R(.4,1.25)*sp,Math.sin(a)*sp*u);
    d.w.set(R(-14,14),R(-14,14),R(-14,14));const s=R(s0,s1);d.s.set(s*R(.4,1.2),s*R(.3,.9),s*R(.5,1.6));this.dm.setColorAt(k,c.set(Array.isArray(col)?col[i%col.length]:col))}this.dm.instanceColor.needsUpdate=true}
  // a real mesh thrown by an explosion
  throwMesh(o,v,w,r,o2={}){this.scene.attach(o);this.rigid.push({o,v,w,r,t:0,trail:o2.trail||0,life:o2.life??14,rest:false,tt:0,keep:o2.keep})}
  emitter(o){this.em.push({t:0,a:0,...o});if(this.em.length>9)this.em.shift()}
  dust(x,y,z,n,s,sp,col=[.62,.55,.45],a=.5){for(let i=0;i<n;i++){const k=R(6.28);this.p({x,y,z,vx:Math.cos(k)*sp*R(.3,1),vy:R(.2,1)*sp*.5,vz:Math.sin(k)*sp*R(.3,1),life:R(.6,1.3),s0:s*.35,s1:s*R(.9,1.5),c0:col,a,drag:2.4,vr:R(-.6,.6)})}}
  sparks(x,y,z,n,sp,dx=0,dy=.4,dz=0,c=[1,.75,.35]){for(let i=0;i<n;i++)this.p({x,y,z,vx:(dx+R(-1,1))*sp*R(.3,1),vy:(dy+R(-.6,1))*sp*R(.3,1),vz:(dz+R(-1,1))*sp*R(.3,1),life:R(.2,.6),s0:.035,s1:.01,c0:c,c1:[1,.3,.05],add:1,f:1,g:14,drag:.6,st:.035,floor:1})}
  bulletHit(x,y,z,kind){
    if(kind=='flesh'){for(let i=0;i<5;i++)this.p({x,y,z,vx:R(-1.5,1.5),vy:R(0,2),vz:R(-3,.5),life:R(.25,.5),s0:.08,s1:.42,c0:[.3,.06,.04],a:.65,drag:3})}
    else{this.sparks(x,y,z,4,6);this.p({x,y,z,vy:1.6,life:.55,s0:.12,s1:.75,c0:[.72,.68,.6],a:.6,drag:2})}}
  muzzleBig(x,y,z,dx,dy,dz,s=1){
    this.light(x+dx*2,y+1,z+dz*2,0xffb060,260*s,.16,46);
    this.p({x:x+dx*1.2*s,y,z:z+dz*1.2*s,life:.09,s0:3.4*s,s1:4.2*s,c0:[1,.8,.45],add:1,f:3});this.p({x:x+dx,y,z:z+dz,life:.13,s0:4.5*s,s1:6*s,c0:[1,.55,.2],a:.7,add:1,f:1});
    for(let i=0;i<13;i++){const k=R(4,26)*s;this.p({x,y,z,vx:dx*k+R(-1.6,1.6),vy:dy*k+R(-1,1.6),vz:dz*k+R(-1.6,1.6),life:R(.09,.24),s0:.5*s,s1:1.5*s,c0:[1,.86,.5],c1:[1,.3,.05],add:.85,f:2,drag:5})}
    for(const d of[-1,1])for(let i=0;i<5;i++){const k=R(5,14)*s*d;this.p({x,y,z,vx:-dz*k+dx*3,vy:R(-1,2),vz:dx*k+dz*3,life:R(.5,1.1),s0:.4*s,s1:2*s,c0:[1,.7,.4],c1:[.5,.46,.42],a:.42,drag:4.5,vr:R(-1,1)})}
    for(let i=0;i<12;i++){const k=R(3,20)*s;this.p({x,y,z,vx:dx*k+R(-1,1),vy:dy*k+R(0,1.4),vz:dz*k+R(-1,1),life:R(.8,1.9),s0:.5*s,s1:R(1.8,3.2)*s,c0:[.78,.73,.66],c1:[.55,.51,.46],a:.34,drag:3.6,vr:R(-.7,.7)})}
    this.sparks(x,y,z,10,16*s,dx*2,.2,dz*2);
    for(let i=0;i<16;i++){const a=i/16*6.28;this.p({x:x+dx*1.5,y:.3,z:z+dz*1.5,vx:Math.cos(a)*R(5,10)*s,vy:R(.2,1),vz:Math.sin(a)*R(5,10)*s,life:R(.7,1.5),s0:.5,s1:R(1.8,2.8)*s,c0:[.68,.6,.49],a:.36,drag:3.2,vr:R(-.6,.6)})}
  }
  explode(x,y,z,s=1,o={}){
    this.light(x,y+1.6,z,0xff8a38,420*s,.5,34+18*s);
    this.p({x,y:y+.4,z,life:.12,s0:5*s,s1:8*s,c0:[1,.9,.7],add:1,f:1});this.p({x,y:y+.4,z,life:.1,s0:3.6*s,s1:5.6*s,c0:[1,.95,.8],add:1,f:3});this.p({x,y:y+1,z,life:.5,s0:4*s,s1:7*s,c0:[1,.45,.12],a:.55,add:1,f:1});
    const n=Math.round(15*Math.min(1.6,s)+5);
    for(let i=0;i<n;i++){const a=R(6.28),e=R(.05,1.35),k=R(3,11)*s;this.p({x:x+R(-.4,.4)*s,y:y+R(.5)*s,z:z+R(-.4,.4)*s,vx:Math.cos(a)*Math.cos(e)*k,vy:Math.sin(e)*k,vz:Math.sin(a)*Math.cos(e)*k,life:R(.35,.85),s0:.7*s,s1:R(1.4,2.5)*s,c0:[1.25,.85,.36],c1:[.85,.18,.03],a:.95,add:.42,f:2,drag:3.6,vr:R(-2,2)})}
    for(let i=0;i<n;i++){const a=R(6.28),k=R(1,6)*s;this.p({x:x+R(-.7,.7)*s,y:y+R(1)*s,z:z+R(-.7,.7)*s,vx:Math.cos(a)*k,vy:R(1.5,7)*s,vz:Math.sin(a)*k,life:R(1.4,3.4),s0:.7*s,s1:R(2.2,4)*s,c0:[.34,.2,.12],c1:[.16,.145,.135],a:.62,drag:2.1,g:-.7,vr:R(-.7,.7),delay:R(.02,.16)})}
    for(let i=0;i<n;i++){const a=i/n*6.28+R(.3),k=R(9,17)*s;this.p({x,y:.35,z,vx:Math.cos(a)*k,vy:R(.1,1.2),vz:Math.sin(a)*k,life:R(.8,1.7),s0:.5*s,s1:R(1.7,3)*s,c0:[.7,.61,.49],a:.42,drag:3.3,vr:R(-.6,.6)})}
    this.sparks(x,y+.5,z,Math.round(20*Math.min(1.6,s)),19*Math.sqrt(s),0,.6,0);
    // dirt plumes
    if(o.dirt)for(let i=0;i<14;i++)this.p({x,y,z,vx:R(-3.5,3.5),vy:R(5,14)*s,vz:R(-3.5,3.5),life:R(.7,1.4),s0:.3*s,s1:1.3*s,c0:[.34,.28,.21],a:.8,drag:1.1,g:13,vr:R(-1,1)});
    this.debris(x,y+.4,z,Math.round((o.deb??9)*Math.min(1.5,s)),o.col||[0x2a2723,0x4a4238,0x6b6152],8*Math.sqrt(s),.07,.24*Math.sqrt(s));
    this.ring(x,z,11*s,Math.max(.12,y*.4));if(y<2.5)this.scorch(x,z,2.6*s);
  }
  update(dt,tz){
    const ps=this.ps,cam=this.cam,e=cam.matrixWorldInverse.elements;
    for(let i=this.em.length-1;i>=0;i--){const m=this.em[i];m.t+=dt;if(m.t>m.life||m.z>tz+14){this.em.splice(i,1);continue}m.a+=dt*(m.rate||9);const k=1-m.t/m.life;
      while(m.a>1){m.a--;if(R()<.62*k+.1)this.p({x:m.x+R(-.9,.9)*m.s,y:m.y,z:m.z+R(-1.1,1.1)*m.s,vy:R(1.4,3.4),vx:R(-.3,.3),life:R(.35,.8),s0:.65*m.s,s1:.12,c0:[1.2,.72,.25],c1:[.9,.18,.03],a:.9*k+.1,add:.6,f:2,vr:R(-2,2)});
        else this.p({x:m.x+R(-.5,.5)*m.s,y:m.y+.7,z:m.z+R(-.5,.5)*m.s,vy:R(2,3.6),vx:R(.3,1.3),vz:R(-.3,.3),life:R(2.4,4.6),s0:.6*m.s,s1:R(2.3,4)*m.s,c0:[.12,.105,.095],c1:[.27,.25,.23],a:.6,drag:.22,vr:R(-.4,.4)})}}
    for(let i=this.rigid.length-1;i>=0;i--){const r=this.rigid[i],o=r.o;r.t+=dt;
      if(!r.keep&&(r.t>r.life||o.position.z>tz+16)){this.scene.remove(o);this.rigid.splice(i,1);continue}
      if(r.rest)continue;r.v.y-=17*dt;o.position.addScaledVector(r.v,dt);const wl=r.w.length();if(wl>.01)o.quaternion.premultiply(_q.setFromAxisAngle(_v.copy(r.w).divideScalar(wl),wl*dt));
      if(o.position.y<r.r&&r.v.y<0){o.position.y=r.r;const hit=-r.v.y;if(hit>2.5){this.dust(o.position.x,.2,o.position.z,4,1.3,3);if(r.onHit)r.onHit(hit)}r.v.y=hit*.3;if(hit<1.4)r.v.y=0;r.v.x*=.62;r.v.z*=.62;r.w.multiplyScalar(.5);if(r.v.lengthSq()<.12){r.rest=true}}
      if(r.trail>0){r.trail-=dt;r.tt+=dt*34;while(r.tt>1){r.tt--;const P=o.position;this.p({x:P.x,y:P.y,z:P.z,vx:R(-.4,.4),vy:R(.2,1),vz:R(-.4,.4),life:R(.7,1.5),s0:.28,s1:R(.7,1.3),c0:[.2,.17,.15],c1:[.35,.32,.3],a:.5,vr:R(-1,1)});this.p({x:P.x,y:P.y,z:P.z,life:.3,s0:.42,s1:.1,c0:[1.2,.65,.2],c1:[1,.2,.03],add:.7,f:2})}}}
    // debris
    for(let i=0;i<this.dN;i++){const d=this.ds[i];if(d.life<=0)continue;d.life-=dt;d.v.y-=20*dt;d.p.addScaledVector(d.v,dt);const l=d.w.length();if(l>.01)d.q.premultiply(_q.setFromAxisAngle(_v.copy(d.w).divideScalar(l),l*dt));
      if(d.p.y<.05){d.p.y=.05;d.v.y*=-.36;d.v.x*=.6;d.v.z*=.6;d.w.multiplyScalar(.45)}const k=d.life<=0?0:Math.min(1,d.life*3);this.dm.setMatrixAt(i,_mm.compose(d.p,d.q,_v.copy(d.s).multiplyScalar(k)))}
    this.dm.instanceMatrix.needsUpdate=true;
    for(const r of this.rings)if(r.visible){r.userData.t+=dt*2.6;const t=r.userData.t;if(t>=1)r.visible=false;else{const s=r.userData.s*(1-Math.pow(1-t,3));r.scale.set(s,1,s);r.material.uniforms.k.value=t}}
    for(const l of this.lights){const u=l.userData;if(u.t>0){u.t-=dt;l.intensity=Math.max(0,u.t/u.d)**1.6*u.i}else l.intensity=0}
    // particles
    let n=0;for(let i=0;i<ps.length;i++){const q=ps[i];if(q.dl>0){q.dl-=dt;ps[n++]=q;continue}q.l-=dt;if(q.l<=0){this.pool.push(q);continue}
      const k=Math.max(0,1-q.dr*dt);q.vx*=k;q.vy=q.vy*k-q.g*dt;q.vz*=k;q.x+=q.vx*dt;q.y+=q.vy*dt;q.z+=q.vz*dt;q.rot+=q.vr*dt;if(q.fl&&q.y<.04){q.y=.04;q.vy*=-.4}
      q.d=e[2]*q.x+e[6]*q.y+e[10]*q.z;ps[n++]=q}
    ps.length=n;ps.sort((a,b)=>a.d-b.d);
    const P=this.aP.array,V=this.aV.array,D=this.aD.array,C=this.aC.array;let j=0;
    for(const q of ps){if(q.dl>0)continue;const t=1-q.l/q.m,e1=q.add>.9?t:1-(1-t)*(1-t),i3=j*3,i4=j*4;P[i3]=q.x;P[i3+1]=q.y;P[i3+2]=q.z;
      if(q.st){V[i3]=q.vx*q.st;V[i3+1]=q.vy*q.st;V[i3+2]=q.vz*q.st}else V[i3]=V[i3+1]=V[i3+2]=0;
      D[i4]=q.s0+(q.s1-q.s0)*e1;D[i4+1]=q.rot;D[i4+2]=q.f;D[i4+3]=q.add;
      C[i4]=q.c0[0]+(q.c1[0]-q.c0[0])*t;C[i4+1]=q.c0[1]+(q.c1[1]-q.c0[1])*t;C[i4+2]=q.c0[2]+(q.c1[2]-q.c0[2])*t;C[i4+3]=q.a*(q.add>.9?1-t*t:Math.min(1,t*12)*(1-t));j++}
    this.mesh.geometry.instanceCount=j;for(const a of[this.aP,this.aV,this.aD,this.aC]){a.clearUpdateRanges();a.addUpdateRange(0,j*a.itemSize);a.needsUpdate=true}
  }
  clear(){this.pool.push(...this.ps);this.ps.length=0;this.em.length=0;for(const r of this.rigid)if(!r.keep)this.scene.remove(r.o);this.rigid.length=0;for(const d of this.ds)if(d.life>0)d.life=.001;this.dec.count=this.decS;this.deci=0}
}
const _q=new THREE.Quaternion(),_v=new THREE.Vector3(),_mm=new THREE.Matrix4();

/* ---------------- audio ---------------- */
export class Audio2{
  constructor(){this.on=true;this.c=null;this.last={}}
  init(){if(this.c){this.c.resume();return}const C=window.AudioContext||window.webkitAudioContext;if(!C)return;const c=this.c=new C();c.resume();
    this.m=c.createGain();this.m.gain.value=this.on?.85:0;const k=c.createDynamicsCompressor();k.threshold.value=-16;k.ratio.value=7;k.attack.value=.002;k.release.value=.18;this.m.connect(k);k.connect(c.destination);
    const L=c.sampleRate*2,b=this.nb=c.createBuffer(1,L,c.sampleRate),d=b.getChannelData(0);for(let i=0;i<L;i++)d[i]=Math.random()*2-1;
    const ir=c.createBuffer(2,c.sampleRate*2.2,c.sampleRate);for(let h=0;h<2;h++){const q=ir.getChannelData(h);let lp=0;for(let i=0;i<q.length;i++){const t=i/q.length;lp+=((Math.random()*2-1)-lp)*(.5*(1-t)+.04);q[i]=lp*Math.pow(1-t,3.2)}}
    this.rv=c.createConvolver();this.rv.buffer=ir;const rg=c.createGain();rg.gain.value=.55;this.rv.connect(rg);rg.connect(this.m);
    // engine: turbine whine over diesel-like rumble
    const n=c.createBufferSource();n.buffer=b;n.loop=true;const f=c.createBiquadFilter();f.type='lowpass';f.frequency.value=130;const g=this.eg=c.createGain();g.gain.value=0;n.connect(f);f.connect(g);g.connect(this.m);n.start();
    const o=c.createOscillator();o.type='sawtooth';o.frequency.value=43;const of=c.createBiquadFilter();of.type='lowpass';of.frequency.value=150;const og=c.createGain();og.gain.value=.22;o.connect(of);of.connect(og);og.connect(g);o.start();
    const w=c.createOscillator();w.type='sine';w.frequency.value=1240;const wg=c.createGain();wg.gain.value=.009;w.connect(wg);wg.connect(g);w.start();
    // turret traverse motor
    const s=this.so=c.createOscillator();s.type='triangle';s.frequency.value=180;this.sg=c.createGain();this.sg.gain.value=0;s.connect(this.sg);this.sg.connect(this.m);s.start()}
  mute(){this.on=!this.on;if(this.c)this.m.gain.setTargetAtTime(this.on?.85:0,this.c.currentTime,.03);return this.on}
  engine(v){if(this.c)this.eg.gain.setTargetAtTime(v,this.c.currentTime,.4)}
  servo(v){if(this.c){const t=this.c.currentTime;this.sg.gain.setTargetAtTime(v*.03,t,.05);this.so.frequency.setTargetAtTime(110+v*150,t,.08)}}
  noise(dur,type,f0,f1,vol,o={}){const c=this.c,t=c.currentTime+(o.d||0),s=c.createBufferSource();s.buffer=this.nb;const f=c.createBiquadFilter();f.type=type;f.Q.value=o.q||.7;f.frequency.setValueAtTime(f0,t);f.frequency.exponentialRampToValueAtTime(Math.max(20,f1),t+dur);
    const g=c.createGain();g.gain.setValueAtTime(.0001,t);g.gain.linearRampToValueAtTime(vol,t+(o.at||.002));g.gain.exponentialRampToValueAtTime(.0001,t+dur);s.connect(f);f.connect(g);g.connect(this.m);if(o.rv){const r=c.createGain();r.gain.value=o.rv;g.connect(r);r.connect(this.rv)}s.start(t,Math.random()*1.2,dur+.05)}
  tone(dur,type,f0,f1,vol,o={}){const c=this.c,t=c.currentTime+(o.d||0),s=c.createOscillator();s.type=type;s.frequency.setValueAtTime(f0,t);s.frequency.exponentialRampToValueAtTime(Math.max(10,f1),t+dur);const g=c.createGain();g.gain.setValueAtTime(.0001,t);g.gain.linearRampToValueAtTime(vol,t+(o.at||.003));g.gain.exponentialRampToValueAtTime(.0001,t+dur);s.connect(g);g.connect(this.m);if(o.rv){const r=c.createGain();r.gain.value=o.rv;g.connect(r);r.connect(this.rv)}s.start(t);s.stop(t+dur+.05)}
  play(k,v=1){if(!this.c||!this.on)return;const n=performance.now();if(this.last[k]&&n-this.last[k]<({ping:55,rifle:45,hit:40}[k]||0))return;this.last[k]=n;
    switch(k){
      case'cannon':this.noise(.09,'highpass',1800,900,.7,{rv:.5});this.noise(.9,'lowpass',2600,70,1.25,{rv:.8});this.tone(.55,'sine',135,26,1.5);this.noise(1.7,'lowpass',320,45,.5,{d:.05});break;
      case'reload':this.noise(.05,'bandpass',1500,900,.35,{q:4});this.noise(.09,'bandpass',620,300,.6,{q:3,d:.11});this.tone(.09,'square',150,70,.12,{d:.11});break;
      case'mg':this.noise(.075,'bandpass',R(1500,1900),420,.62,{q:.8,rv:.16});this.tone(.07,'triangle',190,48,.6);this.noise(.03,'highpass',4200,2500,.16);break;
      case'boom':this.noise(1.5*v,'lowpass',1500,42,1.1*v,{rv:.6});this.tone(.8,'sine',88,22,1.15*v);this.noise(.12,'highpass',900,500,.35*v);for(let i=0;i<5;i++)this.noise(.07,'bandpass',R(900,3000),500,.12*v,{q:3,d:R(.25,1.1)});break;
      case'far':this.noise(1.6,'lowpass',170,40,.22,{at:.05});break;
      case'hurt':this.noise(.6,'lowpass',2200,60,1.2,{rv:.3});this.tone(.5,'sine',105,24,1.3);this.tone(1.1,'square',311,290,.07,{rv:.4});this.tone(.9,'triangle',870,845,.16);break;
      case'ping':this.tone(.16,'triangle',R(2100,3600),R(1000,1700),.09);this.noise(.03,'bandpass',4200,2200,.18,{q:2});break;
      case'rifle':this.noise(.07,'bandpass',1150,420,.13*v,{q:.8,rv:.35});break;
      case'hit':this.noise(.05,'bandpass',850,320,.3,{q:1.4});break;
      case'kill':this.tone(.07,'square',880,870,.07);this.tone(.1,'square',1320,1310,.07,{d:.06});break;
      case'lock':this.tone(.07,'square',1480,1470,.1);break;
      case'warn':for(let i=0;i<3;i++)this.tone(.12,'square',980,960,.12,{d:i*.17});break;
      case'rocket':this.noise(1.1,'bandpass',500,2100,.75,{q:1,rv:.5,at:.04});this.noise(.12,'lowpass',2000,200,.8);break;
      case'good':[523,659,784].forEach((f,i)=>this.tone(.22,'triangle',f,f,.16,{d:i*.09}));break;
    }}
}
