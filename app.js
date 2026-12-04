(function () {
  "use strict";
  var config = window.FamilyConfig;
  var model = window.FamilyState;
  var state;
  var offlineReady = false;
  var offlineSupported = "serviceWorker" in navigator && window.isSecureContext;
  var cacheFailed = false;
  var applyingUpdate = false;
  function el(id) { return document.getElementById(id); }
  function error(message, cause) {
    el("error").textContent = message;
    el("error").hidden = false;
    if (cause) { console.error(message, cause); }
  }
  function persist() {
    try { model.save(window.localStorage, state); }
    catch (cause) { error("Sauvegarde impossible : vos changements restent seulement dans cette page. Vérifiez le stockage du navigateur.", cause); }
  }
  try { state = model.load(window.localStorage, new Date()); }
  catch (cause) {
    state = model.create(new Date());
    error("Impossible de lire ou de sauvegarder les données. Un suivi vide est affiché ; vos anciennes données n'ont pas été restaurées. Une nouvelle coche tentera une nouvelle sauvegarde.", cause);
  }
  var migratedChecks = false;
  ["elliot", "lucie"].forEach(function (profile) {
    var childChecks = state.children[profile];
    if (Object.prototype.hasOwnProperty.call(childChecks, "evening:table")) {
      if (!Object.prototype.hasOwnProperty.call(childChecks, "other:table")) {
        childChecks["other:table"] = childChecks["evening:table"];
      }
      delete childChecks["evening:table"];
      migratedChecks = true;
    }
  });
  if (migratedChecks) { persist(); }
  // ?local désactive Google Tasks (utilisé par les tests pour ne pas toucher aux vraies listes).
  var localOnly = /[?&]local(&|$)/.test(window.location.search);
  var tasksUrl = localOnly ? "" : (config.googleTasks || {}).url || "";
  // La clé reste sur cet appareil pour ne pas être publiée avec le site.
  var tasksKeyStorage = "family-google-tasks-key";
  var tasksKey = "";
  try { tasksKey = window.localStorage.getItem(tasksKeyStorage) || ""; } catch (cause) { tasksKey = ""; }
  var tasksSync = window.FamilyTasksSync.create({
    url: tasksUrl,
    key: tasksKey,
    storage: window.localStorage,
    onChange: function (kind) { if (kind === "data") { render(); } else { updateSyncStatus(); } }
  });
  if (tasksSync.loadError) { error("Les listes Google Tasks enregistrées n'ont pas pu être lues. Elles seront rechargées à la prochaine synchronisation.", tasksSync.loadError); }
  function refreshDay() {
    if (model.rollDay(state, new Date())) { persist(); render(); }
  }
  function checks() { return state.profile === "parent" ? state.parent : state.children[state.profile]; }
  var sectionDefinitions = {
    child: [
      { id: "morning", title: "Matin", subtitle: "Un bon départ pour la journée", icon: "sun", items: config.morning },
      { id: "evening", title: "Soir", subtitle: "On termine la journée tout en douceur", icon: "moon", items: config.evening },
      { id: "other", title: "Autres tâches", subtitle: "Mon petit coup de main à la maison", icon: "heart", items: config.other }
    ],
    parent: [
      { id: "cleaning", title: "Ménage / Entretien", subtitle: "Un intérieur où il fait bon vivre", icon: "leaf", items: config.cleaning },
      { id: "shopping", title: "Liste de courses", subtitle: "Pour les prochaines provisions", icon: "list", items: null, uncounted: true },
      { id: "reminders", title: "À faire / Penser", subtitle: "Pour avoir l’esprit plus léger", icon: "spark", items: config.reminders }
    ]
  };
  function sectionsFor(profileId) {
    var parent = profileId === "parent";
    return sectionDefinitions[parent ? "parent" : "child"].map(function (definition) {
      var listKey = profileId + ":" + definition.id;
      var remote = tasksSync.items(listKey, { includeCompletedToday: parent, day: state.day });
      var items = remote ?
        remote.map(function (task) { return { id: task.id, text: task.title, task: parent ? task : null }; }) :
        definition.items && definition.items.map(function (item) {
          return { id: item.id, text: item.byProfile ? item.byProfile[profileId] : item.text, task: null };
        });
      return { id: definition.id, title: definition.title, subtitle: definition.subtitle, icon: definition.icon, listKey: listKey, items: items, uncounted: definition.uncounted === true };
    });
  }
  function isChecked(section, item) {
    return item.task ? item.task.completed : checks()[section.id + ":" + item.id] === true;
  }
  function updateOverallProgress() {
    var groups = sectionsFor(state.profile).filter(function (section) { return section.items && !section.uncounted; });
    var total = groups.reduce(function (sum, group) { return sum + group.items.length; }, 0);
    var completed = groups.reduce(function (sum, group) {
      return sum + group.items.filter(function (item) { return isChecked(group, item); }).length;
    }, 0);
    el("overall-count").textContent = completed + " / " + total + " terminées";
    el("overall-track").setAttribute("aria-valuemax", String(total));
    el("overall-track").setAttribute("aria-valuenow", String(completed));
    el("overall-bar").style.width = (total ? completed / total * 100 : 0) + "%";
  }
  function node(tag, className, text) {
    var result = document.createElement(tag);
    if (className) { result.className = className; }
    if (text !== undefined) { result.textContent = text; }
    return result;
  }
  var iconPaths = {
    check: ["m5 12 4 4L19 6"],
    expand: ["M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5"],
    heart: ["M20 5c-3-3-6-1-8 1-2-2-5-4-8-1-4 4 0 9 8 15 8-6 12-11 8-15Z"],
    leaf: ["M20 3C7 1 1 10 7 17s16 0 13-14ZM5 21 16 8"],
    list: ["M9 5h10M9 12h10M9 19h10M4 5h.01M4 12h.01M4 19h.01"],
    moon: ["M20.5 14A9 9 0 0 1 10 3.5 9 9 0 1 0 20.5 14Z"],
    reset: ["M3 10a9 9 0 1 1 1 7M3 4v6h6"],
    spark: ["m12 3 2.5 6.5L21 12l-6.5 2.5L12 21l-2.5-6.5L3 12l6.5-2.5Z", "M20 2v4m-2-2h4"],
    sun: ["M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8", "M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1"]
  };
  function svgIcon(name) {
    var svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("class", "icon");
    svg.setAttribute("aria-hidden", "true");
    svg.setAttribute("focusable", "false");
    iconPaths[name].forEach(function (pathData) {
      var path = document.createElementNS("http://www.w3.org/2000/svg", "path");
      path.setAttribute("d", pathData);
      svg.appendChild(path);
    });
    return svg;
  }
  function cardShell(section) {
    var result = node("section", "card " + section.id);
    var header = node("div", "card-header");
    var icon = node("span", "category-icon");
    icon.appendChild(svgIcon(section.icon));
    var headingGroup = node("div", "card-heading");
    var heading = node("h3", "", section.title);
    heading.id = "heading-" + section.id;
    result.setAttribute("aria-labelledby", heading.id);
    headingGroup.appendChild(heading);
    headingGroup.appendChild(node("p", "card-subtitle", section.subtitle));
    header.appendChild(icon);
    header.appendChild(headingGroup);
    result.appendChild(header);
    return result;
  }
  function syncNote(section) {
    var result = cardShell(section);
    result.className += " keep-card";
    var note = node("div", "keep-note");
    if (tasksSync.configured) {
      note.appendChild(node("span", "keep-badge", "Synchronisation en attente"));
      note.appendChild(node("p", "", "La liste Google Tasks « Maman – Courses » s’affichera après la première synchronisation."));
    } else {
      note.appendChild(node("span", "keep-badge", "Google Tasks non connecté"));
      note.appendChild(node("p", "", "Connectez Google Tasks pour afficher ici la liste de courses partagée avec votre téléphone."));
    }
    result.appendChild(note);
    return result;
  }
  function floatHeart(label) {
    var heart = node("span", "heart", "♥");
    heart.setAttribute("aria-hidden", "true");
    window.setTimeout(function () { heart.remove(); }, 1100);
    label.appendChild(heart);
  }
  function card(section) {
    var id = section.id;
    var items = section.items;
    var result = cardShell(section);
    var progress = node("p", "progress");
    progress.setAttribute("aria-live", "polite");
    var track = node("div", "progress-track");
    track.setAttribute("role", "progressbar");
    track.setAttribute("aria-label", "Progression " + section.title);
    track.setAttribute("aria-valuemin", "0");
    track.setAttribute("aria-valuemax", String(items.length));
    var progressValue = node("div", "progress-value");
    track.appendChild(progressValue);
    var progressRow = node("div", "progress-row");
    progressRow.appendChild(progress);
    progressRow.appendChild(track);
    function updateProgress() {
      var count = items.filter(function (item) { return isChecked(section, item); }).length;
      progress.textContent = count + " / " + items.length + " terminées" + (items.length && count === items.length ? " — Bravo !" : "");
      track.setAttribute("aria-valuenow", String(count));
      progressValue.style.width = (items.length ? count / items.length * 100 : 0) + "%";
    }
    updateProgress();
    result.appendChild(progressRow);
    if (!items.length) {
      result.appendChild(node("p", "empty-note", "Rien pour le moment. Ajoutez des tâches dans Google Tasks."));
      return result;
    }
    var list = node("ul", "tasks");
    items.forEach(function (item) {
      var li = node("li");
      var label = node("label", "task");
      var input = node("input");
      input.type = "checkbox";
      input.dataset.task = id + ":" + item.id;
      input.checked = isChecked(section, item);
      if (input.checked) { label.className += " done"; }
      input.addEventListener("change", function () {
        var selected = input.checked;
        if (item.task) {
          try { tasksSync.setCompleted(section.listKey, item.id, selected); }
          catch (cause) { input.checked = !selected; error("Cette tâche n'existe plus dans Google Tasks. Synchronisez pour actualiser la liste.", cause); return; }
          label.className = "task" + (selected ? " done" : "");
          if (selected) { floatHeart(label); }
          updateProgress();
          updateOverallProgress();
          updateSyncStatus();
          return;
        }
        // A tap immediately after midnight must target the new day's state.
        var rolled = model.rollDay(state, new Date());
        checks()[input.dataset.task] = selected;
        persist();
        if (rolled) { render(); }
        else { label.className = "task" + (selected ? " done" : ""); if (selected) { floatHeart(label); } updateProgress(); updateOverallProgress(); }
      });
      label.appendChild(input);
      label.appendChild(node("span", "", item.text));
      li.appendChild(label);
      list.appendChild(li);
    });
    result.appendChild(list);
    return result;
  }
  function updateSyncStatus() {
    var button = el("sync");
    var text = el("sync-status");
    button.hidden = !tasksSync.configured;
    text.hidden = !tasksSync.configured;
    el("connect").hidden = !tasksUrl || (tasksSync.configured && tasksSync.status().state !== "error");
    if (!tasksSync.configured) { return; }
    var info = tasksSync.status();
    button.disabled = info.state === "syncing";
    var when = info.syncedAt ? new Date(info.syncedAt).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }) : null;
    var pending = info.pending ? " · " + info.pending + (info.pending > 1 ? " modifications en attente" : " modification en attente") : "";
    var label = info.state === "syncing" ? "Synchronisation…" :
      info.state === "offline" ? "Google Tasks injoignable" + (when ? " · dernière mise à jour " + when : "") :
      info.state === "error" ? "Google Tasks : " + info.message :
      when ? "Google Tasks à jour · " + when : "Google Tasks pas encore synchronisé";
    text.textContent = label + pending;
    text.title = info.message;
    text.dataset.state = info.state;
  }
  function render() {
    el("today").textContent = new Date().toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });
    var parent = state.profile === "parent";
    var profile = config.profiles.filter(function (item) { return item.id === state.profile; })[0];
    var name = profile.name;
    document.body.dataset.familyProfile = state.profile;
    el("welcome").textContent = parent ? "Le coin de Maman" : "À toi de jouer, " + name + " !";
    el("subtitle").textContent = parent ? "Les petites choses qui font tourner la maison." : "Une étape à la fois, à ton rythme.";
    el("reset").hidden = parent;
    var avatar = el("profile-avatar");
    avatar.src = profile.avatar;
    avatar.alt = "Portrait illustré de " + name;
    el("board-title").textContent = parent ? "Un peu d’organisation, beaucoup de douceur" : "Mes routines du jour";
    updateOverallProgress();
    updateSyncStatus();
    Array.prototype.forEach.call(el("profiles").children, function (button) {
      button.setAttribute("aria-pressed", String(button.dataset.profile === state.profile));
    });
    var sections = el("sections");
    sections.textContent = "";
    sectionsFor(state.profile).forEach(function (section) {
      sections.appendChild(section.items ? card(section) : syncNote(section));
    });
  }  config.profiles.forEach(function (profile) {
    var button = node("button", "profile-button");
    button.type = "button";
    button.dataset.profile = profile.id;
    var avatar = node("span", "profile-avatar-small");
    var image = node("img");
    image.src = profile.avatar;
    image.alt = "";
    avatar.appendChild(image);
    button.appendChild(avatar);
    button.appendChild(node("span", "profile-label", profile.name));
    var selected = node("span", "profile-selected");
    selected.appendChild(svgIcon("check"));
    button.appendChild(selected);
    button.addEventListener("click", function () {
      model.rollDay(state, new Date());
      state.profile = profile.id;
      persist();
      render();
    });
    el("profiles").appendChild(button);
  });
  el("reset").querySelector(".button-icon").appendChild(svgIcon("reset"));
  el("reset").addEventListener("click", function () {
    if (window.confirm("Effacer toutes les coches de cet enfant pour aujourd'hui ?")) {
      model.rollDay(state, new Date());
      model.reset(state, state.profile);
      persist();
      render();
    }
  });
  window.addEventListener("focus", refreshDay);
  document.addEventListener("visibilitychange", function () { if (!document.hidden) { refreshDay(); } });
  window.setInterval(refreshDay, 30000);
  window.addEventListener("storage", function (event) {
    if (event.key !== model.key && event.key !== null) { return; }
    try { state = model.load(window.localStorage, new Date()); render(); }
    catch (cause) { error("Les données d'une autre fenêtre n'ont pas pu être chargées. Le suivi affiché n'a pas été remplacé.", cause); }
  });
  var root = document.documentElement;
  var requestFullscreen = root.requestFullscreen || root.webkitRequestFullscreen;
  if (requestFullscreen) {
    el("fullscreen").hidden = false;
    el("fullscreen").insertBefore(svgIcon("expand"), el("fullscreen").firstChild);
    el("fullscreen").addEventListener("click", function () {
      try {
        var result = requestFullscreen.call(root);
        if (result && result.catch) { result.catch(function (cause) { error("Le navigateur a refusé le plein écran.", cause); }); }
      } catch (cause) { error("Le plein écran n'est pas disponible.", cause); }
    });
  }
  function connection() {
    if (!offlineSupported || cacheFailed) {
      el("connection").textContent = (navigator.onLine ? "Données locales" : "Hors ligne") + " · Cache hors ligne indisponible";
      return;
    }
    el("connection").textContent = navigator.onLine ?
      (offlineReady ? "Prêt hors ligne · Données sur cette tablette" : "Données locales · Préparation hors ligne en cours") :
      (offlineReady ? "Hors ligne · Vos routines restent disponibles" : "Hors ligne · Cache non confirmé");
  }
  window.addEventListener("online", connection);
  window.addEventListener("offline", connection);
  render();
  connection();
  if (tasksUrl) {
    el("connect").addEventListener("click", function () {
      var entered = window.prompt("Clé secrète du script Google Tasks (SECRET_KEY dans Code.gs) :", "");
      if (entered === null || !entered.trim()) { return; }
      try { window.localStorage.setItem(tasksKeyStorage, entered.trim()); }
      catch (cause) { error("La clé n'a pas pu être enregistrée sur cet appareil.", cause); return; }
      window.location.reload();
    });
  }
  if (tasksSync.configured) {
    var lastAutoSync = 0;
    var autoSync = function (force) {
      if (!force && Date.now() - lastAutoSync < 60000) { return; }
      lastAutoSync = Date.now();
      tasksSync.sync();
    };
    el("sync").addEventListener("click", function () { lastAutoSync = Date.now(); tasksSync.sync(); });
    window.addEventListener("online", function () { autoSync(true); });
    window.addEventListener("focus", function () { autoSync(false); });
    document.addEventListener("visibilitychange", function () { if (!document.hidden) { autoSync(false); } });
    window.setInterval(function () { if (!document.hidden) { autoSync(true); } }, 60000);
    autoSync(true);
  }
  if (offlineSupported) {
    navigator.serviceWorker.register("sw.js").then(function (registration) {
      function offerUpdate() {
        if (registration.waiting && navigator.serviceWorker.controller) { el("update").hidden = false; }
      }
      offerUpdate();
      registration.addEventListener("updatefound", function () {
        var worker = registration.installing;
        if (!worker) { return; }
        worker.addEventListener("statechange", function () {
          if (worker.state === "installed") { offerUpdate(); }
          if (worker.state === "redundant") {
            if (!offlineReady) { cacheFailed = true; connection(); }
            error("La préparation hors ligne ou la mise à jour a échoué. Vérifiez la connexion puis rechargez.");
          }
        });
      });
      el("update").addEventListener("click", function () {
        if (registration.waiting) { applyingUpdate = true; registration.waiting.postMessage({ type: "ACTIVATE" }); }
      });
      navigator.serviceWorker.addEventListener("controllerchange", function () {
        if (applyingUpdate) { window.location.reload(); }
      });
      navigator.serviceWorker.ready.then(function () { offlineReady = true; connection(); });
    }).catch(function (cause) {
      cacheFailed = true;
      error("Le cache hors ligne n'a pas pu être préparé. La page reste utilisable en ligne.", cause);
      connection();
    });
  } else {
    el("capability").hidden = false;
    el("capability").textContent = "Installation et cache hors ligne indisponibles ici : utilisez HTTPS et un navigateur compatible. Les coches restent locales.";
    connection();
  }
}());
