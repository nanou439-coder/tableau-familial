(async function () {
  "use strict";
  var results = document.getElementById("results");
  var lines = [];
  function assert(condition, message) {
    if (!condition) { throw new Error(message); }
    lines.push("PASS " + message);
    results.textContent = lines.join("\n");
  }
  function throws(action) {
    try { action(); return false; } catch (error) { return true; }
  }
  function wait(ms) { return new Promise(function (resolve) { setTimeout(resolve, ms); }); }
  async function until(check, message) {
    for (var i = 0; i < 100; i++) {
      if (check()) { return; }
      await wait(100);
    }
    throw new Error(message);
  }
  var model = window.FamilyState;
  var config = window.FamilyConfig;
  var date = new Date(2026, 10, 27, 23, 59);
  var frame = document.getElementById("app");
  function loadApp() {
    return new Promise(function (resolve, reject) {
      frame.onload = function () { resolve(); };
      frame.onerror = reject;
      frame.src = "../?local";
    });
  }
  try {
    var state = model.create(date);
    assert(model.dateKey(date) === "2026-11-27", "Date locale sans conversion UTC");
    state.children.elliot["morning:dress"] = true;
    state.children.lucie["evening:table"] = true;
    state.parent["cleaning:vacuum"] = true;
    assert(!state.children.lucie["morning:dress"], "Coches enfants indépendantes");
    model.reset(state, "elliot");
    assert(!state.children.elliot["morning:dress"] && state.children.lucie["evening:table"] && state.parent["cleaning:vacuum"], "Reset manuel limité à l'enfant actif");
    assert(!model.rollDay(state, date), "Pas de reset pendant la même journée");
    assert(model.rollDay(state, new Date(2026, 10, 28, 0, 0)) && Object.keys(state.children.lucie).length === 0 && state.parent["cleaning:vacuum"], "Minuit remet les routines à zéro, conserve le parent");
    var stored = null;
    var storage = { getItem: function () { return stored; }, setItem: function (key, value) { stored = value; } };
    model.save(storage, state);
    assert(model.load(storage, new Date(2026, 10, 28)).parent["cleaning:vacuum"], "Persistance après rechargement");
    state.children.elliot["morning:dress"] = true;
    model.save(storage, state);
    assert(!model.load(storage, new Date(2026, 10, 29)).children.elliot["morning:dress"] && JSON.parse(stored).day === "2026-11-29", "Chargement après veille longue remet à zéro et sauvegarde");
    assert(throws(function () { model.parse('{"version":1}'); }) && throws(function () { model.parse("{"); }), "Données invalides rejetées explicitement");
    assert(throws(function () { model.reset(state, "parent"); }), "Reset parent interdit");
    assert(throws(function () { model.save({ setItem: function () { throw new Error("quota"); } }, state); }), "Erreur de stockage non masquée");
    assert(config.morning.length === 5 && config.evening.length === 5 && config.other.length === 1, "Tâches réparties entre matin, soir et autres tâches");
    assert(config.other[0].byProfile.elliot === "Mettre la table" && config.other[0].byProfile.lucie === "Débarrasser la table", "Répartition de table Eliott / Lucie");
    assert(config.profiles[0].avatar === "icons/portrait-eliott.jpg" && config.profiles[1].avatar === "icons/portrait-lucie.jpg" && config.profiles[2].avatar === "icons/portrait-maman.jpg", "Portraits de la maquette associés aux profils");
    assert(!config.profiles[0].details && !config.profiles[1].details, "Illustrations d'intérêts secondaires supprimées des profils");

    var memory = function () {
      var values = {};
      return { getItem: function (key) { return key in values ? values[key] : null; }, setItem: function (key, value) { values[key] = value; } };
    };
    var syncNow = new Date(2026, 10, 27, 10, 0);
    var remote;
    var online;
    var calls;
    function fakeTransport(body) {
      calls.push(body.action);
      if (!online) { return Promise.reject(new Error("réseau")); }
      if (body.action === "setStatus") {
        var target = remote["parent:cleaning"].tasks.filter(function (task) { return task.id === body.taskId; })[0];
        if (!target) { return Promise.resolve({ ok: false, code: "rejected", error: "Tâche supprimée" }); }
        target.completed = body.completed;
        target.completedAt = body.completed ? syncNow.toISOString() : null;
        return Promise.resolve({ ok: true });
      }
      return Promise.resolve({ ok: true, lists: JSON.parse(JSON.stringify(remote)) });
    }
    function resetRemote() {
      online = true;
      calls = [];
      remote = { "parent:cleaning": { title: "Maman – Ménage", tasks: [
        { id: "a", title: "Aspirateur", completed: false, completedAt: null },
        { id: "b", title: "Lessive", completed: true, completedAt: new Date(2026, 10, 27, 8, 0).toISOString() },
        { id: "c", title: "Vitres", completed: true, completedAt: new Date(2026, 10, 26, 8, 0).toISOString() }
      ] } };
    }
    function newSync(store) {
      return window.FamilyTasksSync.create({ url: "https://exemple.test", key: "k", storage: store, transport: fakeTransport, now: function () { return syncNow; } });
    }
    resetRemote();
    var disabled = window.FamilyTasksSync.create({ url: "", key: "", storage: memory(), transport: fakeTransport });
    assert(!disabled.configured && disabled.items("parent:cleaning", { day: "2026-11-27" }) === null && await disabled.sync() === false && calls.length === 0, "Google Tasks non configuré : aucune requête, listes locales");
    var syncStore = memory();
    var tasksSync = newSync(syncStore);
    assert(await tasksSync.sync() && tasksSync.status().state === "ok", "Lecture Google Tasks réussie");
    var day = model.dateKey(syncNow);
    assert(tasksSync.items("parent:cleaning", { day: day }).map(function (task) { return task.id; }).join() === "a" &&
      tasksSync.items("parent:cleaning", { includeCompletedToday: true, day: day }).map(function (task) { return task.id; }).join() === "a,b", "Tâches ouvertes, et terminées seulement si aujourd'hui");
    online = false;
    assert(await tasksSync.setCompleted("parent:cleaning", "a", true) === false && tasksSync.status().state === "offline" && tasksSync.status().pending === 1 && tasksSync.items("parent:cleaning", { day: day }).length === 0, "Coche hors ligne appliquée et mise en file");
    tasksSync = newSync(syncStore);
    assert(tasksSync.status().pending === 1 && tasksSync.items("parent:cleaning", { day: day }).length === 0, "File d'attente conservée après rechargement");
    online = true;
    assert(await tasksSync.sync() && remote["parent:cleaning"].tasks[0].completed && tasksSync.status().pending === 0, "File envoyée au retour du réseau");
    remote["parent:cleaning"].tasks.push({ id: "d", title: "Repassage", completed: false, completedAt: null });
    await tasksSync.sync();
    remote["parent:cleaning"].tasks.pop();
    calls = [];
    assert(await tasksSync.setCompleted("parent:cleaning", "d", true) && tasksSync.status().state === "error" && tasksSync.status().pending === 0 && calls.join() === "setStatus,read", "Modification refusée abandonnée et signalée");
    var keyTransport = function () { return Promise.resolve({ ok: false, code: "config", error: "Clé invalide." }); };
    var badKey = window.FamilyTasksSync.create({ url: "https://exemple.test", key: "k", storage: syncStore, transport: keyTransport });
    await badKey.setCompleted("parent:cleaning", "a", false);
    assert(badKey.status().state === "error" && badKey.status().pending === 1 && badKey.status().message === "Clé invalide.", "Erreur de clé : file conservée");
    resetRemote();
    var slowStore = memory();
    var gate = null;
    var hold = null;
    var slow = window.FamilyTasksSync.create({ url: "https://exemple.test", key: "k", storage: slowStore, now: function () { return syncNow; }, transport: function (body) {
      if (body.action === "read" && hold) { return hold.then(function () { return fakeTransport(body); }); }
      return fakeTransport(body);
    } });
    await slow.sync();
    hold = new Promise(function (resolve) { gate = resolve; });
    var reading = slow.sync();
    await wait(0);
    var during = slow.setCompleted("parent:cleaning", "a", true);
    hold = null;
    gate();
    await reading;
    assert(slow.items("parent:cleaning", { day: day }).length === 0 && slow.status().pending === 1, "Coche faite pendant une lecture conservée");
    await during;
    assert(remote["parent:cleaning"].tasks[0].completed && slow.status().pending === 0, "Coche faite pendant une lecture envoyée ensuite");
    syncStore.setItem(window.FamilyTasksSync.key, "{");
    assert(newSync(syncStore).loadError && newSync(syncStore).status().pending === 0, "Cache Google Tasks invalide signalé sans planter");
    var realFetch = window.fetch;
    window.fetch = function (url, init) {
      return new Promise(function (resolve, reject) { init.signal.addEventListener("abort", function () { reject(new Error("aborted")); }); });
    };
    try {
      var hung = window.FamilyTasksSync.create({ url: "https://exemple.test", key: "k", storage: memory(), timeoutMs: 50 });
      assert(await hung.sync() === false && hung.status().state === "offline", "Requête sans réponse abandonnée après le délai");
    } finally { window.fetch = realFetch; }

    state = model.create(new Date());
    state.children.lucie["evening:table"] = true;
    model.save(localStorage, state);
    await loadApp();
    var win = frame.contentWindow;
    var doc = frame.contentDocument;
    assert(doc.querySelector('[data-profile="elliot"]').textContent === "Eliott" && doc.getElementById("welcome").textContent.indexOf("Eliott") !== -1, "Prénom Eliott dans le sélecteur et l'accueil, identifiant conservé");
    assert(doc.getElementById("profile-avatar").getAttribute("src") === "icons/portrait-eliott.jpg" && !doc.getElementById("profile-details") && doc.getElementById("overall-count").textContent === "0 / 11 terminées" && doc.getElementById("overall-track").getAttribute("aria-valuemax") === "11", "Personnage seul et progression globale accessible d'Eliott affichés");
    assert(doc.querySelector('[data-profile="parent"]').textContent === "Maman", "Profil Parent renommé Maman sans changer son identifiant");
    function profile(id) { doc.querySelector('[data-profile="' + id + '"]').click(); }
    function checkbox(id) { return doc.querySelector('[data-task="' + id + '"]'); }
    assert(doc.querySelectorAll('input[type="checkbox"]').length === 11, "Rendu des onze tâches enfant");
    assert(doc.querySelectorAll(".card").length === 3 && doc.querySelector(".other h3").textContent === "Autres tâches", "Trois sections enfant dont Autres tâches");
    checkbox("morning:dress").click();
    assert(doc.querySelector(".progress").textContent.indexOf("1 / 5") === 0, "Progression actualisée à la coche");
    assert(doc.getElementById("overall-count").textContent === "1 / 11 terminées" && doc.getElementById("overall-track").getAttribute("aria-valuenow") === "1", "Progression globale actualisée et annoncée après une coche");
    profile("lucie");
    assert(!checkbox("morning:dress").checked && doc.body.textContent.indexOf("Débarrasser la table") !== -1, "Changement de profil indépendant et tâche Lucie");
    assert(doc.getElementById("profile-avatar").getAttribute("src") === "icons/portrait-lucie.jpg" && !doc.getElementById("profile-details"), "Personnage seul de Lucie affiché");
    assert(checkbox("other:table").checked && JSON.parse(localStorage.getItem(model.key)).children.lucie["other:table"] && !JSON.parse(localStorage.getItem(model.key)).children.lucie["evening:table"], "Coche de table migrée vers Autres tâches");
    profile("parent");
    assert(doc.getElementById("welcome").textContent === "Le coin de Maman" && doc.getElementById("profile-avatar").getAttribute("src") === "icons/portrait-maman.jpg" && doc.querySelectorAll(".card").length === 3 &&     doc.body.textContent.indexOf("Google Tasks non connecté") !== -1 && doc.getElementById("sync").hidden && doc.getElementById("connect").hidden, "Sections de Maman avec portrait et courses Google Tasks non connecté");
        assert(doc.querySelectorAll('input[type="checkbox"]').length === 6, "Aucune fausse coche de courses");
    checkbox("cleaning:vacuum").click();
    profile("elliot");
    assert(checkbox("morning:dress").checked, "Retour au profil conserve la coche");
    win.confirm = function () { return false; };
    doc.getElementById("reset").click();
    assert(checkbox("morning:dress").checked, "Annulation du reset conserve les coches");
    win.confirm = function () { return true; };
    doc.getElementById("reset").click();
    var saved = JSON.parse(localStorage.getItem(model.key));
    assert(!checkbox("morning:dress").checked && saved.children.lucie["other:table"] && saved.parent["cleaning:vacuum"], "Reset confirmé respecte Lucie et Maman");
    checkbox("morning:dress").click();
    await loadApp();
    win = frame.contentWindow;
    doc = frame.contentDocument;
    assert(checkbox("morning:dress").checked, "Coche conservée après vrai rechargement");

    saved = JSON.parse(localStorage.getItem(model.key));
    saved.day = "2000-01-01";
    localStorage.setItem(model.key, JSON.stringify(saved));
    win.dispatchEvent(new Event("focus"));
    await until(function () { return !checkbox("morning:dress").checked; }, "Reset après reprise absent");
    assert(JSON.parse(localStorage.getItem(model.key)).parent["cleaning:vacuum"], "Reprise après changement de jour conserve les listes parent");
    for (var size of [[320, 720], [768, 1024], [1024, 768]]) {
      frame.style.width = size[0] + "px";
      frame.style.height = size[1] + "px";
      await wait(150);
      for (var id of ["elliot", "lucie", "parent"]) {
        profile(id);
        assert(doc.documentElement.scrollWidth <= doc.documentElement.clientWidth, "Sans débordement " + size[0] + "×" + size[1] + " / " + id);
        var targets = Array.from(doc.querySelectorAll("button, .task")).filter(function (target) { return target.getBoundingClientRect().height > 0; });
        assert(targets.every(function (target) { return target.getBoundingClientRect().height >= 56; }), "Cibles tactiles ≥56px / " + size[0] + " / " + id);
      }
    }
    await until(function () { return doc.getElementById("connection").textContent.indexOf("Prêt hors ligne") !== -1; }, "Cache hors ligne non prêt");
    var registration = await win.navigator.serviceWorker.ready;
    assert(registration.active !== null, "Service worker actif");
    var cacheName = (await caches.keys()).filter(function (key) { return key.indexOf("family-shell-") === 0; })[0];
    var cache = await caches.open(cacheName);
    var urls = await cache.keys();
    assert(urls.length === 13, "Treize ressources du socle précachées");
    var total = 0;
    for (var request of urls) {
      var response = await cache.match(request);
      total += (await response.arrayBuffer()).byteLength;
    }
    assert(total <= 200 * 1024, "Budget socle respecté : " + total + " octets");
    profile("elliot");
    checkbox("morning:dress").click();
    lines.push("READY_OFFLINE");
    results.textContent = lines.join("\n") + "\nSUCCESS " + (lines.length - 1) + " vérifications";
    document.body.dataset.result = "success";
  } catch (error) {
    console.error(error);
    results.textContent = lines.join("\n") + "\nFAIL " + error.stack;
    document.body.dataset.result = "failure";
  }
}());
