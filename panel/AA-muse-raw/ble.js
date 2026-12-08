/* panel/AA-muse-raw/ble.js
   Getting data in: Muse 2 Bluetooth (Web Bluetooth) connect/retry/disconnect, battery, and the simulated headband used by ?demo=1.
   Classic script: shares the page's global scope with the other panel/*.js files (load order is set in muse-panel.html).
   Uses: core.js, dsp.js, ui.js */
"use strict";
/* ============ Muse protocol ============ */
const enc=cmd=>{const b=new TextEncoder().encode("X"+cmd+"\n");b[0]=b.length-1;return b;};
function decodeEEG(dv){
  const out=[];
  for(let i=0;i<6;i++){const b=2+i*3,a=dv.getUint8(b),m=dv.getUint8(b+1),c=dv.getUint8(b+2);
    out.push((a<<4)|(m>>4),((m&15)<<8)|c);}
  return out.map(v=>(v-2048)*0.48828125); // microvolts, straight from the headband's 12-bit values
}
function decodePPG(dv){ // 6 readings of 24 bits each, after the 2-byte packet counter
  const out=[];for(let i=0;i<PPG_PKT;i++){const b=2+i*3;out.push((dv.getUint8(b)<<16)|(dv.getUint8(b+1)<<8)|dv.getUint8(b+2));}
  return out;
}
function decodeMotion(dv,kind){ // 3 readings of x,y,z (signed 16 bit, big-endian) after the 2-byte counter -> g (accelerometer) or deg/s (gyroscope)
  const sc=kind==="acc"?0.0000610352:0.0074768,out=[];
  for(let i=0;i<9;i++)out.push(dv.getInt16(2+i*2)*sc);
  return out;
}
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function linkOnce(dev){
  const server=await dev.gatt.connect();
  const svc=await server.getPrimaryService(SVC);
  const ctrl=await svc.getCharacteristic(CTRL);await ctrl.startNotifications();
  for(let i=0;i<4;i++){const c=await svc.getCharacteristic(EEG[i]);
    c.addEventListener("characteristicvaluechanged",e=>{const dv=e.target.value;handlePacket(i,dv.getUint16(0),decodeEEG(dv));});
    await c.startNotifications();}
  try{const t=await svc.getCharacteristic(TELE);t.addEventListener("characteristicvaluechanged",e=>{const dv=e.target.value;if(dv.byteLength>=4)setBattery(dv.getUint16(2)/512);});await t.startNotifications();}catch(e){}
  S.ctrl=ctrl;
  if(!PL.fallback){try{const p=await svc.getCharacteristic(PPG_IR);
    p.addEventListener("characteristicvaluechanged",e=>{const dv=e.target.value;if(dv.byteLength>=2+PPG_PKT*3)onPpg(dv.getUint16(0),decodePPG(dv));});
    await p.startNotifications();}catch(e){console.warn("pulse sensor not available",e);}}
  for(const [u,kind] of [[ACC,"acc"],[GYRO,"gyro"]]){try{const c=await svc.getCharacteristic(u);
    c.addEventListener("characteristicvaluechanged",e=>{const dv=e.target.value;if(dv.byteLength>=20)onMotion(kind,dv.getUint16(0),decodeMotion(dv,kind));});
    await c.startNotifications();}catch(e){console.warn("motion sensor "+kind+" not available",e);}}
  await ctrl.writeValueWithoutResponse(enc("h"));await ctrl.writeValueWithoutResponse(enc(PL.fallback?"p21":"p50"));
  await ctrl.writeValueWithoutResponse(enc("s"));await ctrl.writeValueWithoutResponse(enc("d"));
}
const HELP="Could not link with your Muse 2. Try this: 1) Close the Muse app on any phone or tablet. 2) In Windows Settings, Bluetooth & devices, remove 'Muse' if it is listed. 3) Turn the headband off, then on again. 4) Press Connect.";
async function connectMuse(userClicked){
  if(S.connecting||S.connected)return;
  S.connecting=true;S.autoTry=!userClicked;S.userDisconnected=false;setButtons();
  try{
    if(DEMO){if(window.pbDropBlock){S.connecting=false;setButtons();scheduleRetry();return;}return startDemo();} // a test drop (panel/bridge.js) keeps the retry failing
    if(!pbBT())throw Object.assign(new Error("Bluetooth is not available in this window. Use the Open Muse Panel launcher."),{name:"NoBT"});
    setStatus("search","Searching");
    let dev=S.device;
    const ex=typeof pbExcludeIds==="function"?pbExcludeIds():[];  // the other player's headband is never taken (two-player shell)
    if(!dev&&userClicked&&window.pbPendingReq)dev=await pbRequestMuse(); // the chooser opened by the click wins
    if(!dev){try{const bt=pbBT(),known=bt.getDevices?await bt.getDevices():[];let pref=null;try{pref=localStorage.getItem(slotKey("muse2panel.museId"));}catch(_){}
      dev=SlotStore.pickKnownMuse(known,pref,ex,SLOT);}catch(e){}}
    if(!dev){
      if(!userClicked){S.connecting=false;setButtons();setStatus("search","Press Connect once");return;}
      dev=await pbRequestMuse();
      if(ex.includes(dev.id)){S.connecting=false;setButtons();setStatus("search","Press Connect");const o=SLOT===1?2:1;toast("That headband is already Player "+o+". Choose the other Muse.","error",9000);return;}
    }
    S.device=dev;dev.removeEventListener("gattserverdisconnected",onDrop);dev.addEventListener("gattserverdisconnected",onDrop);
    setStatus("search","Connecting");
    let lastErr=null;
    for(let a=1;a<=3;a++){
      if(S.device!==dev)break;
      try{resetStream();await linkOnce(dev);lastErr=null;break;}
      catch(e){lastErr=e;try{dev.gatt.disconnect();}catch(_){}await sleep(1200*a);}
    }
    if(S.device!==dev){try{dev.gatt.disconnect();}catch(e){}return;} // replaced by a click on Connect meanwhile
    if(lastErr)throw lastErr;
    try{localStorage.setItem(slotKey("muse2panel.museId"),dev.id);}catch(e){}
    S.autoTry=false;S.fails=0;S.everConnected=true;S.connected=true;S.connecting=false;setStatus("on","Connected");setButtons();
    // safety net: if no brain data arrives with the pulse mode on, fall back to brain-only mode
    setTimeout(()=>{if(S.connected&&!DEMO&&S.emitted===0&&S.ctrl&&!PL.fallback){PL.fallback=true;const c=S.ctrl,w=m=>c.writeValueWithoutResponse(enc(m));
      w("h").then(()=>w("p21")).then(()=>w("s")).then(()=>w("d")).catch(()=>{});toast("Switched to brain-signals-only mode (no pulse).","info",6000);}},6000);
  }catch(err){
    S.connecting=false;S.autoTry=false;S.connected=false;setButtons();console.error(err);
    if(err&&err.name==="NotFoundError"){setStatus("search","Press Connect");return;}
    S.fails++;setStatus("bad","Not connected");
    toast(err&&err.name==="NoBT"?err.message:HELP,"error",14000);
    if(S.fails<3&&S.everConnected)scheduleRetry();
  }
}
/* the Bluetooth chooser: from this frame (the click is here); if a frame may not open it, the same click asks the parent page (not testable here) */
function pbBT(){if(navigator.bluetooth)return navigator.bluetooth;try{if(EMBED&&parent!==window&&parent.navigator.bluetooth)return parent.navigator.bluetooth;}catch(e){}return null;}
async function pbRequestMuse(){
  if(window.pbPendingReq){const p=window.pbPendingReq;window.pbPendingReq=null;return await p;}
  const opt={filters:[{namePrefix:"Muse"}],optionalServices:[SVC]};
  let par=null;try{if(EMBED&&parent!==window)par=parent.navigator.bluetooth||null;}catch(e){}
  try{return await pbBT().requestDevice(opt);}
  catch(e){ // inside the two-player shell a frame may not be allowed to open the chooser: ask the top page (the click activation is shared with it)
    if(!par||par===navigator.bluetooth||(e&&e.name==="NotFoundError"))throw e;
    return await par.requestDevice(opt);}
}
function onDrop(){
  S.connected=false;S.connecting=false;setButtons();setBattery(null);if(S.rec)stopRec(true);
  if(S.userDisconnected){setStatus("bad","Disconnected");return;}
  setStatus("search","Lost signal, retrying");scheduleRetry();
}
let retryT=null;
function scheduleRetry(){clearTimeout(retryT);if(S.userDisconnected)return;retryT=setTimeout(()=>connectMuse(false),2500);}
function disconnectMuse(){
  S.userDisconnected=true;clearTimeout(retryT);
  if(DEMO){stopDemo();return;}
  try{if(S.device&&S.device.gatt.connected)S.device.gatt.disconnect();}catch(e){}
  S.connected=false;S.connecting=false;setButtons();setStatus("bad","Disconnected");setBattery(null);if(S.rec)stopRec(true);
}
function setBattery(p){
  if(p==null){$("batFill").style.width="0";$("batText").textContent="--";return;}
  p=Math.max(0,Math.min(100,p));$("batFill").style.width=p+"%";$("batText").textContent=Math.round(p)+"%";
}

/* ============ simulated headband (testing only: add ?demo=1 to the address) ============ */
let demoT=null,demoN=0,demoP=0,demoMA=0,demoMS=0;window.demoAlpha=28;window.demoBeta=14;window.demoHr=72;window.demoGamma=6;
function startDemo(){
  resetStream();S.connected=true;S.connecting=false;S.everConnected=true;setStatus("on","Simulated data");setBattery(87);setButtons();
  demoT=setInterval(()=>{
    const n=demoN++;
    for(let c=0;c<4;c++){
      if(DROP&&c===2&&Math.random()<0.08)continue;
      const arr=[];
      for(let k=0;k<PKT;k++){const t=(n*PKT+k)/FS;
        arr.push(40*Math.sin(2*Math.PI*2.1*t+c)*(1+.4*Math.sin(t*.7))+22*Math.sin(2*Math.PI*6*t+c)+window.demoAlpha*Math.sin(2*Math.PI*10*t)+window.demoBeta*Math.sin(2*Math.PI*21*t+c*2)+window.demoGamma*Math.sin(2*Math.PI*38*t+c)+(Math.random()-.5)*(c===3?260:6));}
      handlePacket(c,n&0xffff,arr);
    }
    if(n%2===0&&!(DROP&&Math.random()<0.05)){ // simulated pulse sensor: one 6-reading packet every ~94 ms
      const arr=[],f=window.demoHr/60;
      for(let k=0;k<PPG_PKT;k++){const t=(demoP*PPG_PKT+k)/PPG_FS;
        arr.push(Math.round(60000+700*Math.sin(2*Math.PI*0.25*t)+900*(Math.sin(2*Math.PI*f*t)+0.35*Math.sin(4*Math.PI*f*t+1))+(Math.random()-.5)*80));}
      onPpg(demoP&0xffff,arr);
    }
    demoMA+=47;if(demoMA>=1000*3/MOT.PKT_FS){demoMA-=1000*3/MOT.PKT_FS;demoMS++;  // simulated motion: still, with a 3 s head movement every 20 s (from 15 s to 18 s)
      const tt=n*PKT/FS,mv=window.demoMove!==false&&tt%20>15&&tt%20<18,acc=[],gy=[];
      for(let k=0;k<3;k++){const t=tt+k/MOT.PKT_FS,w=mv?0.15*Math.sin(2*Math.PI*2*t):0;
        acc.push((Math.random()-.5)*.004,(Math.random()-.5)*.004+w,1+(Math.random()-.5)*.004);
        gy.push(1+(Math.random()-.5),mv?60*Math.sin(2*Math.PI*2*t):0,(Math.random()-.5));}
      onMotion("acc",demoMS&0xffff,acc);onMotion("gyro",demoMS&0xffff,gy);}
    if(n%2===0)demoP++;
  },47);
}
function stopDemo(){clearInterval(demoT);S.connected=false;setButtons();setStatus("bad","Disconnected");setBattery(null);if(S.rec)stopRec(true);}
