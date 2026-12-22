// =====================================================================
// MINUTEUR ET ÉCRAN ALLUMÉ, partagés par le mode papier et le mode buzzer.
// =====================================================================

import { $, noter } from "./commun.js?v=12";

// ===== Minuteur =====
// Il compte à partir de l'heure de fin prévue (plus juste qu'un simple « moins une seconde »).
// creerMinuteur("minuteur") renvoie un minuteur qui affiche les secondes restantes dans
// l'élément d'identifiant « minuteur ».

export function creerMinuteur(idAffichage) {
  const etat = { fin: 0, resteMs: 0, enPause: true, intervalle: null, quandFini: () => {} };

  function battement() {
    const reste = Math.max(0, etat.fin - Date.now());
    $(idAffichage).textContent = Math.ceil(reste / 1000);
    if (reste === 0) {
      clearInterval(etat.intervalle);
      etat.enPause = true;
      etat.quandFini();
    }
  }

  return {
    get enPause() { return etat.enPause; },

    // Règle la durée et ce qu'il faut faire à la fin, sans démarrer (il attend « reprendre »)
    preparer(secondes, quandFini) {
      clearInterval(etat.intervalle);
      etat.enPause = true;
      etat.resteMs = secondes * 1000;
      etat.quandFini = quandFini;
      $(idAffichage).textContent = secondes;
    },

    demarrer(secondes, quandFini) {
      this.preparer(secondes, quandFini);
      this.reprendre();
    },

    reprendre() {
      if (!etat.enPause) return;
      etat.fin = Date.now() + etat.resteMs;
      etat.enPause = false;
      etat.intervalle = setInterval(battement, 200);
      battement();
    },

    // Arrête le décompte en gardant le temps restant (sans effet s'il est déjà arrêté)
    arreter() {
      if (etat.enPause) return;
      clearInterval(etat.intervalle);
      etat.resteMs = Math.max(0, etat.fin - Date.now());
      etat.enPause = true;
    },
  };
}

// ===== Écran allumé pendant la partie (Wake Lock) =====
// Sans cela, la tablette se met en veille pendant une partie, où personne ne la touche longtemps.
// Le navigateur libère ce verrou quand la page passe à l'arrière-plan : on le redemande au retour.

let verrouEcran = null;
let ecranVoulu = false;

export async function garderEcranAllume() {
  ecranVoulu = true;
  if (!("wakeLock" in navigator)) return;   // navigateur qui ne le connaît pas : tant pis
  try {
    verrouEcran = await navigator.wakeLock.request("screen");
  } catch (erreur) {
    noter(`écran allumé : refusé (${erreur.message})`);
  }
}

export function libererEcran() {
  ecranVoulu = false;
  verrouEcran?.release();
  verrouEcran = null;
}

document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible" && ecranVoulu) garderEcranAllume();
});
