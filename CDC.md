# CDC — Meme Tactics

## 1. Spécifications du projet
- **Concept :** Auto-battler tactique inspiré de TFT avec des memes animés (`.gif`).
- **Stack :** React 18, TypeScript, Vite, CSS Grid / SVG pur (thème sombre bleu-acier et or Hextech).
- **Hébergement :** GitHub Pages (100 % statique, `base: '/meme-tactics/'`).
- **Multijoueur :**
  - *Actuel (MVP Solo) :* Mode local contre vagues progressives de bots (`generateBotEnemyBoard`).
  - *Cible :* Asynchrone via Firebase Firestore (sauvegarde du plateau JSON en fin de préparation, affrontement contre le plateau enregistré d'un autre joueur à la même manche).
- **Contraintes strictes :**
  - **Aucun audio** (feedback 100 % visuel).
  - **Aucun émoji** dans le code et l'interface.
  - **Assets locaux** uniquement dans `src/assets/memes/*.gif` (compressés, max 256×256 px), chargés dynamiquement via `import.meta.glob` (`src/utils/memeAssets.ts`).
  - **Séparation Moteur / UI :** Aucune logique de simulation dans les composants React ; tout passe par `src/engine/` et un journal chronologique `CombatEvent[]`.

## 2. Règles de jeu & Architecture implémentée
- **Plateau & Banc :** Grille 7 colonnes × 6 lignes (lignes `0..2` = ennemi, lignes `3..5` = joueur) et banc de 9 emplacements.
- **Catalogue (`src/data/units.ts`) :** 12 memes répartis de 1 à 5 PO (`pop_cat`, `doge`, `smudge_cat`, `trollface`, `nyan_cat`, `stonks`, `sad_hamster`, `pepe`, `gigachad`, `skibidi`, `patrick_bateman`, `keyboard_cat`).
- **Synergies (`src/engine/synergies.ts`) :** 5 synergies (`Cats`, `Classic 2012`, `Brainrot`, `Sigma`, `Cursed`), calculées sur les memes distincts posés sur le plateau.
- **Économie & Boutique (`src/engine/shop.ts`) :**
  - Revenus par manche : +5 PO de base, +1 PO d'intérêt par tranche de 10 PO (max +5), +1 PO en cas de victoire, +2 XP passifs.
  - Actions : Reroll (2 PO), Achat XP (4 PO pour +4 XP), verrouillage de boutique, tirage pondéré par niveau (niveaux 1 à 9).
- **Fusion 3-en-1 :** 3 exemplaires identiques (`1★ -> 2★ -> 3★`) fusionnent automatiquement (`2★` : PV × 1,8 / ATK × 1,6 ; `3★` : PV × 3,2 / ATK × 2,6).
- **Moteur de combat (`src/engine/combat.ts`) :**
  - Simulation déterministe par ticks de 100 ms (plafond 60 s).
  - **Déplacement libre continu (`Vec2`) :** La grille sert uniquement au placement en préparation ; en combat, les unités se déplacent en coordonnées flottantes (`0.0..7.0` × `0.0..6.0`) à 2,2 cases/s avec répulsion souple (`UNIT_RADIUS = 0.42`, style Boids) pour contourner naturellement alliés et ennemis sans blocage de case.
  - Réduction d'armure `100 / (100 + armure)`, gain de +10 Mana par attaque, et 6 effets de sorts (`damage`, `aoe_damage`, `heal`, `shield`, `stun`, `buff_attack_speed`).
- **Interface & Effets visuels (`src/components/`) :**
  - Disposition 3 colonnes : `SynergyPanel` (gauche), `ArenaGrid` agrandie (`960px`) + `Bench` (centre), `UnitInspectorPanel` (droite), et `ShopDock` (bas).
  - Replay de combat avec vitesse `1x / 2x`, interpolation linéaire fluide, orientation gauche/droite dynamique et balancement de marche.
  - Feedbacks visuels : fente directionnelle + arc de coupe et étincelles en mêlée, projectiles SVG à distance (`range > 1`), tics de dégâts jaune puis gris sur les barres de PV (style TFT), cercles rouges AoE, croix vertes de soin, explosion de particules à l'élimination et secousse d'arène sur gros impacts.

---

## 3. État d'avancement (À mettre à jour à chaque commit)

### Fait
- [x] Initialisation du dépôt, migration TypeScript (`tsconfig.json`, `vite-env.d.ts`, `main.tsx`, `App.tsx`) et maquette UI
- [x] Contrats de types partagés (`src/types/game.ts`) et catalogue de 12 memes (`src/data/units.ts`)
- [x] Chargeur d'assets locaux `MEME_GIFS` (`src/utils/memeAssets.ts`) et intégration de `doge.gif`
- [x] Moteur de combat déterministe par ticks (`src/engine/combat.ts`)
- [x] Logique boutique, économie, niveaux, XP et fusion 3-en-1 (`src/engine/shop.ts`)
- [x] Calcul des synergies actives (`src/engine/synergies.ts`)
- [x] Interface complète thème Hextech (`ArenaGrid.tsx`, `Bench.tsx`, `ShopDock.tsx`, `SynergyPanel.tsx`, `UnitInspectorPanel.tsx`, `App.tsx`, `App.css`, `ArenaGrid.css`)
- [x] Déplacement libre en coordonnées flottantes (`Vec2`) avec collisions souples et agrandissement de l'arène (`960px`)
- [x] Animations de combat complètes (fente mêlée + arc de coupe/étincelles, projectiles SVG, tics PV TFT jaune/gris, AoE rouge, croix vertes de soin, explosion de mort et secousse d'arène)

### En cours
- [ ] Intégration des 11 `.gif` manquants dans `src/assets/memes/` (`pop_cat.gif`, `smudge_cat.gif`, `trollface.gif`, `nyan_cat.gif`, `stonks.gif`, `sad_hamster.gif`, `pepe.gif`, `gigachad.gif`, `skibidi.gif`, `patrick_bateman.gif`, `keyboard_cat.gif`)

### À faire (Backlog)
- [ ] Connexion Firebase Firestore dans `src/services/firebase.ts` (sauvegarde et récupération des plateaux par manche)
- [ ] Intégration du mode multijoueur asynchrone dans `src/App.tsx` (avec bascule Solo / Multi)
- [ ] Écran de fin de partie / bilan des manches
- [ ] Configuration `base: '/meme-tactics/'` dans `vite.config.ts` et workflow GitHub Actions pour déploiement automatique sur GitHub Pages
- [ ] *(Optionnel / Post-MVP)* Système d'objets memes équipables

---

## 4. Journal des commits (Règle d'équipe)
> **Règle :** Tout commit doit modifier la section 3 ci-dessus et ajouter une ligne en haut de ce journal.
> Format : `YYYY-MM-DD | @pseudo | Résumé court | Fichiers clés`

- `2026-12-09 | @dev | Déplacement libre continu (Vec2), agrandissement de l'arène et VFX mêlée/mort/secousse | src/types/game.ts, src/engine/combat.ts, src/components/ArenaGrid.tsx, src/components/ArenaGrid.css, src/App.css`
- `2026-12-09 | @dev | Refonte UI Hextech, inspecteur d'unité et VFX de combat (projectiles, tics PV TFT, AoE, soins) | src/components/*, src/App.tsx, src/App.css`
- `2026-12-09 | @dev | Implémentation du moteur complet (combat, boutique, synergies) et migration TypeScript | src/types/game.ts, src/data/units.ts, src/engine/*, src/utils/memeAssets.ts`
- `2026-12-09 | @init | Création du CDC et cadrage de l'architecture | CDC.md`