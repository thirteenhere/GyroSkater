import * as THREE from 'three';

/* ---------- shared helpers ---------- */
export const clamp=(v,a,b)=>v<a?a:v>b?b:v;
export const lerp=(a,b,t)=>a+(b-a)*t;
export const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);};
export function mulberry(a){return function(){a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};}
export const rnd=mulberry(13);
export const R=(a,b)=>a+rnd()*(b-a);
const C=h=>new THREE.Color(h);

export const NOISE_GLSL=`
float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vnoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*vnoise(p);p=p*2.03+17.7;a*=.5;}return s;}
`;

/* uniforms shared by every custom shader, so a map change recolours everything at once */
export const U={
 fogColor:{value:C('#a9d3f2')},fogNear:{value:70},fogFar:{value:380},
 time:{value:0},detail:{value:0}
};
export const FOG_V='varying float vFog;';
export const FOG_F=`uniform vec3 fogColor;uniform float fogNear,fogFar,detail;varying float vFog;
vec3 applyFog(vec3 c){return mix(c,fogColor,smoothstep(fogNear,fogFar,vFog)*.92);}`;

/* ---------- painted cumulus sky, baked once per map into an equirect texture ---------- */
export function createSky(renderer,scene){
 const EL0=-.12,EL1=1.5708;
 const rt=new THREE.WebGLRenderTarget(2048,1024,{depthBuffer:false});
 rt.texture.wrapS=THREE.RepeatWrapping;
 const bakeScene=new THREE.Scene(), cam=new THREE.OrthographicCamera(-1,1,1,-1,0,1);

 const bgMat=new THREE.ShaderMaterial({depthTest:false,depthWrite:false,
  uniforms:{top:{value:C('#0b3fae')},mid:{value:C('#2378e0')},bot:{value:C('#bfe6fb')},wisp:{value:C('#dff1ff')},stars:{value:0}},
  vertexShader:'varying vec2 vU;void main(){vU=uv;gl_Position=vec4(position.xy,0.,1.);}',
  fragmentShader:`varying vec2 vU;uniform vec3 top,mid,bot,wisp;uniform float stars;${NOISE_GLSL}
  void main(){float el=mix(${EL0},${EL1.toFixed(4)},vU.y);float az=vU.x*6.28318;
   vec3 c=el<.3?mix(bot,mid,smoothstep(-.02,.3,el)):mix(mid,top,smoothstep(.3,.85,el));
   /* high brushed cirrus */
   vec2 q=vec2(cos(az),sin(az))*(2.2/(el+.35));
   float n=fbm(q*vec2(1.1,3.4)+fbm(q*2.)*1.6);
   float m=smoothstep(.52,.86,n)*smoothstep(.16,.34,el)*(1.-smoothstep(.95,1.3,el));
   c=mix(c,wisp,m*.5);
   float d=fbm(vec2(az*38.,el*70.));c=mix(c,wisp,smoothstep(.68,.78,d)*smoothstep(.22,.4,el)*(1.-smoothstep(.6,.9,el))*.55);
   vec2 g=floor(vU*vec2(900.,450.));float s=step(.9965,hash(g))*smoothstep(.1,.5,el);
   c+=vec3(s)*stars;
   gl_FragColor=vec4(c,1.);}`});
 const bg=new THREE.Mesh(new THREE.PlaneGeometry(2,2),bgMat);bg.frustumCulled=false;bg.renderOrder=0;bakeScene.add(bg);

 /* puffs: [az, el, radius, seed] drawn back to front */
 const puffs=[];
 function tower(az,base,width,height){
  const n=Math.round(28+height*150);
  for(let i=0;i<n;i++){
   const t=Math.pow(rnd(),1.15);           // 0 base .. 1 crown
   const wob=Math.sin(t*9+az*7)*width*.16;
   const spread=width*(1-t*.62)*(.55+.45*Math.abs(Math.cos(t*5.3+az)));
   const el=base+t*height+R(-.012,.012);
   const r=R(.022,.05)*(1.15-t*.35)*(height>.25?1.15:.8);
   puffs.push([az+wob+R(-spread,spread),el,r,rnd()]);
  }
  for(let i=0;i<14;i++)puffs.push([az+R(-width*1.3,width*1.3),base+R(-.015,.02),R(.025,.055),rnd()]);
 }
 /* forward is az=PI (−z). Towers framed like a summer afternoon: big left & right, gap in the middle */
 const F=Math.PI;
 tower(F-.62,.05,.20,.24);tower(F-.2,.04,.13,.13);tower(F+.16,.05,.11,.34);tower(F+.62,.05,.22,.42);
 tower(F+1.18,.04,.2,.2);tower(F-1.15,.05,.2,.36);tower(F-1.75,.04,.22,.18);tower(F+1.9,.04,.25,.3);
 tower(.35,.04,.3,.22);tower(1.2,.05,.25,.3);tower(5.5,.04,.25,.18);
 for(let i=0;i<150;i++)puffs.push([R(0,6.283),R(.015,.07),R(.014,.036),rnd()]); // horizon bank
 for(let k=0;k<16;k++){const a=R(0,6.283),e=R(.45,.8);for(let i=0;i<6;i++)puffs.push([a+R(-.07,.07),e+R(-.012,.012),R(.008,.022),rnd()]);}
 puffs.sort((a,b)=>(b[1]-b[2]*.6)-(a[1]-a[2]*.6));
 const all=[];for(const p of puffs){let a=((p[0]%6.28318)+6.28318)%6.28318;all.push([a,p[1],p[2],p[3]]);
  if(a<.4)all.push([a+6.28318,p[1],p[2],p[3]]);if(a>5.88)all.push([a-6.28318,p[1],p[2],p[3]]);}

 const geo=new THREE.InstancedBufferGeometry();
 const q=new THREE.PlaneGeometry(2,2);geo.index=q.index;geo.setAttribute('position',q.attributes.position);
 geo.setAttribute('puff',new THREE.InstancedBufferAttribute(new Float32Array(all.flat()),4));
 geo.instanceCount=all.length;
 const puffMat=new THREE.ShaderMaterial({transparent:true,depthTest:false,depthWrite:false,
  uniforms:{lit:{value:C('#ffffff')},shade:{value:C('#8fb4e6')},deep:{value:C('#6f97d8')},alpha:{value:1},sunSide:{value:-.55},fine:{value:0}},
  vertexShader:`attribute vec4 puff;varying vec2 vP;varying vec4 vI;
  void main(){vP=position.xy*1.45;vI=puff;
   float el=puff.y+position.y*puff.z*1.45;float az=puff.x+position.x*puff.z*1.45/max(.3,cos(puff.y));
   gl_Position=vec4(az/6.28318*2.-1.,(el-(${EL0}))/(${(EL1-EL0).toFixed(4)})*2.-1.,0.,1.);}`,
  fragmentShader:`varying vec2 vP;varying vec4 vI;uniform vec3 lit,shade,deep;uniform float alpha,sunSide,fine;${NOISE_GLSL}
  void main(){
   vec2 s=vP*2.6+vI.w*37.;
   float n=fbm(s),n2=fbm(s*2.7+9.);
   float d=length(vP)+(n-.47)*.75+(n2-.47)*.28;
   float n3=(fbm(s*7.3+4.)-.47)*fine;
   d+=n3*.14;
   float a=smoothstep(mix(1.04,1.005,fine),mix(.93,.965,fine),d);
   if(a<.01)discard;
   float l=dot(vP,normalize(vec2(sunSide,.85)))+(n-.47)*.9+(n2-.47)*.45+n3*.4;
   vec3 c=mix(shade,lit,smoothstep(-.14,.12,l));
   c=mix(deep,c,smoothstep(-.75,-.3,l));
   float low=1.-smoothstep(.02,.1,vI.y);
   c=mix(c,shade,low*.45);
   c+=(n2-.5)*.07;
   gl_FragColor=vec4(c,a*alpha);}`});
 const pm=new THREE.Mesh(geo,puffMat);pm.frustumCulled=false;pm.renderOrder=1;bakeScene.add(pm);

 const dome=new THREE.Mesh(new THREE.SphereGeometry(900,48,32),new THREE.ShaderMaterial({
  side:THREE.BackSide,depthWrite:false,uniforms:{map:{value:rt.texture}},
  vertexShader:'varying vec3 vD;void main(){vD=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader:`uniform sampler2D map;varying vec3 vD;
  void main(){vec3 d=normalize(vD);float az=atan(d.x,d.z);if(az<0.)az+=6.28318;float el=asin(clamp(d.y,-1.,1.));
   /* textureGrad avoids a mip seam where atan wraps */
   gl_FragColor=texture2D(map,vec2(az/6.28318,clamp((el-(${EL0}))/(${(EL1-EL0).toFixed(4)}),0.,1.)));}`}));
 dome.frustumCulled=false;dome.renderOrder=-10;scene.add(dome);

 function bake(t){
  const u=bgMat.uniforms,p=puffMat.uniforms;
  u.top.value.set(t.sky[0]);u.mid.value.set(t.sky[1]);u.bot.value.set(t.sky[2]);u.wisp.value.set(t.wisp);u.stars.value=t.stars;
  p.lit.value.set(t.cloud[0]);p.shade.value.set(t.cloud[1]);p.deep.value.set(t.cloud[2]);p.alpha.value=t.cloudA;
  const prev=renderer.getRenderTarget();renderer.setRenderTarget(rt);renderer.render(bakeScene,cam);renderer.setRenderTarget(prev);
 }
 function setQuality(width,fine){const w=Math.min(width,renderer.capabilities.maxTextureSize);rt.setSize(w,w/2);puffMat.uniforms.fine.value=fine;}
 return {dome,bake,setQuality};
}
