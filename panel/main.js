/* panel/main.js
   Wiring and start-up. Must load last.
   Classic script: shares the page's global scope with the other panel/*.js files (load order is set in muse-panel.html).
   Uses: all other panel/*.js */
"use strict";
/* ============ wiring ============ */
$("btnConnect").addEventListener("click",()=>{
  // Muse: open the Bluetooth chooser right inside the click (before anything awaits), from the top page when this panel sits in the two-player shell
  if(S.autoTry&&S.dev!=="cyton"&&!DEMO){ // a silent reconnect is still trying: drop it and let the user pick
    try{if(S.device&&S.device.gatt.connected)S.device.gatt.disconnect();}catch(e){}S.device=null;S.connecting=false;S.autoTry=false;}
  if(S.dev!=="cyton"&&!DEMO&&!S.connected&&!S.connecting&&!S.device){try{let bt=null;try{bt=EMBED&&parent!==window&&parent.navigator.bluetooth?parent.navigator.bluetooth:navigator.bluetooth;}catch(e){bt=navigator.bluetooth;}
    if(bt){window.pbPendingReq=bt.requestDevice({filters:[{namePrefix:"Muse"}],optionalServices:[SVC]});window.pbPendingReq.catch(()=>{});}}catch(e){}}
  engConnect(true);});    // panel/engine-link.js: Muse -> connectMuse, Cyton -> helper / simulator
$("btnDisconnect").addEventListener("click",()=>engDisconnect());
$("btnStart").addEventListener("click",startRec);
$("btnStop").addEventListener("click",()=>stopRec(false));
if(params.get("view")==="raw")setView("raw");
setButtons();setStatus("search","Searching");renderFocus();
addEventListener("DOMContentLoaded",()=>{if(!window.PANEL_REDIRECTING)engConnect(false);}); // not while this page is being replaced by the two-player shell // after every script has loaded (engine-link.js comes later)
addEventListener("beforeunload",()=>{try{if(S.device&&S.device.gatt.connected)S.device.gatt.disconnect();}catch(e){}});
