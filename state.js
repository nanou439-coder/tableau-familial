(function () {
  "use strict";
  var key = "family-dashboard-v1";
  function dateKey(date) {
    return date.getFullYear() + "-" + ("0" + (date.getMonth() + 1)).slice(-2) + "-" + ("0" + date.getDate()).slice(-2);
  }
  function create(date) {
    return { version: 1, day: dateKey(date), profile: "elliot", children: { elliot: {}, lucie: {} }, parent: {} };
  }
  function isMap(value) {
    return value !== null && typeof value === "object" && !Array.isArray(value);
  }
  function validChecks(value) {
    return isMap(value) && Object.keys(value).every(function (id) { return typeof value[id] === "boolean"; });
  }
  function parse(raw) {
    var state = JSON.parse(raw);
    if (!isMap(state) || state.version !== 1 || typeof state.day !== "string" ||
        !/^\d{4}-\d{2}-\d{2}$/.test(state.day) ||
        ["elliot", "lucie", "parent"].indexOf(state.profile) === -1 ||
        !isMap(state.children) || !validChecks(state.children.elliot) ||
        !validChecks(state.children.lucie) || !validChecks(state.parent)) {
      throw new Error("Les données enregistrées sont invalides.");
    }
    return state;
  }
  function rollDay(state, date) {
    var day = dateKey(date);
    if (state.day === day) { return false; }
    state.day = day;
    state.children = { elliot: {}, lucie: {} };
    return true;
  }
  function load(storage, date) {
    var raw = storage.getItem(key);
    var state = raw === null ? create(date) : parse(raw);
    if (rollDay(state, date)) { save(storage, state); }
    return state;
  }
  function save(storage, state) {
    storage.setItem(key, JSON.stringify(state));
  }
  function reset(state, profile) {
    if (profile !== "elliot" && profile !== "lucie") { throw new Error("Profil enfant attendu."); }
    state.children[profile] = {};
  }
  window.FamilyState = { key: key, dateKey: dateKey, create: create, parse: parse, rollDay: rollDay, load: load, save: save, reset: reset };
}());
