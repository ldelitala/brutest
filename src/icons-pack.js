// src/icons-pack.js
// The zombie icon pack manifest (DR-22): the single list the picker UI, the
// count badge and the tests all derive from. Pure module — Node-safe, no DOM,
// no i18n (icon names are flavor tooltips, untranslated by decision).
//
// Assets live at public/icons/zombie/<id>.svg (game-icons.net, CC BY; see
// CREDITS.md there). Single monochrome path per file — rendered through CSS
// masks so they recolor with the palette. Adding an icon = new file + one
// line here; nothing else changes.

export const ZOMBIE_PACK = [
  { id: "fomorian", name: "Fomorian" },
  { id: "pistol-gun", name: "Pistol Gun" },
  { id: "lost-limb", name: "Lost Limb" },
  { id: "raise-zombie", name: "Raise Zombie" },
  { id: "hasty-grave", name: "Hasty Grave" },
  { id: "brain", name: "Brain" },
  { id: "dark-squad", name: "Dark Squad" },
  { id: "evil-hand", name: "Evil Hand" },
  { id: "ragged-wound", name: "Ragged Wound" },
  { id: "run", name: "Run" },
  { id: "bad-breath", name: "Bad Breath" },
  { id: "chainsaw", name: "Chainsaw" },
  { id: "crowbar", name: "Crowbar" },
  { id: "dead-head", name: "Dead Head" },
  { id: "half-body-crawling", name: "Half Body Crawling" },
  { id: "jerrycan", name: "Jerrycan" },
  { id: "sawed-off-shotgun", name: "Sawed Off Shotgun" },
  { id: "shambling-zombie", name: "Shambling Zombie" },
  { id: "skeletal-hand", name: "Skeletal Hand" },
  { id: "half-dead", name: "Half Dead" },
  { id: "graveyard", name: "Graveyard" },
  { id: "skull-crossed-bones", name: "Skull Crossed Bones" },
  { id: "carrion", name: "Carrion" },
  { id: "bone-gnawer", name: "Bone Gnawer" },
  { id: "chewed-skull", name: "Chewed Skull" },
  { id: "skull-crack", name: "Skull Crack" },
  { id: "broken-skull", name: "Broken Skull" },
  { id: "fanged-skull", name: "Fanged Skull" },
  { id: "leaky-skull", name: "Leaky Skull" },
  { id: "happy-skull", name: "Happy Skull" },
  { id: "death-skull", name: "Death Skull" },
  { id: "virus", name: "Virus" },
  { id: "vomiting", name: "Vomiting" },
  { id: "biohazard", name: "Biohazard" },
  { id: "poison-bottle", name: "Poison Bottle" },
  { id: "poison-cloud", name: "Poison Cloud" },
  { id: "gas-mask", name: "Gas Mask" },
  { id: "maggot", name: "Maggot" },
  { id: "coffin", name: "Coffin" },
  { id: "grim-reaper", name: "Grim Reaper" },
  { id: "ghost", name: "Ghost" },
  { id: "tombstone", name: "Tombstone" },
];

export const PACK_IDS = new Set(ZOMBIE_PACK.map((i) => i.id));

// Path of an icon as served/copied (root-relative, works in public/ and dist/).
export const PACK_PATH = (id) => `icons/zombie/${id}.svg`;
