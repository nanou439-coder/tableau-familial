"use strict";
var CACHE = "family-shell-v21";
var ASSETS = ["./", "index.html", "styles.css", "config.js", "state.js", "sync.js", "app.js", "manifest.webmanifest", "icons/icon-192.png", "icons/icon-512.png", "icons/portrait-eliott.jpg", "icons/portrait-lucie.jpg", "icons/portrait-maman.jpg"];
var URLS = ASSETS.map(function (path) { return new URL(path, self.registration.scope).href; });
self.addEventListener("install", function (event) {
  event.waitUntil(caches.open(CACHE).then(function (cache) { return cache.addAll(URLS); }));
});
self.addEventListener("activate", function (event) {
  event.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (key) { return key.indexOf("family-shell-") === 0 && key !== CACHE; }).map(function (key) { return caches.delete(key); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener("message", function (event) {
  if (event.data && event.data.type === "ACTIVATE") { self.skipWaiting(); }
});
self.addEventListener("fetch", function (event) {
  if (event.request.method !== "GET" || URLS.indexOf(event.request.url) === -1) { return; }
  event.respondWith(caches.open(CACHE).then(function (cache) {
    return cache.match(event.request).then(function (cached) {
      return cached || fetch(event.request);
    });
  }));
});
