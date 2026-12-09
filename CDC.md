# CDC — Meme Tactics

## 1. Spécifications du projet
- **Concept :** Auto-battler tactique inspiré de TFT avec des memes animés (`.gif`).
- **Stack :** React 18, TypeScript, Vite, CSS Grid / Tailwind.
- **Hébergement :** GitHub Pages (100 % statique, `base: '/meme-tactics/'`).
- **Multijoueur :** Asynchrone via Firebase Firestore (sauvegarde du plateau JSON en fin de préparation, affrontement contre le plateau enregistré d'un autre joueur à la même manche).
- **Contraintes strictes :**
  - **Aucun audio** (feedback 100 % visuel : animations CSS, particules, barres, chiffres flottants).
  - **Assets locaux** uniquement dans `src/assets/memes/*.gif` (compressés, max 256x256 px).
  - **Séparation Moteur / UI :** Aucune logique de combat dans les composants React ; tout passe par `simulateCombat()` et un tableau `CombatEvent[]`.

## 2. Règles de jeu (MVP)
- **Plateau :** Grille 7 colonnes × 6 lignes (3 lignes alliées en bas, 3 lignes ennemies en haut). Banc de 9 emplacements.
- **Économie :** +5 PO par manche, +1 PO d'intérêt par tranche de 10 PO (max +5), Reroll à 2 PO, Achat XP à 4 PO.
- **Fusion :** 3 exemplaires identiques (1★ → 2★ → 3★) fusionnent automatiquement (PV × 1,8 | ATK × 1,6).
- **Combat :** Résolution par ticks de 100 ms, gain de +10 Mana par attaque, déclenchement automatique du sort à `manaMax`.

---

## 3. État d'avancement (À mettre à jour à chaque commit)

### Fait
- [x] Initialisation du dépôt et maquette UI globale

### En cours


### À faire (Backlog)
- [ ] Types TypeScript (`src/types/game.ts`) et catalogue initial (`src/data/units.ts`)
- [ ] Intégration de `MEME_GIFS` et affichage de la grille 7×6 + banc 9 places
- [ ] Logique boutique, économie, XP et fusion 3-en-1 (`src/engine/shop.ts`)
- [ ] Calcul des synergies (`src/engine/synergies.ts`)
- [ ] Moteur de combat par ticks (`src/engine/combat.ts`)
- [ ] Lecteur visuel des événements de combat (`ArenaGrid.tsx`)
- [ ] Connexion Firebase Firestore (mode asynchrone)
- [ ] Configuration CI/CD GitHub Actions vers `gh-pages`

---

## 4. Journal des commits (Règle d'équipe)
> **Règle :** Tout commit doit modifier la section 3 ci-dessus et ajouter une ligne en haut de ce journal.
> Format : `YYYY-MM-DD | @pseudo | Résumé court | Fichiers clés`

- `2026-12-09 | @init | Création du CDC et cadrage de l'architecture | CDC.md`