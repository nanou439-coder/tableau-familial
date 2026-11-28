(function () {
  "use strict";
  window.FamilyConfig = {
    profiles: [
      { id: "elliot", name: "Eliott", avatar: "icons/portrait-eliott.jpg", interests: ["Football", "Formule 1", "Mangas", "Dragons"] },
      { id: "lucie", name: "Lucie", avatar: "icons/portrait-lucie.jpg", interests: ["Capybaras", "Lapins", "Fées", "Aventures"] },
      { id: "parent", name: "Maman", avatar: "icons/portrait-maman.jpg" }
    ],
    morning: [
      { id: "dress", text: "S'habiller" },
      { id: "breakfast", text: "Petit-déjeuner" },
      { id: "bag", text: "Vérifier son sac avec la boîte à goûter" },
      { id: "teeth", text: "Se laver les dents" },
      { id: "hair", text: "Se coiffer" }
    ],
    evening: [
      { id: "snack-box", text: "Sortir la boîte à goûter" },
      { id: "homework", text: "Faire les devoirs" },
      { id: "wash", text: "Se laver" },
      { id: "teeth", text: "Brossage des dents" },
      { id: "toilet", text: "Aller aux toilettes" }
    ],
    other: [
      { id: "table", text: "", byProfile: { elliot: "Mettre la table", lucie: "Débarrasser la table" } }
    ],
    cleaning: [
      { id: "vacuum", text: "Passer l'aspirateur" },
      { id: "bathroom", text: "Nettoyer la salle de bain" },
      { id: "laundry", text: "Lancer une lessive" }
    ],
    reminders: [
      { id: "appointment", text: "Prendre un rendez-vous" },
      { id: "school", text: "Vérifier les documents scolaires" },
      { id: "outing", text: "Préparer une sortie" }
    ],
    // Adresse /exec du script google-apps-script/Code.gs. Laisser vide pour rester 100 % local.
    // La clé secrète ne se met pas ici : elle se saisit sur la tablette (« Connecter Google Tasks »).
    googleTasks: {
      url: "https://script.google.com/macros/s/AKfycbxSd48AuW3HhuaJIjrYu0HnJqkTj3OZYBwCst0jBdTaZna6ce-h8aKCi7ae-OGVf6Bq/exec"
    }
  };
}());
