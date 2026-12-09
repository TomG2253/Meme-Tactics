import { RarityCost, SynergyDefinition, SynergyId, UnitTemplate } from '../types/game';

export const BOARD_COLS = 7;
export const BOARD_ROWS = 6;
export const BENCH_SIZE = 9;

export const STAR_MULTIPLIERS = {
  hp: { 1: 1, 2: 1.8, 3: 3.2 },
  atk: { 1: 1, 2: 1.6, 3: 2.6 },
} as const;

export const SYNERGIES: Record<SynergyId, SynergyDefinition> = {
  Cats: {
    id: 'Cats',
    name: 'Cats',
    description: 'Les chats gagnent un bonus de vitesse d attaque.',
    tiers: [
      { count: 2, label: '+25% Vitesse d attaque', bonusStats: { attackSpeedPercent: 25 } },
      { count: 4, label: '+60% Vitesse d attaque', bonusStats: { attackSpeedPercent: 60 } },
    ],
  },
  Classic2012: {
    id: 'Classic2012',
    name: 'Classic 2012',
    description: 'Les legendes d internet gagnent des PV maximums.',
    tiers: [
      { count: 2, label: '+200 PV', bonusStats: { hpFlat: 200 } },
      { count: 4, label: '+500 PV', bonusStats: { hpFlat: 500 } },
    ],
  },
  Brainrot: {
    id: 'Brainrot',
    name: 'Brainrot',
    description: 'Toute l equipe gagne des degats d attaque.',
    tiers: [
      { count: 2, label: '+15% Attaque', bonusStats: { atkPercent: 15 } },
      { count: 4, label: '+35% Attaque', bonusStats: { atkPercent: 35 } },
    ],
  },
  Sigma: {
    id: 'Sigma',
    name: 'Sigma',
    description: 'Les unites Sigma gagnent armure et PV en pourcentage.',
    tiers: [
      { count: 2, label: '+25 Armure et +15% PV', bonusStats: { armorFlat: 25, hpPercent: 15 } },
      { count: 3, label: '+55 Armure et +35% PV', bonusStats: { armorFlat: 55, hpPercent: 35 } },
    ],
  },
  Cursed: {
    id: 'Cursed',
    name: 'Cursed',
    description: 'Les unites maudites gagnent de l armure et de l attaque.',
    tiers: [
      { count: 2, label: '+20 Armure et +15% Attaque', bonusStats: { armorFlat: 20, atkPercent: 15 } },
      { count: 4, label: '+45 Armure et +35% Attaque', bonusStats: { armorFlat: 45, atkPercent: 35 } },
    ],
  },
};

export const UNITS: UnitTemplate[] = [
  // --- COUT 1 PO ---
  {
    id: 'pop_cat',
    name: 'Pop Cat',
    cost: 1,
    synergies: ['Cats', 'Brainrot'],
    stats: {
      hp: 620,
      atk: 48,
      armor: 25,
      range: 1,
      attackSpeed: 0.75,
      maxMana: 60,
      startMana: 20,
    },
    spell: {
      name: 'Pop Bouclier',
      description: 'S octroie un bouclier absorbant les prochains degats.',
      effectType: 'shield',
      targetMode: 'self',
      values: [180, 300, 500],
    },
  },
  {
    id: 'doge',
    name: 'Doge',
    cost: 1,
    synergies: ['Classic2012', 'Brainrot'],
    stats: {
      hp: 600,
      atk: 55,
      armor: 20,
      range: 1,
      attackSpeed: 0.8,
      maxMana: 50,
      startMana: 10,
    },
    spell: {
      name: 'Much Bonk',
      description: 'Assene un coup violent a sa cible actuelle.',
      effectType: 'damage',
      targetMode: 'current_target',
      values: [160, 270, 460],
    },
  },
  {
    id: 'smudge_cat',
    name: 'Smudge Cat',
    cost: 1,
    synergies: ['Cats', 'Cursed'],
    stats: {
      hp: 480,
      atk: 58,
      armor: 15,
      range: 3,
      attackSpeed: 0.75,
      maxMana: 70,
      startMana: 20,
    },
    spell: {
      name: 'Regard de Dédain',
      description: 'Inflige des degats a l ennemi le plus eloigne.',
      effectType: 'damage',
      targetMode: 'farthest_enemy',
      values: [175, 290, 480],
    },
  },
  {
    id: 'trollface',
    name: 'Trollface',
    cost: 1,
    synergies: ['Classic2012', 'Cursed'],
    stats: {
      hp: 680,
      atk: 42,
      armor: 30,
      range: 1,
      attackSpeed: 0.65,
      maxMana: 80,
      startMana: 30,
    },
    spell: {
      name: 'Problem ?',
      description: 'Etourdit sa cible actuelle.',
      effectType: 'stun',
      targetMode: 'current_target',
      values: [1, 1, 1],
      durationMs: 1500,
    },
  },

  // --- COUT 2 PO ---
  {
    id: 'nyan_cat',
    name: 'Nyan Cat',
    cost: 2,
    synergies: ['Cats', 'Classic2012'],
    stats: {
      hp: 580,
      atk: 65,
      armor: 15,
      range: 3,
      attackSpeed: 0.85,
      maxMana: 75,
      startMana: 25,
    },
    spell: {
      name: 'Pluie Arc-en-Ciel',
      description: 'Inflige des degats de zone autour de la cible.',
      effectType: 'aoe_damage',
      targetMode: 'current_target',
      values: [190, 310, 520],
      radius: 1,
    },
  },
  {
    id: 'stonks',
    name: 'Meme Man (Stonks)',
    cost: 2,
    synergies: ['Sigma', 'Classic2012'],
    stats: {
      hp: 720,
      atk: 55,
      armor: 25,
      range: 2,
      attackSpeed: 0.7,
      maxMana: 80,
      startMana: 30,
    },
    spell: {
      name: 'Marche Haussier',
      description: 'Augmente la vitesse d attaque des allies proches.',
      effectType: 'buff_attack_speed',
      targetMode: 'around_self',
      values: [30, 50, 85],
      radius: 1,
      durationMs: 4000,
    },
  },
  {
    id: 'sad_hamster',
    name: 'Sad Hamster',
    cost: 2,
    synergies: ['Cursed', 'Brainrot'],
    stats: {
      hp: 560,
      atk: 45,
      armor: 20,
      range: 3,
      attackSpeed: 0.7,
      maxMana: 65,
      startMana: 25,
    },
    spell: {
      name: 'Violon Triste',
      description: 'Soigne l allie ayant le moins de PV.',
      effectType: 'heal',
      targetMode: 'lowest_hp_ally',
      values: [240, 390, 650],
    },
  },

  // --- COUT 3 PO ---
  {
    id: 'pepe',
    name: 'Pepe the Frog',
    cost: 3,
    synergies: ['Classic2012', 'Cursed'],
    stats: {
      hp: 740,
      atk: 72,
      armor: 20,
      range: 3,
      attackSpeed: 0.75,
      maxMana: 85,
      startMana: 30,
    },
    spell: {
      name: 'Feels Bad Man',
      description: 'Declenche une vague de degats sur les ennemis proches de la cible.',
      effectType: 'aoe_damage',
      targetMode: 'current_target',
      values: [260, 420, 700],
      radius: 1,
    },
  },
  {
    id: 'gigachad',
    name: 'GigaChad',
    cost: 3,
    synergies: ['Sigma'],
    stats: {
      hp: 980,
      atk: 68,
      armor: 40,
      range: 1,
      attackSpeed: 0.7,
      maxMana: 90,
      startMana: 40,
    },
    spell: {
      name: 'Aura Absolue',
      description: 'Gagne un massif bouclier et bloque les coups.',
      effectType: 'shield',
      targetMode: 'self',
      values: [380, 620, 1050],
    },
  },
  {
    id: 'skibidi',
    name: 'Skibidi',
    cost: 3,
    synergies: ['Brainrot', 'Cursed'],
    stats: {
      hp: 860,
      atk: 74,
      armor: 30,
      range: 1,
      attackSpeed: 0.8,
      maxMana: 75,
      startMana: 25,
    },
    spell: {
      name: 'Tourbillon Chaotique',
      description: 'Inflige des degats a tous les ennemis adjacents.',
      effectType: 'aoe_damage',
      targetMode: 'around_self',
      values: [240, 390, 660],
      radius: 1,
    },
  },

  // --- COUT 4 PO ---
  {
    id: 'patrick_bateman',
    name: 'Patrick Bateman',
    cost: 4,
    synergies: ['Sigma', 'Cursed'],
    stats: {
      hp: 950,
      atk: 95,
      armor: 35,
      range: 1,
      attackSpeed: 0.9,
      maxMana: 70,
      startMana: 20,
    },
    spell: {
      name: 'Carte de Visite',
      description: 'Execute une frappe devastatrice sur sa cible.',
      effectType: 'damage',
      targetMode: 'current_target',
      values: [420, 680, 1200],
    },
  },

  // --- COUT 5 PO ---
  {
    id: 'keyboard_cat',
    name: 'Keyboard Cat',
    cost: 5,
    synergies: ['Cats', 'Classic2012'],
    stats: {
      hp: 1050,
      atk: 105,
      armor: 30,
      range: 4,
      attackSpeed: 0.95,
      maxMana: 100,
      startMana: 40,
    },
    spell: {
      name: 'Play Him Off',
      description: 'Bombarde une large zone ennemie de notes fatales.',
      effectType: 'aoe_damage',
      targetMode: 'farthest_enemy',
      values: [520, 880, 1600],
      radius: 2,
    },
  },
];

export const UNITS_BY_ID: Record<string, UnitTemplate> = Object.fromEntries(
  UNITS.map((unit) => [unit.id, unit])
);

export const UNITS_BY_COST: Record<RarityCost, UnitTemplate[]> = {
  1: UNITS.filter((u) => u.cost === 1),
  2: UNITS.filter((u) => u.cost === 2),
  3: UNITS.filter((u) => u.cost === 3),
  4: UNITS.filter((u) => u.cost === 4),
  5: UNITS.filter((u) => u.cost === 5),
};