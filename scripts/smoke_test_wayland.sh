#!/bin/sh
# smoke_test_wayland.sh — Smoke test Wayland reproductible pour
# french-republican-calendar@pyrignis.github.io (issue #4).
#
# BUT
#   Couvrir, dans une vraie session GNOME Shell Wayland : enable + état ACTIVE,
#   libellé du panel et ouverture du menu, navigation dans les dates,
#   lock/unlock, disable/re-enable, inspection du journal pour les erreurs
#   de l'extension.
#
# SÉCURITÉ / LIMITES (règles du projet)
#   - Ce script est LECTURE SEULE sur la session hôte : il n'installe rien,
#     n'active/désactive aucune extension, ne verrouille pas la session, ne
#     lance aucun shell imbriqué et ne fait aucun logout/login. Les commandes
#     qui changent l'état sont imprimées (sous-commande « checklist ») pour
#     être exécutées manuellement par Arthur après approbation explicite.
#   - Priorité --devkit pour les tests réels (voir sous-commande « devkit ») :
#     vérifier mutter-devkit ; s'il est absent, ne rien installer et ne lancer
#     aucun shell imbriqué sans approbation séparée d'Arthur.
#   - Interdits : D-Bus ReloadExtension (deprecated, renvoie NOT_SUPPORTED),
#     Eval / Looking Glass, Meta.restart ou Alt+F2 « r » sous Wayland, et tout
#     hack d'import/cache. Le cache ESM de GJS impose un NOUVEAU processus
#     GNOME Shell après chaque modification du code : disable/enable ne
#     réimporte ni les modules ni les métadonnées de façon garantie.
#   - Attribution des warnings : « Source ID ... was not found » et
#     « has no handler with id » peuvent venir d'autres extensions ou de
#     GNOME Shell lui-même. Témoin contrôlé obligatoire avant d'attribuer un
#     warning à cette extension (voir « checklist », étape 12).
#
# USAGE
#   scripts/smoke_test_wayland.sh prereq                  vérifications lecture seule
#   scripts/smoke_test_wayland.sh info                    état de l'extension installée
#   scripts/smoke_test_wayland.sh baseline [FICHIER]      timestamp ISO UTC (écrit FICHIER si donné)
#   scripts/smoke_test_wayland.sh journal --since TS      journal utilisateur depuis TS
#   scripts/smoke_test_wayland.sh journal --baseline F    journal depuis le timestamp de F
#   scripts/smoke_test_wayland.sh checklist               procédure manuelle complète
#   scripts/smoke_test_wayland.sh devkit [--check]        procédure --devkit / vérifications
#   scripts/smoke_test_wayland.sh usage                   cette aide
set -eu

UUID='french-republican-calendar@pyrignis.github.io'

# Les bacs à sable d'agents injectent un LD_LIBRARY_PATH qui casse
# gnome-shell/gjs/rpm ; le nettoyer est sans effet dans un terminal normal.
clean_env() {
  env -u LD_LIBRARY_PATH -u PYTHONPATH "$@"
}

now_utc() {
  date -u +%Y-%m-%dT%H:%M:%SZ
}

have() {
  command -v "$1" >/dev/null 2>&1
}

usage() {
  sed -n '/^# USAGE$/,/^set -eu$/p' "$0" | sed 's/^# \{0,1\}//' | sed '$d'
}

cmd_prereq() {
  echo "== Pré-requis du smoke test Wayland (lecture seule) =="
  echo "Horodatage UTC : $(now_utc)"
  for tool in gnome-extensions journalctl gnome-shell date grep; do
    if have "$tool"; then
      echo "outil $tool : présent"
    else
      echo "outil $tool : ABSENT"
    fi
  done
  if have gnome-shell; then
    echo "version : $(clean_env gnome-shell --version 2>&1)"
    if clean_env gnome-shell --help 2>&1 | grep -q -- '--devkit'; then
      echo "option --devkit : supportée par ce gnome-shell"
    else
      echo "option --devkit : non mentionnée dans gnome-shell --help"
    fi
  fi
  echo "XDG_SESSION_TYPE : ${XDG_SESSION_TYPE:-inconnu}"
  if [ -n "${XDG_SESSION_ID:-}" ] && have loginctl; then
    clean_env loginctl show-session "$XDG_SESSION_ID" -p Type 2>/dev/null || \
      echo "loginctl : session non résolue depuis ce contexte"
  fi
  if have rpm; then
    clean_env rpm -q mutter-devkit 2>&1 || true
  elif have dpkg; then
    dpkg -s mutter-devkit 2>&1 | head -2 || true
  else
    echo "mutter-devkit : gestionnaire de paquets inconnu"
  fi
  for tool in dbus-run-session gnome-shell-test-tool; do
    if have "$tool"; then
      echo "outil $tool : présent"
    else
      echo "outil $tool : ABSENT"
    fi
  done
  echo "Rappel : si mutter-devkit est absent, ne rien installer et ne lancer"
  echo "aucun shell imbriqué sans approbation séparée explicite d'Arthur."
}

cmd_info() {
  echo "== État de l'extension installée (lecture seule) =="
  if have gnome-extensions; then
    if ! info=$(clean_env gnome-extensions info "$UUID" 2>&1); then
      printf '%s\n' "$info"
      echo "Extension non installée ou état illisible." >&2
    else
      printf '%s\n' "$info"
    fi
    if ! enabled=$(clean_env gnome-extensions list --enabled 2>&1); then
      printf '%s\n' "$enabled" >&2
      return 1
    fi
    if printf '%s\n' "$enabled" | grep -qx "$UUID"; then
      echo "Liste --enabled : OUI (le UUID y figure)"
    else
      echo "Liste --enabled : NON"
    fi
    echo "Extensions actives (témoin) :"
    printf '%s\n' "$enabled" | sed 's/^/  - /'
  else
    echo "gnome-extensions absent"
  fi
}

cmd_baseline() {
  ts=$(now_utc)
  echo "$ts"
  if [ $# -ge 1 ]; then
    printf '%s\n' "$ts" > "$1"
    echo "Baseline écrite dans $1" >&2
  fi
}

cmd_journal() {
  mode=''
  value=''
  while [ $# -gt 0 ]; do
    case "$1" in
      --since)
        [ $# -ge 2 ] || { echo "--since requiert une valeur" >&2; exit 2; }
        mode='since'; value=$2; shift 2
        ;;
      --baseline)
        [ $# -ge 2 ] || { echo "--baseline requiert une valeur" >&2; exit 2; }
        mode='baseline'; value=$2; shift 2
        ;;
      *)
        echo "argument inconnu : $1" >&2
        exit 2
        ;;
    esac
  done
  case "$mode" in
    since)
      ts=$value
      ;;
    baseline)
      if [ ! -f "$value" ]; then
        echo "fichier de baseline introuvable : $value" >&2
        exit 2
      fi
      ts=$(head -1 "$value")
      ;;
    *)
      echo "usage : journal --since TS | journal --baseline FICHIER" >&2
      exit 2
      ;;
  esac
  if ! journal=$(clean_env journalctl --user -b -o short-iso --since "$ts" --no-pager 2>&1); then
    echo "Journal illisible depuis $ts ; aucune conclusion ne peut être tirée." >&2
    printf '%s\n' "$journal" >&2
    return 1
  fi
  echo "== Journal utilisateur depuis $ts (lecture seule) =="
  echo "-- Lignes mentionnant l'extension --"
  printf '%s\n' "$journal" | grep -iE 'french-republican-calendar|pyrignis' || echo "(aucune)"
  echo "-- Erreurs/warnings de gnome-shell depuis $ts (à comparer au témoin) --"
  printf '%s\n' "$journal" | grep -i 'gnome-shell' | grep -iE 'error|warn|fail|exception|traceback' || echo "(aucune)"
  cat <<'NOTE_EOF'
Rappel attribution : « Source ID ... was not found » / « has no handler with id »
peuvent venir d'autres extensions ou de GNOME Shell lui-même. Avant d'attribuer
un warning à cette extension, faire un TÉMOIN CONTRÔLÉ : noter les extensions
actives (gnome-extensions list --enabled), les horodatages UTC et les IDs
concernés, puis comparer avec et sans l'extension. Prendre le timestamp de
référence APRÈS stabilisation du disable et lire le journal AVANT réactivation.
NOTE_EOF
}

cmd_checklist() {
  cat <<CHECKLIST_EOF
== Smoke test Wayland — procédure manuelle complète (issue #4) ==
UUID : $UUID
Les commandes marquées [approbation] changent l'état de la session : ne les
exécuter qu'avec l'approbation explicite d'Arthur. Ce script ne les exécute
jamais lui-même.

1. Pré-requis (lecture seule) :
     scripts/smoke_test_wayland.sh prereq
   Vérifier : session Wayland, GNOME Shell 51.x, extension installée.

2. Sauvegarder la version installée HORS du dossier des extensions (évite un
   doublon d'UUID détecté par GNOME Shell) [approbation] :
     cp -a "\$HOME/.local/share/gnome-shell/extensions/$UUID" "\$HOME/sauvegarde-frc-\$(date -u +%Y%m%dT%H%M%SZ)"

3. Construire l'archive de test :
     env -u LD_LIBRARY_PATH -u PYTHONPATH ./scripts/package_extension.sh

4. Installer l'archive [approbation] :
     gnome-extensions install --force $UUID.zip

5. Nouveau processus GNOME Shell requis (cache ESM GJS) : le code modifié
   n'est pas réimporté par disable/enable. Piste prioritaire --devkit (voir
   « scripts/smoke_test_wayland.sh devkit », approbation séparée requise,
   prérequis mutter-devkit à vérifier) ; sinon session neuve complète.
   PAS de logout/login pour les tests courants.

6. Enable puis vérifier l'état [approbation pour enable] :
     gnome-extensions enable $UUID
     scripts/smoke_test_wayland.sh info
   Attendu : « Activé: Oui » et « État: ACTIVE », UUID dans list --enabled.

7. Libellé du panel : la date républicaine s'affiche dans le panel central,
   SANS triangle décoratif (U+25BE).

8. Ouverture du menu : cliquer sur le libellé. Attendu : menu ouvert avec
   la date longue, le jour célébré, un séparateur, « Julian day », la date
   ISO-8601, et la barre de navigation (-30, -1, aujourd'hui, +1, +30).

9. Navigation dans les dates : cliquer +1 -> libellé d'offset « Tomorrow »
   (ou sa traduction) et date longue du menu décalée d'un jour ; -1 ->
   « Yesterday » (ou sa traduction) ; bouton central -> « Today » (ou sa
   traduction) ; ±30 décale de 30 jours. Le libellé principal du panel reste
   la date courante. Revenir à « Today » à la fin.

10. Lock/unlock [action humaine] : verrouiller la session (Super+L), puis
    déverrouiller. Attendu : extension toujours ACTIVE, libellé intact,
    aucune nouvelle erreur de l'extension au journal.

11. Disable puis stabilisation [approbation] :
      gnome-extensions disable $UUID
      # Attendre la stabilisation SANS réactiver l'extension.

12. Journal AVANT réactivation — protocole d'attribution :
    a. Baseline ISO UTC APRÈS stabilisation du disable :
         scripts/smoke_test_wayland.sh baseline /tmp/frc-baseline
    b. Lire le journal AVANT toute réactivation :
         scripts/smoke_test_wayland.sh journal --baseline /tmp/frc-baseline
    c. Témoin contrôlé avant d'attribuer un warning à cette extension :
       noter les extensions actives (list --enabled), les horodatages UTC
       et les IDs concernés ; comparer avec/sans l'extension. Ne pas fermer
       d'issue comme « corrigée » sur la seule base de mocks.

13. Re-enable puis vérification [approbation] :
      gnome-extensions enable $UUID
      scripts/smoke_test_wayland.sh info
    Attendu : ACTIVE après réactivation. Rappel : pour re-tester du CODE
    modifié, disable/enable ne suffit pas (cache ESM) -> nouveau processus
    shell (étape 5).

14. Critères de succès : étapes 6 à 10 et 13 conformes ET aucune erreur
    imputable à l'extension au journal depuis la baseline (étape 12).

Interdits : ReloadExtension (D-Bus), Eval/Looking Glass, Meta.restart,
Alt+F2 « r » sous Wayland, hacks de cache/import.
CHECKLIST_EOF
}

cmd_devkit() {
  if [ "${1:-}" = "--check" ]; then
    echo "== Vérifications --devkit (lecture seule) =="
    if have gnome-shell && clean_env gnome-shell --help 2>&1 | grep -q -- '--devkit'; then
      echo "gnome-shell --devkit : supporté"
    else
      echo "gnome-shell --devkit : non supporté ou gnome-shell absent"
    fi
    if have dbus-run-session; then
      echo "dbus-run-session : présent"
    else
      echo "dbus-run-session : ABSENT"
    fi
    if have rpm; then
      clean_env rpm -q mutter-devkit 2>&1 || true
    elif have dpkg; then
      dpkg -s mutter-devkit 2>&1 | head -2 || true
    fi
    if have gnome-shell-test-tool; then
      echo "gnome-shell-test-tool : présent (piste secondaire, non testée ici)"
    else
      echo "gnome-shell-test-tool : ABSENT"
    fi
    return 0
  fi
  cat <<'DEVKIT_EOF'
== Procédure candidate --devkit (documentée GNOME 49+, NON testée sur ce poste) ==

    dbus-run-session gnome-shell --devkit --wayland

Avertissements :
- Si mutter-devkit est absent, ne rien installer sans approbation ; vérifier
  le prérequis local.
- La session imbriquée n'est PAS « fully isolated » : vérifier son effet sur
  le profil et les extensions avant toute installation ou activation.
- À lancer depuis un terminal, jamais via Eval dans le processus du shell hôte.
- Nécessite l'approbation séparée explicite d'Arthur avant toute exécution.
- Piste secondaire : gnome-shell-test-tool --headless --extension <zip>
  <script-automation> (script obligatoire, environnement temporaire XDG,
  services simulés éventuellement nécessaires ; non testée ici).
- Vérifications seules, sans exécution : scripts/smoke_test_wayland.sh devkit --check
DEVKIT_EOF
}

case "${1:-usage}" in
  prereq) shift; cmd_prereq "$@" ;;
  info) shift; cmd_info "$@" ;;
  baseline) shift; cmd_baseline "$@" ;;
  journal) shift; cmd_journal "$@" ;;
  checklist) shift; cmd_checklist "$@" ;;
  devkit) shift; cmd_devkit "$@" ;;
  usage|help|--help|-h) usage ;;
  *) echo "sous-commande inconnue : $1 (voir usage)" >&2; exit 2 ;;
esac
