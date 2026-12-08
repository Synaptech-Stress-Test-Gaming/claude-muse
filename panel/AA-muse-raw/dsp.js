/* panel/AA-muse-raw/dsp.js
   Signal path: packet alignment (no interpolation), offset removal, band filtering, sensor contact quality, 1 s status refresh. Julian: put the blink / head-movement filter here (see emit()).
   Classic script: shares the page's global scope with the other panel/*.js files (load order is set in muse-panel.html).
   Uses: core.js, pulse.js, ui.js */
"use strict";
/* ============ stream handling (no interpolation, nothing invented) ============ */
function resetStream(){
  S.maps.forEach(m=>m.clear());S.seqLast=[null,null,null,null];S.seqAbs=[0,0,0,0];S.nextIdx=null;S.maxIdx=-1;
  S.alignMode="seq";S.qArr=[[],[],[],[]];S.stall=0;S.lastEmitted=0;S.emitted=0;S.lostSamples=0;S.cnt=0;S.arrIdx=0;
  S.hp.forEach(h=>{h.x=0;h.y=0;});S.rms=[null,null,null,null];S.pct=[null,null,null,null];S.rmsAcc.forEach(a=>{a.s=0;a.n=0;});
  S.gapAt=-1e9;S.holdUntil=0;
  S.raw.forEach(a=>a.fill(0));S.rawPos=0;S.rawD.forEach(a=>a.fill(0));S.rawIdx.fill(NaN);S.dhp.forEach(h=>{h.x=0;h.y=0;});S.rawSc=[null,null,null,null];S.railN=[0,0,0,0];S.cq=[null,null,null,null];BANDS.forEach(b=>{b.buf.fill(0);b.pos=0;b.scale=null;makeFilters(b);});
  ppgFullReset();resetMotion();
  if(typeof engTapReset==="function")engTapReset();
}
function handlePacket(ch,seq,vals){
  S.cnt+=vals.length;
  if(S.alignMode==="arrival"){vals.forEach(v=>S.qArr[ch].push(v));while(S.qArr.every(a=>a.length))emit(S.qArr.map(a=>a.shift()),S.arrIdx++);return;}
  if(S.seqLast[ch]==null){S.seqAbs[ch]=seq;}
  else{const d=(seq-S.seqLast[ch])&0xffff;if(d===0)return;S.seqAbs[ch]+=d;}
  S.seqLast[ch]=seq;
  const base=S.seqAbs[ch]*PKT;
  for(let i=0;i<vals.length;i++)S.maps[ch].set(base+i,vals[i]);
  if(base+vals.length-1>S.maxIdx)S.maxIdx=base+vals.length-1;
  if(S.nextIdx==null){
    if(!S.maps.every(m=>m.size>0))return;
    S.nextIdx=Math.max(...S.maps.map(m=>Math.min(...m.keys())));
  }
  for(;;){
    const i=S.nextIdx;
    if(S.maps.every(m=>m.has(i))){const v=S.maps.map(m=>{const x=m.get(i);m.delete(i);return x;});S.nextIdx++;emit(v,i);continue;}
    if(S.maxIdx-i>60){S.maps.forEach(m=>m.delete(i));S.nextIdx++;S.lostSamples++;S.gapAt=S.emitted;continue;} // a packet never arrived: skip it, do not fill it in
    break;
  }
}
function emit(vals,idx){
  S.emitted++;
  const ys=[0,0,0,0];
  for(let c=0;c<4;c++){
    const h=S.hp[c],uv=vals[c],y=uv-h.x+0.995*h.y;h.x=uv;h.y=y;ys[c]=y; // only the constant offset is removed
    S.rmsAcc[c].s+=y*y;S.rmsAcc[c].n++;
    if(Math.abs(y)>300)S.artUntil=Date.now()+1200;
    if(Math.abs(uv)>=995)S.railN[c]++; // the 12-bit reading is pinned at its end (electrode floating or saturated)
  }
  if(typeof engTapEeg==="function")engTapEeg(ys,idx);
  if(S.emitted<FS*2)return; // first 2 seconds: offset filter still settling, not shown
  for(let c=0;c<4;c++){S.raw[c][S.rawPos]=ys[c];const d=S.dhp[c],z=ys[c]-d.x+0.9758*d.y;d.x=ys[c];d.y=z;S.rawD[c][S.rawPos]=z;} // raw view: 1 Hz high-pass so slow drift does not fill the window
  S.rawIdx[S.rawPos]=idx;
  S.rawPos=(S.rawPos+1)%BUF_LEN;
  let sum=0,n=0;
  for(let c=0;c<4;c++){const r=S.rms[c];if(r==null||(r>0.5&&r<400)){sum+=ys[c];n++;}}
  S.usable=n;
  const x=n?sum/n:0;
  const bv=[];
  for(const b of BANDS){
    const v=b.f2.p(b.f1.p(x));b.buf[b.pos]=v;b.pos=(b.pos+1)%BUF_LEN;
    b.energy+=v*v;b.eN++;b.e2+=v*v;b.n2++;bv.push(v);
  }
  if(S.emitted>=FS*3&&(S.emitted-FS*2)%64===0)motionStep();
  if(S.rec){S.rec.samples++;recPush(idx,ys,bv);}
}
/* every aligned reading is kept while recording: 4 sensors, 5 band signals, sensors in use, focus */
const REC_ENG_COLS=6; // eng_focus, eng_focus_state, eng_stress, eng_stress_state, eng_profile_conf, eng_mask (names in recording.js, values from panel/engine-rec.js)
const REC_COLS=14+MOTION_REC_COLNAMES.length+REC_ENG_COLS,REC_MAX_SEC=600; // columns 0-13 are the original ones, unchanged; then the motion columns (panel/motion.js); then the new engine's columns (appended)
function recPush(idx,ys,bv){
  const r=S.rec;
  if(r.n>=r.cap){if(!r.full){r.full=true;setTimeout(()=>stopRec(true,"The 10 minute limit was reached."),0);}return;}
  if(r.startIdx==null)r.startIdx=idx;
  const i=r.n++,o=i*REC_COLS;r.t[i]=(idx-r.startIdx)/FS;
  for(let c=0;c<4;c++)r.d[o+c]=ys[c];
  for(let b=0;b<5;b++)r.d[o+4+b]=bv[b];
  r.d[o+9]=S.usable;r.d[o+10]=focus.ema==null?NaN:focus.ema;const p=pctOf(focus);r.d[o+11]=p==null?NaN:p; // always the LEGACY score, whichever is displayed
  r.d[o+12]=PL.bpm==null?NaN:PL.bpm;r.d[o+13]=PL.pct==null?NaN:PL.pct; // heart rate updates once per second
  motionRecFill(r.d,o+14);   // 3 columns: accelerometer / gyroscope features and the motion gate state (panel/motion.js)
  const oe=o+14+MOTION_REC_COLNAMES.length;if(typeof engRecFill==="function")engRecFill(r.d,oe);else for(let k=0;k<REC_ENG_COLS;k++)r.d[oe+k]=NaN;
}
/* contact quality 0-100 from the last second (min of three checks), so a floating electrode cannot score just because its size looks normal:
     rail : the reading is pinned at the end of the 12-bit range           0% -> 100, 20% or more of samples -> 0
     size : RMS of 1-40 Hz (µV)       <1 -> 0 (flat), 1-3 ramp, 3-60 -> 100, 60-150 ramp, >150 -> 0
     mains: RMS 45-65 Hz / RMS 1-40 Hz  (a floating electrode picks up the 50/60 Hz wiring)  <= 0.5 -> 100, >= 4 -> 0, log-linear between
   One 256-point Hann DFT per sensor per second. Thresholds are first guesses; S.cq[i] keeps the parts (hover a sensor tile to see them). */
const CQ_W=Float32Array.from({length:FS},(_,n)=>0.5-0.5*Math.cos(2*Math.PI*n/(FS-1))),CQ_WE=CQ_W.reduce((s,w)=>s+w*w,0);
function contactScore(i,rail){
  if(S.emitted<FS*3)return null;
  const b=S.raw[i],st=(S.rawPos-FS+BUF_LEN)%BUF_LEN;let m=0;for(let n=0;n<FS;n++)m+=b[(st+n)%BUF_LEN];m/=FS;
  const P=k=>{let re=0,im=0;for(let n=0;n<FS;n++){const v=(b[(st+n)%BUF_LEN]-m)*CQ_W[n],ph=2*Math.PI*k*n/FS;re+=v*Math.cos(ph);im-=v*Math.sin(ph);}return 2*(re*re+im*im)/(FS*CQ_WE);};
  let pe=0,pl=0;for(let k=1;k<=40;k++)pe+=P(k);for(let k=45;k<=65;k++)pl+=P(k);
  const eeg=Math.sqrt(pe),line=Math.sqrt(pl),ratio=line/Math.max(eeg,0.1);
  const sRail=Math.max(0,100*(1-rail/0.2)); // 0% pinned -> 100, 20% or more pinned -> 0
  const sSize=eeg<1?0:eeg<3?(eeg-1)/2*100:eeg<=60?100:eeg<150?(150-eeg)/90*100:0;
  const sLine=ratio<=0.5?100:ratio>=4?0:100*(1-Math.log(ratio/0.5)/Math.log(8));
  S.cq[i]={eeg,line,ratio,rail,sRail,sSize,sLine};
  return Math.min(sRail,sSize,sLine);
}
const fmt=s=>String(Math.floor(s/60)).padStart(2,"0")+":"+String(s%60).padStart(2,"0");
function sessMsg(t){const e=$("sessM");e.textContent=t;e.removeAttribute("data-idle");}
function setSess(running){
  if(running){const s=Math.floor((Date.now()-S.rec.t0)/1000);$("sessT").textContent=fmt(s);$("sessN").textContent=S.rec.samples.toLocaleString();sessMsg("Recording. File saves when you stop");}
}
setInterval(()=>{
  const muse=S.dev!=="cyton"; // Cyton mode: panel/engine-ui.js paints the sensor strip, rates, heart rate and motion line instead
  if(muse)SENSORS.forEach((nm,i)=>{
    const a=S.rmsAcc[i],rms=a.n?Math.sqrt(a.s/a.n):0,rail=a.n?S.railN[i]/a.n:0;if(a.n)S.rms[i]=rms;a.s=0;a.n=0;S.railN[i]=0;
    const raw=contactScore(i,rail);
    if(raw!=null)S.pct[i]=S.pct[i]==null?raw:S.pct[i]+0.5*(raw-S.pct[i]);
    const el=$("sen"+i),q=el.querySelector(".q");let cls="",txt="--";
    if(S.connected&&S.emitted>0){const p=Math.round(S.pct[i]);txt=p+"%";cls=p>=70?"good":p>=40?"fair":"poor";}
    el.className="sensor "+cls;q.textContent=txt;
    {const c=S.cq[i];el.title=c?nm+": 1-40 Hz "+c.eeg.toFixed(1)+" µV, mains "+c.line.toFixed(1)+" µV (ratio "+c.ratio.toFixed(2)+"), pinned "+Math.round(c.rail*100)+"%":nm;}
    $("rq"+i).textContent=txt;
    $("rr"+i).textContent=S.connected&&S.rms[i]!=null?rms.toFixed(1)+" µV":"--";
  });
  const rate=S.cnt/4;S.cnt=0;
  const tot=S.emitted+S.lostSamples,dp=tot?S.lostSamples/tot*100:0;
  if(muse){
  $("rate").textContent=S.connected?(rate>0?"Live data":"Connected, waiting for data"):"";
  $("stRate").textContent=S.connected&&rate>0?Math.round(rate)+" Hz":"-- Hz";
  $("stDrop").textContent=(S.connected&&tot?dp.toFixed(1):"--")+"% lost";
  $("stUse").textContent=(S.connected&&S.emitted>FS*2?S.usable:"-")+"/4 in use";
  if(S.connected&&rate>0){S.stall=S.emitted===S.lastEmitted?S.stall+1:0;S.lastEmitted=S.emitted;
    if(S.stall>=3&&S.alignMode==="seq"){S.alignMode="arrival";S.maps.forEach(m=>m.clear());}}
  }
  BANDS.forEach((b,i)=>{
    b.power=b.eN?Math.sqrt(b.energy/b.eN):0;b.energy=0;b.eN=0;
    $("rd"+i).textContent=S.connected&&S.emitted>FS*2?b.power.toFixed(1)+" µV RMS"+(b.muted?" (muted)":""):"--";
  });
  if(muse){ppgAnalyse();hrUi();motionUi();}
  if(S.rec){
    S.rec.contactN++;for(let c=0;c<4;c++)S.rec.contactSum[c]+=S.pct[c]==null?0:S.pct[c];
    if(Date.now()<S.artUntil)S.rec.artSec++;
    if(S.mot&&S.mot.bad)S.rec.motSec++;
    setSess(true);
  }
},1000);
