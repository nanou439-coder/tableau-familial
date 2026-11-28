(function () {
  "use strict";
  var storageKey = "family-google-tasks-v1";
  function isMap(value) { return value !== null && typeof value === "object" && !Array.isArray(value); }
  function empty() { return { version: 1, syncedAt: null, lists: {}, pending: [] }; }
  function validTask(task) {
    return isMap(task) && typeof task.id === "string" && typeof task.title === "string" &&
      typeof task.completed === "boolean" && (task.completedAt === null || typeof task.completedAt === "string");
  }
  function validLists(lists) {
    return isMap(lists) && Object.keys(lists).every(function (listKey) {
      return isMap(lists[listKey]) && Array.isArray(lists[listKey].tasks) && lists[listKey].tasks.every(validTask);
    });
  }
  function validChange(change) {
    return isMap(change) && typeof change.listKey === "string" && typeof change.taskId === "string" &&
      typeof change.completed === "boolean" && typeof change.at === "string";
  }
  function parse(raw) {
    var data = JSON.parse(raw);
    if (!isMap(data) || data.version !== 1 || !(data.syncedAt === null || typeof data.syncedAt === "string") ||
        !validLists(data.lists) || !Array.isArray(data.pending) || !data.pending.every(validChange)) {
      throw new Error("Les données Google Tasks enregistrées sont invalides.");
    }
    return data;
  }
  function failure(text, response) {
    var cause = new Error(text);
    cause.server = true;
    cause.rejected = isMap(response) && response.code === "rejected";
    return cause;
  }
  function fetchTransport(url, key, timeoutMs) {
    return function (body) {
      var payload = JSON.stringify(Object.assign({ key: key }, body));
      var controller = typeof AbortController === "function" ? new AbortController() : null;
      var timer = controller ? setTimeout(function () { controller.abort(); }, timeoutMs) : null;
      // text/plain évite la requête préalable CORS que les applications web Apps Script ne gèrent pas.
      return fetch(url, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: payload, cache: "no-store", redirect: "follow", signal: controller ? controller.signal : undefined })
        .catch(function () { throw new Error("Google Tasks injoignable."); })
        .then(function (response) {
          if (!response.ok) { throw new Error("Le script Google a répondu " + response.status + "."); }
          return response.json().catch(function () {
            throw new Error("Réponse illisible : vérifiez l'adresse du script et son accès « Tout le monde ».");
          });
        })
        .then(function (result) { clearTimeout(timer); return result; }, function (cause) { clearTimeout(timer); throw cause; });
    };
  }
  function create(options) {
    var storage = options.storage;
    var now = options.now || function () { return new Date(); };
    var notify = options.onChange || function () {};
    var configured = Boolean(options.url && options.key);
    var transport = options.transport || fetchTransport(options.url, options.key, options.timeoutMs || 30000);
    var data;
    var loadError = null;
    try {
      var raw = storage.getItem(storageKey);
      data = raw === null ? empty() : parse(raw);
    } catch (cause) {
      data = empty();
      loadError = cause;
    }
    var current = { state: configured ? "idle" : "disabled", message: "" };
    var running = null;
    var queued = null;
    function save() { storage.setItem(storageKey, JSON.stringify(data)); }
    function setState(state, message) {
      current = { state: state, message: message || "" };
      notify("status");
    }
    function status() {
      return { state: current.state, message: current.message, syncedAt: data.syncedAt, pending: data.pending.length };
    }
    function findTask(listKey, taskId) {
      var list = data.lists[listKey];
      return list ? list.tasks.filter(function (task) { return task.id === taskId; })[0] || null : null;
    }
    function applyChange(change) {
      var task = findTask(change.listKey, change.taskId);
      if (task) {
        task.completed = change.completed;
        task.completedAt = change.completed ? change.at : null;
      }
    }
    function call(body) {
      return Promise.resolve().then(function () { return transport(body); }).then(function (response) {
        if (!isMap(response) || response.ok !== true) {
          throw failure(isMap(response) && typeof response.error === "string" ? response.error : "Réponse invalide du script Google.", response);
        }
        return response;
      });
    }
    function items(listKey, filter) {
      if (!configured || !data.lists[listKey]) { return null; }
      return data.lists[listKey].tasks.filter(function (task) {
        if (!task.completed) { return true; }
        return filter.includeCompletedToday && task.completedAt !== null &&
          !isNaN(Date.parse(task.completedAt)) && window.FamilyState.dateKey(new Date(task.completedAt)) === filter.day;
      });
    }
    function sync() {
      if (!configured) { return Promise.resolve(false); }
      if (running) {
        if (!queued) { queued = running.then(function () { queued = null; return sync(); }); }
        return queued;
      }
      var rejected = [];
      function flush() {
        if (!data.pending.length) { return Promise.resolve(); }
        var change = data.pending[0];
        return call({ action: "setStatus", listKey: change.listKey, taskId: change.taskId, completed: change.completed })
          .catch(function (cause) {
            if (!cause.rejected) { throw cause; }
            rejected.push(cause.message);
          })
          .then(function () {
            var index = data.pending.indexOf(change);
            if (index !== -1) { data.pending.splice(index, 1); save(); }
            return flush();
          });
      }
      setState("syncing");
      running = flush().then(function () { return call({ action: "read" }); }).then(function (response) {
        if (!validLists(response.lists)) { throw failure("Réponse invalide du script Google."); }
        var before = JSON.stringify(data.lists);
        data.lists = response.lists;
        // Une coche faite pendant la lecture n'est pas encore connue de Google.
        data.pending.forEach(applyChange);
        data.syncedAt = now().toISOString();
        save();
        if (JSON.stringify(data.lists) !== before) { notify("data"); }
        setState(rejected.length ? "error" : "ok", rejected.length ? "Modification refusée par Google Tasks : " + rejected[0] : "");
        return true;
      }).catch(function (cause) {
        setState(cause.server ? "error" : "offline", cause.message);
        return false;
      }).then(function (result) {
        running = null;
        return result;
      });
      return running;
    }
    function setCompleted(listKey, taskId, completed) {
      if (!configured || !findTask(listKey, taskId)) { throw new Error("Tâche Google Tasks inconnue."); }
      var change = { listKey: listKey, taskId: taskId, completed: completed, at: now().toISOString() };
      data.pending = data.pending.filter(function (item) { return item.listKey !== listKey || item.taskId !== taskId; });
      data.pending.push(change);
      applyChange(change);
      save();
      return sync();
    }
    return { configured: configured, loadError: loadError, items: items, setCompleted: setCompleted, sync: sync, status: status };
  }
  window.FamilyTasksSync = { key: storageKey, create: create };
}());
