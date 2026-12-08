/* panel/ui.js
   Look and behaviour of the page: builds the stage, toasts, status lamp, buttons, view switch, and the canvas drawing (bands, raw view, pulse).
   Classic script: shares the page's global scope with the other panel/*.js files (load order is set in muse-panel.html).
   Uses: core.js, pulse.js */
"use strict";
/* ============ build UI on the stage ============ */
const mk=(tag,cls,css,html,parent)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(css)e.style.cssText=css;if(html!=null)e.innerHTML=html;(parent||$("bandlayer")).appendChild(e);return e;};
BANDS.forEach((b,i)=>{
  const [wx,wy,ww,wh]=b.wave;
  // covers hide the picture's sample waves, sliders and mute buttons
  mk("div","clean-only rowbg row"+i,"");
  mk("div","clean-only blab row"+i,"",`<b>${b.name.toUpperCase()}</b><span>${b.range[0]}.0 - ${b.range[1]} Hz</span>`);
  mk("div","cov",`left:${wx-2}px;top:${wy-3}px;width:${ww+4}px;height:${wh+6}px`);
  mk("div","cov dark",`left:1010px;top:${b.L-17}px;width:254px;height:62px`);
  mk("div","cov dark",`left:1284px;top:${b.mc-34}px;width:126px;height:68px`);
  mk("canvas","wave row"+i,`left:${wx}px;top:${wy}px;width:${ww}px;height:${wh}px`).id="cv"+i;
  const rd=mk("div","rd row"+i,`left:285px;top:${b.rmsY-8}px`,"--");rd.id="rd"+i;
  const sb=mk("div","sliderbox row"+i,`left:1012px;top:${b.L-16}px;width:250px;height:58px`,
    `<div class="sn t">STRENGTH</div><div class="sv t" id="sv${i}">100%</div><input type="range" min="0" max="100" value="100" id="sl${i}" aria-label="${b.name} strength">`);
  const mu=mk("button","oct mute row"+i,`left:1290px;top:${b.mc-27}px;--bd:#6a8cff;--glow:rgba(110,150,255,.7)`,"Mute");mu.id="mu"+i;
  const sl=$("sl"+i),upd=()=>{b.gain=sl.value/100;$("sv"+i).textContent=sl.value+"%";sl.style.setProperty("--p",sl.value+"%");};
  sl.addEventListener("input",upd);upd();
  mu.addEventListener("click",()=>{b.muted=!b.muted;mu.textContent=b.muted?"Unmute":"Mute";mu.classList.toggle("on",b.muted);sb.classList.toggle("rowdim",b.muted);$("cv"+i).style.opacity=b.muted?.5:1;});
});
const sensorsEl=$("sensors");
SENSORS.forEach((n,i)=>{const d=mk("div","sensor",`left:${i*39}px`,`<div class="sl"><span class="lamp"></span>${n}</div><span class="q">--</span>`,sensorsEl);d.id="sen"+i;});
{const d=mk("div","sensor hr","left:156px",`<div class="sl"><span class="lamp"></span>HR</div><span class="q">--</span>`,sensorsEl);d.id="sen4";}
/* raw view panel: 4 brain sensors + the pulse sensor */
const rawov=$("rawov");
const RAWROWS=SENSORS.map((n,i)=>({n,sub:SENSOR_SUB[i].toUpperCase(),un:"Unfiltered signal",a:"CONTACT",b:"RMS"}));
RAWROWS.push({n:"HEART",sub:"PULSE (INFRARED)",un:"Offset removed, auto scale",a:"SIGNAL",b:"HEART RATE",hr:true});
RAWROWS.forEach((o,i)=>{
  mk("div","rawrow",`left:0;top:${6+i*79}px;width:1166px;height:76px`,
   `<div class="nm t"${o.hr?' style="color:#ff4a5e"':''}>${o.n}</div><div class="sb t"${o.hr?' style="color:#ff8c9b"':''}>${o.sub}</div><div class="un t">${o.un}</div>
    <canvas class="wave" id="rc${i}" style="left:210px;top:4px;width:700px;height:68px${o.hr?';border-color:rgba(255,70,100,.55)':''}"></canvas>
    <div class="pk t" style="left:930px;top:26px">${o.a}</div><b class="pv t" id="rq${i}" style="left:930px;top:40px">--</b><div class="pk t" style="left:1040px;top:26px">${o.b}</div><b class="pv t" id="rr${i}" style="left:1040px;top:40px${o.hr?';color:#ff3b4e;text-shadow:0 0 10px rgba(255,40,70,.8)':''}">--</b>`,rawov);
});
const FSEG=25,fbar=$("fbar");
for(let i=0;i<FSEG;i++){const s=document.createElement("span");s.style.height=(22+i*(78/(FSEG-1)))+"%";fbar.appendChild(s);}

/* fit the 16:9 stage to the window */
/* the stage is 1672 x 941 (landscape), or 900 x 970 in the portrait arrangement of a two-player half (data-arr="portrait", panel/split.css) */
function fit(){const por=document.documentElement.dataset.arr==="portrait",W=por?900:1672,H=por?970:941,k=Math.min(innerWidth/W,innerHeight/H),st=$("stage");S.k=k;
  if(document.documentElement.dataset.look==="clean"){ // clean look: the card fills the window, so the borders stay equal at any window shape
    st.style.width=innerWidth/k+"px";st.style.height=innerHeight/k+"px";st.style.transform=`scale(${k})`;}
  else{st.style.width="";st.style.height="";
    st.style.transform=`translate(${(innerWidth-W*k)/2}px,${(innerHeight-H*k)/2}px) scale(${k})`;}}
fit();addEventListener("resize",fit);

function toast(msg,kind,ms){const t=$("toast");t.className=kind==="info"?"info":"";t.style.display="flex";$("toastText").textContent=msg;clearTimeout(toast.t);toast.t=setTimeout(()=>t.style.display="none",ms||6000);}
function setStatus(kind,text){$("lamp").className=kind;$("statusText").textContent=text;}
function setButtons(){
  $("btnConnect").disabled=S.connected||(S.connecting&&!S.autoTry); // a silent reconnect at page load never locks Connect
  $("btnDisconnect").disabled=!(S.connected||S.connecting);
  $("btnStart").disabled=!S.connected||!!S.rec;
  $("btnStop").disabled=!S.rec;
}
function setView(v){S.view=v;rawov.classList.toggle("show",v==="raw");$("btnBand").classList.toggle("on",v==="bands");$("btnView").classList.toggle("on",v==="raw");}
$("btnBand").addEventListener("click",()=>setView("bands"));
$("btnView").addEventListener("click",()=>setView("raw"));
$("btnFull").addEventListener("click",()=>{try{document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen();}catch(e){}});

/* ============ drawing ============ */
const FONT="'Segoe UI',Arial,sans-serif";
/* look: TH is null in the cosmic look (the original literals below are used); the clean look reads its colors once from CSS variables */
let TH=null;
const C=(cosmic,key)=>TH?TH[key]:cosmic;
function readTheme(){const c=getComputedStyle(document.documentElement),v=n=>c.getPropertyValue(n).trim();
  return {grid:v("--cv-grid"),text:v("--cv-text"),mid:v("--cv-mid"),err:v("--cv-err"),raw:v("--cv-raw"),hr:v("--cv-hr"),muted:v("--cv-muted"),
    band:{delta:v("--b-delta"),theta:v("--b-theta"),alpha:v("--b-alpha"),beta:v("--b-beta"),gamma:v("--b-gamma")}};}
/* Clean runs in the two-player shell (muse-shell.html), so switching to or from Clean reloads; Cosmic <-> Neon stays instant */
function pbLookReload(l){
  try{localStorage.setItem("muse2panel.look",l);sessionStorage.setItem("museshell.lookToast","1");}catch(e){}
  const q=new URLSearchParams(location.search);["look","noshell","fallback","embed","slot"].forEach(x=>q.delete(x));
  if(l==="clean"){const t=q.toString();location.href="muse-shell.html"+(t?"?"+t:"");}else{q.set("look",l);location.href="muse-panel.html?"+q.toString();}
}
function setLook(l){
  const prev=document.documentElement.dataset.look;
  if(prev!==l&&(prev==="clean"||l==="clean")){
    if(typeof pbShell==="function"&&pbShell()){pbShell().setLook(l);return;}
    pbLookReload(l);return;}
  document.documentElement.dataset.look=l;TH=l==="clean"?readTheme():null;
  const sw=$("lookSw"),order=["cosmic","clean","neon"],ix=order.indexOf(l);sw.style.setProperty("--i",ix);
  sw.querySelectorAll("button").forEach(b=>{const on=b.dataset.look===l;b.setAttribute("aria-checked",on);b.tabIndex=on?0:-1;});
  try{localStorage.setItem("muse2panel.look",l);}catch(e){}
  fit();
}
{const sw=$("lookSw"),order=["cosmic","clean","neon"],cur=()=>document.documentElement.dataset.look;
  const pick=x=>{const r=sw.getBoundingClientRect(),i=Math.max(0,Math.min(2,Math.floor((x-r.left)/(r.width/3))));if(order[i]!==cur())setLook(order[i]);};
  let dragging=false;
  sw.addEventListener("pointerdown",e=>{dragging=true;sw.classList.add("drag");try{sw.setPointerCapture(e.pointerId);}catch(_){}pick(e.clientX);});
  sw.addEventListener("pointermove",e=>{if(dragging)pick(e.clientX);});
  const end=()=>{dragging=false;sw.classList.remove("drag");};
  sw.addEventListener("pointerup",end);sw.addEventListener("pointercancel",end);
  sw.addEventListener("keydown",e=>{const d=e.key==="ArrowRight"||e.key==="ArrowDown"?1:e.key==="ArrowLeft"||e.key==="ArrowUp"?-1:0;if(!d)return;e.preventDefault();
    const i=Math.max(0,Math.min(2,order.indexOf(cur())+d));setLook(order[i]);sw.querySelector('[data-look="'+order[i]+'"]').focus();});}
if(document.documentElement.dataset.look!=="cosmic")setLook(document.documentElement.dataset.look);
function prep(cv){const d=(window.devicePixelRatio||1)*S.k,w=cv.clientWidth,h=cv.clientHeight;
  const pw=Math.round(w*d),ph=Math.round(h*d);if(cv.width!==pw||cv.height!==ph){cv.width=pw;cv.height=ph;}
  const g=cv.getContext("2d");g.setTransform(d,0,0,d,0,0);g.clearRect(0,0,w,h);return {g,w,h};}
function grid(g,w,h,label){
  g.strokeStyle=C("rgba(110,150,255,.18)","grid");g.lineWidth=1;g.beginPath();
  for(let k=1;k<4;k++){const x=Math.round(w*k/4)+.5;g.moveTo(x,0);g.lineTo(x,h);}
  g.moveTo(0,h/2+.5);g.lineTo(w,h/2+.5);g.stroke();
  g.fillStyle=C("rgba(160,180,235,.85)","text");g.font="9.5px "+FONT;g.textAlign="left";g.fillText("4 s",5,h-4);g.textAlign="right";g.fillText("now",w-5,h-4);
  if(label){g.textAlign="right";g.fillText(label,w-6,11);}
}
function trace(g,w,h,buf,pos,amp,color,len){
  const mid=h/2,lim=h/2-2;len=len||buf.length;
  const path=()=>{g.beginPath();let pen=false;for(let x=0;x<w;x++){const idx=(pos+Math.floor(x/w*len))%buf.length;let v=buf[idx]*amp;if(v!==v){pen=false;continue;} // a missing reading leaves a break in the line
    v=Math.max(-lim,Math.min(lim,v));pen?g.lineTo(x,mid-v):g.moveTo(x,mid-v);pen=true;}};
  g.lineJoin="round";g.strokeStyle=color;
  if(!TH){g.globalAlpha=.22;g.lineWidth=4.5;path();g.stroke();g.globalAlpha=1;}
  g.lineWidth=TH?1.6:1.4;path();g.stroke();
}
function draw(){
  BANDS.forEach((b,i)=>{
    const {g,w,h}=prep($("cv"+i));
    let pk=0;for(let k=0;k<BUF_LEN;k+=2){const a=Math.abs(b.buf[k]);if(a>pk)pk=a;}
    pk=Math.max(pk,0.5);b.scale=(b.scale==null||pk>b.scale)?pk:b.scale+0.04*(pk-b.scale); // window fits the largest value of the last 4 s
    const amp=b.muted?0:b.gain*(h/2-3)/b.scale;
    const eff=b.gain>0.01?b.scale/b.gain:null;
    grid(g,w,h,!S.connected?"":b.muted?"muted":(eff?"±"+(eff<10?eff.toFixed(1):Math.round(eff))+" µV full height":"off"));
    if(S.connected)trace(g,w,h,b.buf,b.pos,amp,b.muted?C("#7f8fc0","muted"):(TH?TH.band[b.key]:b.color));
    if(S.connected&&S.usable===0){g.fillStyle=C("#ff9db0","err");g.font="13px "+FONT;g.textAlign="center";g.fillText("No sensor contact",w/2,h/2-6);}
  });
  if(S.view==="raw"){
    SENSORS.forEach((n,i)=>{
      const {g,w,h}=prep($("rc"+i));
      const sc=S.dev==="muse"?rawScale(i):RAW_SCALE;
      grid(g,w,h,"±"+Math.round(sc)+" µV · 1 Hz high-pass");
      if(!S.connected)return;
      const buf=S.dev==="muse"?S.rawD[i]:S.raw[i],amp=(h/2-2)/sc,segs=S.dev==="muse"?rawMasks(i,w):[];
      segs.forEach(s=>{g.fillStyle="rgba(150,150,160,.28)";g.fillRect(s.x0,0,s.x1-s.x0,h);
        if(s.x1-s.x0>34&&s.x0>96){g.fillStyle="rgba(225,225,232,.9)";g.font="600 10px "+FONT;g.textAlign="left";g.fillText(s.reason.toUpperCase(),s.x0+4,12);}});
      trace(g,w,h,buf,S.rawPos,amp,C("#7fe0ff","raw"));
      if(segs.length){g.save();g.beginPath();segs.forEach(s=>g.rect(s.x0,0,s.x1-s.x0,h));g.clip();g.clearRect(0,0,w,h);
        segs.forEach(s=>{g.fillStyle="rgba(150,150,160,.28)";g.fillRect(s.x0,0,s.x1-s.x0,h);});
        trace(g,w,h,buf,S.rawPos,amp,"#8a8f99");g.restore();}
      // freeze indicators: this sensor right now (top left); the focus score (top centre of the first row)
      if(S.dev==="muse"&&engState.eng){const now=segs.length&&segs[segs.length-1].x1>=w-2?segs[segs.length-1].reason:null;
        rawChip(g,6,5,now?"IGNORED · "+now.toUpperCase():"IN USE",now?"#8a8f99":"#2f8a5f");
        if(i===0){const f=window.EngineOut&&EngineOut.focus,st=f&&f.state,fr=st==="held"||st==="stale";
          rawChip(g,w/2-80,5,!f?"SCORE: --":fr?"SCORE FROZEN"+(f.reason?" · "+f.reason.toUpperCase():""):"SCORE LIVE",!f?"#8a8f99":fr?"#c0392b":"#2f8a5f");}}
    });
  }
  {const {g,w,h}=prep($("hrCv"));
    g.strokeStyle=C("rgba(255,90,110,.2)","mid");g.beginPath();g.moveTo(0,h/2+.5);g.lineTo(w,h/2+.5);g.stroke();
    if(S.connected&&PL.filled>0)pulseDraw(g,w,h,PL.bp,(PL.bpPos-PPG_FS*4+PL.bp.length)%PL.bp.length,PPG_FS*4,"scaleBp");}
  if(S.view==="raw"){const {g,w,h}=prep($("rc4"));grid(g,w,h,"auto scale");
    if(S.connected&&PL.filled>0)pulseDraw(g,w,h,PL.raw,PL.rawPos,PL.raw.length,"scaleRaw");}
  requestAnimationFrame(draw);
}
/* raw view scale: 4 x the typical size (1.4826 x median |v|) of the last 4 s, so normal signal uses about the middle half and spikes stand out.
   Grows at once, shrinks slowly; never below ±10 µV. */
function rawScale(i){
  const b=S.rawD[i],a=[];for(let k=0;k<BUF_LEN;k+=2)a.push(Math.abs(b[k]));a.sort((p,q)=>p-q);
  const want=Math.max(10,4*1.4826*a[a.length>>1]),cur=S.rawSc[i];
  return S.rawSc[i]=cur==null||want>cur?want:cur+0.02*(want-cur);
}
/* the new engine's masked stretches for sensor i, as x ranges on a canvas of width w (Muse only; engine time = (index - first index) / fs) */
function rawMasks(i,w){
  const e=typeof engState!=="undefined"&&engState.eng,A=engState&&engState.muse&&engState.muse.state;
  if(!e||!e.mask||!A||A.idx0==null||typeof engIsNew==="function"&&!engIsNew())return[];
  const out=[];let cur=null;
  const tA=(S.rawIdx[S.rawPos]-A.idx0)/FS,tB=(S.rawIdx[(S.rawPos+BUF_LEN-1)%BUF_LEN]-A.idx0)/FS;
  const its=e.mask.intervalsFor(i,isNaN(tA)?-1e9:tA,isNaN(tB)?1e9:tB+1);if(!its.length)return out;
  for(let x=0;x<w;x++){const ix=S.rawIdx[(S.rawPos+Math.floor(x/w*BUF_LEN))%BUF_LEN];let r=null;
    if(!isNaN(ix)){const t=(ix-A.idx0)/FS;for(const it of its)if(t>=it.t0&&t<it.t1){r=it.reason;break;}}
    if(r&&cur&&cur.reason===r&&cur.x1===x)cur.x1=x+1;else if(r){cur={x0:x,x1:x+1,reason:r};out.push(cur);}else cur=null;}
  return out;
}
function rawChip(g,x,y,text,col){g.font="700 10px "+FONT;const tw=g.measureText(text).width;g.fillStyle=col;g.beginPath();g.roundRect?g.roundRect(x,y,tw+12,16,8):g.rect(x,y,tw+12,16);g.fill();g.fillStyle="#fff";g.textAlign="left";g.fillText(text,x+6,y+12);}
function pulseDraw(g,w,h,buf,start,len,key){ // pulse windows fit the largest value of the last 4 s
  let pk=0;for(let k=0;k<len;k+=2){const a=Math.abs(buf[(start+k)%buf.length]);if(a>pk)pk=a;}
  pk=Math.max(pk,1e-6);const cur=PL[key];PL[key]=(cur==null||pk>cur)?pk:cur+0.04*(pk-cur);
  trace(g,w,h,buf,start,(h/2-3)/PL[key],C("#ff2a3d","hr"),len);
}
requestAnimationFrame(draw);
