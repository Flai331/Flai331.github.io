// Fertige Decks für den Computer, selbst zusammengestellt aus einfachen Kreaturen und Standardländern.
// Gespeichert sind nur englische Kartennamen; die Daten kommen von Scryfall und bleiben auf dem Gerät.
import { vorn } from './scryfall.js';
import { tx } from './i18n.js';

const vier = (...namen) => Object.fromEntries(namen.map(n => [n, 4]));
const je = text => Object.fromEntries(text.split(';').map(n => [n, 1]));
const mono = (id, name, land, ...namen) => ({ id, name, karten: { ...vier(...namen), [land]: 24 } });
const GRUEN = "Llanowar Elves;Elvish Mystic;Charging Badger;Norwood Ranger;Grizzly Bears;Runeclaw Bear;Balduvian Bears;Forest Bear;Bear Cub;Cylian Elf;Canopy Spider;Deadly Recluse;Elvish Archers;Elvish Warrior;Kalonian Tusker;Garruk's Companion;Swordwise Centaur;Centaur Courser;Nessian Courser;Trained Armodon;Alpine Grizzly;Gorilla Warrior;Rumbling Baloth;Leatherback Baloth;Giant Spider;Golden Bear";
const GRUEN2 = 'Axebane Beast;Stalking Tiger;Nettle Swine;Order of the Sacred Bell;Spined Wurm;Durkwood Boars;Plated Wurm;Stampeding Rhino;Ironroot Treefolk;Pheres-Band Centaurs;Grizzled Outrider;Sentinel Spider;Moss Monster;Fangren Hunter;Barbtooth Wurm;Craw Wurm;Colossal Dreadmaw;Yavimaya Wurm;Alpha Tyrranax;Vastwood Gorger;Panther Warriors;Jungle Weaver;Enormous Baloth;Scaled Wurm;Ancient Brontodon;Terra Stomper;Argothian Swine;Bull Hippo;Elvish Ranger;Kalonian Behemoth;Highland Game;Thornhide Wolves';
const WEISS = "Savannah Lions;Elite Vanguard;Isamaru, Hound of Konda;Tundra Wolves;Suntail Hawk;Silvercoat Lion;Glory Seeker;Youthful Knight;White Knight;Armored Pegasus;Mesa Pegasus;Pearled Unicorn;Griffin Sentinel;Assault Griffin;Stormfront Pegasus;Blade of the Sixth Pride;Foot Soldiers;Siege Mastodon;Serra Angel;Standing Troops;Ardent Militia;Wild Griffin;Alaborn Trooper;Devoted Hero;Trained Caracal;Ajani's Sunstriker;Concordia Pegasus;Pillarfield Ox;Oreskos Swiftclaw";
const gwGruen = GRUEN.split(';').filter((_, i) => i % 2 === 0).concat(GRUEN2.split(';').filter((_, i) => i % 2 === 0)).join(';');

export const DECKS = [
  mono('weiss', tx('Weiß: Löwen und Engel'), 'Plains', 'Savannah Lions', 'Silvercoat Lion', 'Youthful Knight', 'Stormfront Pegasus', 'Pearled Unicorn', 'Assault Griffin', 'Foot Soldiers', 'Siege Mastodon', 'Serra Angel'),
  mono('blau', tx('Blau: Flieger'), 'Island', 'Merfolk of the Pearl Trident', 'Coral Merfolk', 'Storm Crow', 'Phantom Warrior', 'Wind Drake', 'Horned Turtle', 'Snapping Drake', 'Air Elemental', 'Mahamoti Djinn'),
  mono('schwarz', tx('Schwarz: Untote'), 'Swamp', 'Typhoid Rats', 'Walking Corpse', 'Child of Night', 'Warpath Ghoul', 'Giant Scorpion', 'Vampire Nighthawk', 'Zombie Goliath', 'Mass of Ghouls', 'Sengir Vampire'),
  mono('rot', tx('Rot: Goblins und Riesen'), 'Mountain', 'Raging Goblin', 'Goblin Piker', 'Balduvian Barbarians', 'Gray Ogre', 'Goblin Roughrider', 'Hill Giant', 'Lightning Elemental', 'Fire Elemental', 'Shivan Dragon'),
  mono('gruen', tx('Grün: Bestien'), 'Forest', 'Grizzly Bears', 'Kalonian Tusker', 'Centaur Courser', 'Trained Armodon', 'Giant Spider', 'Rumbling Baloth', 'Spined Wurm', 'Craw Wurm', 'Charging Badger'),
  { id: 'thrun', name: tx('Commander Grün: Thrun'), chef: 'Thrun, the Last Troll', karten: { ...je(`${GRUEN};${GRUEN2}`), Forest: 99 - GRUEN.split(';').length - GRUEN2.split(';').length } },
  { id: 'jasmine', name: tx('Commander Weiß-Grün: Jasmine Boreal'), chef: 'Jasmine Boreal', karten: (() => { const l = je(`${WEISS};${gwGruen}`), rest = 99 - Object.keys(l).length; return { ...l, Plains: Math.ceil(rest / 2), Forest: Math.floor(rest / 2) }; })() },
];
export const istCommander = d => !!d.chef;
export const namen = d => [...(d.chef ? [d.chef] : []), ...Object.keys(d.karten)];
const schluessel = n => vorn(n).toLowerCase();
const BASIS = ['Plains', 'Island', 'Swamp', 'Mountain', 'Forest'];

/** Deckliste mit Scryfall-Nummern; fehlende Karten holt hole(namen). Was Scryfall nicht kennt, wird ein Standardland. -> {karten, ersetzt} */
export async function baue(d, karten, hole) {
  const index = () => new Map([...karten.values()].map(k => [schluessel(k.name), k.id]));
  let da = index(); const fehlt = namen(d).filter(n => !da.has(schluessel(n)));
  if (fehlt.length) { await hole(fehlt); da = index(); }
  const land = BASIS.find(b => d.karten[b]), landId = da.get(schluessel(land));
  if (!landId) throw Error(tx('Die Karten für das Computerdeck ließen sich nicht laden.'));
  let ersetzt = 0;
  const l = Object.entries(d.karten).map(([n, m]) => { const id = da.get(schluessel(n)); if (!id) ersetzt += m; return { id: id || landId, n: m, foil: false, zone: 'main' }; });
  if (d.chef) { const id = da.get(schluessel(d.chef)); if (id) l.unshift({ id, n: 1, foil: false, zone: 'chef' }); else { ersetzt++; l.push({ id: landId, n: 1, foil: false, zone: 'main' }); } }
  return { karten: l, ersetzt };
}
