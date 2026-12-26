import * as THREE from 'three';
import {clamp,lerp,mulberry} from './sky.js';

/* ================= cel materials + ink outline ================= */
const ramp=(()=>{const d=new Uint8Array([135,135,165,255, 135,135,165,255, 210,208,220,255, 255,255,255,255, 255,255,255,255]);
 const t=new THREE.DataTexture(d,5,1,THREE.RGBAFormat);t.minFilter=t.magFilter=THREE.NearestFilter;t.needsUpdate=true;return t;})();
export const toon=c=>new THREE.MeshToonMaterial({color:c,gradientMap:ramp});
const ink=new THREE.ShaderMaterial({side:THREE.BackSide,uniforms:{w:{value:.011}},
 vertexShader:'uniform float w;void main(){vec3 n=normalize(normalMatrix*normal);vec4 mv=modelViewMatrix*vec4(position,1.);mv.xyz+=n*w;gl_Position=projectionMatrix*mv;}',
 fragmentShader:'void main(){gl_FragColor=vec4(.07,.07,.14,1.);}'});
function M(geo,mat,parent,outline=true){const m=new THREE.Mesh(geo,mat);if(outline){const o=new THREE.Mesh(geo,ink);m.add(o);}parent&&parent.add(m);return m;}
const ell=(r,sx,sy,sz,mat,parent,ol)=>{const m=M(new THREE.SphereGeometry(r,36,26).scale(sx,sy,sz),mat,parent,ol);return m;};

/* tapered limb stretched between two points */
const UP=new THREE.Vector3(0,1,0),_d=new THREE.Vector3();
function limb(r0,r1,mat,parent){
 const g=new THREE.Group();
 const c=M(new THREE.CylinderGeometry(r1,r0,1,28,1,true).translate(0,.5,0),mat,g);
 const a=M(new THREE.SphereGeometry(r0,28,20),mat,g),b=M(new THREE.SphereGeometry(r1,28,20),mat,g);
 parent.add(g);
 g.set=(p,q)=>{g.position.copy(p);_d.subVectors(q,p);const L=_d.length();g.quaternion.setFromUnitVectors(UP,_d.divideScalar(L||1));c.scale.y=L;b.position.y=L;};
 return g;
}
/* two-bone IK: returns the joint */
function ik(root,end,l1,l2,pole,out){
 const d=_d.subVectors(end,root);let L=d.length();const max=(l1+l2)*.999;
 if(L>max){d.multiplyScalar(max/L);L=max;end.copy(root).add(d);}
 const dir=d.clone().divideScalar(L);const a=(l1*l1-l2*l2+L*L)/(2*L),h=Math.sqrt(Math.max(0,l1*l1-a*a));
 const side=pole.clone().addScaledVector(dir,-pole.dot(dir)).normalize();
 return out.copy(root).addScaledVector(dir,a).addScaledVector(side,h);
}
const V=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z);

/* ================= the skater ================= */
export function makeSkater(look,boardColor,opts={}){
 const root=new THREE.Group();
 const rig=new THREE.Group();root.add(rig);
 const skin=toon('#f6c9a4'),top=toon(look.body),sleeve=toon(look.sleeve),bottom=toon(look.bottom),
  hair=toon(look.hair),shoe=toon('#2b2d3a'),white=toon('#f4f6fb'),sock=toon('#f4f6fb'),
  deck=toon(boardColor),grip=toon('#232533'),wheel=toon('#e2452f'),truck=toon('#b9c2d0');
 /* --- longboard --- */
 const boardG=new THREE.Group();rig.add(boardG);
 {const s=new THREE.Shape(),w=.15,l=.55;
  s.moveTo(-w,-l+.14);s.quadraticCurveTo(-w,-l-.02,0,-l-.03);s.quadraticCurveTo(w,-l-.02,w,-l+.14);
  s.lineTo(w*.92,0);s.lineTo(w,l-.14);s.quadraticCurveTo(w,l+.02,0,l+.03);s.quadraticCurveTo(-w,l+.02,-w,l-.14);s.lineTo(-w*.92,0);s.closePath();
  const g=new THREE.ExtrudeGeometry(s,{depth:.028,bevelEnabled:true,bevelSize:.008,bevelThickness:.008,bevelSegments:1,curveSegments:8}).rotateX(Math.PI/2).translate(0,.15,0);
  M(g,deck,boardG);
  M(new THREE.BoxGeometry(.25,.006,.82),grip,boardG,false).position.y=.162;
  M(new THREE.BoxGeometry(.035,.008,.86),white,boardG,false).position.y=.11;
  for(const z of[-.38,.38]){M(new THREE.BoxGeometry(.25,.035,.055),truck,boardG).position.set(0,.085,z);
   for(const x of[-.155,.155]){const wg=new THREE.CylinderGeometry(.058,.058,.07,16).rotateZ(Math.PI/2);M(wg,wheel,boardG).position.set(x,.06,z);}}
 }
 /* --- legs --- */
 const legs=[0,1].map(()=>({thigh:limb(.088,.058,skin,rig),shin:limb(.06,.038,skin,rig),
   short:limb(.108,.09,bottom,rig),sock:limb(.045,.047,sock,rig),foot:new THREE.Group(),
   hip:V(),knee:V(),ankle:V(),tmp:V()}));
 legs.forEach(L=>{rig.add(L.foot);
  ell(.07,.95,.72,1.75,shoe,L.foot).position.set(0,.04,-.035);
  M(new THREE.BoxGeometry(.125,.028,.255),white,L.foot,false).position.set(0,.006,-.035);});
 /* --- torso (lathe gives a soft sweater silhouette) --- */
 const pelvis=new THREE.Group();rig.add(pelvis);
 ell(.135,1.18,.92,.95,bottom,pelvis);
 const skirt=M(new THREE.CylinderGeometry(.145,.19,.19,18,1,true),bottom,pelvis,false);skirt.position.y=-.07;skirt.scale.z=.82;bottom.side=THREE.DoubleSide;
 const torso=new THREE.Group();pelvis.add(torso);
 const prof=[[0,0],[.135,.01],[.142,.07],[.128,.17],[.15,.28],[.17,.37],[.158,.45],[.1,.51],[.052,.535],[0,.54]].map(p=>new THREE.Vector2(p[0],p[1]));
 M(new THREE.LatheGeometry(prof,44),top,torso).scale.set(1.08,1,.74);
 M(new THREE.TorusGeometry(.14,.02,8,22).rotateX(Math.PI/2),sleeve,torso,false).position.y=.045;torso.children[1].scale.z=.76;
 if(look.hood!==false){const hd=ell(.1,1.15,.62,.72,sleeve,torso);hd.position.set(0,.47,.09);}
 ell(.078,1,1.15,1,sleeve,torso,false).position.set(-.14,.43,0);ell(.078,1,1.15,1,sleeve,torso,false).position.set(.14,.43,0);
 M(new THREE.CylinderGeometry(.045,.05,.1,10),skin,torso,false).position.y=.57;
 /* --- head --- */
 const head=new THREE.Group();head.position.y=.69;torso.add(head);
 ell(.112,1,1.08,1,skin,head);
 ell(.133,1.02,1.02,1.02,hair,head).position.set(0,.02,.012);
 ell(.105,1.12,.95,.8,hair,head).position.set(0,-.045,.055);
 ell(.06,1.5,.55,.7,hair,head).position.set(.02,.075,-.095);
 for(const x of[-.112,.112])ell(.045,.55,1.7,.95,hair,head).position.set(x,-.045,-.02);
 const pony=new THREE.Group();pony.position.set(0,.045,.12);head.add(pony);
 M(new THREE.TorusGeometry(.038,.016,8,14),toon(look.tie),pony,false);
 const locks=[];let par=pony;
 [[.062,.11],[.054,.11],[.04,.1],[.024,.09]].forEach(([r,l])=>{const j=new THREE.Group();par.add(j);
  ell(r,1,.9,l/r*.75,hair,j).position.z=l*.5;const n=new THREE.Group();n.position.z=l*.82;j.add(n);locks.push(j);par=n;});
 for(const x of[-.042,.042]){ell(.016,1,1.5,.5,shoe,head,false).position.set(x,0,-.108);}
 /* --- arms --- */
 const arms=[-1,1].map(s=>({s,up:limb(.064,.044,sleeve,rig),fore:limb(.045,.034,sleeve,rig),hand:ell(.038,.9,.75,1.35,skin,rig),
   sh:V(),el:V(),wr:V(),tmp:V()}));

 const q=new THREE.Quaternion(),tmp=V(),pole=V();
 const state={phase:Math.random()*6,crouch:0,slide:0,air:0};
 /* p: {crouch,slide,air,lean(+ right),dir(±1 slide side),speed 0..1,flip 0..1,push} */
 function pose(dt,p){
  state.phase+=dt*(2+p.speed*5);const t=state.phase;
  const k=1-Math.pow(.00002,dt||0);
  state.crouch=lerp(state.crouch,p.crouch,k);state.slide=lerp(state.slide,p.slide,k);state.air=lerp(state.air,p.air,k);
  const c=state.crouch,sl=state.slide,air=state.air,dir=p.dir||1,bob=Math.sin(t*1.7)*.008+Math.sin(t*4.3)*.004*p.speed;
  /* board */
  boardG.rotation.set(0,-sl*dir*1.15,(p.flip||0)*Math.PI*2+p.lean*-.25);
  boardG.position.y=0;
  const by=.172;
  /* feet ride the board (front foot first) */
  [[-.2,-.95],[.25,-1.3]].forEach(([fz,yaw],i)=>{const L=legs[i];
   q.setFromAxisAngle(UP,boardG.rotation.y);
   L.foot.position.set(0,0,fz).applyQuaternion(q);L.foot.position.y=by+air*(i?.05:.02);
   L.foot.rotation.set(0,boardG.rotation.y+yaw,0);
   L.ankle.copy(L.foot.position);L.ankle.y+=.08;});
  /* pelvis */
  const hipY=lerp(lerp(.83,.58,c),.47,sl)+bob+air*.03+by-.12;
  pelvis.position.set(sl*dir*-.17+p.lean*.16,hipY,.04+c*.07+sl*.05);
  pelvis.rotation.set(0,-.42+sl*dir*-.35,p.lean*-.1+sl*dir*.12);
  torso.rotation.set(-lerp(.26+c*.46,.12,sl),.14,p.lean*-.35+sl*dir*.34+Math.sin(t*.9)*.025);
  head.rotation.set(lerp(.12+c*.3,0,sl),.16-sl*dir*.1,sl*dir*-.18);
  pelvis.updateMatrix();torso.updateMatrix();
  legs.forEach((L,i)=>{
   L.hip.set(i?.035:-.035,-.015,i?.085:-.085).applyMatrix4(pelvis.matrix);
   pole.set(1,.1,i?.22:-.42);
   if(sl>.4)pole.set(dir*(i?.9:.5),.2,i?.5:-.8);
   ik(L.hip,L.ankle,.41,.41,pole,L.knee);
   L.thigh.set(L.hip,L.knee);L.shin.set(L.knee,L.ankle);
   L.short.set(L.hip,tmp.copy(L.hip).lerp(L.knee,.52));
   L.sock.set(tmp.copy(L.ankle).lerp(L.knee,.2),L.ankle);
  });
  /* arms spread for balance */
  const m=new THREE.Matrix4().multiplyMatrices(pelvis.matrix,torso.matrix);
  arms.forEach(A=>{const s=A.s;
   A.sh.set(s*.175,.43,0).applyMatrix4(m);
   const wave=Math.sin(t*1.3+s)*.035+Math.sin(t*5.1*s)*.012*p.speed;
   let tx=s*(s<0?.55:.5),ty=(s<0?.09:-.05)+wave+Math.sin(t*.8)*.04*s,tz=s<0?-.24:.17;
   ty+=air*.2;
   if(sl>0){const trail=s===-dir; // the hand on the inside of the drift reaches for the tarmac
     tx=lerp(tx,s*(trail?.5:.6),sl);ty=lerp(ty,trail?-.42:.2,sl);tz=lerp(tz,trail?.14:-.12,sl);}
   A.wr.set(A.sh.x+tx,A.sh.y+ty,A.sh.z+tz);
   pole.set(s*.15,-1,.45);ik(A.sh,A.wr,.29,.27,pole,A.el);
   A.up.set(A.sh,A.el);A.fore.set(A.el,A.wr);
   A.hand.position.copy(A.wr).addScaledVector(tmp.subVectors(A.wr,A.el).normalize(),.042);
   A.hand.quaternion.setFromUnitVectors(V(0,0,1),tmp);
  });
  /* hair streams behind */
  locks.forEach((j,i)=>{j.rotation.x=(i?.05:lerp(.95,.18,p.speed))+Math.sin(t*3.1-i*.9)*.09*(.4+p.speed);
   j.rotation.y=Math.sin(t*2.3-i*.8)*.14+(i?0:p.lean*.8+sl*dir*.5);});
 }
 root.scale.setScalar(opts.scale||1.06);
 pose(0,{crouch:.4,slide:0,air:0,lean:0,speed:.3});
 return {root,rig,pose,mats:{top,sleeve,bottom,hair,deck}};
}

/* ================= vehicles ================= */
function rbox(w,h,d,r,mat,parent){
 const s=new THREE.Shape(),x=-w/2+r,y=-h/2+r,W=w-2*r,H=h-2*r;
 s.moveTo(x,y-r);s.lineTo(x+W,y-r);s.quadraticCurveTo(x+W+r,y-r,x+W+r,y);s.lineTo(x+W+r,y+H);s.quadraticCurveTo(x+W+r,y+H+r,x+W,y+H+r);
 s.lineTo(x,y+H+r);s.quadraticCurveTo(x-r,y+H+r,x-r,y+H);s.lineTo(x-r,y);s.quadraticCurveTo(x-r,y-r,x,y-r);
 const g=new THREE.ExtrudeGeometry(s,{depth:d-.12,bevelEnabled:true,bevelSize:.05,bevelThickness:.06,bevelSegments:2,curveSegments:6}).translate(0,0,-(d-.12)/2);
 return M(g,mat,parent);
}
export function makeVehicle(kind,color){
 const g=new THREE.Group(),paint=toon(color),glass=toon('#2b4568'),dark=toon('#1d1f2b'),hub=toon('#e9edf4'),white=toon('#f2f5fb'),
  red=new THREE.MeshBasicMaterial({color:'#ff4b3e'}),lamp=new THREE.MeshBasicMaterial({color:'#fff3b0'});
 const wheels=(z,r,x)=>{for(const s of[-1,1])for(const zz of z){const w=M(new THREE.CylinderGeometry(r,r,.24,18).rotateZ(Math.PI/2),dark,g);w.position.set(s*x,r,zz);
   M(new THREE.CylinderGeometry(r*.55,r*.55,.26,14).rotateZ(Math.PI/2),hub,g,false).position.copy(w.position);}};
 const pane=(w,h,d,x,y,z)=>M(new THREE.BoxGeometry(w,h,d),glass,g,false).position.set(x,y,z);
 if(kind==='van'){
  rbox(1.84,.95,3.9,.2,paint,g).position.y=.92;
  rbox(1.78,.78,3.5,.28,paint,g).position.y=1.68;
  for(const s of[-1,1])for(const z of[-1.1,0,1.1])pane(.04,.46,.9,s*.945,1.72,z);
  pane(1.4,.46,.04,0,1.72,1.76);pane(1.5,.5,.04,0,1.72,-1.76);
  M(new THREE.BoxGeometry(1.88,.09,3.8),white,g,false).position.y=1.32;
  const rack=M(new THREE.BoxGeometry(1.5,.06,2.4),dark,g);rack.position.y=2.14;
  const surf=M(new THREE.SphereGeometry(.5,20,12).scale(.62,.11,3.1),toon('#ffd04a'),g);surf.position.set(.2,2.24,0);
  M(new THREE.BoxGeometry(.08,.02,2.8),toon('#e2452f'),g,false).position.set(.2,2.3,0);
  wheels([-1.3,1.3],.4,.86);
  for(const x of[-.66,.66]){M(new THREE.BoxGeometry(.2,.24,.05),red,g,false).position.set(x,1,1.97);M(new THREE.SphereGeometry(.13,10,8),lamp,g,false).position.set(x,1,-1.95);}
  g.userData={w:1.0,l:2.0,h:2.3};
 }else{
  rbox(1.76,.6,3.9,.2,paint,g).position.y=.67;
  rbox(1.56,.6,2.1,.28,paint,g).position.set(0,1.2,.2);
  for(const s of[-1,1])for(const z of[-.2,.7])pane(.04,.3,.74,s*.835,1.24,z);
  pane(1.24,.32,.05,0,1.24,1.26);pane(1.26,.34,.05,0,1.24,-.86);
  wheels([-1.25,1.25],.34,.82);
  for(const x of[-.6,.6]){M(new THREE.BoxGeometry(.34,.13,.05),red,g,false).position.set(x,.78,1.97);M(new THREE.BoxGeometry(.3,.13,.05),lamp,g,false).position.set(x,.74,-1.97);}
  M(new THREE.BoxGeometry(.5,.16,.04),white,g,false).position.set(0,.62,1.98);
  g.userData={w:.95,l:2.0,h:1.5};
 }
 return g;
}

/* ================= roadside hazards + pickups ================= */
export function makeHazard(kind){
 const g=new THREE.Group();
 if(kind==='cone'){
  M(new THREE.ConeGeometry(.22,.62,16),toon('#ff6a1f'),g).position.y=.34;
  M(new THREE.CylinderGeometry(.115,.15,.12,16),toon('#ffffff'),g,false).position.y=.34;
  M(new THREE.BoxGeometry(.48,.05,.48),toon('#d94f04'),g).position.y=.025;
 }else{
  for(let i=0;i<6;i++)M(new THREE.BoxGeometry(.32,.2,.09),toon(i%2?'#ffffff':'#ff7a1a'),g).position.set(-.8+i*.32,.46,0);
  for(const x of[-.82,.82])M(new THREE.BoxGeometry(.07,.55,.3),toon('#2c3252'),g).position.set(x,.27,0);
 }
 return g;
}
export function makeStar(){
 const s=new THREE.Shape();for(let i=0;i<10;i++){const a=i/10*6.283+Math.PI/2,r=i%2?.12:.27;const x=Math.cos(a)*r,y=Math.sin(a)*r;i?s.lineTo(x,y):s.moveTo(x,y);}s.closePath();
 const g=new THREE.ExtrudeGeometry(s,{depth:.07,bevelEnabled:false}).translate(0,0,-.035);
 return M(g,new THREE.MeshBasicMaterial({color:'#ffd21f'}),null);
}
