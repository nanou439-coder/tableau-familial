/**
 * Pont entre le tableau familial et Google Tasks.
 * Installation : voir la section « Google Tasks » du README.
 */
const SECRET_KEY = "REMPLACER-PAR-UNE-CLE-SECRETE";

const MORNING = ["S'habiller", "Petit-déjeuner", "Vérifier son sac avec la boîte à goûter", "Se laver les dents", "Se coiffer"];
const EVENING = ["Sortir la boîte à goûter", "Faire les devoirs", "Se laver", "Brossage des dents", "Aller aux toilettes"];

// Les titres sont les noms des listes dans Google Tasks. Les listes absentes sont créées avec leurs tâches par défaut.
const LISTS = {
  "elliot:morning": { title: "Eliott – Matin", defaults: MORNING },
  "elliot:evening": { title: "Eliott – Soir", defaults: EVENING },
  "elliot:other": { title: "Eliott – Autres tâches", defaults: ["Mettre la table"] },
  "lucie:morning": { title: "Lucie – Matin", defaults: MORNING },
  "lucie:evening": { title: "Lucie – Soir", defaults: EVENING },
  "lucie:other": { title: "Lucie – Autres tâches", defaults: ["Débarrasser la table"] },
  "parent:cleaning": { title: "Maman – Ménage", defaults: ["Passer l'aspirateur", "Nettoyer la salle de bain", "Lancer une lessive"], writable: true },
  "parent:shopping": { title: "Maman – Courses", defaults: [], writable: true },
  "parent:reminders": { title: "Maman – À faire", defaults: ["Prendre un rendez-vous", "Vérifier les documents scolaires", "Préparer une sortie"], writable: true }
};

// Les tâches terminées depuis plus longtemps ne sont plus envoyées au tableau.
const COMPLETED_RETENTION_MS = 36 * 60 * 60 * 1000;

function doGet() {
  return reply({ ok: true, message: "Pont Google Tasks actif." });
}

function doPost(e) {
  let request;
  try { request = JSON.parse(e.postData.contents); }
  catch (error) { return reply({ ok: false, code: "request", error: "Requête illisible." }); }
  return reply(handle(request));
}

function handle(request) {
  if (!SECRET_KEY || SECRET_KEY.indexOf("REMPLACER") === 0) { return { ok: false, code: "config", error: "Clé secrète non configurée dans le script." }; }
  if (!request || request.key !== SECRET_KEY) { return { ok: false, code: "config", error: "Clé invalide." }; }
  try {
    if (request.action === "read") { return { ok: true, lists: readLists() }; }
    if (request.action === "setStatus") {
      try { setStatus(request.listKey, request.taskId, request.completed === true); }
      catch (error) { return { ok: false, code: "rejected", error: message(error) }; }
      return { ok: true };
    }
    return { ok: false, code: "request", error: "Action inconnue." };
  } catch (error) {
    return { ok: false, code: "error", error: message(error) };
  }
}

function message(error) {
  return String(error && error.message ? error.message : error);
}

function reply(body) {
  return ContentService.createTextOutput(JSON.stringify(body)).setMimeType(ContentService.MimeType.JSON);
}

function listIdsByTitle() {
  const ids = {};
  let pageToken;
  do {
    const page = Tasks.Tasklists.list({ maxResults: 100, pageToken: pageToken });
    (page.items || []).forEach(function (list) {
      if (!ids[list.title]) { ids[list.title] = list.id; }
    });
    pageToken = page.nextPageToken;
  } while (pageToken);
  return ids;
}

function readLists() {
  const ids = listIdsByTitle();
  const result = {};
  Object.keys(LISTS).forEach(function (listKey) {
    const definition = LISTS[listKey];
    let id = ids[definition.title];
    if (!id) {
      id = Tasks.Tasklists.insert({ title: definition.title }).id;
      insertDefaults(id, definition.defaults);
    }
    result[listKey] = { title: definition.title, tasks: readTasks(id) };
  });
  return result;
}

function insertDefaults(listId, titles) {
  let previous = null;
  titles.forEach(function (title) {
    const task = Tasks.Tasks.insert({ title: title }, listId, previous ? { previous: previous } : {});
    previous = task.id;
  });
}

function readTasks(listId) {
  const all = [];
  const oldestCompleted = Date.now() - COMPLETED_RETENTION_MS;
  let pageToken;
  do {
    const page = Tasks.Tasks.list(listId, { maxResults: 100, showCompleted: true, showHidden: true, pageToken: pageToken });
    (page.items || []).forEach(function (task) {
      const title = (task.title || "").trim();
      if (task.deleted || !title) { return; }
      const completed = task.status === "completed";
      if (completed && task.completed && Date.parse(task.completed) < oldestCompleted) { return; }
      all.push({ id: task.id, title: title, completed: completed, completedAt: completed ? task.completed || null : null, parent: task.parent || null, position: task.position || "" });
    });
    pageToken = page.nextPageToken;
  } while (pageToken);
  function byPosition(a, b) { return a.position < b.position ? -1 : a.position > b.position ? 1 : 0; }
  const ids = {};
  all.forEach(function (task) { ids[task.id] = true; });
  const ordered = [];
  // Les sous-tâches suivent leur tâche parente ; si le parent n'est plus envoyé, elles passent au premier niveau.
  all.filter(function (task) { return !task.parent || !ids[task.parent]; }).sort(byPosition).forEach(function (task) {
    ordered.push(task);
    all.filter(function (child) { return child.parent === task.id; }).sort(byPosition).forEach(function (child) { ordered.push(child); });
  });
  return ordered.map(function (task) {
    return { id: task.id, title: task.title, completed: task.completed, completedAt: task.completedAt };
  });
}

function setStatus(listKey, taskId, completed) {
  const definition = LISTS[listKey];
  if (!definition || !definition.writable) { throw new Error("Liste non modifiable depuis le tableau."); }
  if (typeof taskId !== "string" || !taskId) { throw new Error("Tâche invalide."); }
  const listId = listIdsByTitle()[definition.title];
  if (!listId) { throw new Error("Liste introuvable : " + definition.title); }
  Tasks.Tasks.patch(completed ? { status: "completed" } : { status: "needsAction", completed: null }, listId, taskId);
}
