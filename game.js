import * as THREE from 'three';
import * as M from './models.js?v=5';
import {FX,Audio2,TR,R} from './fx.js?v=5';

const $=i=>document.getElementById(i),clamp=(v,a,b)=>v<a?a:v>b?b:v,lerp=(a,b,t)=>a+(b-a)*t,damp=(a,b,k,dt)=>lerp(a,b,1-Math.exp(-k*dt)),D2R=Math.PI/180;
/* ================= tuning ================= */
const CFG={speed:3.7,end:560,hp:2100,
  eye:[0,6.2,11.6],                 // aiming eye relative to the tank
  cannon:{sweep:2,acc:9,pitch:15*D2R,reload:2,shell:300},   // sweep = seconds from full left to full right
  mg:{sweep:2,acc:18,pitch:15*D2R,rate:.082,shell:260,dmg:26},
  pMin:-17*D2R,pMax:7*D2R};
const FOG={hex:0xb7a489,near:18,far:102};FOG.rgb=[(FOG.hex>>16&255)/255,(FOG.hex>>8&255)/255,(FOG.hex&255)/255];

/* ================= stage ================= */
const stage=$('stage'),glc=$('gl'),hc=$('hud2d'),hx=hc.getContext('2d');let W=1,H=1,rot=false,hdpr=1;
const renderer=new THREE.WebGLRenderer({canvas:glc,antialias:true,powerPreference:'high-performance'});
renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.12;renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
const scene=new THREE.Scene();scene.fog=new THREE.Fog(FOG.hex,FOG.near,FOG.far);
const cam=new THREE.PerspectiveCamera(42,2,.3,420);
let pr=Math.min(devicePixelRatio||1,2),maxYaw=.7;
function resize(){
  const iw=innerWidth,ih=innerHeight;rot=ih>iw&&matchMedia('(pointer:coarse)').matches;W=rot?ih:iw;H=rot?iw:ih;
  stage.style.width=W+'px';stage.style.height=H+'px';stage.style.transform=rot?`translateX(${iw}px) rotate(90deg)`:'';stage.classList.toggle('rot',rot);
  renderer.setPixelRatio(pr);renderer.setSize(W,H,false);hdpr=Math.min(devicePixelRatio||1,2);hc.width=W*hdpr;hc.height=H*hdpr;
  cam.aspect=W/H;cam.updateProjectionMatrix();maxYaw=clamp(Math.atan(Math.tan(21*D2R)*cam.aspect)*.95,.42,.76);
}
addEventListener('resize',resize);addEventListener('orientationchange',()=>setTimeout(resize,250));

/* ================= materials: noise breakup in object space ================= */
const noiseTex=(()=>{const N=128,d=new Uint8Array(N*N*4),r=M.RNG(5),oct=[8,16,32,64].map(k=>({k,g:Array.from({length:k*k},()=>r())}));
  for(let y=0;y<N;y++)for(let x=0;x<N;x++){let v=0,a=.5;for(const o of oct){const fx=x/N*o.k,fy=y/N*o.k,ix=fx|0,iy=fy|0,tx=fx-ix,ty=fy-iy,s=t=>t*t*(3-2*t),q=(i,j)=>o.g[(j%o.k)*o.k+i%o.k];
    v+=a*lerp(lerp(q(ix,iy),q(ix+1,iy),s(tx)),lerp(q(ix,iy+1),q(ix+1,iy+1),s(tx)),s(ty));a*=.55}
    const i=(y*N+x)*4;d[i]=d[i+1]=d[i+2]=clamp(((v/1.0)-.5)*1.7+.5,0,1)*255;d[i+3]=255}
  const t=new THREE.DataTexture(d,N,N);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.magFilter=THREE.LinearFilter;t.minFilter=THREE.LinearMipmapLinearFilter;t.generateMipmaps=true;t.needsUpdate=true;return t})();
function grunge(m,s,k=.5){m.onBeforeCompile=sh=>{sh.uniforms.tN={value:noiseTex};
  sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vOP,vON;').replace('#include <begin_vertex>','#include <begin_vertex>\nvOP=position;vON=normal;');
  sh.fragmentShader=sh.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 vOP,vON;uniform sampler2D tN;').replace('#include <color_fragment>',`#include <color_fragment>
  {vec3 an=abs(vON);vec2 q=an.y>.6?vOP.xz:(an.x>an.z?vOP.zy:vOP.xy);float n=texture2D(tN,q*${s.toFixed(3)}).r*.5+texture2D(tN,q*${(s*.21).toFixed(3)}+.3).r*.5;diffuseColor.rgb*=${(1-k).toFixed(2)}+${(2*k).toFixed(2)}*n;}`)};return m}
const mPlayer=grunge(new THREE.MeshStandardMaterial({vertexColors:true,roughness:.72,metalness:.18}),.42,.34);
const mEnemy=grunge(new THREE.MeshStandardMaterial({vertexColors:true,roughness:.75,metalness:.15}),.42,.4);
const mChar=grunge(new THREE.MeshLambertMaterial({vertexColors:true,color:0x5a5450,emissive:0x070302}),.42,.6);
const mWorld=grunge(new THREE.MeshLambertMaterial({vertexColors:true}),.13,.42);
const mSold=new THREE.MeshLambertMaterial({vertexColors:true});

/* ================= light + sky + ground ================= */
scene.add(new THREE.HemisphereLight(0xc9d0d6,0x6d5840,1.55));
const sun=new THREE.DirectionalLight(0xffd9a4,3.1);sun.castShadow=true;sun.shadow.mapSize.set(1536,1536);Object.assign(sun.shadow.camera,{left:-34,right:34,top:46,bottom:-30,near:1,far:130});sun.shadow.bias=-.0006;sun.shadow.normalBias=.05;scene.add(sun,sun.target);
const sky=new THREE.Mesh(new THREE.SphereGeometry(300,24,14),new THREE.ShaderMaterial({side:THREE.BackSide,depthWrite:false,uniforms:{f:{value:new THREE.Vector3(...FOG.rgb)},tN:{value:noiseTex},fl:{value:0},fx:{value:0}},
  vertexShader:'varying vec3 d;void main(){d=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader:`uniform vec3 f;uniform sampler2D tN;uniform float fl,fx;varying vec3 d;void main(){vec3 n=normalize(d);float h=max(n.y,0.);vec3 c=mix(f,vec3(.40,.43,.46),smoothstep(.03,.5,h));
  vec2 q=n.xz/(h+.22);float cl=texture2D(tN,q*.09).r*.65+texture2D(tN,q*.23+.4).r*.35;c=mix(c,vec3(.74,.65,.54),smoothstep(.45,.8,cl)*.55*smoothstep(.04,.2,h));
  float s=max(dot(n,normalize(vec3(-.55,.42,-.72))),0.);c+=vec3(1.,.74,.42)*(pow(s,6.)*.14+pow(s,60.)*.3);
  float a=n.x-fx;c+=vec3(1.,.55,.22)*fl*exp(-a*a*40.)*exp(-h*13.);gl_FragColor=vec4(c,1.);}`}));sky.renderOrder=-10;sky.frustumCulled=false;scene.add(sky);
const ground=new THREE.Mesh(new THREE.PlaneGeometry(340,340).rotateX(-Math.PI/2),new THREE.MeshLambertMaterial({color:0xffffff}));ground.receiveShadow=true;scene.add(ground);
ground.material.onBeforeCompile=sh=>{sh.uniforms.tN={value:noiseTex};sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\nvarying vec2 wP;').replace('#include <begin_vertex>','#include <begin_vertex>\nwP=(modelMatrix*vec4(position,1.)).xz;');
  sh.fragmentShader=sh.fragmentShader.replace('#include <common>','#include <common>\nvarying vec2 wP;uniform sampler2D tN;').replace('#include <color_fragment>',`#include <color_fragment>
  {float a=texture2D(tN,wP*.017).r,b=texture2D(tN,wP*.083+.2).r,c=texture2D(tN,wP*.41).r;float x=abs(wP.x);
  vec3 dirt=mix(vec3(.21,.155,.10),vec3(.36,.285,.20),b*.6+c*.4);dirt=mix(dirt,vec3(.17,.15,.12),smoothstep(.5,.75,a)*.6);
  vec3 asp=mix(vec3(.082,.08,.077),vec3(.15,.145,.137),c*.55+b*.45);float cr=abs(texture2D(tN,wP*.055+.6).r-.5);asp*=mix(.42,1.,smoothstep(.0,.022,cr));
  float ln=step(x,.09)*step(.5,fract(wP.y*.16))*step(.42,c);asp=mix(asp,vec3(.5,.47,.38),ln*.7);
  float ed=smoothstep(5.9,5.3,x+(b-.5)*2.6);float cover=smoothstep(.56,.74,a*.5+b*.5);vec3 col=mix(dirt,asp,ed*(1.-cover*.85));
  float tr=smoothstep(.36,.27,abs(x-1.38))*(.55+.45*step(.35,fract(wP.y*5.5)))*step(TZ,wP.y);col*=1.-tr*.4;
  diffuseColor.rgb=col*1.35;}`.replace('TZ','tz')).replace('uniform sampler2D tN;','uniform sampler2D tN;uniform float tz;');sh.uniforms.tz=tzU};
const tzU={value:0};
const fx=new FX(scene,cam,FOG,noiseTex),snd=new Audio2();

/* ================= world (pre-built) ================= */
const CH=40,colliders=[],spots=[],spawns=[];
(function world(){
  const r=M.RNG(20261),gbs=[],G=s=>{const k=Math.max(0,Math.floor((s+60)/CH));return gbs[k]||(gbs[k]={g:new M.GB(),b:[]})};
  const far=CFG.end+170;
  for(const s of[-1,1]){let p=-42+(s>0?7:0);while(p<far){const L=r.r(9,15),gap=r.r(11,19),x0=r.r(13.5,17.5),fl=r.i(2,4),c=G(p);
    M.building(c.g,c.b,spots,{side:s,x0,z0:-p,L,dp:r.r(8,11),fl,r,gap});
    // second row silhouette
    const c2=G(p);c2.g.box(r.r(10,16),r.r(9,20),r.r(9,14),0x77706a,s*r.r(36,46),r.r(4,8),-p-L);
    const m=p+L+gap/2,cg=G(m);M.rubble(cg.g,s*r.r(14,18),-m,r.r(1.6,2.8),12,r);if(r()<.7)M.deadTree(cg.g,s*r.r(11,20),-m-r.r(-4,4),r);
    if(r()<.6){const cc=G(m);M.car(cc.g,cc.b,s*r.r(8.6,11.5),-m,r.r(-.7,.7)+(r()<.5?Math.PI:0),r()<.6,r)}
    const cl=G(p+4);M.lamp(cl.g,s*r.r(8.2,9),-(p+r.r(0,L)),s,r);if(r()<.5)M.hedgehog(cl.g,s*r.r(6.8,8.6),-(p+r.r(0,L)),r);
    p+=L+gap}}
  for(let i=0;i<34;i++){const s=r.r(-10,far),q=r()<.5?-1:1;fx.scorch(q*r.r(3,11),-s,r.r(1.4,3.6),true);const c=G(s);if(i%2)M.rubble(c.g,q*r.r(6,9),-s,r.r(.6,1.3),7,r)}
  // enemies + cover. s = distance from start line
  const E=[[58,'sq',-1,2],[72,'sq',1,3],[96,'tank',1],[118,'sq',-1,3],[122,'win',1,2],[150,'rpg',1],[160,'sq',-1,3],[178,'tank',-1,1],[190,'sq',1,4],
    [210,'rpg',-1],[216,'win',1,2],[230,'tank',1,1],[240,'win',1,2],[244,'rpg',1],[236,'sq',-1,3],[252,'tank',-1],[262,'sq',1,3],[258,'tank',1,1],[270,'win',-1,2],[276,'rpg',1],[290,'rpg',-1],[296,'sq',-1,4],[314,'tank',1,1],[322,'tank',-1],[326,'rpg',1],[330,'sq',1,3],[336,'win',-1,3],[344,'sq',1,4],
    [362,'heavy',-1,1],[372,'rpgs',1],[376,'win',-1,3],[380,'tank',1,1],[384,'sq',1,4],[388,'rpg',-1],[398,'tank',1,1],[406,'rpg',-1],[418,'sq',-1,4],[430,'tank',-1,1],[436,'tank',1],[440,'sq',1,4],[446,'rpgs',-1],[452,'rpg',1],[458,'win',-1,3],[470,'heavy',1,1],[476,'win',1,3],[482,'sq',-1,4],[486,'tank',-1,1],[490,'sq',1,3],[494,'rpg',-1],[500,'sq',1,4],[506,'tank',-1,1],[509,'tank',1],[512,'rpgs',1],
    [524,'rpg',-1],[530,'tank',1,1],[534,'sq',-1,4],[548,'sq',1,4],[552,'sq',-1,4],[590,'heavy',-1],[590,'heavy',1],[606,'tank',0,1],[584,'rpgs',-1],[600,'rpg',1]];
  const win=(s,side,n,rpg)=>{const c=spots.filter(q=>!q.used&&q.side==side&&Math.abs(-q.z-s)<26&&q.f<3).sort((a,b)=>(Math.abs(a.x)*2-a.gap+Math.abs(-a.z-s)*.5+(a.f==0?5:0))-(Math.abs(b.x)*2-b.gap+Math.abs(-b.z-s)*.5+(b.f==0?5:0)));
    for(const q of c.slice(0,n)){q.used=true;spawns.push({t:'sol',rpg,x:q.x,y:q.y,z:q.z,win:true,v:r.i(0,2)})}return c.length};
  for(const [s,t,side,n]of E){const g=G(s);
    if(t=='sq'){let x=side*r.r(5.2,6.2);for(let i=0;i<n;){const z=-s-r.r(-4,4),k=r(),m=Math.min(n-i,k<.55?2:1);
        if(k<.3)M.jersey(g.g,g.b,x,z,r.r(-.15,.15));else if(k<.55)M.hesco(g.g,g.b,x,z,2);else if(k<.85)M.sandbags(g.g,g.b,x,z,r,1.1);else M.twall(g.g,g.b,x+.95*side,z,0);
        for(let j=0;j<m;j++)spawns.push({t:'sol',x:x+(m>1?(j-.5)*1.15:0)+r.r(-.1,.1)-(k>=.85?side*.35:0),y:0,z:z-.95,kneel:k<.85&&k>.3?false:r()<.45,v:r.i(0,2)});
        i+=m;x+=side*r.r(2.7,3.4)}}
    else if(t=='win')win(s,side,n,false);
    else if(t=='rpg'){if(!win(s,side,1,true)){M.jersey(g.g,g.b,side*8,-s,0);spawns.push({t:'sol',rpg:true,x:side*8,y:0,z:-s-.95,v:1})}}
    else if(t=='rpgs'){M.hesco(g.g,g.b,side*7.6,-s,2);spawns.push({t:'sol',rpg:true,x:side*7.6,y:0,z:-s-1,v:1})}
    else spawns.push({t:'tank',heavy:t=='heavy',x:side*r.r(6.4,7.6),z:-s,roll:n?r.r(22,30):0,a:r.r(-.22,.22)})}
  // final roadblock
  {const g=G(CFG.end+70);for(let i=-3;i<=3;i++)M.jersey(g.g,g.b,i*3.4,-(CFG.end+34),0)}
  gbs.forEach((c,k)=>{if(!c)return;const m=new THREE.Mesh(c.g.geo(),mWorld);m.castShadow=m.receiveShadow=true;m.userData.s=k*CH-60+CH/2;scene.add(m);colliders.push({s:m.userData.s,b:c.b,m})});
})();

/* ================= player tank ================= */
const AB=M.buildAbrams(),mk=(g,m=mPlayer)=>{const o=new THREE.Mesh(g,m);o.castShadow=o.receiveShadow=true;return o};
const tank=new THREE.Group(),body=new THREE.Group(),turret=new THREE.Group(),gun=new THREE.Group(),mgY=new THREE.Group(),mgP=new THREE.Group();
const hull=mk(AB.hull),tur=mk(AB.turret),mantlet=mk(AB.mantlet),barrel=mk(AB.barrel),mgB=mk(AB.mgBase),mgG=mk(AB.mg);
scene.add(tank);tank.add(body);body.add(hull,turret);turret.position.set(0,1.44,-.15);turret.add(tur,gun,mgY);gun.position.set(0,.45,-1.95);gun.add(mantlet,barrel);mgY.position.set(.62,.97,.35);mgY.scale.setScalar(1.2);mgY.add(mgB,mgP);mgP.position.y=.45;mgP.add(mgG);
const LN=78,links=new THREE.InstancedMesh(AB.link,mPlayer,LN*2),wheels=new THREE.InstancedMesh(AB.wheel,mPlayer,18);links.castShadow=true;links.frustumCulled=wheels.frustumCulled=false;tank.add(links,wheels);
const TP=(()=>{const T=M.TRACK;let tot=0;const s=T.map((p,i)=>{const q=T[(i+1)%T.length],l=Math.hypot(q[0]-p[0],q[1]-p[1]);tot+=l;return{p,q,l,a:Math.atan2(q[1]-p[1],q[0]-p[0])}});return{s,tot}})();
const _M=new THREE.Matrix4(),_Q=new THREE.Quaternion(),_E=new THREE.Euler(),_V=new THREE.Vector3(),_S=new THREE.Vector3(1,1,1),_V2=new THREE.Vector3();
function tracks(d){const {s,tot}=TP;let n=0;for(let i=0;i<LN;i++){let u=((i/LN*tot+d)%tot+tot)%tot,k=0;while(u>s[k].l)u-=s[k++].l;const c=s[k],f=u/c.l;_Q.setFromEuler(_E.set(-c.a,0,0));
    for(const x of[-1.45,1.45])links.setMatrixAt(n++,_M.compose(_V.set(x,c.p[1]+(c.q[1]-c.p[1])*f+.02,c.p[0]+(c.q[0]-c.p[0])*f),_Q,_S))}links.instanceMatrix.needsUpdate=true;
  n=0;_Q.setFromEuler(_E.set(-d/.33,0,0));for(const x of[-1.45,1.45]){for(let i=0;i<7;i++)wheels.setMatrixAt(n++,_M.compose(_V.set(x,.38,-2.4+i*.8),_Q,_S));wheels.setMatrixAt(n++,_M.compose(_V.set(x,.62,-3.18),_Q,_S));wheels.setMatrixAt(n++,_M.compose(_V.set(x,.62,3.16),_Q,_S))}wheels.instanceMatrix.needsUpdate=true}

/* ================= enemies ================= */
const T72={false:M.buildT72(false),true:M.buildT72(true)},SG={};
const soldG=(k,r,v)=>SG[[k,r,v]]||(SG[[k,r,v]]=M.buildSoldier({kneel:k,rpg:r,v}));for(let v=0;v<3;v++){soldG(false,false,v);soldG(true,false,v);soldG(false,true,v)}
const rocketGeo=(()=>{const g=new M.GB();g.limb(0,0,.3,0,0,-.3,.05,.05,0x55603a);g.limb(0,0,-.3,0,0,-.55,.09,.085,0x55603a);g.limb(0,0,-.55,0,0,-.85,.085,.012,0x4a5432);for(let i=0;i<4;i++)g.box(.02,.28,.12,0x222222,0,0,.28,0,0,i*Math.PI/4);return g.geo()})();
let G=null;
function mkTank(sp){const P=T72[!!sp.heavy],g=new THREE.Group(),t=new THREE.Group(),b=new THREE.Group(),pcs=[];
  for(const k in P){const o=mk(P[k],mEnemy);o.receiveShadow=false;const c=P[k].userData.c;o.position.copy(c);o.userData.k=k;pcs.push(o);if(k=='barrel')b.add(o);else if(k=='turret'||k=='hatch')t.add(o);else g.add(o)}
  t.position.set(0,1.24,-.1);b.position.set(0,.3,0);t.add(b);g.add(t);const z=sp.z-(sp.roll||0);g.position.set(sp.x,0,z);const base=Math.PI+sp.a+Math.sign(sp.x)*-.12;g.rotation.y=base;scene.add(g);
  return{t:'tank',heavy:sp.heavy,g,tu:t,ba:b,pcs,x:sp.x,y:1.25,z,tz:sp.z,hw:1.95,hh:1.2,hd:3.1,hp:sp.heavy?2:1,base,ty:0,kick:0,ch:0,cd:R(.4,1.2),alive:true}}
function mkSold(sp){const geo=soldG(!!sp.kneel,!!sp.rpg,sp.v),o=new THREE.Mesh(geo,mSold);o.castShadow=true;o.position.set(sp.x,sp.y,sp.z);const u0=geo.userData,SZ=1.16,u={head:u0.head*SZ,top:u0.top*SZ,muzzle:u0.muzzle.map(v=>v*SZ)};o.scale.setScalar(SZ);
  const ang=Math.atan2(-sp.x,34)+(sp.rpg?0:R(-.08,.08));o.rotation.y=ang;scene.add(o);
  return{t:'sol',rpg:sp.rpg,win:sp.win,g:o,x:sp.x,y:sp.y+u.head-.3,z:sp.z,hw:.4,hh:u.top*.38,hd:.4,head:sp.y+u.head,hp:100,ang,kick:0,cd:R(.5,2.4),burst:0,ch:0,alive:true,mz:u.muzzle,seen:false}}

/* ================= picking ================= */
function rayBox(o,d,x0,y0,z0,x1,y1,z1){let a=0,b=1e9;for(const [p,q,l,h]of[[o.x,d.x,x0,x1],[o.y,d.y,y0,y1],[o.z,d.z,z0,z1]]){if(Math.abs(q)<1e-7){if(p<l||p>h)return Infinity;continue}let t=(l-p)/q,u=(h-p)/q;if(t>u){const w=t;t=u;u=w}if(t>a)a=t;if(u<b)b=u;if(a>b)return Infinity}return a}
function rayWorld(o,d,max=160){let t=max;if(d.y<-1e-4)t=Math.min(t,-o.y/d.y);const s=-o.z;for(const c of colliders){if(c.s<s-30||c.s>s+170)continue;for(const b of c.b){if(b[2]>o.z)continue;const u=rayBox(o,d,b[0],b[1],b[2],b[3],b[4],b[5]);if(u<t)t=u}}return t}
const eye=new THREE.Vector3();
function visible(e){_V.set(e.x,e.t=='sol'?e.head:2,e.z).sub(eye);const l=_V.length();_V.divideScalar(l);return rayWorld(eye,_V,l)>=l-(e.t=='sol'?.25:4)}

/* ================= state ================= */
const mkW=()=>({yaw:0,pitch:-4*D2R,vx:0,vy:0,sx:0,sy:0,id:null,bx:0,by:0,on:null,pt:new THREE.Vector3(0,1,-50),dist:50,wrong:false,heat:0});
const wM=mkW(),wC=mkW();let state='menu',ts=1,hitstop=0,T=0,trauma=0,kick=0,fovK=0,camYaw=0,menuT=0,lastFar=3;
const spring={p:0,r:0,y:0,vp:0,vr:0,vy:0};
const shake=a=>{trauma=Math.min(1,trauma+a)},vib=p=>{try{navigator.vibrate&&(navigator.userActivation?.hasBeenActive??true)&&navigator.vibrate(p)}catch(e){}};
function reset(){
  if(G){for(const e of G.en)scene.remove(e.g);for(const p of G.pr)p.o&&scene.remove(p.o)}fx.clear();
  body.add(hull,turret);hull.position.set(0,0,0);hull.quaternion.identity();turret.position.set(0,1.44,-.15);turret.quaternion.identity();turret.add(mgY);mgY.position.set(.62,.97,.35);mgY.quaternion.identity();mgY.scale.setScalar(1.2);gun.add(barrel);barrel.position.set(0,0,0);barrel.quaternion.identity();links.visible=wheels.visible=true;mPlayer.color.set(0xffffff);
  Object.assign(wM,mkW(),{yaw:-.12});Object.assign(wC,mkW(),{yaw:.12});
  G={d:0,v:0,hp:CFG.hp,score:0,shown:0,kT:0,kS:0,en:[],pr:[],q:spawns.slice().sort((a,b)=>b.z-a.z),reload:0,mgT:0,sector:0,pop:[],dirs:[],mark:0,markK:0,hint:9,streak:0,streakT:0,smokeT:0,dead:0,rec:0,mrec:0,wrap:0};
  tank.position.set(0,0,0);trauma=0;ts=1;hitstop=0;hud(true)}

/* ================= combat ================= */
const dir=(w,o)=>o.set(Math.sin(w.yaw)*Math.cos(w.pitch),Math.sin(w.pitch),-Math.cos(w.yaw)*Math.cos(w.pitch));
const pop=(x,y,z,s,big)=>G.pop.push({x,y,z,s,big,t:0});
function banner(t,warn,d=1.6){const b=$('banner');b.textContent=t;b.className='on'+(warn?' warn':'');clearTimeout(banner.h);banner.h=setTimeout(()=>b.classList.remove('on'),d*1000)}
function aim(w,kind,dt){
  const c=CFG[kind],vmax=2*maxYaw/c.sweep;let ix=w.sx,iy=w.sy;const m=Math.hypot(ix,iy),e=m<.08?0:Math.pow((m-.08)/.92,1.35)/m;ix*=e;iy*=e;
  w.vx=damp(w.vx,ix,c.acc,dt);w.vy=damp(w.vy,iy,c.acc,dt);           // turret inertia; the stick knob shows this value
  // find candidate first so assist can work on it
  const want=kind=='mg'?'sol':'tank',d=dir(w,new THREE.Vector3());let best=null,bs=1e9,near=null,ns=1e9;w.wrong=false;
  for(const q of G.en){if(!q.alive)continue;const dz=eye.z-q.z;if(dz<11||dz>90)continue;const L=Math.hypot(q.x-eye.x,q.y-eye.y,dz),ex=q.t=='sol'?.12+L*.0085:.15,t=rayBox(eye,d,q.x-q.hw-ex,q.y-q.hh-ex,q.z-q.hd,q.x+q.hw+ex,q.y+q.hh+ex,q.z+q.hd);
    const ay=Math.atan2(q.x-eye.x,dz)-w.yaw,ap=Math.asin((q.y-eye.y)/L)-w.pitch,an=Math.hypot(ay,ap);
    if(q.t==want){if(an<ns&&q.vis){ns=an;near={q,ay,ap,L}}if(t<Infinity&&q.vis&&an<bs){bs=an;best=q}}else if(t<Infinity&&q.vis)w.wrong=true}
  // friction + light magnetism, only near a valid target
  let fr=1;if(near){const rad=(kind=='mg'?.03:.045)+near.q.hw/near.L;if(ns<rad*1.6){fr=.55;const mg=(ns<rad?1:.35)*(m>.08?1:0),sp=(kind=='mg'?.075:.06)*mg*dt,pull=Math.min(1,sp/Math.max(ns,1e-4));w.yaw+=near.ay*pull;w.pitch+=near.ap*pull}}
  w.yaw=clamp(w.yaw+w.vx*vmax*(m>.95?lerp(fr,1,.6):fr)*dt,-maxYaw,maxYaw);w.pitch=clamp(w.pitch-w.vy*c.pitch*fr*dt,CFG.pMin,CFG.pMax);
  w.on=best;dir(w,d);let t=rayWorld(eye,d,150);if(best){t=Math.hypot(best.x-eye.x,best.y-eye.y,best.z-eye.z)-best.hd*.8}
  w.dist=t;w.pt.copy(eye).addScaledVector(d,t);
}
function muzzle(o,l){o.updateWorldMatrix(true,false);return _V2.set(0,0,l).applyMatrix4(o.matrixWorld).clone()}
function fireCannon(e){
  G.reload=CFG.cannon.reload;G.rec=1;const m=muzzle(barrel,-5.2),d=wC.pt.clone().sub(m),L=d.length();d.divideScalar(L);fx.muzzleBig(m.x,m.y,m.z,d.x,d.y,d.z,1.05);
  const a=Math.atan2(d.x,-d.z);spring.vp+=1.05*Math.cos(a);spring.vr+=1.3*Math.sin(a);spring.vy+=.5;shake(.52);kick=1;fovK=5;flash(.22);snd.play('cannon');vib(45);
  const life=L/CFG.cannon.shell;fx.shot('cannon',m,d.x,d.y,d.z,CFG.cannon.shell,life);
  for(let i=0;i<9;i++){const q=(i+.5)/9*Math.min(L,46);fx.p({x:m.x+d.x*q,y:m.y+d.y*q,z:m.z+d.z*q,vx:R(-.5,.5),vy:R(.1,.7),vz:R(-.5,.5),delay:q/300,life:R(.7,1.4),s0:.2,s1:R(.7,1.2),c0:[.84,.8,.73],a:.26,drag:1.5})}
  fx.p({x:m.x,y:m.y,z:m.z,vx:d.x*300,vy:d.y*300,vz:d.z*300,st:.012,s0:.16,life,c0:[1,.75,.4],add:1,f:1});
  G.pr.push({k:'shell',t:life,e,p:wC.pt.clone(),off:wC.pt.clone().sub(new THREE.Vector3(e.x,e.y,e.z))})}
function fireMG(e){
  const m=muzzle(mgG,-1.65),p=new THREE.Vector3(e.x+R(-.22,.22),e.y+R(-.15,.3),e.z+.2),d=p.clone().sub(m),L=d.length();d.divideScalar(L);G.mrec=1;
  fx.p({...xyz(m),life:.045,s0:R(.55,.85),c0:[1,.8,.4],add:1,f:3});fx.p({...xyz(m),life:.05,s0:1.1,c0:[1,.5,.15],a:.5,add:1,f:1});fx.p({...xyz(m),vx:d.x*3,vy:.6,vz:d.z*3,life:.5,s0:.12,s1:.7,c0:[.75,.72,.68],a:.22,drag:3});
  if(Math.random()<.5)fx.light(m.x,m.y+.4,m.z,0xffb050,26,.06,12);
  const life=L/CFG.mg.shell;fx.shot('mg',m,d.x,d.y,d.z,CFG.mg.shell,life);fx.p({...xyz(m),vx:d.x*260,vy:d.y*260,vz:d.z*260,st:.0085,s0:.055,life,c0:[1,.82,.45],add:1,f:1});
  // brass
  if(Math.random()<.6)fx.debris(m.x+.2,2.9,m.z+1.8,1,0xb08a3a,2.2,.03,.05);
  shake(.028);spring.vp+=.012;snd.play('mg');G.pr.push({k:'bul',t:life,e,p})}
const xyz=v=>({x:v.x,y:v.y,z:v.z});
function add(n){G.score+=n}
function marker(k){G.mark=k?.42:.14;G.markK=k}
function killSold(e,boom,from){if(!e.alive)return;e.alive=false;e.dead=0;G.kS++;add(e.rpg?150:50);marker(1);snd.play('kill');pop(e.x,e.head+.4,e.z,e.rpg?'RPG down +150':'+50',e.rpg);
  if(boom){const dx=e.x-from.x,dz=e.z-from.z,l=Math.hypot(dx,dz)||1,u=clamp(12-l,4,11);fx.throwMesh(e.g,new THREE.Vector3(dx/l*u*.7,u*.8,dz/l*u*.7),new THREE.Vector3(R(-7,7),R(-3,3),R(-7,7)),.22,{life:6});e.thrown=true}
  else{e.fall=Math.random()<.5?1:-1;for(let i=0;i<4;i++)fx.bulletHit(e.x+R(-.2,.2),e.y+R(-.1,.3),e.z,'flesh')}
  if(e.win)fx.debris(e.x,e.y,e.z+.7,5,[0x9b9080,0x6b563c],3,.05,.12)}
function killTank(e){if(!e.alive)return;e.alive=false;e.gone=true;G.kT++;add(e.heavy?600:300);marker(1);pop(e.x,5,e.z,e.heavy?'Heavy destroyed +600':'Tank destroyed +300',true);
  const c={x:e.x,z:e.z},dist=eye.z-e.z,n=clamp(1-dist/170,.35,1);G.streak++;G.streakT=6;if(G.streak>1)banner(G.streak+' armor kills in a row',false,1.3);
  fx.explode(e.x,1.3,e.z,1.75,{deb:22,col:[0x2a2723,0x3b4429,0x4c5636,0x1b1a18]});shake(.62*n+.12);flash(.2*n);hitstop=.13;fovK=-3.5;snd.play('boom',1.1);vib([30,40,70]);
  scene.updateMatrixWorld(true);
  for(const o of e.pcs){const k=o.userData.k;o.material=mChar;scene.attach(o);const s=Math.sign(o.position.x-e.x)||1,out=new THREE.Vector3(o.position.x-e.x,0,o.position.z-e.z).multiplyScalar(1.1);let v,w,r=.3,o2={life:26};
    if(k=='hullF'||k=='hullR'){const f=k=='hullF'?1:-1;v=new THREE.Vector3(out.x*.4+R(-.6,.6),R(2.4,3.6),out.z*.9);w=new THREE.Vector3(R(.35,.7)*f*Math.sign(Math.cos(e.base)),R(-.4,.4),R(-.5,.5));r=.68}
    else if(k=='turret'){v=new THREE.Vector3(R(-3,3),R(14,18),R(-2,5));w=new THREE.Vector3(R(3,6)*(Math.random()<.5?-1:1),R(-4,4),R(-4,4));r=.4;o2.trail=2.4}
    else if(k=='barrel'){v=new THREE.Vector3(R(-5,5),R(8,12),R(2,8));w=new THREE.Vector3(R(-5,5),R(-6,6),R(-3,3));r=.16;o2.trail=1.2}
    else if(k[0]=='w'){v=new THREE.Vector3(s*R(4,11),R(4,11),R(-6,8));w=new THREE.Vector3(R(-12,12),R(-6,6),R(-12,12));r=.32;if(Math.random()<.35)o2.trail=1.4}
    else if(k=='hatch'){v=new THREE.Vector3(R(-4,4),R(17,22),R(-2,4));w=new THREE.Vector3(R(-14,14),4,R(-14,14));r=.08}
    else if(k[0]=='s'){v=new THREE.Vector3(s*R(6,10),R(4,8),R(-2,4));w=new THREE.Vector3(R(-3,3),R(-5,5),s*-R(4,8));r=.1}
    else{v=new THREE.Vector3(s*R(2,4),R(2.5,5),R(-2,2));w=new THREE.Vector3(R(-1,1),R(-2,2),s*-R(1.5,3));r=.3}
    fx.throwMesh(o,v,w,r,o2);if(k=='turret')fx.rigid[fx.rigid.length-1].onHit=h=>{if(h>5){shake(.2*n);snd.play('hit');fx.debris(o.position.x,.3,o.position.z,6,0x2a2723,4,.06,.16)}}}
  scene.remove(e.g);fx.emitter({x:e.x,y:1.1,z:e.z,s:1.25,life:28,rate:17});
  for(const q of G.en)if(q.alive&&q.t=='sol'&&Math.hypot(q.x-e.x,q.z-e.z,q.y-1)<8.5)killSold(q,true,c);
  // ammunition cook-off
  for(const t of[.45,.8,1.25])G.pr.push({k:'cook',t:t+R(.15),p:new THREE.Vector3(e.x+R(-1,1),1.4,e.z+R(-1.5,1.5))})}
function hurt(d,x,z,big){if(state!='play')return;G.hp-=d;const a=Math.atan2(x-tank.position.x,tank.position.z-z);G.dirs.push({a,t:big?1.3:.5,m:big?1.3:.5,big});
  if(big){const s=Math.sin(a),c=Math.cos(a);spring.vr+=-s*2.1;spring.vp+=c*1.7;spring.vy+=1.1;shake(.95);hurtFx=Math.min(1,hurtFx+.95);flash(.3);hitstop=.09;snd.play('hurt');vib([90,40,130]);glitch=.45}
  else{shake(.05);hurtFx=Math.min(.42,hurtFx+.09)}
  if(G.hp<=0)die();hud()}
let hurtFx=0,flashFx=0,glitch=0;const flash=a=>{flashFx=Math.min(.6,flashFx+a)};
function die(){G.hp=0;state='dead';G.dead=0;const p=tank.position;fx.explode(0,1.6,p.z,2.1,{deb:30,col:[0x2a2723,0x927b55,0xb79c6e]});snd.play('boom',1.4);snd.engine(0);snd.servo(0);shake(1);flash(.5);hitstop=.35;vib([200,60,300]);
  mPlayer.color.set(0x3a332c);scene.updateMatrixWorld(true);const K={keep:true};
  fx.throwMesh(mgY,new THREE.Vector3(5,13,2),new THREE.Vector3(7,5,3),.2,{...K,trail:1.5});fx.throwMesh(turret,new THREE.Vector3(-2.5,12.5,-1.5),new THREE.Vector3(1.6,1.1,1.9),.55,{...K,trail:2.5});
  for(let i=0;i<4;i++)G.pr.push({k:'cook',t:.5+i*.45,p:new THREE.Vector3(R(-1.2,1.2),1.6,p.z+R(-2,2))});fx.emitter({x:0,y:1.5,z:p.z,s:1.7,life:60,rate:22});
  banner('Tank lost',true,2.2)}
function finish(win){state=win?'won':'over';$('et').textContent=win?'Line broken':'Tank lost';$('ep').textContent=win?'The roadblock is gone and the road ahead is open.':G.d<200?'Shoot rocket teams the moment their marker appears. One hit costs a sixth of your armor.':'You made it '+Math.round(G.d/CFG.end*100)+'% of the way through.';
  $('e1').textContent=G.score.toLocaleString('en-US');$('e2').textContent=G.kT;$('e3').textContent=G.kS;$('e4').textContent=Math.round(G.d)+' m';$('end').classList.add('on');$('hud').classList.remove('on');$('banner').classList.remove('on');snd.engine(.12);snd.servo(0);if(win)snd.play('good')}

function clock(x,z){const a=Math.atan2(x-tank.position.x,tank.position.z-z)/D2R;const h=Math.round(a/30);return h==0?12:h>0?h:12+h}
function enemies(dt){
  const pz=tank.position.z;
  while(G.q.length&&-G.q[0].z-(G.q[0].roll||0)*0<G.d+150){const s=G.q.shift();G.en.push(s.t=='tank'?mkTank(s):mkSold(s))}
  for(let i=G.en.length-1;i>=0;i--){const e=G.en[i];
    if(e.gone||e.z>pz+13){if(!e.gone&&!e.thrown)scene.remove(e.g);G.en.splice(i,1);continue}
    if(!e.alive){if(e.thrown)continue;e.dead+=dt;const k=Math.min(1,e.dead/.42),b=k*k*(k>=1?1:1);e.g.rotation.x=-b*1.5;e.g.rotation.z=b*.35*e.fall;e.g.position.y=Math.max(e.y-e.head+.3>0&&e.win?e.g.position.y:0,0)+(e.win?0:.12*k);if(k>=1&&!e.th){e.th=1;fx.dust(e.x,e.g.position.y+.15,e.z-.6,5,1,2)}if(e.dead>7){scene.remove(e.g);e.gone=true}continue}
    const dz=eye.z-e.z,far=pz-e.z,ayaw=Math.atan2(e.x-eye.x,dz),inArc=dz>13&&Math.abs(ayaw)<maxYaw;e.vt=(e.vt||0)-dt;if(e.vt<=0){e.vt=.12;e.vis=far<67&&inArc&&visible(e)}
    const act=state=='play'&&e.vis;e.kick=Math.max(0,e.kick-dt*7);
    if(e.t=='tank'){
      if(e.z<e.tz){const v=clamp((e.tz-e.z)*.8,.4,4.2);if(far<100){e.z=Math.min(e.tz,e.z+v*dt);e.g.position.z=e.z;e.g.position.y=Math.sin(T*17+e.x)*.012;if(Math.random()<dt*14)fx.p({x:e.x+R(-1.6,1.6),y:.3,z:e.z-2.8,vy:R(.5,1.3),vx:R(-.8,.8),life:R(1,2),s0:.5,s1:2.4,c0:[.66,.58,.46],a:.4,drag:1})}}
      const des=Math.atan2(-(0-e.x),-(pz-e.z)),rel=Math.atan2(Math.sin(des-e.base),Math.cos(des-e.base));e.ty+=clamp(rel-e.ty,-.7*dt,.7*dt);e.tu.rotation.y=e.ty;e.pcs.find(p=>p.userData.k=='barrel');e.ba.position.z=e.kick*.5;e.g.rotation.x=e.kick*-.03;
      if(e.smoke&&Math.random()<dt*16)fx.p({x:e.x+R(-.5,.5),y:2.1,z:e.z,vy:R(1.5,3),vx:.6,life:R(1.4,2.4),s0:.5,s1:2.4,c0:[.12,.11,.1],c1:[.3,.28,.26],a:.6});
      if(act&&far<86&&Math.abs(rel-e.ty)<.1){if(e.cd>0)e.cd-=dt;else{e.ch+=dt/(e.heavy?2.8:3.3);if(e.ch>=1){e.ch=0;e.cd=R(1.4,2.4);tankFire(e)}}}else e.ch=Math.max(0,e.ch-dt)}
    else{e.g.rotation.x=-e.kick*.045;e.g.position.z=e.z-e.kick*.035;
      if(!act){e.ch=Math.max(0,e.ch-dt*.5);continue}
      if(e.rpg){if(far>64)continue;if(e.cd>0&&e.seen){e.cd-=dt;continue}
        if(!e.seen){e.seen=true;e.ch=0;banner('RPG at '+clock(e.x,e.z)+' o’clock',true,2);snd.play('warn');vib(60)}
        const o=e.ch;e.ch+=dt/4.4;const f=e.ch<.5?4:e.ch<.8?8:14;if(Math.floor(o*4.4*f)!=Math.floor(e.ch*4.4*f))snd.play('lock');
        if(e.ch>=1){e.ch=0;e.cd=3.2;e.kick=1;fireRPG(e)}}
      else if(far<74){e.cd-=dt;if(e.cd<=0){if(e.burst<=0)e.burst=3+(Math.random()*3|0);e.burst--;e.kick=1;e.cd=e.burst?.115:R(1,2.4);rifle(e)}}}}
}
function mzl(e){const c=Math.cos(e.ang),s=Math.sin(e.ang),m=e.mz;return{x:e.x+m[0]*c+m[2]*s,y:e.g.position.y+m[1],z:e.z-m[0]*s+m[2]*c}}
function rifle(e){const m=mzl(e),hit=Math.random()<.5,p={x:R(-1.5,1.5)*(hit?1:2.4),y:hit?R(.8,2.4):R(.1,4),z:tank.position.z+R(-3.2,1)};fx.p({...m,life:.05,s0:R(.35,.55),c0:[1,.8,.45],add:1,f:3});fx.p({...m,life:.06,s0:.9,c0:[1,.6,.2],a:.5,add:1,f:1});
  const dx=p.x-m.x,dy=p.y-m.y,dz=p.z-m.z,L=Math.hypot(dx,dy,dz),v=125,life=L/v;fx.shot('rifle',m,dx/L,dy/L,dz/L,v,life);fx.p({...m,vx:dx/L*v,vy:dy/L*v,vz:dz/L*v,st:.012,s0:.09,life,c0:[1,.45,.25],add:1,f:1});snd.play('rifle');G.pr.push({k:'rb',t:life,hit,p,x:e.x,z:e.z})}
function tankFire(e){e.kick=1;const o=e.pcs.find(p=>p.userData.k=='barrel');o.updateWorldMatrix(true,false);const m=new THREE.Vector3(0,0,-2.1).applyMatrix4(o.matrixWorld),hit=Math.random()<.78,p=new THREE.Vector3(hit?R(-.8,.8):R(3,5.5)*(Math.random()<.5?-1:1),hit?1.5:.1,tank.position.z+(hit?-2.6:R(-7,-1)));
  const d=p.clone().sub(m),L=d.length();d.divideScalar(L);fx.muzzleBig(m.x,m.y,m.z,d.x,d.y,d.z,.8);const v=95,life=L/v;fx.shot('shell',m,d.x,d.y,d.z,v,life);fx.p({...xyz(m),vx:d.x*v,vy:d.y*v,vz:d.z*v,st:.018,s0:.2,life,c0:[1,.42,.2],add:1,f:1});fx.p({...xyz(m),vx:d.x*v,vy:d.y*v,vz:d.z*v,s0:.9,life,c0:[1,.3,.1],a:.8,add:1,f:1});
  snd.play('boom',.55);G.pr.push({k:'es',t:life,hit,p,x:e.x,z:e.z,dmg:e.heavy?125:90})}
function fireRPG(e){const m=mzl(e),o=mk(rocketGeo,mEnemy);o.position.set(m.x,m.y,m.z);scene.add(o);snd.play('rocket');fx.light(m.x,m.y,m.z,0xffa050,70,.2,18);
  for(let i=0;i<14;i++)fx.p({x:m.x,y:m.y,z:m.z-1.6,vx:R(-2,2),vy:R(-.6,1.6),vz:-R(2,9),life:R(.7,1.6),s0:.3,s1:1.7,c0:[.8,.77,.72],a:.5,drag:2.6});fx.p({...m,life:.1,s0:1.8,c0:[1,.7,.35],add:1,f:3});
  G.pr.push({k:'rpg',lp:o.position.clone(),lt:fx.tr.t,o,v:15,t:9,x:e.x,z:e.z,tt:0,w:R(6)})}
function projectiles(dt){
  for(let i=G.pr.length-1;i>=0;i--){const p=G.pr[i];p.t-=dt;
    if(p.k=='rpg'){const o=p.o;p.v=Math.min(46,p.v+dt*60);_V.set(0,1.5,tank.position.z-1.5).sub(o.position);const L=_V.length();_V.divideScalar(L);p.w+=dt*9;const wob=Math.min(1,L/20)*2.4;o.position.addScaledVector(_V,p.v*dt);o.position.x+=Math.sin(p.w)*wob*dt;o.position.y+=Math.cos(p.w*1.3)*wob*dt;o.lookAt(o.position.x-_V.x,o.position.y-_V.y,o.position.z-_V.z);
      if(fx.tr.t-p.lt>.045||L<2.4){const b=o.position.clone();for(const s of TR.rocket)fx.tr.seg(p.lp,b,p.lt,fx.tr.t,s);p.lp=b;p.lt=fx.tr.t}
      p.tt+=dt*40;while(p.tt>1){p.tt--;const f=Math.random()*p.v*dt;fx.p({x:o.position.x-_V.x*(f+.5),y:o.position.y-_V.y*(f+.5),z:o.position.z-_V.z*(f+.5),vx:R(-.5,.5),vy:R(-.2,.6),vz:R(-.5,.5),life:R(.8,1.8),s0:.17,s1:R(.7,1.2),c0:[.86,.83,.78],c1:[.6,.57,.53],a:.5,drag:1})}
      fx.p({x:o.position.x-_V.x*.4,y:o.position.y-_V.y*.4,z:o.position.z-_V.z*.4,life:.05,s0:R(.7,1.1),c0:[1,.6,.25],add:1,f:1});
      if(L<2.4){scene.remove(o);G.pr.splice(i,1);const q=o.position;fx.explode(q.x,q.y,q.z,.95,{deb:10,col:[0xb79c6e,0x2a2723,0x927b55]});fx.sparks(q.x,q.y,q.z,26,18,0,.5,-.4);snd.play('boom',.9);hurt(350,p.x,p.z,true);continue}
    }
    if(p.t>0)continue;G.pr.splice(i,1);const q=p.p,e=p.e;
    if(p.k=='bul'){fx.bulletHit(q.x,q.y,q.z,'flesh');if(Math.random()<.6)fx.bulletHit(q.x+R(-.6,.6),q.y-R(.2,.8),q.z+.4,'dust');if(e.alive){e.hp-=CFG.mg.dmg;snd.play('hit');marker(0);if(e.hp<=0)killSold(e)}}
    else if(p.k=='shell'){if(e.alive){q.set(e.x+p.off.x,e.y+p.off.y,e.z+p.off.z);e.hp--;if(e.hp<=0)killTank(e);else{fx.explode(q.x,q.y,q.z,1,{deb:14,col:[0x4a4038,0x2a2723]});fx.sparks(q.x,q.y,q.z,24,16);snd.play('boom',.8);shake(.3);marker(0);e.smoke=true;e.ch=0;e.cd=1.2;pop(e.x,3.4,e.z,'Armor cracked, hit again')}}else{fx.explode(q.x,Math.max(.2,q.y),q.z,.9,{dirt:1});snd.play('boom',.7)}}
    else if(p.k=='cook'){fx.explode(q.x,q.y,q.z,R(.5,.75),{deb:6});for(let k=0;k<8;k++)fx.p({...xyz(q),vx:R(-3,3),vy:R(9,17),vz:R(-3,3),life:R(.4,.8),s0:.5,s1:1.3,c0:[1.2,.8,.35],c1:[.9,.2,.03],add:.5,f:2,drag:2});snd.play('boom',.45);shake(.13)}
    else if(p.k=='rb'){if(p.hit){fx.sparks(q.x,q.y,q.z,5,7);snd.play('ping');hurt(3,p.x,p.z)}else if(q.y<1.2)fx.bulletHit(q.x,.1,q.z,'dust')}
    else if(p.k=='es'){fx.explode(q.x,q.y,q.z,p.hit?.8:1.1,{dirt:!p.hit,deb:10,col:p.hit?[0xb79c6e,0x2a2723]:undefined});snd.play('boom',.8);if(p.hit){fx.sparks(q.x,q.y,q.z,24,18,0,.5,0);hurt(p.dmg,p.x,p.z,true)}else{shake(.45);spring.vr+=q.x>0?.7:-.7}}
  }}

/* ================= HUD ================= */
let sTxt=-1;
function hud(full){const h=clamp(G.hp/CFG.hp,0,1);$('hpf').style.transform=$('hpl').style.transform=`scaleX(${h})`;$('hpt').textContent='Armor '+Math.ceil(h*100)+'%';$('hpw').classList.toggle('low',h<.34);if(full)sTxt=-1}
const FONT='"Avenir Next Condensed","Roboto Condensed","Arial Narrow",system-ui,sans-serif';
const proj=(x,y,z)=>{_V.set(x,y,z).project(cam);return{x:(_V.x*.5+.5)*W,y:(-.5*_V.y+.5)*H,b:_V.z>1}};
function txt(s,x,y,sz,col,al='center',w=700){hx.font=`${w} ${sz}px ${FONT}`;hx.textAlign=al;hx.lineWidth=3;hx.strokeStyle='rgba(10,8,6,.55)';hx.strokeText(s,x,y);hx.fillStyle=col;hx.fillText(s,x,y)}
const line=(...p)=>{hx.beginPath();hx.moveTo(p[0],p[1]);for(let i=2;i<p.length;i+=2)hx.lineTo(p[i],p[i+1]);hx.stroke()};
function corners(x,y,w,h,l){line(x-w,y-h+l,x-w,y-h,x-w+l,y-h);line(x+w-l,y-h,x+w,y-h,x+w,y-h+l);line(x+w,y+h-l,x+w,y+h,x+w-l,y+h);line(x-w+l,y+h,x-w,y+h,x-w,y+h-l)}
const U=()=>clamp(H/390,.85,1.7);
let inset={l:0,r:0,b:0};function readInset(){const c=getComputedStyle($('hud'));inset.l=parseFloat(c.paddingLeft)-18;inset.r=parseFloat(c.paddingRight)-18}
const stickHome=k=>({x:k?W-inset.r-104*U():inset.l+104*U(),y:H-88*U()});
function draw2D(){
  hx.setTransform(hdpr,0,0,hdpr,0,0);hx.clearRect(0,0,W,H);if(state!='play')return;const u=U(),CY='#8ff0d2',OR='#ffb25a',RD='#ff3b1f';hx.lineJoin='round';
  if(glitch>0)hx.translate(R(-9,9)*glitch,R(-5,5)*glitch);
  // enemy markers
  for(const e of G.en){if(!e.alive||!e.vis)continue;
    if(e.t=='tank'){const p=proj(e.x,1.2,e.z),q=proj(e.x,2.7,e.z),s=Math.max(13,(p.y-q.y)*1.25);hx.lineWidth=1.6*u;hx.strokeStyle=e.ch>.7?RD:'rgba(255,190,110,.85)';corners(p.x,p.y,s*1.5,s,6*u);
      if(e.ch>0){hx.fillStyle='rgba(10,8,6,.55)';hx.fillRect(p.x-s*1.5,p.y-s-8*u,s*3,3.5*u);hx.fillStyle=e.ch>.7?RD:OR;hx.fillRect(p.x-s*1.5,p.y-s-8*u,s*3*e.ch,3.5*u)}
      if(e.heavy)for(let i=0;i<2;i++){hx.fillStyle=i<e.hp?OR:'rgba(10,8,6,.6)';hx.fillRect(p.x-s*1.5+i*9*u,p.y+s+4*u,7*u,3*u)}}
    else if(e.rpg&&e.seen){ // thermal-style lock box, laser and countdown
      const m=mzl(e),p=proj(e.x,e.y+.1,e.z),a=proj(m.x,m.y,m.z),b=proj(0,2.3,tank.position.z-2.4),lk=e.cd<=0?e.ch:0,bl=lk>.8?(Math.sin(T*50)>0?1:.35):1,s=Math.max(15*u,lerp(46,19,e.cd>0?1:Math.min(1,lk*2.2))*u);
      const g=hx.createLinearGradient(a.x,a.y,b.x,b.y);g.addColorStop(0,`rgba(255,50,20,${.95*bl})`);g.addColorStop(1,'rgba(255,50,20,.12)');if(lk>0){hx.strokeStyle=g;hx.lineWidth=(1+lk*1.6)*u;line(a.x,a.y,b.x,b.y);
        hx.globalAlpha=bl;const gl=hx.createRadialGradient(a.x,a.y,0,a.x,a.y,7*u);gl.addColorStop(0,'rgba(255,190,160,.95)');gl.addColorStop(.3,'rgba(255,50,20,.6)');gl.addColorStop(1,'rgba(255,50,20,0)');hx.fillStyle=gl;hx.fillRect(a.x-7*u,a.y-7*u,14*u,14*u)}
      hx.globalAlpha=bl;hx.strokeStyle=RD;hx.lineWidth=2.4*u;corners(p.x,p.y,s,s,s*.45);if(lk>0){hx.lineWidth=3*u;hx.beginPath();hx.arc(p.x,p.y,s*1.42,-Math.PI/2,-Math.PI/2+lk*6.283);hx.stroke()}
      const tx='RPG  '+Math.round(tank.position.z-e.z)+' m';hx.font=`700 ${12*u}px ${FONT}`;const w=hx.measureText(tx).width+10*u;hx.fillStyle=RD;hx.fillRect(p.x-w/2,p.y-s*1.5-18*u,w,15*u);hx.fillStyle='#fff';hx.textAlign='center';hx.fillText(tx,p.x,p.y-s*1.5-6.5*u);hx.globalAlpha=1}}
  for(const p of G.pr)if(p.k=='rpg'){const q=proj(p.o.position.x,p.o.position.y,p.o.position.z);if(!q.b){hx.strokeStyle=RD;hx.lineWidth=2*u;hx.save();hx.translate(q.x,q.y);hx.rotate(Math.PI/4);hx.strokeRect(-9*u,-9*u,18*u,18*u);hx.restore();txt('Incoming',q.x,q.y-17*u,12*u,'#ff8a70')}}
  // reticles: MG
  {const w=wM,p=proj(w.pt.x,w.pt.y,w.pt.z),on=!!w.on,s=(on?9:12)*u+G.mrec*3*u;hx.globalAlpha=w.wrong&&!on?.5:1;for(const [c,l]of[['rgba(10,8,6,.5)',4.4*u],[on?RD:CY,2*u]]){hx.strokeStyle=c;hx.lineWidth=l;for(let i=0;i<4;i++){const a=i*Math.PI/2;line(p.x+Math.cos(a)*s,p.y+Math.sin(a)*s,p.x+Math.cos(a)*(s+8*u),p.y+Math.sin(a)*(s+8*u))}}
    hx.fillStyle=on?RD:CY;hx.beginPath();hx.arc(p.x,p.y,1.9*u,0,7);hx.fill();if(w.wrong&&!on)txt('Use cannon',p.x,p.y+33*u,11*u,CY);
    if(G.mark>0){const k=G.markK?1.45:1,q=(8+G.mark*12)*u*k;hx.strokeStyle=G.markK?RD:'#fff';hx.lineWidth=2.4*u;hx.globalAlpha=Math.min(1,G.mark*6);const o=G.markC?proj(wC.pt.x,wC.pt.y,wC.pt.z):p;for(const [a,b]of[[1,1],[-1,1],[1,-1],[-1,-1]])line(o.x+a*q*.45,o.y+b*q*.45,o.x+a*q,o.y+b*q)}hx.globalAlpha=1}
  // cannon
  {const w=wC,p=proj(w.pt.x,w.pt.y,w.pt.z),on=!!w.on,rd=G.reload<=0,s=22*u*(rd?1:1.12),c=on?RD:OR;hx.globalAlpha=w.wrong&&!on?.55:1;
    for(const [cc,l]of[['rgba(10,8,6,.5)',4.6*u],[c,2.1*u]]){hx.strokeStyle=cc;hx.lineWidth=l;for(let i=0;i<4;i++){hx.beginPath();hx.arc(p.x,p.y,s,i*Math.PI/2+.32,(i+1)*Math.PI/2-.32);hx.stroke()}line(p.x-s-7*u,p.y,p.x-s+5*u,p.y);line(p.x+s-5*u,p.y,p.x+s+7*u,p.y);line(p.x-5*u,p.y+5*u,p.x,p.y,p.x+5*u,p.y+5*u)}
    if(!rd){hx.strokeStyle='#fff';hx.lineWidth=3*u;hx.beginPath();hx.arc(p.x,p.y,s+6*u,-Math.PI/2,-Math.PI/2+(1-G.reload/CFG.cannon.reload)*6.283);hx.stroke()}
    txt(Math.round(w.dist)+' m',p.x+s+10*u,p.y+4*u,11*u,c,'left',600);if(w.wrong&&!on)txt('Use machine gun',p.x,p.y+s+17*u,11*u,OR);hx.globalAlpha=1}
  // hit direction
  for(const d of G.dirs){const r=Math.min(W,H)*.36,a=d.a-Math.PI/2;hx.globalAlpha=d.t/d.m*(d.big?1:.45);hx.strokeStyle=RD;hx.lineWidth=(d.big?9:4)*u;hx.beginPath();hx.arc(W/2,H/2,r,a-(d.big?.3:.1),a+(d.big?.3:.1));hx.stroke()}hx.globalAlpha=1;
  for(const p of G.pop){const q=proj(p.x,p.y+p.t*1.3,p.z);if(q.b)continue;hx.globalAlpha=clamp((1.25-p.t)*2.5,0,1);const s=(p.big?17:13)*u*(1+Math.max(0,.14-p.t)*4);txt(p.s,q.x,q.y-10*u,s,p.big?'#ffe0a6':'#fff')}hx.globalAlpha=1;
  // sticks
  for(const [w,k,c,n]of[[wM,0,CY,'Machine gun'],[wC,1,OR,'Cannon']]){if(w.id==null){if(!w.used&&G.hint>0){const q=stickHome(k);hx.globalAlpha=Math.min(1,G.hint);txt(n,q.x,q.y-6*u,18*u,c);txt(k?'Hold and drag to aim at tanks':'Hold and drag to aim at infantry',q.x,q.y+11*u,12*u,'#fff','center',600);hx.globalAlpha=1}continue}
    const h={x:w.bx,y:w.by},r=54*u,act=true;hx.globalAlpha=.95;hx.fillStyle='rgba(12,10,8,.36)';hx.beginPath();hx.arc(h.x,h.y,r,0,7);hx.fill();hx.strokeStyle=c;hx.lineWidth=1.6*u;hx.stroke();
    for(let i=0;i<4;i++){const a=i*Math.PI/2;hx.fillStyle=c;hx.beginPath();const x=h.x+Math.cos(a)*(r-9*u),y=h.y+Math.sin(a)*(r-9*u),q=4.5*u;hx.moveTo(x+Math.cos(a)*q,y+Math.sin(a)*q);hx.lineTo(x+Math.cos(a+2.3)*q,y+Math.sin(a+2.3)*q);hx.lineTo(x+Math.cos(a-2.3)*q,y+Math.sin(a-2.3)*q);hx.fill()}
    if(k&&G.reload>0){hx.strokeStyle='#fff';hx.lineWidth=4*u;hx.beginPath();hx.arc(h.x,h.y,r,-Math.PI/2,-Math.PI/2+(1-G.reload/CFG.cannon.reload)*6.283);hx.stroke()}
    // finger position is a thin ring, the solid knob is the weapon's real turn rate catching up
    const R1=r*.62;if(act){hx.strokeStyle='rgba(255,255,255,.55)';hx.lineWidth=1.5*u;hx.beginPath();hx.arc(h.x+w.sx*R1,h.y+w.sy*R1,23*u,0,7);hx.stroke()}
    hx.fillStyle=w.on?RD:c;hx.beginPath();hx.arc(h.x+w.vx*R1,h.y+w.vy*R1,20*u,0,7);hx.fill();
    hx.strokeStyle='#17120d';hx.lineWidth=2.4*u;const kx=h.x+w.vx*R1,ky=h.y+w.vy*R1;if(k){hx.beginPath();hx.arc(kx,ky,7*u,0,7);hx.stroke();line(kx,ky-11*u,kx,ky-4*u);line(kx-11*u,ky,kx-4*u,ky);line(kx+4*u,ky,kx+11*u,ky)}else for(const o of[-5,0,5])line(kx+o*u,ky-7*u,kx+o*u,ky+7*u);
    hx.globalAlpha=1}
}

/* ================= input ================= */
const pt=e=>rot?{x:e.clientY,y:innerWidth-e.clientX}:{x:e.clientX,y:e.clientY};
function setStick(w,p){const r=54*U()*.95;let x=(p.x-w.bx)/r,y=(p.y-w.by)/r;const m=Math.hypot(x,y);if(m>1){x/=m;y/=m}w.sx=x;w.sy=y}
// A stick exists only while a finger is down. Release hides it and stops the weapon dead.
const release=w=>{w.id=null;w.sx=w.sy=w.vx=w.vy=0},releaseAll=()=>{release(wM);release(wC)};
function press(id,p){const w=p.x>W/2?wC:wM;release(w);w.id=id;w.used=true;w.bx=p.x;w.by=p.y}   // a new tap always wins, centred on the finger
// touch: every event carries the full list of fingers still down, so a missed "end" can never leave a stick behind
const sync=e=>{for(const w of[wM,wC])if(w.id!=null&&w.id!=='mouse'&&![...e.touches].some(t=>t.identifier===w.id))release(w)};
addEventListener('touchstart',e=>{sync(e);if(state!='play'||e.target.closest?.('button'))return;e.preventDefault();for(const t of e.changedTouches)press(t.identifier,pt(t))},{passive:false});
addEventListener('touchmove',e=>{e.preventDefault();sync(e);for(const t of e.changedTouches)for(const w of[wM,wC])if(w.id===t.identifier)setStick(w,pt(t))},{passive:false});
for(const n of['touchend','touchcancel'])addEventListener(n,sync);
// mouse (desktop)
addEventListener('mousedown',e=>{if(state=='play'&&!e.target.closest?.('button'))press('mouse',pt(e))});
addEventListener('mousemove',e=>{for(const w of[wM,wC])if(w.id==='mouse'){if(e.buttons)setStick(w,pt(e));else release(w)}});
addEventListener('mouseup',()=>{for(const w of[wM,wC])if(w.id==='mouse')release(w)});
for(const n of['blur','pagehide','resize'])addEventListener(n,releaseAll);document.addEventListener('visibilitychange',releaseAll);
addEventListener('contextmenu',e=>e.preventDefault());
const keys={};const KS=['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowLeft','ArrowDown','ArrowRight'];
addEventListener('keydown',e=>{if(KS.includes(e.code)){keys[e.code]=1;e.preventDefault()}});addEventListener('keyup',e=>{if(KS.includes(e.code)){keys[e.code]=0;const w=e.code[0]=='K'?wM:wC;if(w.id==null)w.sx=w.sy=0}});
function keyb(){for(const [w,a]of[[wM,KS.slice(0,4)],[wC,KS.slice(4)]]){if(w.id!=null)continue;const x=(keys[a[3]]||0)-(keys[a[1]]||0),y=(keys[a[2]]||0)-(keys[a[0]]||0);if(x||y){const m=Math.hypot(x,y);w.sx=x/m;w.sy=y/m}else if(a.some(k=>keys[k]===0)){w.sx=w.sy=0}}}
function start(){snd.init();$('menu').classList.remove('on');$('end').classList.remove('on');$('fs').style.display='none';reset();readInset();state='play';$('hud').classList.add('on');snd.engine(.3);menuT=0;introT=0;banner('Advance to the roadblock',false,2.2)}
let introT=0;$('play').onclick=start;$('again').onclick=start;
$('mute').onclick=()=>{$('mw').style.opacity=snd.mute()?1:.12};
const inst=navigator.standalone||matchMedia('(display-mode: standalone)').matches||matchMedia('(display-mode: fullscreen)').matches;if(inst||!document.documentElement.requestFullscreen)$('fs').style.display='none';
$('fs').onclick=()=>{document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen().then(()=>screen.orientation?.lock?.('landscape').catch(()=>{})).catch(()=>{})};
document.addEventListener('visibilitychange',()=>{if(snd.c)document.hidden?snd.c.suspend():snd.c.resume()});

/* ================= loop ================= */
const camP=new THREE.Vector3(),camL=new THREE.Vector3();
function step(raw){
  T+=raw;let dt=raw;if(hitstop>0){hitstop-=raw;dt*=.12}if(state=='dead'){dt*=.55;G.dead+=raw;if(G.dead>2.9)finish(false)}
  const pz=tank.position.z;
  if(state=='play'){
    introT=Math.min(1,introT+raw/1.6);const last=G.d>=CFG.end;G.v=damp(G.v,last?0:CFG.speed,1.1,dt);G.d+=G.v*dt;tank.position.z=-G.d;keyb();
    const sec=Math.min(2,Math.floor(G.d/CFG.end*3));if(sec>G.sector){G.sector=sec;const h=Math.min(CFG.hp-G.hp,1050);G.hp+=h;hud();banner('Sector '+(sec+1)+', armor repaired',false,2.2);snd.play('good')}
    if(last&&!G.q.length&&!G.en.some(e=>e.alive&&(e.t=='tank'||e.rpg))){G.wrap+=raw;if(G.wrap>2.6)finish(true)}
    if(last&&!G.lastB){G.lastB=1;banner('Clear the roadblock',true,2.4)}
  }else if(state=='menu'||state=='over'||state=='won')G.v=damp(G.v,0,2,dt);
  // hull spring + suspension rumble
  const n=Math.min(4,Math.ceil(dt/.012));for(let i=0;i<n;i++){const h=dt/n;for(const [a,b,k,c]of[['p','vp',95,8],['r','vr',95,8],['y','vy',150,11]]){spring[b]+=(-spring[a]*k-spring[b]*c)*h;spring[a]+=spring[b]*h}}
  const rum=G.v/CFG.speed;body.position.y=spring.y*.5+Math.sin(G.d*5.1)*.012*rum;body.rotation.x=spring.p*.9+Math.sin(G.d*1.7)*.006*rum;body.rotation.z=-spring.r*.9+Math.sin(G.d*1.13+1)*.005*rum;tracks(G.d);
  eye.set(0,CFG.eye[1],tank.position.z+CFG.eye[2]);
  enemies(dt);
  if(state=='play'){
    aim(wM,'mg',dt);aim(wC,'cannon',dt);
    const tp=turret.position,des=Math.atan2(-(wC.pt.x),-(wC.pt.z-(tank.position.z+tp.z)));turret.rotation.y=damp(turret.rotation.y,des,16,dt);
    const L=Math.hypot(wC.pt.x,wC.pt.z-tank.position.z);gun.rotation.x=damp(gun.rotation.x,clamp(Math.atan2(wC.pt.y-1.95,L),-.12,.3),14,dt);
    mgY.updateWorldMatrix(true,false);_V.setFromMatrixPosition(mgY.matrixWorld);const mx=_V.x,my=_V.y+.5,mz=_V.z,md=Math.atan2(-(wM.pt.x-mx),-(wM.pt.z-mz));let dy=md-turret.rotation.y-mgY.rotation.y;mgY.rotation.y+=Math.atan2(Math.sin(dy),Math.cos(dy))*(1-Math.exp(-26*dt));mgP.rotation.x=damp(mgP.rotation.x,clamp(Math.atan2(wM.pt.y-my,Math.hypot(wM.pt.x-mx,wM.pt.z-mz)),-.3,.5),24,dt);
    snd.servo(Math.min(1,Math.abs(wC.vx)+Math.abs(wC.vy)*.4));
    const pr0=G.reload;G.reload-=dt;if(pr0>0&&G.reload<=0){snd.play('reload')}
    if(wC.on&&G.reload<=0){G.markC=true;fireCannon(wC.on)}
    G.mgT-=dt;if(wM.on&&G.mgT<=0){G.markC=false;G.mgT=CFG.mg.rate;fireMG(wM.on)}
    // exhaust + track dust, battle damage smoke
    if(Math.random()<dt*22)fx.p({x:R(-1,1),y:1.2,z:tank.position.z+4,vz:R(1,2.4),vy:R(.4,1),life:R(.5,1.1),s0:.3,s1:1.2,c0:[.45,.42,.38],a:.16});
    if(Math.random()<dt*26*rum){const s=Math.random()<.5?-1:1;fx.p({x:s*R(1.2,1.9),y:.2,z:tank.position.z+R(2.6,3.8),vx:s*R(0,.7),vz:R(.4,1.6),vy:R(.3,1),life:R(.8,1.7),s0:.3,s1:R(1.1,1.9),c0:[.66,.58,.46],a:.34,drag:1})}
    if(G.hp<CFG.hp*.4&&Math.random()<dt*(G.hp<CFG.hp*.2?26:12))fx.p({x:R(-.8,.8),y:1.7,z:tank.position.z+2.7,vy:R(1.5,3),vx:R(.2,1),vz:R(0,1),life:R(1,2),s0:.35,s1:1.8,c0:[.14,.12,.11],c1:[.3,.28,.26],a:.42});
    G.hint-=raw;G.streakT-=dt;if(G.streakT<0)G.streak=0}
  G.rec=Math.max(0,G.rec-dt*2.4);barrel.position.z=state=='dead'?barrel.position.z:.62*(G.rec>.86?(1-G.rec)/.14:Math.pow(G.rec/.86,1.6));G.mrec=Math.max(0,G.mrec-dt*14);mgG.position.z=G.mrec*.09;
  projectiles(dt);fx.update(dt,tank.position.z);
  for(const a of[G.pop,G.dirs])for(let i=a.length-1;i>=0;i--){const p=a[i];if(a===G.pop){p.t+=raw;if(p.t>1.25)a.splice(i,1)}else{p.t-=raw;if(p.t<=0)a.splice(i,1)}}G.mark-=raw;
  // ambience: distant artillery
  lastFar-=raw;if(lastFar<0){lastFar=R(2.5,7);sky.material.uniforms.fl.value=R(.3,.75);sky.material.uniforms.fx.value=R(-.6,.6);if(state!='menu')snd.play('far')}sky.material.uniforms.fl.value*=Math.exp(-raw*(Math.random()<.2?1:5));
  camera(raw);
  const z=tank.position.z;sun.target.position.set(0,0,z-22);sun.position.set(-34,46,z-22-46);sky.position.copy(cam.position);ground.position.set(0,0,Math.round(z/10)*10);tzU.value=z+2.6;for(const c of colliders)c.m.visible=c.s>-z-50&&c.s<-z+165;
  hurtFx=Math.max(0,hurtFx-raw*1.5);flashFx=Math.max(0,flashFx-raw*3.2);glitch=Math.max(0,glitch-raw);const low=state=='play'&&G.hp<CFG.hp*.3?.3+.14*Math.sin(T*6):0;$('hurt').style.opacity=Math.max(hurtFx,low).toFixed(3);$('flash').style.opacity=flashFx.toFixed(3);
  if(G.shown<G.score)G.shown=Math.min(G.score,G.shown+Math.max(2,(G.score-G.shown)*.14));const sc=Math.round(G.shown);if(sc!=sTxt){sTxt=sc;$('score').textContent=sc.toLocaleString('en-US')}
  if(state=='play'){$('prf').style.width=Math.min(100,G.d/CFG.end*100)+'%';const q=G.d>=CFG.end?'Roadblock':'Sector '+(G.sector+1)+', '+Math.round(CFG.end-G.d)+' m to go';if(q!=step.q)$('prt').textContent=step.q=q}
}
function camera(dt){
  const z=tank.position.z;trauma=Math.max(0,trauma-dt*1.35);kick=Math.max(0,kick-dt*3.4);fovK=damp(fovK,0,7,dt);
  const orb=a=>{camP.set(Math.sin(a)*8.6,2.3,z+Math.cos(a)*8.6);camL.set(0,1.55,z)};let fov=42;
  if(state=='menu'){menuT+=dt;const a=2.62+Math.sin(menuT*.16)*.3;orb(a);camP.y=1.9;fov=45;// keep tank right of the title
    const rx=Math.cos(a),rz=-Math.sin(a);camL.x-=rx*1.75;camL.z-=rz*1.75}
  else if(state=='dead'||state=='over'||state=='won'){menuT+=dt;const k=Math.min(1,menuT/3),e=k*k*(3-2*k),a=.1+menuT*.1;camP.set(lerp(eye.x,Math.sin(a)*13,e),lerp(eye.y,5,e),lerp(eye.z,z+Math.cos(a)*13,e));camL.set(lerp(0,-3*Math.cos(a),e),lerp(1,1.8,e),z-lerp(12,0,e))}
  else{menuT=0;camYaw=damp(camYaw,wC.yaw*.2+wM.yaw*.1,4,dt);const k=1-Math.pow(1-introT,3);
    camP.set(0,eye.y+spring.y*.12+kick*.1,eye.z+kick*kick*.5);camL.set(Math.sin(camYaw)*30,eye.y-5.0,eye.z-Math.cos(camYaw)*30);
    if(k<1){const p=camP.clone(),l=camL.clone();orb(2.62+(6.283-2.62)*k);camP.lerp(p,k);camL.lerp(l,k)}}
  const s=trauma*trauma,t=T*31;const nz=(a)=>Math.sin(t*a)+Math.sin(t*a*1.73+a*9)*.6;
  cam.position.copy(camP);cam.position.x+=nz(1.1)*s*.27;cam.position.y+=nz(1.37)*s*.24;cam.position.z+=nz(.9)*s*.2;cam.lookAt(camL);cam.rotateZ(nz(1.21)*s*.034+spring.r*.05);cam.rotateX(nz(1.5)*s*.014+kick*kick*.012);
  const f=fov+fovK;if(Math.abs(cam.fov-f)>.01){cam.fov=f;cam.updateProjectionMatrix()}cam.updateMatrixWorld();cam.matrixWorldInverse.copy(cam.matrixWorld).invert()}
let lt=0,acc=0,cnt=0;
function frame(t){requestAnimationFrame(frame);const raw=Math.min(.05,(t-lt)/1000||.016),real=t-lt;lt=t;if(document.hidden)return;
  step(raw);renderer.render(scene,cam);draw2D();
  // adaptive resolution
  if(real<200){acc+=real;if(++cnt>=70){const a=acc/cnt;acc=cnt=0;if(a>21&&pr>1){pr=Math.max(1,pr-.25);resize()}else if(a>27&&sun.shadow.mapSize.x>1024){sun.shadow.mapSize.set(1024,1024);sun.shadow.map?.dispose();sun.shadow.map=null}}}}
resize();reset();G.v=0;$('menu').classList.add('on');hud(true);
if(/[?&]dev/.test(location.search))window.dev={step,start,wM,wC,CFG,fx,cam,scene,renderer,killTank,hurt,draw2D,get G(){return G},get state(){return state},get maxYaw(){return maxYaw},render(){renderer.render(scene,cam);draw2D()}};
step(.016);renderer.compile(scene,cam);requestAnimationFrame(t=>{lt=t;frame(t);$('load').style.opacity=0});
