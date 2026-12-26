import * as THREE from 'three';
import {clamp,lerp,smooth,U,createSky} from './sky.js';
import {ROAD,createTrack,wetAt,createRoadMaterial,createTerrainMaterial,createFoliage,createScenery,createSea} from './world.js';
import {makeSkater,makeVehicle,makeHazard,makeStar} from './actors.js';
import {createAudio} from './audio.js';

const $=id=>document.getElementById(id);
THREE.ColorManagement.enabled=false; // flat, painted colours exactly as authored
const params=new URLSearchParams(location.search);
const store={get(k,d){try{const v=localStorage.getItem('gs13_'+k);return v===null?d:JSON.parse(v);}catch(e){return d;}},
             set(k,v){try{localStorage.setItem('gs13_'+k,JSON.stringify(v));}catch(e){}}};

/* ================= maps ================= */
const MAPS=[
 {name:'Coastal Downhill',em:'🌊',sky:['#0c3f9e','#1f70d6','#b9e4fa'],wisp:'#cfe9ff',stars:0,cloud:['#ffffff','#a9c8ee','#7ea4de'],cloudA:1,fog:'#9fcaee',
  g1:'#367a40',g2:'#6fa63c',g3:'#255a40',pine:'#265f46',leaf:'#3b7c3d',bush:'#316e3a',grass:'#4a8838',sea:['#1762b4','#2aa9c9','#e8fbff'],
  road:['#475370','#69738e'],hills:['#5e8cc2','#3d7590','#33745c'],tint:'#ffffff',lamps:false},
 {name:'Sunset Coast',em:'🌇',sky:['#27206e','#b14a8c','#ffc07a'],wisp:'#ffd0b8',stars:.12,cloud:['#ffe2c4','#e58a96','#8a5a9e'],cloudA:1,fog:'#e79a94',
  g1:'#4f6a44',g2:'#a39a48',g3:'#38503f',pine:'#35563e',leaf:'#7d7336',bush:'#5c6636',grass:'#8c8a3a',sea:['#4a3f8e','#c06a8a','#ffe0c8'],
  road:['#4a4263','#736079'],hills:['#8e6aa0','#5d4a7c','#46405f'],tint:'#ffd9c8',lamps:true},
 {name:'Neon Night',em:'🌃',sky:['#02021a','#10134e','#46287e'],wisp:'#3a3a8a',stars:.9,cloud:['#5560b0','#2d3178','#1b1d52'],cloudA:.8,fog:'#1d1a50',
  g1:'#123a48',g2:'#1c5560',g3:'#0d2638',pine:'#124050',leaf:'#1a4c58',bush:'#154452',grass:'#1d5a60',sea:['#0a1248','#22307e','#40e0ff'],
  road:['#1b1e3c','#2b2f55'],hills:['#242668','#1a1c50','#12163c'],tint:'#8c96e0',lamps:true},
 {name:'Sakura Road',em:'🌸',sky:['#2f7fd0','#72bdf0','#ffe4ee'],wisp:'#ffffff',stars:0,cloud:['#ffffff','#e4c4e0','#b8a4d8'],cloudA:1,fog:'#cfe0f4',
  g1:'#5a9a4c',g2:'#a2cc62',g3:'#468248',pine:'#f08cb8',leaf:'#ffabcc',bush:'#e98fb4',grass:'#72ac48',sea:['#2a78c4','#55c0d4','#ffffff'],
  road:['#5a5e7a','#80829c'],hills:['#86a8d8','#6e94b8','#76a88c'],tint:'#ffffff',lamps:false},
 {name:'Snow Peak',em:'🏔️',sky:['#3f74b8','#86bce8','#f2faff'],wisp:'#ffffff',stars:0,cloud:['#ffffff','#cfdff2','#a8c0e2'],cloudA:1,fog:'#dbeafa',
  g1:'#dde9f6',g2:'#ffffff',g3:'#b9cde6',pine:'#3a7068',leaf:'#cfe2f0',bush:'#dcebf6',grass:'#e8f2fc',sea:['#3a6a9e','#6aa4c4','#ffffff'],
  road:['#566683','#7b89a4'],hills:['#b6cce8','#94aed0','#dfeaf6'],tint:'#f0f6ff',lamps:false},
 {name:'Desert Dusk',em:'🏜️',sky:['#33256c','#bd5a48','#ffc47a'],wisp:'#ffc9a0',stars:.2,cloud:['#ffd9ac','#d3806a','#8b4f72'],cloudA:.85,fog:'#e0976c',
  g1:'#c98d58',g2:'#e8b672',g3:'#a86c48',pine:'#47764e',leaf:'#6e8448',bush:'#8a8448',grass:'#b89a50',sea:['#6a4a86','#c87a6a','#ffe4c0'],
  road:['#5f4f58','#85706c'],hills:['#b06a62','#8a5058','#a8643e'],tint:'#ffdcc0',lamps:true}];
const LOOKS=[
 {n:'Navy',body:'#7f9ccc',sleeve:'#2c3a6c',bottom:'#1c1e2c',hair:'#5a3628',tie:'#22243a'},
 {n:'Coral',body:'#ff8a7a',sleeve:'#c8394e',bottom:'#2a2233',hair:'#3a241c',tie:'#ffd166'},
 {n:'Mint',body:'#c8f0e0',sleeve:'#1f8f80',bottom:'#203040',hair:'#20182a',tie:'#ff5d8f'},
 {n:'Grape',body:'#c9a8f4',sleeve:'#6a36b8',bottom:'#22192e',hair:'#7a4a22',tie:'#4cc9f0'}];
const BOARDS=['#f59419','#ffd166','#ff3d8f','#13bfa6'];

let mapIdx=clamp(params.has('map')?+params.get('map')||0:store.get('map3',0),0,5),
    lookIdx=clamp(store.get('outfit',0),0,3),boardIdx=clamp(store.get('board',0),0,3),
    gfx=params.get('gfx')||store.get('gfx','high'),best=store.get('best3',0);
const LEVELS={
 low:{q:0,refl:0,msaa:0,props:.45,sky:2048},
 mid:{q:0,refl:.4,msaa:0,props:.75,sky:2048},
 high:{q:0,refl:.6,msaa:4,props:1,sky:2048},
 ultra:{q:1,refl:.8,msaa:4,props:1.15,sky:4096},
 max:{q:2,refl:1,msaa:4,props:1.3,sky:6144}};
if(!LEVELS[gfx])gfx='high';
/* render pixels per CSS pixel for each level; ultra/max also supersample low-density screens */
function pixelRatio(g){const d=devicePixelRatio||1,w=innerWidth||1,h=innerHeight||1;
 if(g==='low')return Math.min(d,1);if(g==='mid')return Math.min(d,1.4);if(g==='high')return Math.min(d,2);
 const want=g==='ultra'?clamp(d,1.5,3):clamp(d*1.35,2,4),budget=g==='ultra'?5.2e6:8.6e6;
 return Math.max(Math.min(d,2),Math.min(want,Math.sqrt(budget/(w*h))));}

/* ================= renderer ================= */
const canvas=$('c');
const renderer=new THREE.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'});
renderer.outputColorSpace=THREE.LinearSRGBColorSpace;
const scene=new THREE.Scene();
scene.fog=new THREE.Fog('#9fcaee',90,460);
const camera=new THREE.PerspectiveCamera(62,1,.12,1600);
const hemi=new THREE.HemisphereLight('#ffffff','#8fa6d8',1.9);scene.add(hemi);
const sunL=new THREE.DirectionalLight('#fff2d8',1.5);sunL.position.set(-5,8,4);scene.add(sunL,sunL.target);

const sky=createSky(renderer,scene),track=createTrack(),roadMat=createRoadMaterial(),terrMat=createTerrainMaterial(),
      fol=createFoliage(),scenery=createScenery(scene,track,roadMat,terrMat,fol),sea=createSea(scene),audio=createAudio();

/* ---------- planar mirror for the wet road ---------- */
const reflRT=new THREE.WebGLRenderTarget(512,256);
const mirror=new THREE.PerspectiveCamera();
const texMat=roadMat.uniforms.texMat.value;roadMat.uniforms.reflMap.value=reflRT.texture;
const _f=new THREE.Vector3(),_u=new THREE.Vector3(),_t=new THREE.Vector3();
function renderReflection(){
 camera.updateMatrixWorld();
 _f.set(0,0,-1).applyQuaternion(camera.quaternion);_u.set(0,1,0).applyQuaternion(camera.quaternion);
 mirror.position.set(camera.position.x,-camera.position.y,camera.position.z);
 mirror.up.set(_u.x,-_u.y,_u.z);mirror.lookAt(_t.set(mirror.position.x+_f.x,mirror.position.y-_f.y,mirror.position.z+_f.z));
 mirror.projectionMatrix.copy(camera.projectionMatrix);mirror.updateMatrixWorld();
 texMat.set(.5,0,0,.5,0,.5,0,.5,0,0,.5,.5,0,0,0,1).multiply(mirror.projectionMatrix).multiply(mirror.matrixWorldInverse);
 scenery.setReflecting(true);sea.sea.visible=false;blob.visible=false;ghostBlob.visible=false;
 renderer.setRenderTarget(reflRT);renderer.render(scene,mirror);
 scenery.setReflecting(false);sea.sea.visible=true;blob.visible=true;ghostBlob.visible=true;
}

/* ---------- post: speed blur, vignette, a little punch ---------- */
let sceneRT=new THREE.WebGLRenderTarget(4,4,{samples:4});
const postMat=new THREE.ShaderMaterial({depthTest:false,depthWrite:false,uniforms:{map:{value:sceneRT.texture},blur:{value:0},time:U.time,sharp:{value:0},px:{value:new THREE.Vector2()}},
 vertexShader:'varying vec2 vU;void main(){vU=uv;gl_Position=vec4(position.xy,0.,1.);}',
 fragmentShader:`uniform sampler2D map;uniform float blur,time,sharp;uniform vec2 px;varying vec2 vU;
 float h(float n){return fract(sin(n*91.7)*4758.5);}
 void main(){vec2 d=vU-vec2(.5,.56);float r=length(d);float k=blur*smoothstep(.2,.75,r);
  vec3 c=vec3(0.);for(int i=0;i<7;i++){c+=texture2D(map,vU-d*k*(float(i)/6.)*.085).rgb;}c/=7.;
  if(sharp>0.){vec3 o=texture2D(map,vU).rgb,a1=texture2D(map,vU+vec2(px.x,0.)).rgb,a2=texture2D(map,vU-vec2(px.x,0.)).rgb,
    a3=texture2D(map,vU+vec2(0.,px.y)).rgb,a4=texture2D(map,vU-vec2(0.,px.y)).rgb;
    vec3 mn=min(o,min(min(a1,a2),min(a3,a4))),mx=max(o,max(max(a1,a2),max(a3,a4)));
    vec3 s=clamp(o+(o-(a1+a2+a3+a4)*.25)*sharp,mn,mx);c+=(s-o)*(1.-smoothstep(0.,.02,k));}
  float a=atan(d.y,d.x)*38.;float l=step(.93,h(floor(a)+floor(time*18.)*7.))*smoothstep(.42,.8,r)*blur*(1.-abs(fract(a)-.5)*2.);
  c+=l*.2;
  float g=dot(c,vec3(.299,.587,.114));c=mix(vec3(g),c,1.1);c=(c-.5)*1.04+.51;
  c*=vec3(.95,.965,1.);c*=1.-smoothstep(.45,.95,r)*.3;
  gl_FragColor=vec4(c,1.);}`});
const postScene=new THREE.Scene(),postCam=new THREE.OrthographicCamera(-1,1,1,-1,0,1);
{const q=new THREE.Mesh(new THREE.PlaneGeometry(2,2),postMat);q.frustumCulled=false;postScene.add(q);}

/* ================= actors ================= */
const player=makeSkater(LOOKS[lookIdx],BOARDS[boardIdx]);scene.add(player.root);
const ren=makeSkater({body:'#f08ab0',sleeve:'#7a3aa8',bottom:'#23263c',hair:'#2a2440',tie:'#4cc9f0',hood:false},'#4cc9f0');scene.add(ren.root);
const blobTex=(()=>{const cv=document.createElement('canvas');cv.width=cv.height=64;const g=cv.getContext('2d');const gr=g.createRadialGradient(32,32,3,32,32,31);
 gr.addColorStop(0,'rgba(8,14,40,.75)');gr.addColorStop(1,'rgba(8,14,40,0)');g.fillStyle=gr;g.fillRect(0,0,64,64);return new THREE.CanvasTexture(cv);})();
const mkBlob=()=>{const m=new THREE.Mesh(new THREE.PlaneGeometry(1,1).rotateX(-Math.PI/2),new THREE.MeshBasicMaterial({map:blobTex,transparent:true,depthWrite:false}));scene.add(m);return m;};
const blob=mkBlob(),ghostBlob=mkBlob();

/* traffic, hazards, stars: all pooled */
const cars=[['van','#4fbfa6'],['car','#2f4f9e'],['car','#d8dde8'],['van','#f0a23c'],['car','#d84a4a'],['car','#27304c']].map(([k,c])=>{
 const m=makeVehicle(k,c);m.visible=false;scene.add(m);return {m,s:0,d:0,v:0,on:false,passed:false,kind:k};});
const hazards=Array.from({length:10},(_,i)=>{const m=makeHazard(i%3?'cone':'barrier');m.visible=false;scene.add(m);return {m,s:0,d:0,on:false,passed:false,kind:i%3?'cone':'barrier'};});
const stars=Array.from({length:40},()=>{const m=makeStar();m.visible=false;scene.add(m);return {m,s:0,d:0,y:.8,on:false};});

/* spray / smoke particles */
const NP=420,pp=new Float32Array(NP*3),pa=new Float32Array(NP),ps=new Float32Array(NP),pv=new Float32Array(NP*3),pl=new Float32Array(NP),pm=new Float32Array(NP);
const pGeo=new THREE.BufferGeometry();pGeo.setAttribute('position',new THREE.BufferAttribute(pp,3));pGeo.setAttribute('a',new THREE.BufferAttribute(pa,1));pGeo.setAttribute('s',new THREE.BufferAttribute(ps,1));
const pMat=new THREE.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{h:{value:700}},
 vertexShader:'attribute float a,s;uniform float h;varying float vA;void main(){vA=a;vec4 mv=modelViewMatrix*vec4(position,1.);gl_PointSize=s*h/max(1.,-mv.z);gl_Position=projectionMatrix*mv;}',
 fragmentShader:'varying float vA;void main(){float d=length(gl_PointCoord-.5);if(d>.5)discard;gl_FragColor=vec4(.9,.96,1.,vA*smoothstep(.5,.22,d));}'});
const pts=new THREE.Points(pGeo,pMat);pts.frustumCulled=false;scene.add(pts);
let pc=0;
function emit(x,y,z,vx,vy,vz,life,size){const i=pc;pc=(pc+1)%NP;pp.set([x,y,z],i*3);pv.set([vx,vy,vz],i*3);pl[i]=pm[i]=life;ps[i]=size;}
function updateParticles(dt){for(let i=0;i<NP;i++){if(pl[i]<=0){pa[i]=0;continue;}pl[i]-=dt;pv[i*3+1]-=6*dt;
  for(let k=0;k<3;k++)pp[i*3+k]+=pv[i*3+k]*dt;if(pp[i*3+1]<.02){pp[i*3+1]=.02;pv[i*3+1]=0;}pa[i]=Math.max(0,pl[i]/pm[i])*.85;}
 pGeo.attributes.position.needsUpdate=pGeo.attributes.a.needsUpdate=pGeo.attributes.s.needsUpdate=true;}

/* ================= state ================= */
let state='menu',S=0,D=.6,vd=0,v=7,y=0,vy=0,air=false,flip=0,elapsed=0,score=0,bonus=0,starCount=0,
    slideT=0,sliding=false,slideDir=1,slidePts=0,roll=0,yawVis=0,shake=0,overT=0,toastT=0,hintT=0,offT=0,splashT=0,
    renS=5,renD=-1.1,renAhead=true,passCool=0,nextEvent=0,nextTraffic=520,nextHaz=470,nextStar=330,menuT=0,safeT=0;
const keys={l:false,r:false,up:false,space:false};
let dragSteer=0,gyroOn=false,gyroSteer=0,gyroZero=null;

function toast(title,sub,time){const t=$('toast');$('tTitle').style.color=title==='Past Ren'?'#7fe3ff':'#fff';$('tTitle').textContent=title;$('tSub').textContent=sub||'';t.classList.remove('show');void t.offsetWidth;t.classList.add('show');toastT=time||1.3;}

function clearActors(){for(const list of[cars,hazards,stars])for(const o of list){o.on=false;o.m.visible=false;}}
function spawn(list,s,d,extra,filter){const o=list.find(o=>!o.on&&(!filter||filter(o)));if(!o)return null;Object.assign(o,{s,d,on:true,passed:false},extra||{});o.m.visible=true;return o;}
const starLine=(s,d,n)=>{for(let i=0;i<n;i++)spawn(stars,s+i*3,d,{y:.85});};

function reset(){
 S=0;D=1.0;vd=0;v=24/3.6;y=vy=0;air=false;flip=0;elapsed=0;score=bonus=starCount=0;slideT=slidePts=0;sliding=false;roll=0;shake=0;offT=0;
 hintT=0;renS=5;renD=-1.15;renAhead=true;passCool=0;nextEvent=0;nextTraffic=540;nextHaz=480;nextStar=330;toastT=0;safeT=0;
 $('toast').classList.remove('show');clearActors();track.reset();scenery.clear();scenery.update(S,true);camInit=true;
}
/* scripted beats that reproduce the reference run */
const EVENTS=[
 [112,()=>spawn(cars,S+78,-2.85,{v:-11},o=>o.kind==='van')],
 [276,()=>spawn(cars,S+62,-2.8,{v:9},o=>o.kind==='car')],
 [330,()=>starLine(360,1.7,6)],
 [430,()=>{starLine(455,-1.6,6);}]];

function start(){
 reset();state='playing';document.body.className=document.body.className.replace(/\b(menu|over|paused)\b/g,'');document.body.classList.add('playing');
 $('menu').style.display=$('overOv').style.display=$('pauseOv').style.display='none';$('hud').style.display='block';
 $('keys').classList.remove('gone');updateHUD();
}
function toMenu(){state='menu';reset();v=8;renS=9;document.body.classList.remove('playing');
 $('hud').style.display=$('overOv').style.display=$('pauseOv').style.display='none';$('menu').style.display='';
 $('bestLine').textContent=best?'Best score '+best:'Set your first score';}
function pause(){if(state!=='playing')return;state='paused';$('pauseStats').innerHTML='Score <b>'+score+'</b> · '+Math.floor(S)+' m · ★ '+starCount;$('pauseOv').style.display='flex';audio.set(0,false,false,false);}
function resume(){if(state!=='paused')return;state='playing';$('pauseOv').style.display='none';}
function crash(){if(state!=='playing'||safeT>0)return;state='over';overT=1.1;shake=.8;audio.crash();
 for(let i=0;i<60;i++)emit(player.root.position.x,.6,player.root.position.z,(Math.random()-.5)*7,Math.random()*5,(Math.random()-.5)*7,.8,.12);
 if(score>best){best=score;store.set('best3',best);}}
function showOver(){$('overTitle').textContent=score>=best&&score>0?'New best!':'Wipeout';
 $('overStats').innerHTML='Score <b>'+score+'</b> · Best <b>'+best+'</b><br>'+Math.floor(S)+' m · ★ '+starCount+' · '+(renS>S?'Ren won by '+Math.round(renS-S)+' m':'you beat Ren by '+Math.round(S-renS)+' m');
 $('overOv').style.display='flex';}

function jump(){if(state!=='playing'||air)return;air=true;vy=6.4;flip=0;slideT=0;audio.jump();}

/* ================= simulation ================= */
function update(dt){
 U.time.value+=dt;
 if(state==='paused')return;
 const playing=state==='playing';
 const tr=track.at(S);
 let steer=0;
 if(playing){
  elapsed+=dt;safeT-=dt;
  steer=(keys.r?1:0)-(keys.l?1:0);
  if(!steer)steer=clamp(dragSteer||(gyroOn?gyroSteer:0),-1,1);
  /* speed curve of the reference: 28 km/h at the gate, ~96 after ten seconds */
  const top=(keys.up?122:100)/3.6,off=Math.abs(D)>5.3;
  const goal=off?38/3.6:top;
  v+=clamp(goal-v,-14*dt,(v<48/3.6?3.9:v<84/3.6?2.4:v<95/3.6?1.4:.6)*dt*(keys.up?1.7:1));
  if(sliding)v=Math.max(52/3.6,v-4.6*dt);
  /* slide */
  const want=(keys.space||slideT>0)&&!air;
  if(slideT>0)slideT-=dt;
  if(want&&!sliding){sliding=true;slideDir=Math.abs(tr.k)>.002?Math.sign(tr.k):(steer||1);slidePts=0;audio.splash();}
  if(!want&&sliding){sliding=false;const pts2=Math.round(slidePts/10)*10;if(pts2>=40){bonus+=pts2;toast('Slide','+'+pts2);audio.chime();}slidePts=0;}
  if(sliding&&Math.abs(tr.k)>.004)slidePts+=v*dt*9.6;
  /* lateral: carve + centrifugal drift on bends (a slide grips through it) */
  const target=steer*(sliding?6.4:5.2);
  vd+=(target-vd)*Math.min(1,dt*6);
  const drift=-tr.k*v*v*(sliding?.1:.42)*(air?.6:1);
  D+=(vd+drift)*dt;
  if(Math.abs(D)>6.1){D=Math.sign(D)*6.1;vd=0;}
  if(off&&!air){shake=Math.max(shake,.16);offT+=dt;if(Math.random()<.7)emit(player.root.position.x,.1,player.root.position.z,(Math.random()-.5)*3,1+Math.random()*2,(Math.random()-.5)*3,.5,.07);}
  S+=v*dt;
 }else if(state==='over'){v=Math.max(0,v-18*dt);S+=v*dt;sliding=false;overT-=dt;if(overT<=0&&$('overOv').style.display!=='flex')showOver();}
 else{menuT+=dt;v=8;S+=v*dt;D=lerp(D,.9+Math.sin(menuT*.5)*.7,dt*2);sliding=false;}
 /* air */
 if(air){vy-=17*dt;y+=vy*dt;flip=Math.min(1,flip+dt*1.55);if(y<=0){y=0;vy=0;air=false;flip=0;shake=Math.max(shake,.2);audio.land();splash(14);}}
 track.trim(S);scenery.update(S,false);

 /* --- Ren --- */
 if(state==='menu'){renS=S+9+Math.sin(menuT*.4)*2;renD=-1.4;}
 else if(playing){
  let rv;
  if(elapsed<13){ // scripted: 5 m ahead, caught around nine seconds, dropped behind
   const gap=elapsed<6?5+Math.sin(elapsed)*1.2:elapsed<8?lerp(5,.5,(elapsed-6)/2):lerp(.5,-30,clamp((elapsed-8)/5,0,1));
   renS=S+gap;rv=v;}
  else{const gap=renS-S;rv=v+clamp((-12+Math.sin(elapsed*.21)*22-gap)*.25,-5,5);renS+=rv*dt;}
  renD=lerp(renD,clamp(-1.3+Math.sin(elapsed*.7)*.9+track.at(renS).k*130,-3.8,3.8),dt*1.5);
  const ahead=renS-S>0;passCool-=dt;
  if(renAhead&&!ahead&&passCool<=0){bonus+=250;toast('Past Ren','+250',1.2);audio.chime();passCool=6;}
  renAhead=ahead;
 }
 /* --- events + endless spawns --- */
 if(playing){
  while(nextEvent<EVENTS.length&&S>=EVENTS[nextEvent][0])EVENTS[nextEvent++][1]();
  if(S>=166&&S<240&&elapsed>0&&tr.k>.002&&!hintT){hintT=1;if(!sliding)toast(touch?'Hold Slide':'Hold space','to slide through the bend',1.7);}
  if(S>430&&Math.abs(tr.k)<.001&&Math.abs(track.at(S+45).k)>.005&&hintT<S){hintT=S+240;if(!sliding)toast('Bend ahead',touch?'hold Slide':'hold space',1.2);}
  if(S+110>nextTraffic){const onc=Math.random()<.55;spawn(cars,nextTraffic,onc?-2.8:2.8,{v:onc?-10:8});nextTraffic+=75+Math.random()*110;}
  if(S+110>nextHaz){if(Math.abs(track.at(nextHaz).k)<.003)spawn(hazards,nextHaz,(Math.random()<.5?-1:1)*(1+Math.random()*2.6));nextHaz+=60+Math.random()*70;}
  if(S+110>nextStar){starLine(nextStar,(Math.random()-.5)*6,5);nextStar+=55+Math.random()*50;}
 }
 /* --- actors vs player --- */
 const p=new THREE.Vector3();
 for(const c of cars){if(!c.on)continue;if(state!=='menu')c.s+=c.v*dt;
  const h=track.at(c.s).h;track.pos(c.s,c.d,0,p);c.m.position.copy(p);c.m.rotation.y=-h+(c.v<0?Math.PI:0);
  if(c.s<S-20||c.s>S+260){c.on=false;c.m.visible=false;continue;}
  const u=c.m.userData,ds=c.s-S,dd=Math.abs(c.d-D);
  if(playing&&Math.abs(ds)<u.l+.3&&dd<u.w+.22&&y<u.h)crash();
  if(playing&&!c.passed&&ds<-u.l){c.passed=true;if(dd<u.w+1.3){bonus+=50;toast('Close one','+50',.9);}}}
 for(const o of hazards){if(!o.on)continue;track.pos(o.s,o.d,0,o.m.position);o.m.rotation.y=-track.at(o.s).h;
  if(o.s<S-8){o.on=false;o.m.visible=false;continue;}
  if(playing&&Math.abs(o.s-S)<.45&&Math.abs(o.d-D)<(o.kind==='cone'?.45:1.05)&&y<(o.kind==='cone'?.45:.55))crash();}
 for(const o of stars){if(!o.on)continue;track.pos(o.s,o.d,o.y+Math.sin(elapsed*4+o.s)*.06,o.m.position);o.m.rotation.y+=dt*3;
  if(o.s<S-6){o.on=false;o.m.visible=false;continue;}
  if(playing&&Math.abs(o.s-S)<1.1&&Math.abs(o.d-D)<.75&&Math.abs(y+.85-o.y)<1.1){o.on=false;o.m.visible=false;starCount++;bonus+=25;audio.star();}}

 place(dt,tr,steer,playing);
 updateParticles(dt);
 if(playing){score=bonus;if((frame&3)===0)updateHUD();}
 if(toastT>0){toastT-=dt;if(toastT<=0)$('toast').classList.remove('show');}
 if(playing&&elapsed>7.2)$('keys').classList.add('gone');
 audio.set(clamp(v/28,0,1),sliding,!air,playing);
}
function splash(n){const p=player.root.position,h=track.at(S).h,fx=Math.sin(h),fz=-Math.cos(h),rx=Math.cos(h),rz=Math.sin(h);
 for(let i=0;i<n;i++){const side=Math.random()<.5?-1:1,sp=1+Math.random()*3,fw=v*(.55+Math.random()*.35);
  emit(p.x+rx*side*.15-fx*.3,.06,p.z+rz*side*.15-fz*.3,rx*side*sp+fx*fw,.6+Math.random()*2,rz*side*sp+fz*fw,.25+Math.random()*.3,.03+Math.random()*.06);}}

let camInit=true;
const camPos=new THREE.Vector3(),look=new THREE.Vector3(),tmpV=new THREE.Vector3();let camYaw=0;
function place(dt,tr,steer,playing){
 track.pos(S,D,y,player.root.position);
 const lean=clamp(vd*.05+(playing?tr.k*v*v*.018:0),-.34,.34);
 yawVis=lerp(yawVis,clamp(vd*.045,-.25,.25),Math.min(1,dt*6));
 player.root.rotation.set(0,-tr.h-yawVis,0);
 player.rig.rotation.z=-lean*.7;player.rig.position.y=0;
 if(state==='over'){const k=clamp((1.1-overT)*2.4,0,1);player.rig.rotation.x=-k*1.4;player.rig.position.y=k*.25;}else player.rig.rotation.x=0;
 const bend=Math.abs(tr.k)>.004;
 const crouch=sliding?1:air?.75:state==='menu'?.32:clamp((v*3.6-32)/34,.12,.82)+(bend?.15:0);
 player.pose(dt,{crouch,slide:sliding?1:0,air:air?1:0,lean,dir:slideDir,speed:clamp(v/28,0,1),flip:air?flip:0});
 const wet=wetAt(S);
 splashT-=dt;
 if(!air&&splashT<=0&&state!=='over'){splashT=.02;
  if(sliding)splash(wet>.3?9:5);else if(wet>.55&&v>9&&Math.abs(D)<5)splash(2);}
 const ph=track.at(renS);track.pos(renS,renD,0,ren.root.position);ren.root.rotation.set(0,-ph.h,0);
 ren.root.visible=renS-S>-6&&renS-S<200;ren.rig.rotation.z=-ph.k*v*v*.01;
 ren.pose(dt,{crouch:clamp(.3+Math.abs(ph.k)*60,0,1),slide:0,air:0,lean:ph.k*8,speed:clamp(v/28,0,1)});
 blob.position.set(player.root.position.x,.012,player.root.position.z);blob.rotation.y=-tr.h;const bs=1/(1+y*.6);blob.scale.set(1.15*bs,1,1.7*bs);
 blob.position.x-=Math.cos(tr.h)*.22;blob.position.z-=Math.sin(tr.h)*.22;ghostBlob.visible=ren.root.visible;ghostBlob.position.set(ren.root.position.x,.012,ren.root.position.z);ghostBlob.rotation.y=-ph.h;ghostBlob.scale.set(1.1,1,1.6);

 /* camera: low chase, eases into bends and rolls with them */
 const portrait=camera.aspect<1;
 const back=(portrait?4.4:3.3)+(sliding?.5:0),cs=S-back;
 camYaw=lerp(camYaw,sliding?slideDir*.05:0,Math.min(1,dt*3));
 const menu=state==='menu';
 const side=D*.9-yawVis*1.2;
 track.pos(cs,menu?D-1.5:side,menu?1.55:1.62+y*.45,camPos);
 track.pos(S+6,menu?D-.1:D*.95,menu?.85:.9+y*.45,look);
 if(camInit){camera.position.copy(camPos);camInit=false;roll=0;}
 else camera.position.lerp(camPos,1-Math.pow(1e-7,dt));
 if(shake>0){shake=Math.max(0,shake-dt*1.4);camera.position.x+=(Math.random()-.5)*shake*.12;camera.position.y+=(Math.random()-.5)*shake*.09;}
 camera.up.set(0,1,0);camera.lookAt(look);
 const rollGoal=clamp(tr.k*v*v*.031+vd*.008,-.23,.23)+(sliding?slideDir*.04:0);
 roll=lerp(roll,menu?0:rollGoal,Math.min(1,dt*2.6));
 camera.rotateZ(roll+camYaw*.2);
 const sp=clamp((v*3.6-30)/75,0,1);
 const base=portrait?76:clamp(56/Math.pow(Math.max(camera.aspect,1)/1.9,.35),54,70);
 const fov=base+sp*7+(keys.up&&playing?3:0);
 camera.fov=lerp(camera.fov,fov,Math.min(1,dt*3));camera.updateProjectionMatrix();
 postMat.uniforms.blur.value=playing&&gfx!=='low'?smooth(.35,1,sp)*(LEVELS[gfx].q?.65:1):0;
 sky.dome.position.copy(camera.position);sea.follow(camera.position);
}

/* ================= HUD ================= */
function updateHUD(){
 $('speed').textContent=Math.round(v*3.6);$('score').textContent=score;
 const m=Math.floor(elapsed/60),s=elapsed-m*60;$('timer').textContent=m+':'+(s<10?'0':'')+s.toFixed(1);
 const gap=Math.round(renS-S);$('renGap').textContent=gap>1?'Ren '+gap+' m ahead':gap<-1?'Ren '+(-gap)+' m behind':'side by side';
 drawMap();
}
const mini=$('mini'),mg=mini.getContext('2d');
function drawMap(){
 const W=120,H=240;mg.setTransform(mini.width/W,0,0,mini.height/H,0,0);mg.clearRect(0,0,W,H);const h0=track.at(S).h,p0=track.at(S);
 const pt=s=>{const p=track.at(s),dx=p.x-p0.x,dz=p.z-p0.z;const x=dx*Math.cos(h0)+dz*Math.sin(h0),f=dx*Math.sin(h0)-dz*Math.cos(h0);return [W/2+x*.62+Math.sin(s*.07)*5,H-30-f*.62];};
 mg.lineJoin=mg.lineCap='round';
 for(const [w,c] of[[7,'rgba(10,20,60,.55)'],[3,'#fff']]){mg.strokeStyle=c;mg.lineWidth=w;mg.beginPath();
  for(let s=S-30;s<=S+190;s+=5){const a=pt(s);s===S-30?mg.moveTo(a[0],a[1]):mg.lineTo(a[0],a[1]);}mg.stroke();}
 const dot=(s,c,r)=>{const a=pt(clamp(s,S-30,S+190));mg.fillStyle=c;mg.strokeStyle='#fff';mg.lineWidth=2.5;mg.beginPath();mg.arc(a[0],a[1],r,0,7);mg.fill();mg.stroke();};
 dot(renS,'#4cc9f0',5);dot(S,'#ff4b4b',7);
}

/* ================= input ================= */
const touch=matchMedia('(pointer:coarse)').matches||params.has('touch');
document.body.classList.toggle('touch',touch);
window.addEventListener('keydown',e=>{const k=e.code;
 if(['Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(k))e.preventDefault();
 if(k==='ArrowLeft'||k==='KeyA')keys.l=true;else if(k==='ArrowRight'||k==='KeyD')keys.r=true;
 else if(k==='ArrowUp'||k==='KeyW')keys.up=true;else if(k==='Space'||k==='ArrowDown'||k==='KeyS')keys.space=true;
 if(e.repeat)return;
 if(k==='KeyJ')jump();
 if((k==='Enter'||k==='Space')&&(state==='menu'||(state==='over'&&overT<=0))){keys.space=false;audio.init();start();}
 if(k==='KeyP'||k==='Escape'){state==='playing'?pause():resume();}});
window.addEventListener('keyup',e=>{const k=e.code;
 if(k==='ArrowLeft'||k==='KeyA')keys.l=false;else if(k==='ArrowRight'||k==='KeyD')keys.r=false;
 else if(k==='ArrowUp'||k==='KeyW')keys.up=false;else if(k==='Space'||k==='ArrowDown'||k==='KeyS')keys.space=false;});
let drag=null;
canvas.addEventListener('pointerdown',e=>{drag={x:e.clientX,y:e.clientY,t:performance.now(),sw:false};});
canvas.addEventListener('pointermove',e=>{if(!drag)return;dragSteer=clamp((e.clientX-drag.x)/70,-1,1);
 if(!drag.sw&&e.clientY-drag.y<-55){drag.sw=true;jump();}
 if(!drag.sw&&e.clientY-drag.y>55){drag.sw=true;slideT=1.1;}});
const endDrag=e=>{if(!drag)return;if(performance.now()-drag.t<230&&Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<12)jump();drag=null;dragSteer=0;};
canvas.addEventListener('pointerup',endDrag);canvas.addEventListener('pointercancel',()=>{drag=null;dragSteer=0;});
function hold(id,down,up){const el=$(id);
 el.addEventListener('pointerdown',e=>{e.preventDefault();el.setPointerCapture(e.pointerId);el.classList.add('on');down();});
 const end=()=>{el.classList.remove('on');up&&up();};el.addEventListener('pointerup',end);el.addEventListener('pointercancel',end);el.addEventListener('lostpointercapture',end);
 el.addEventListener('contextmenu',e=>e.preventDefault());}
hold('bL',()=>keys.l=true,()=>keys.l=false);hold('bR',()=>keys.r=true,()=>keys.r=false);
hold('bUp',()=>keys.up=true,()=>keys.up=false);hold('bSlide',()=>keys.space=true,()=>keys.space=false);hold('bJump',jump);
window.addEventListener('blur',()=>{keys.l=keys.r=keys.up=keys.space=false;});
document.addEventListener('visibilitychange',()=>{if(document.hidden)pause();});

/* gyro */
function onTilt(e){if(e.beta==null&&e.gamma==null)return;const a=(screen.orientation&&screen.orientation.angle)||window.orientation||0;
 const t=a===90?e.beta:(a===270||a===-90)?-e.beta:e.gamma;if(gyroZero===null)gyroZero=t;
 const rel=t-gyroZero;gyroSteer=Math.abs(rel)<2?0:clamp(rel/20,-1,1);}
$('gyroBtn').addEventListener('click',async()=>{const b=$('gyroBtn');
 if(gyroOn){gyroOn=false;b.textContent='📱 Tilt: off';b.classList.remove('on');$('calBtn').style.display='none';return;}
 try{if(window.DeviceOrientationEvent&&DeviceOrientationEvent.requestPermission&&await DeviceOrientationEvent.requestPermission()!=='granted'){b.textContent='📱 Tilt denied';return;}
  window.addEventListener('deviceorientation',onTilt);gyroOn=true;gyroZero=null;b.textContent='📱 Tilt: on';b.classList.add('on');$('calBtn').style.display='';
 }catch(e){b.textContent='📱 Tilt unavailable';}});
$('calBtn').addEventListener('click',()=>{gyroZero=null;});

/* ================= menu ================= */
function applyMap(i){
 mapIdx=i;store.set('map3',i);const m=MAPS[i];
 sky.bake(m);U.fogColor.value.set(m.fog);scene.fog.color.set(m.fog);
 const t=terrMat.uniforms;t.g1.value.set(m.g1);t.g2.value.set(m.g2);t.g3.value.set(m.g3);
 roadMat.uniforms.grass.value.set(m.g1);roadMat.uniforms.asphalt.value.set(m.road[0]);roadMat.uniforms.asphalt2.value.set(m.road[1]);roadMat.uniforms.skyRef.value.set(m.sky[1]);
 for(const k of['pine','leaf','bush','grass'])fol.mats[k].color.set(m[k]);
 sea.mat.uniforms.c1.value.set(m.sea[0]);sea.mat.uniforms.c2.value.set(m.sea[1]);sea.mat.uniforms.foam.value.set(m.sea[2]);
 sea.layers.forEach((l,k)=>l.color.set(m.hills[k]));
 hemi.color.set(m.tint);sunL.color.set(m.tint);
 scenery.lamps=m.lamps;scene.traverse(o=>{if(o.userData.lamp)o.visible=m.lamps;});
 [...$('maps').children].forEach((c,k)=>c.classList.toggle('on',k===i));
}
function applyGfx(g){
 gfx=g;store.set('gfx',g);const L=LEVELS[g],caps=renderer.capabilities;
 dpr=pixelRatio(g);
 roadMat.uniforms.useRefl.value=L.refl?1:0;U.detail.value=L.q?(L.q===1?.8:1):0;
 sceneRT.samples=Math.min(L.msaa,caps.maxSamples);sceneRT.dispose();
 reflRT.samples=L.q?Math.min(4,caps.maxSamples):0;reflRT.dispose();
 postMat.uniforms.sharp.value=L.q?.55:0;
 sky.setQuality(L.sky,L.q?1:0);sky.bake(MAPS[mapIdx]);
 fol.build(L.q,Math.min(L.q?16:4,caps.getMaxAnisotropy()),L.q>0);
 scenery.rebuild(S,L.props);resize();
 document.querySelectorAll('[data-gfx]').forEach(b=>b.classList.toggle('on',b.dataset.gfx===g));
}
let dpr=1;
function resize(){const w=innerWidth||1,h=innerHeight||1,L=LEVELS[gfx];
 renderer.setPixelRatio(dpr);renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();
 const bw=Math.round(w*dpr),bh=Math.round(h*dpr);sceneRT.setSize(bw,bh);postMat.uniforms.px.value.set(1/bw,1/bh);
 const rs=L.refl||.4;reflRT.setSize(Math.max(64,Math.round(bw*rs)),Math.max(64,Math.round(bh*rs)));
 pMat.uniforms.h.value=bh*.9;
 document.querySelectorAll('.resLine').forEach(e=>e.textContent='Rendering at '+bw+' × '+bh);}
window.addEventListener('resize',()=>{dpr=pixelRatio(gfx);resize();});
document.querySelectorAll('[data-gfx]').forEach(b=>b.onclick=()=>applyGfx(b.dataset.gfx));
canvas.addEventListener('webglcontextlost',()=>{store.set('gfx','high');$('lost').style.display='flex';});
MAPS.forEach((m,i)=>{const b=document.createElement('button');b.className='chip';b.textContent=m.em+' '+m.name;b.onclick=()=>applyMap(i);$('maps').appendChild(b);});
function swatches(el,list,idx,color,pick){list.forEach((it,i)=>{const b=document.createElement('button');b.className='sw'+(i===idx?' on':'');b.style.background=color(it);
  b.setAttribute('aria-label',el+' '+(i+1));b.onclick=()=>{pick(i);[...$(el).children].forEach((c,k)=>c.classList.toggle('on',k===i));};$(el).appendChild(b);});}
swatches('outfits',LOOKS,lookIdx,l=>'linear-gradient(135deg,'+l.body+' 50%,'+l.sleeve+' 50%)',i=>{lookIdx=i;store.set('outfit',i);const l=LOOKS[i],m=player.mats;
 m.top.color.set(l.body);m.sleeve.color.set(l.sleeve);m.bottom.color.set(l.bottom);m.hair.color.set(l.hair);});
swatches('boards',BOARDS,boardIdx,c=>c,i=>{boardIdx=i;store.set('board',i);player.mats.deck.color.set(BOARDS[i]);});
function fullscreen(){try{const e=document.documentElement,r=e.requestFullscreen||e.webkitRequestFullscreen;if(!document.fullscreenElement&&r){const p=r.call(e);p&&p.catch&&p.catch(()=>{});}}catch(e){}}
const go=()=>{audio.init();if(touch)fullscreen();start();};
$('playBtn').onclick=go;$('againBtn').onclick=go;$('restartBtn').onclick=go;
$('menuBtn').onclick=$('quitBtn').onclick=toMenu;
$('pauseBtn').onclick=pause;$('resumeBtn').onclick=resume;
$('muteBtn').onclick=()=>{$('muteBtn').textContent=audio.toggle()?'🔇 Sound: off':'🔊 Sound: on';};
$('fsBtn').onclick=()=>{if(document.fullscreenElement)document.exitFullscreen();else fullscreen();};

/* ================= loop ================= */
let frame=0,last=performance.now(),fps=60,adaptT=0;
function render(){
 if(gfx!=='low')renderReflection();
 renderer.setRenderTarget(sceneRT);renderer.render(scene,camera);
 renderer.setRenderTarget(null);renderer.render(postScene,postCam);
}
function tick(now){
 requestAnimationFrame(tick);
 const raw=(now-last)/1000;last=now;const dt=clamp(raw,0,.05);frame++;
 update(dt);render();
 /* adaptive resolution */
 fps=lerp(fps,1/Math.max(raw,.001),.04);adaptT+=raw;
 if(adaptT>2.5){adaptT=0;
  if(gfx==='mid'||gfx==='high'){const top=pixelRatio(gfx),floor=Math.min(1,top);
   if(fps<34&&dpr>floor){dpr=Math.max(floor,dpr-.2);resize();}else if(fps>55&&dpr<top){dpr=Math.min(top,dpr+.2);resize();}}}
}
applyGfx(gfx);applyMap(mapIdx);toMenu();
$('loading').remove();
window.__skate={start,jump,keys,get state(){return state;},get s(){return S;},get d(){return D;},get speed(){return v*3.6;},get score(){return score;},get elapsed(){return elapsed;},
 step(sec,fn){const n=Math.round(sec*30);for(let i=0;i<n;i++){frame++;fn&&fn();update(1/30);}updateHUD();},render,god(on){safeT=on?1e9:0;},track};
if(!params.has('manual'))requestAnimationFrame(tick);
