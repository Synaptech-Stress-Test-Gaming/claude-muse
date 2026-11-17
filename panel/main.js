/* panel/main.js
   Wiring and start-up. Must load last.
   Classic script: shares the page's global scope with the other panel/*.js files (load order is set in muse-panel.html).
   Uses: all other panel/*.js */
"use strict";
/* ============ wiring ============ */
$("btnConnect").addEventListener("click",()=>engConnect(true));    // panel/engine-link.js: Muse -> connectMuse, Cyton -> helper / simulator
$("btnDisconnect").addEventListener("click",()=>engDisconnect());
$("btnStart").addEventListener("click",startRec);
$("btnStop").addEventListener("click",()=>stopRec(false));
if(params.get("view")==="raw")setView("raw");
setButtons();setStatus("search","Searching");renderFocus();
addEventListener("DOMContentLoaded",()=>{if(!window.PANEL_REDIRECTING)engConnect(false);}); // not while this page is being replaced by the two-player shell // after every script has loaded (engine-link.js comes later)
addEventListener("beforeunload",()=>{try{if(S.device&&S.device.gatt.connected)S.device.gatt.disconnect();}catch(e){}});
