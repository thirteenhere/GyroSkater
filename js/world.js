import * as THREE from 'three';
import {clamp,lerp,smooth,mulberry,rnd,R,U,NOISE_GLSL,FOG_F} from './sky.js';

export const ROAD=5.4;          // half width of the tarmac
const DS=2, CHUNK=40;

/* ================= endless winding track ================= */
/* scripted opening (mirrors the reference run), then random bends. [fromMetre, curvature] ; + = right */
const SCRIPT=[[0,0],[70,.0016],[120,-.0012],[175,.0125],[275,0],[310,-.0085],[380,0]];
export function createTrack(){
 let rr,pts,segEnd,segK,k;
 function reset(){rr=mulberry(77);pts=[{s:-60,x:0,z:60,h:0,k:0}];segEnd=430;segK=0;k=0;}
 reset();
 function curvAt(s){
  if(s<430){let v=0;for(const [a,c] of SCRIPT)if(s>=a)v=c;return v;}
  if(s>segEnd){const r=rr();segK=segK!==0&&r<.55?0:(rr()<.5?-1:1)*(.003+rr()*.0095);segEnd=s+45+rr()*80;}
  return segK;
 }
 function extend(to){while(pts[pts.length-1].s<to){const p=pts[pts.length-1];const s=p.s+DS;
   k+=clamp(curvAt(s)-k,-.0007,.0007);const h=p.h+k*DS;
   pts.push({s,x:p.x+Math.sin(p.h+k*DS*.5)*DS,z:p.z-Math.cos(p.h+k*DS*.5)*DS,h,k});}}
 function at(s){extend(s+4);const f=(s-pts[0].s)/DS;let i=clamp(Math.floor(f),0,pts.length-2);const t=clamp(f-i,0,1);
  const a=pts[i],b=pts[i+1];return {x:lerp(a.x,b.x,t),z:lerp(a.z,b.z,t),h:lerp(a.h,b.h,t),k:lerp(a.k,b.k,t)};}
 function pos(s,d,y,out){const p=at(s);out=out||new THREE.Vector3();return out.set(p.x+Math.cos(p.h)*d,y||0,p.z+Math.sin(p.h)*d);}
 function trim(s){while(pts.length>2&&pts[1].s<s-120)pts.shift();}
 return {at,pos,trim,reset};
}

/* wetness along the run: big mirror puddles at the start, dry stretch, wet again … */
export function wetAt(s){
 const k=[[-60,1],[48,1],[62,.12],[112,.1],[128,.85],[150,.8],[165,.15],[196,.1],[206,.9],[226,.9],[238,.05],[292,.05],[312,1],[440,1],[475,.1]];
 if(s<475){let a=k[0];for(const b of k){if(s<b[0])return lerp(a[1],b[1],clamp((s-a[0])/(b[0]-a[0]||1),0,1));a=b;}return a[1];}
 const n=Math.sin(s*.0131)+Math.sin(s*.0057+2.1)*.8;return clamp(n*.9+.4,.05,1);
}

/* ================= reflective road ================= */
export function createRoadMaterial(){
 return new THREE.ShaderMaterial({
  uniforms:Object.assign({reflMap:{value:null},texMat:{value:new THREE.Matrix4()},useRefl:{value:1},
   asphalt:{value:new THREE.Color('#4a5870')},asphalt2:{value:new THREE.Color('#6b7690')},
   lineC:{value:new THREE.Color('#ffc21a')},edgeC:{value:new THREE.Color('#eef4ff')},skyRef:{value:new THREE.Color('#5ea6ee')},grass:{value:new THREE.Color('#4f8a3c')}},U),
  vertexShader:`attribute vec2 sd;attribute float wet;uniform mat4 texMat;varying vec2 vSD;varying float vWet,vFog;varying vec4 vR;varying vec3 vW;
  void main(){vSD=sd;vWet=wet;vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;vR=texMat*w;vec4 mv=viewMatrix*w;vFog=-mv.z;gl_Position=projectionMatrix*mv;}`,
  fragmentShader:`uniform sampler2D reflMap;uniform float useRefl,time;uniform vec3 asphalt,asphalt2,lineC,edgeC,skyRef,grass;
  varying vec2 vSD;varying float vWet;varying vec4 vR;varying vec3 vW;${FOG_F}${NOISE_GLSL}
  void main(){
   float s=mod(vSD.x,2000.),d=vSD.y,ad=abs(d);
   float fw=fwidth(d)+.002;
   /* painterly tarmac: long brush streaks along the travel direction */
   float st=fbm(vec2(d*2.6,s*.09)),st2=vnoise(vec2(d*11.,s*.35));
   vec3 c=mix(asphalt,asphalt2,smoothstep(.34,.72,st));
   c*=.9+.2*st2;
   c+=(vnoise(vec2(d*70.,s*24.))-.5)*.09*detail*(1.-smoothstep(6.,24.,vFog));
   float tyre=exp(-pow((ad-1.7)*1.6,2.))+exp(-pow((ad-3.6)*1.6,2.));
   c*=1.-tyre*.16*smoothstep(.3,.7,fbm(vec2(d*4.,s*.05)));
   c+=(hash(floor(vec2(d*38.,s*38.)))-.5)*.06*(1.-smoothstep(8.,30.,vFog));
   /* paint */
   float worn=smoothstep(.22,.42,fbm(vec2(d*9.,s*.8)))*.3+.7;
   float yl=1.-smoothstep(.15-fw,.15+fw,ad);
   float el=smoothstep(.09+fw,.09-fw,abs(ad-4.55));
   c=mix(c,lineC*(.9+.1*st2),yl*worn);
   c=mix(c,edgeC,el*worn);
   /* gravel shoulder melting into grass */
   float sh=smoothstep(4.95,5.05,ad+(vnoise(vec2(s*.7,d))-.5)*.25);
   vec3 gr=mix(vec3(.30,.32,.34),vec3(.46,.47,.45),vnoise(vec2(d*7.,s*7.)));
   c=mix(c,gr,sh);
   c=mix(c,grass,smoothstep(5.55,6.15,ad+(fbm(vec2(s*.6,d*2.))-.5)*1.1));
   /* puddles */
   float pn=fbm(vec2(d*.27+3.,s*.055))+.22*fbm(vec2(d*1.3,s*.3))-.11;
   float th=mix(.93,.2,vWet);
   float pud=smoothstep(th,th+.035,pn)*(1.-smoothstep(4.9,5.4,ad));
   float rim=smoothstep(th-.07,th,pn)*(1.-pud)*step(.3,vWet)*(1.-sh);
   c*=1.-rim*.22;
   vec2 rip=vec2(vnoise(vec2(d*3.,s*2.2-time*3.))-.5,vnoise(vec2(d*3.+9.,s*2.2+time*2.))-.5);
   vec3 ref=skyRef;
   if(useRefl>.5){
     vec2 uv=vR.xy/vR.w;
     float rough=(1.-pud)*.018;
     uv+=rip*(.004+.004*pud)*pud+vec2((st2-.5)*rough*.3,(st-.5)*rough*3.);
     ref=texture2D(reflMap,uv).rgb;
   } else ref=mix(skyRef*.82,vec3(.9,.94,1.),smoothstep(.52,.6,fbm(vec2(d*.42,s*.17)+fbm(vec2(d,s*.3))*.6)));
   vec3 V=normalize(cameraPosition-vW);float fr=pow(1.-clamp(V.y,0.,1.),3.);
   float paint=max(yl,el);
   float k=mix((.06+.22*vWet*st)*(1.-sh)+fr*.18*(1.-sh),.8+.16*fr,pud);
   k*=1.-paint*.62;
   c=mix(c,ref*mix(vec3(1.),vec3(.88,.95,1.06),pud),k);
   gl_FragColor=vec4(applyFog(c),1.);
  }`});
}

/* ================= painterly terrain ================= */
export function createTerrainMaterial(){
 return new THREE.ShaderMaterial({side:THREE.DoubleSide,
  uniforms:Object.assign({g1:{value:new THREE.Color('#3f8f3a')},g2:{value:new THREE.Color('#8cc63f')},g3:{value:new THREE.Color('#2c6b3c')},soil:{value:new THREE.Color('#77786a')}},U),
  vertexShader:`attribute vec2 sd;varying vec2 vSD;varying vec3 vW;varying float vFog;void main(){vSD=sd;vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;vec4 mv=viewMatrix*w;vFog=-mv.z;gl_Position=projectionMatrix*mv;}`,
  fragmentShader:`uniform vec3 g1,g2,g3,soil;varying vec2 vSD;varying vec3 vW;${FOG_F}${NOISE_GLSL}
  void main(){vec2 p=mod(vW.xz,512.);
   float a=fbm(p*.11),b=fbm(p*.42+31.),t=vnoise(vec2(p.x*7.,p.y*2.5));
   vec3 c=mix(g1,g2,smoothstep(.44,.5,a));
   c=mix(c,g3,smoothstep(.57,.61,b));
   c*=.93+.14*smoothstep(.3,.7,t);
   float nearF=detail*(1.-smoothstep(14.,55.,vFog));
   if(nearF>0.){float bl=vnoise(vec2(p.x*19.+vnoise(p*3.)*4.,p.y*7.));c*=1.+(smoothstep(.55,.75,bl)*.22-smoothstep(.45,.2,bl)*.16)*nearF;
     c*=1.+(vnoise(p*31.)-.5)*.14*nearF;}
   float ad=abs(vSD.y);
   c=mix(soil,c,smoothstep(6.3,7.,ad+(b-.5)*3.));
   gl_FragColor=vec4(applyFog(c),1.);}`});
}

/* ================= foliage ================= */
function leafTexture(pine,q){
 const size=q?512:128,fine=q?.74:1;
 const cv=document.createElement('canvas');cv.width=cv.height=size;const g=cv.getContext('2d');g.scale(size/128,size/128);const rr=mulberry(pine?5:9);
 for(let i=0;i<(pine?230:150)*(q?1.75:1);i++){
  const a=rr()*6.283,r=Math.sqrt(rr())*52,x=64+Math.cos(a)*r,y=64+Math.sin(a)*r*(pine?.62:.95);
  const v=Math.round(205+rr()*50);g.fillStyle='rgb('+v+','+v+','+v+')';
  g.save();g.translate(x,y);g.rotate(pine?(rr()-.5)*1.1:rr()*3.14);g.beginPath();g.ellipse(0,0,(pine?11:9)*fine,(pine?3.2:5.5)*fine,0,0,7);g.fill();
  if(q){g.strokeStyle='rgba(120,120,120,.7)';g.lineWidth=.45;g.beginPath();g.moveTo(-6,0);g.lineTo(6,0);g.stroke();}g.restore();
 }
 const t=new THREE.CanvasTexture(cv);t.anisotropy=4;return t;
}
function grassTexture(q){
 const size=q?256:64;const cv=document.createElement('canvas');cv.width=cv.height=size;const g=cv.getContext('2d');g.scale(size/64,size/64);const rr=mulberry(21);
 for(let i=0;i<(q?40:26);i++){const x=6+rr()*52,h=18+rr()*42,v=Math.round(190+rr()*65);g.fillStyle='rgb('+v+','+v+','+v+')';
  g.beginPath();g.moveTo(x-2.6,64);g.lineTo(x+(rr()-.5)*18,64-h);g.lineTo(x+2.6,64);g.fill();}
 return new THREE.CanvasTexture(cv);
}
/* merge non-indexed geometries with position/uv/color */
function merge(list){
 let n=0;for(const g of list)n+=g.attributes.position.count;
 const P=new Float32Array(n*3),Uv=new Float32Array(n*2),Co=new Float32Array(n*3);let o=0;
 for(const g of list){P.set(g.attributes.position.array,o*3);Uv.set(g.attributes.uv.array,o*2);Co.set(g.attributes.color.array,o*3);o+=g.attributes.position.count;}
 const m=new THREE.BufferGeometry();m.setAttribute('position',new THREE.BufferAttribute(P,3));
 m.setAttribute('uv',new THREE.BufferAttribute(Uv,2));m.setAttribute('color',new THREE.BufferAttribute(Co,3));m.computeBoundingSphere();return m;
}
function paint(g,fn){g=g.index?g.toNonIndexed():g;const p=g.attributes.position,c=new Float32Array(p.count*3);
 for(let i=0;i<p.count;i++){const v=fn(p.getX(i),p.getY(i),p.getZ(i));c[i*3]=v[0];c[i*3+1]=v[1];c[i*3+2]=v[2];}
 g.setAttribute('color',new THREE.BufferAttribute(c,3));return g;}
let LEAF=1;
const SUN=new THREE.Vector3(-.45,.82,.36).normalize();
/* a clump of leaf cards; vertex colour carries the cel-shaded light: dark teal under, bright lime on top */
function clump(cx,cy,cz,rx,ry,rz,cards,size){
 cards=Math.round(cards*LEAF);size/=Math.pow(LEAF,.3);
 const out=[],m=new THREE.Matrix4(),q=new THREE.Quaternion(),e=new THREE.Euler(),v=new THREE.Vector3(),n=new THREE.Vector3();
 for(let i=0;i<cards;i++){
  const u=R(-1,1),a=R(0,6.283),f=Math.sqrt(1-u*u),rad=R(.62,1);
  n.set(f*Math.cos(a),u,f*Math.sin(a));
  v.set(cx+n.x*rx*rad,cy+n.y*ry*rad,cz+n.z*rz*rad);
  e.set(R(-.6,.6),R(0,6.283),R(-.5,.5));q.setFromEuler(e);
  const s=size*R(.8,1.3);m.compose(v,q,new THREE.Vector3(s,s,s));
  const g=new THREE.PlaneGeometry(1,1).applyMatrix4(m);
  const l=n.dot(SUN)*.75+n.y*.25+R(-.18,.18);
  const col=l>.42?[1.3,1.34,.9]:l>0?[.9,1.0,.9]:l>-.4?[.62,.76,.86]:[.42,.56,.76];
  out.push(paint(g,()=>col));
 }
 return out;
}
function trunkGeo(h,r,lean){
 const g=new THREE.CylinderGeometry(r*.55,r,h,7,4).translate(0,h/2,0);const p=g.attributes.position;
 for(let i=0;i<p.count;i++){const y=p.getY(i)/h;p.setX(i,p.getX(i)+Math.sin(y*2.6)*lean);}
 return paint(g,(x)=>x>0?[.62,.62,.62]:[1,1,1]);
}
export function createFoliage(){
 const mk=color=>new THREE.MeshBasicMaterial({color,vertexColors:true,alphaTest:.5,side:THREE.DoubleSide});
 const mats={pine:mk('#2f7d3c'),leaf:mk('#4c9a35'),bush:mk('#3f8c34'),grass:mk('#5da336'),
  trunk:new THREE.MeshBasicMaterial({color:'#5e4638',vertexColors:true})};
 function pine(){const leaves=[];const h=R(6,7.4),lean=R(-.35,.35);
  [[h,1.5,.7,0],[h*.84,2.0,.62,.8],[h*.68,1.8,.55,-1.0],[h*.55,1.35,.45,.9]].forEach(([y,r,ry,dx],i)=>
   leaves.push(...clump(dx+Math.sin(y/h*2.6)*lean,y,R(-.5,.5),r,ry,r,Math.round(r*46),.74)));
  return {trunk:trunkGeo(h*.96,.26,lean),leaves:merge(leaves),mat:mats.pine};}
 function broad(){const leaves=[];const h=R(3.6,4.6);
  leaves.push(...clump(0,h,0,2.1,1.7,2.1,130,.9),...clump(1.1,h-.9,.4,1.4,1.1,1.4,55,.8),...clump(-1.2,h-.6,-.3,1.3,1.1,1.3,55,.8));
  return {trunk:trunkGeo(h-.6,.24,.1),leaves:merge(leaves),mat:mats.leaf};}
 const gp=[0,1.05,2.1].map(a=>paint(new THREE.PlaneGeometry(1,.62).translate(0,.28,0).rotateY(a),(x,y)=>y>.2?[1.15,1.15,1]:[.8,.85,.9]));
 const fol={mats,trees:[],bush:null,tuft:merge(gp),
  /* q: 0 normal, 1 ultra, 2 max */
  build(q,aniso,smoothEdges){
   LEAF=[1,1.6,2.2][q];
   for(const t of this.trees){t.trunk.dispose();t.leaves.dispose();}if(this.bush)this.bush.dispose();
   this.trees=[pine(),pine(),pine(),broad(),broad()];
   this.bush=merge([...clump(0,.45,0,1.1,.75,1.1,56,.62),...clump(.8,.3,.3,.7,.5,.7,22,.5)]);
   const tex=[leafTexture(true,q),leafTexture(false,q),grassTexture(q)];tex.forEach(t=>t.anisotropy=aniso);
   const old=new Set([mats.pine.map,mats.leaf.map,mats.grass.map]);
   mats.pine.map=tex[0];mats.leaf.map=mats.bush.map=tex[1];mats.grass.map=tex[2];mats.grass.alphaTest=.45;
   old.forEach(t=>t&&t.dispose());
   for(const k of['pine','leaf','bush','grass']){mats[k].alphaToCoverage=smoothEdges;mats[k].needsUpdate=true;}
  }};
 fol.build(0,4,false);
 return fol;
}

/* ================= chunked scenery ================= */
export function terrainY(side,ad,x,z){
 const n=Math.sin(x*.045+z*.031)*.5+Math.sin(x*.017-z*.052+1.7)*.5;
 if(side<0){ // hillside on the left
  const t=Math.max(0,ad-8);return t*t/(t+14)*(.34+.12*n)+n*.5*smooth(8,16,ad);
 }
 const t=Math.max(0,ad-7.4);return -t*t/(t+6)*.55+n*.3*smooth(8,14,ad); // falls away to the sea
}
export function createScenery(scene,track,roadMat,terrMat,fol){
 const chunks=new Map();const dummy=new THREE.Object3D();
 const basic=c=>new THREE.MeshBasicMaterial({color:c});
 const mats={post:basic('#eef2f8'),cap:basic('#3f5fd0'),pole:basic('#26345e'),poleHi:basic('#4a5f94'),wire:new THREE.LineBasicMaterial({color:'#243256'}),rail:basic('#3c6fd6'),lamp:basic('#fff2b0')};
 const geo={post:new THREE.CylinderGeometry(.07,.07,.8,6).translate(0,.4,0),cap:new THREE.CylinderGeometry(.085,.085,.17,6).translate(0,.86,0),
  pole:new THREE.CylinderGeometry(.11,.17,9,7).translate(0,4.5,0),arm:new THREE.BoxGeometry(1.7,.11,.11),
  lamp:new THREE.SphereGeometry(.22,8,6),rail:new THREE.BoxGeometry(.09,.2,1)};
 let detail=1;
 function ribbon(s0,cols,withWet){
  const n=CHUNK/DS+1,W=cols.length,P=new Float32Array(n*W*3),SD=new Float32Array(n*W*2),We=new Float32Array(n*W),I=[];
  const v=new THREE.Vector3();
  for(let i=0;i<n;i++){const s=s0+i*DS;const w=wetAt(s);
   for(let j=0;j<W;j++){const c=cols[j];track.pos(s,c[0],0,v);const y=c[1]==null?terrainY(Math.sign(c[0]),Math.abs(c[0]),v.x,v.z)+(c[2]||0):c[1];
    const k=i*W+j;P[k*3]=v.x;P[k*3+1]=y;P[k*3+2]=v.z;SD[k*2]=s;SD[k*2+1]=c[0];We[k]=w;}}
  for(let i=0;i<n-1;i++)for(let j=0;j<W-1;j++){const a=i*W+j,b=a+W;I.push(a,a+1,b,a+1,b+1,b);}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(P,3));g.setAttribute('sd',new THREE.BufferAttribute(SD,2));
  if(withWet)g.setAttribute('wet',new THREE.BufferAttribute(We,1));g.setIndex(I);g.computeBoundingSphere();return g;
 }
 function inst(group,g,mat,list){if(!list.length)return;const m=new THREE.InstancedMesh(g,mat,list.length);
  list.forEach((o,i)=>{dummy.position.set(o[0],o[1],o[2]);dummy.rotation.set(o[5]||0,o[3],o[6]||0);const s=o[4];dummy.scale.set(s,o[7]||s,o[8]||s);dummy.updateMatrix();m.setMatrixAt(i,dummy.matrix);});
  m.computeBoundingSphere();group.add(m);return m;}
 function build(ci){
  const s0=ci*CHUNK,g=new THREE.Group(),rr=mulberry(1000+ci),r=(a,b)=>a+rr()*(b-a),v=new THREE.Vector3(),own=[];
  const road=new THREE.Mesh(ribbon(s0,[[-6.3,0],[-3,0],[0,0],[3,0],[6.3,0]],true),roadMat);g.add(road);own.push(road.geometry);
  const sides=[[[-60,null],[-42,null],[-28,null],[-18,null],[-12,null],[-8.4,null,.03],[-6.25,-.015]],
               [[6.25,-.015],[8.4,null,.03],[12,null],[17,null],[25,null],[36,null],[52,null]]];
  const terr=new THREE.Group();for(const cols of sides){const m=new THREE.Mesh(ribbon(s0,cols),terrMat);terr.add(m);own.push(m.geometry);}g.add(terr);
  const place=(s,d,lift)=>{track.pos(s,d,0,v);return [v.x,terrainY(Math.sign(d),Math.abs(d),v.x,v.z)+(lift||0),v.z];};
  /* trees */
  const T=fol.trees.map(()=>[]),trunks=fol.trees.map(()=>[]);
  const addTree=(s,d,sc)=>{const k=(rr()*fol.trees.length)|0,p=place(s,d,-.15),o=[p[0],p[1],p[2],r(0,6.28),sc];T[k].push(o);trunks[k].push(o);};
  const nl=Math.round(11*detail),nr=((ci%2)+2)%2?1:0;
  for(let i=0;i<nl;i++)addTree(s0+(i<3?(i+r(.2,.8))*CHUNK/3:r(0,CHUNK)),-(i<3?r(9,13):r(14,46)),r(.65,1.1));
  for(let i=0;i<nr;i++)addTree(s0+r(0,CHUNK),i===0?r(8.4,9.6):r(11,24),r(.55,.9));
  fol.trees.forEach((t,k)=>{inst(g,t.leaves,t.mat,T[k]);inst(g,t.trunk,fol.mats.trunk,trunks[k]);});
  const bushes=[],tufts=[];
  for(let i=0;i<26*detail;i++){const left=rr()<.78,d=left?-r(8.2,36):r(8.2,18),p=place(s0+r(0,CHUNK),d,-.1);bushes.push([p[0],p[1],p[2],r(0,6.28),left?r(.45,1.35):r(.35,.7)]);}
  for(let i=0;i<190*detail;i++){const d=(rr()<.5?-1:1)*r(5.7,i<140?9.5:16),p=place(s0+r(0,CHUNK),d,-.03);
   if(Math.abs(d)<6.3)p[1]=0;tufts.push([p[0],p[1],p[2],r(0,6.28),r(.35,.95)]);}
  inst(g,fol.bush,fol.mats.bush,bushes);inst(g,fol.tuft,fol.mats.grass,tufts);
  /* marker posts */
  const posts=[];for(let s=s0;s<s0+CHUNK;s+=20)for(const d of[-6.15,6.15]){track.pos(s+(d>0?7:0),d,0,v);posts.push([v.x,0,v.z,0,1]);}
  inst(g,geo.post,mats.post,posts);inst(g,geo.cap,mats.cap,posts);
  /* guard rail along the sea on alternate stretches */
  if(((ci%5)+5)%5>=3){const rail=[],rp=[];for(let s=s0;s<s0+CHUNK;s+=4){track.pos(s+2,7,0,v);const h=track.at(s+2).h;
     rail.push([v.x,.62,v.z,-h,1,0,0,1,4.1]);rp.push([v.x,0,v.z,0,1]);}
   inst(g,geo.rail,mats.rail,rail);inst(g,geo.post,mats.rail,rp);}
  /* utility poles + sagging wires, seaward side */
  const poleS=s0+14,side=7.6,h=track.at(poleS).h;track.pos(poleS,side,0,v);
  inst(g,geo.pole,mats.pole,[[v.x,-.3,v.z,-h,1]]);inst(g,geo.arm,mats.pole,[[v.x,8.2,v.z,-h,1],[v.x,7.55,v.z,-h,.75]]);
  const wp=[];for(const off of[-.72,0,.72]){let prev=null;for(let i=0;i<=8;i++){const s=poleS+i/8*CHUNK;track.pos(s,side+off,0,v);
    const y=8.28-Math.sin(i/8*Math.PI)*.45;if(prev)wp.push(...prev,v.x,y,v.z);prev=[v.x,y,v.z];}}
  const wg=new THREE.BufferGeometry();wg.setAttribute('position',new THREE.Float32BufferAttribute(wp,3));own.push(wg);g.add(new THREE.LineSegments(wg,mats.wire));
  /* night / dusk maps light up lamp orbs on the poles */
  track.pos(poleS,side-.9,0,v);const lamp=inst(g,geo.lamp,mats.lamp,[[v.x,6.6,v.z,0,1]]);lamp.userData.lamp=true;
  g.traverse(o=>{if(o.userData.lamp)o.visible=scenery.lamps;});
  scene.add(g);chunks.set(ci,{g,own,terr,road});
 }
 function drop(ci){const c=chunks.get(ci);scene.remove(c.g);c.g.traverse(o=>{if(o.isInstancedMesh)o.dispose();});c.own.forEach(x=>x.dispose());chunks.delete(ci);}
 const scenery={
  lamps:false,mats,chunks,
  clear(){for(const ci of[...chunks.keys()])drop(ci);},
  update(s,all){const lo=Math.floor((s-40)/CHUNK),hi=Math.floor((s+340)/CHUNK);
   for(const ci of[...chunks.keys()])if(ci<lo||ci>hi)drop(ci);
   let built=0;for(let ci=lo;ci<=hi;ci++)if(!chunks.has(ci)){build(ci);if(!all&&++built>=1)break;}},
  rebuild(s,d){detail=d;for(const ci of[...chunks.keys()])drop(ci);this.update(s,true);},
  /* reflection pass only needs things standing above the road */
  setReflecting(on){for(const c of chunks.values()){c.road.visible=!on;}}
 };
 return scenery;
}

/* ================= sea + distant headlands (follow the camera) ================= */
export function createSea(scene){
 const mat=new THREE.ShaderMaterial({uniforms:Object.assign({c1:{value:new THREE.Color('#1763b8')},c2:{value:new THREE.Color('#2fb4cf')},foam:{value:new THREE.Color('#e8fbff')}},U),
  vertexShader:'varying vec3 vW;varying float vFog;void main(){vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;vec4 mv=viewMatrix*w;vFog=-mv.z;gl_Position=projectionMatrix*mv;}',
  fragmentShader:`uniform vec3 c1,c2,foam;uniform float time;varying vec3 vW;${FOG_F}${NOISE_GLSL}
  void main(){vec2 p=mod(vW.xz,4096.);float a=fbm(p*.022+vec2(time*.02,0.)),b=fbm(p*vec2(.05,.16)-time*.08);
   vec3 c=mix(c1,c2,smoothstep(.42,.62,a));c=mix(c,foam,smoothstep(.66,.72,b)*.75);
   c=mix(c,foam,smoothstep(.72,.75,vnoise(p*vec2(.3,1.1)+time*.3))*.35);
   gl_FragColor=vec4(mix(c,fogColor,smoothstep(120.,900.,vFog)*.8),1.);}`});
 const sea=new THREE.Mesh(new THREE.PlaneGeometry(2400,2400).rotateX(-Math.PI/2),mat);sea.position.y=-13;scene.add(sea);
 const hills=new THREE.Group(),layers=[];
 [[720,44,'#5f8fc4',3],[560,30,'#3f7a96',8],[430,19,'#35785f',19]].forEach(([rad,hgt,col,seed])=>{
  const rr=mulberry(seed),N=180,P=[],I=[];
  for(let i=0;i<=N;i++){const a=i/N*6.28318;
   const n=Math.max(0,Math.sin(a*5+seed)*.5+Math.sin(a*11+seed*2)*.3+Math.sin(a*23)*.12+.45);
   const y=-13+n*hgt+(i%2)*hgt*.06+rr()*1.6;
   P.push(Math.sin(a)*rad,-14,Math.cos(a)*rad,Math.sin(a)*rad,y,Math.cos(a)*rad);
   if(i<N){const k=i*2;I.push(k,k+1,k+2,k+1,k+3,k+2);}}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(P,3));g.setIndex(I);
  const m=new THREE.MeshBasicMaterial({color:col,side:THREE.DoubleSide});const mesh=new THREE.Mesh(g,m);mesh.frustumCulled=false;hills.add(mesh);layers.push(m);
 });
 scene.add(hills);
 return {sea,hills,layers,mat,follow(p){sea.position.x=p.x;sea.position.z=p.z;hills.position.set(p.x,0,p.z);}};
}
