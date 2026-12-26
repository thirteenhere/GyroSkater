/* tiny procedural sound: wind, wheel rumble, slide hiss, splashes and chimes (no audio files) */
export function createAudio(){
 let ac=null,master,wind,roll,hiss,noise,muted=false;
 function loop(type,freq,q){const s=ac.createBufferSource();s.buffer=noise;s.loop=true;const f=ac.createBiquadFilter();f.type=type;f.frequency.value=freq;f.Q.value=q;
  const g=ac.createGain();g.gain.value=0;s.connect(f);f.connect(g);g.connect(master);s.start();return {g,f};}
 function init(){
  try{
   if(ac){ac.resume();return;}
   ac=new (window.AudioContext||window.webkitAudioContext)();
   noise=ac.createBuffer(1,ac.sampleRate*2,ac.sampleRate);const d=noise.getChannelData(0);let b=0;
   for(let i=0;i<d.length;i++){const w=Math.random()*2-1;b=(b+.04*w)/1.04;d[i]=w*.5+b*2.2;}
   master=ac.createGain();master.gain.value=muted?0:.8;master.connect(ac.destination);
   wind=loop('bandpass',500,.6);roll=loop('lowpass',180,1);hiss=loop('highpass',2400,.8);
  }catch(e){ac=null;}
 }
 function set(speed,slide,ground,playing){
  if(!ac)return;const t=ac.currentTime,v=playing?speed:0;
  wind.g.gain.setTargetAtTime(v*v*.22,t,.1);wind.f.frequency.setTargetAtTime(350+v*900,t,.1);
  roll.g.gain.setTargetAtTime(ground?v*.5:0,t,.05);roll.f.frequency.setTargetAtTime(110+v*170,t,.1);
  hiss.g.gain.setTargetAtTime(playing&&slide?.16:0,t,.04);
 }
 function tone(f,dur,when,vol,type){if(!ac)return;const t=ac.currentTime+(when||0),o=ac.createOscillator(),g=ac.createGain();
  o.type=type||'triangle';o.frequency.value=f;g.gain.setValueAtTime(vol||.12,t);g.gain.exponentialRampToValueAtTime(.001,t+dur);o.connect(g);g.connect(master);o.start(t);o.stop(t+dur);}
 function burst(f,dur,vol){if(!ac)return;const t=ac.currentTime,s=ac.createBufferSource(),fl=ac.createBiquadFilter(),g=ac.createGain();
  s.buffer=noise;fl.type='bandpass';fl.frequency.value=f;g.gain.setValueAtTime(vol,t);g.gain.exponentialRampToValueAtTime(.001,t+dur);s.connect(fl);fl.connect(g);g.connect(master);s.start(t,Math.random());s.stop(t+dur);}
 return {init,set,
  chime(){tone(660,.18);tone(880,.2,.08);tone(1320,.3,.16);},
  star(){tone(1180,.12,0,.08);tone(1570,.18,.05,.08);},
  jump(){burst(900,.14,.5);},land(){burst(160,.2,1);},splash(){burst(3000,.4,.22);},
  crash(){burst(220,.6,1.4);tone(90,.5,0,.3,'sawtooth');},
  toggle(){muted=!muted;if(master)master.gain.value=muted?0:.8;return muted;}};
}
