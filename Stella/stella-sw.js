"use strict";
// Installability only. Never cache pages, notebook contents, Google credentials or sync requests.
// Restrict network-only handling to the two canonical notebook entry pages; authentication
// popups and every other request retain the browser's original behavior.
self.addEventListener("install",event=>event.waitUntil(self.skipWaiting()));
self.addEventListener("activate",event=>event.waitUntil(self.clients.claim()));
self.addEventListener("fetch",event=>{
  const r=event.request,u=new URL(r.url);
  if(r.mode==="navigate"&&r.method==="GET"&&u.origin===self.location.origin&&
      ["/Stella/","/Stella/index.html","/Stella/ontology/","/Stella/ontology/index.html"].includes(u.pathname))
    event.respondWith(fetch(r));
});
