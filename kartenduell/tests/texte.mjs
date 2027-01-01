// Kartentexte: Leser (js/texte.js) und Ausführung (js/wirken.js). Die Fixtures sind echte Oracle-Texte von Scryfall.
import as from 'node:assert';
import { lies, wirkungen } from '../js/texte.js';
import * as C from '../js/computer.js';
import * as W from '../js/wirken.js';
import * as T from '../js/tisch.js';
import * as CD from '../js/compdecks.js';

// [Name, Typzeile, Kosten, Manawert, Text, Stärke/Widerstand, Farben]
const FIX = [
  ["Air Elemental","Creature — Elemental","{3}{U}{U}",5,"Flying","4/4","U"],
  ["Ajani's Sunstriker","Creature — Cat Cleric","{W}{W}",2,"Lifelink (Damage dealt by this creature also causes you to gain that much life.)","2/2","W"],
  ["Alaborn Trooper","Creature — Human Soldier","{2}{W}",3,"","2/3","W"],
  ["Alania, Divergent Storm","Legendary Creature — Otter Wizard","{3}{U}{R}",5,"Whenever you cast a spell, if it's the first instant spell, the first sorcery spell, or the first Otter spell other than Alania you've cast this turn, you may have target opponent draw a card. If you do, copy that spell. You may choose new targets for the copy.","3/5","RU"],
  ["Alania's Pathmaker","Creature — Otter Wizard","{3}{R}",4,"When this creature enters, exile the top card of your library. Until the end of your next turn, you may play that card.","4/2","R"],
  ["Alpha Tyrranax","Creature — Dinosaur Beast","{4}{G}{G}",6,"","6/5","G"],
  ["Alpine Grizzly","Creature — Bear","{2}{G}",3,"","4/2","G"],
  ["Ancient Brontodon","Creature — Dinosaur","{6}{G}{G}",8,"","9/9","G"],
  ["Ardent Militia","Creature — Human Soldier","{4}{W}",5,"Vigilance","2/5","W"],
  ["Argothian Swine","Creature — Boar","{3}{G}",4,"Trample","3/3","G"],
  ["Armored Pegasus","Creature — Pegasus","{1}{W}",2,"Flying","1/2","W"],
  ["Assault Griffin","Creature — Griffin","{3}{W}",4,"Flying","3/2","W"],
  ["Axebane Beast","Creature — Beast","{3}{G}",4,"","3/4","G"],
  ["Balduvian Barbarians","Creature — Human Barbarian","{1}{R}{R}",3,"","3/2","R"],
  ["Balduvian Bears","Creature — Bear","{1}{G}",2,"","2/2","G"],
  ["Barbtooth Wurm","Creature — Wurm","{5}{G}",6,"","6/4","G"],
  ["Bear Cub","Creature — Bear","{1}{G}",2,"","2/2","G"],
  ["Bellowing Crier","Creature — Frog Advisor","{1}{U}",2,"When this creature enters, draw a card, then discard a card.","2/1","U"],
  ["Blade of the Sixth Pride","Creature — Cat Rebel","{1}{W}",2,"","3/1","W"],
  ["Blood Artist","Creature — Vampire","{1}{B}",2,"Whenever this creature or another creature dies, target player loses 1 life and you gain 1 life.","0/1","B"],
  ["Blossoming Sands","Land","",0,"This land enters tapped.\nWhen this land enters, you gain 1 life.\n{T}: Add {G} or {W}.","","GW"],
  ["Bonesplitter","Artifact — Equipment","{1}",1,"Equipped creature gets +2/+0.\nEquip {1}","",""],
  ["Boros Charm","Instant","{R}{W}",2,"Choose one —\n• Boros Charm deals 4 damage to target player or planeswalker.\n• Permanents you control gain indestructible until end of turn.\n• Target creature gains double strike until end of turn.","","RW"],
  ["Bria, Riptide Rogue","Legendary Creature — Otter Rogue","{2}{U}{R}",4,"Prowess (Whenever you cast a noncreature spell, this creature gets +1/+1 until end of turn.)\nOther creatures you control have prowess. (If a creature has multiple instances of prowess, each triggers separately.)\nWhenever you cast a noncreature spell, target creature you control can't be blocked this turn.","3/3","RU"],
  ["Bull Hippo","Creature — Hippo","{3}{G}",4,"Islandwalk (This creature can't be blocked as long as defending player controls an Island.)","3/3","G"],
  ["Burrowguard Mentor","Creature — Rabbit Soldier","{G}{W}",2,"Trample\nBurrowguard Mentor's power and toughness are each equal to the number of creatures you control.","*/*","GW"],
  ["Byrke, Long Ear of the Law","Legendary Creature — Rabbit Soldier","{4}{G}{W}",6,"Vigilance\nWhen Byrke enters, put a +1/+1 counter on each of up to two target creatures.\nWhenever a creature you control with a +1/+1 counter on it attacks, double the number of +1/+1 counters on it.","4/4","GW"],
  ["Canopy Spider","Creature — Spider","{1}{G}",2,"Reach (This creature can block creatures with flying.)","1/3","G"],
  ["Carrot Cake","Artifact — Food","{1}{W}",2,"When this artifact enters and when you sacrifice it, create a 1/1 white Rabbit creature token and scry 1. (Look at the top card of your library. You may put that card on the bottom.)\n{2}, {T}, Sacrifice this artifact: You gain 3 life.","","W"],
  ["Centaur Courser","Creature — Centaur Warrior","{2}{G}",3,"","3/3","G"],
  ["Charging Badger","Creature — Badger","{G}",1,"Trample","1/1","G"],
  ["Charmed Sleep","Enchantment — Aura","{1}{U}{U}",3,"Enchant creature\nWhen this Aura enters, tap enchanted creature.\nEnchanted creature doesn't untap during its controller's untap step.","","U"],
  ["Child of Night","Creature — Vampire","{1}{B}",2,"Lifelink","2/1","B"],
  ["Clifftop Lookout","Creature — Frog Scout","{2}{G}",3,"Reach\nWhen this creature enters, reveal cards from the top of your library until you reveal a land card. Put that card onto the battlefield tapped and the rest on the bottom of your library in a random order.","1/2","G"],
  ["Colossal Dreadmaw","Creature — Dinosaur","{4}{G}{G}",6,"Trample (This creature can deal excess combat damage to the player or planeswalker it's attacking.)","6/6","G"],
  ["Colossification","Enchantment — Aura","{5}{G}{G}",7,"Enchant creature\nWhen this Aura enters, tap enchanted creature.\nEnchanted creature gets +20/+20.","","G"],
  ["Concordia Pegasus","Creature — Pegasus","{1}{W}",2,"Flying","1/3","W"],
  ["Coral Merfolk","Creature — Merfolk","{1}{U}",2,"","2/1","U"],
  ["Coruscation Mage","Creature — Otter Wizard","{1}{R}",2,"Offspring {2} (You may pay an additional {2} as you cast this spell. If you do, when this creature enters, create a 1/1 token copy of it.)\nWhenever you cast a noncreature spell, this creature deals 1 damage to each opponent.","2/2","R"],
  ["Counterspell","Instant","{U}{U}",2,"Counter target spell.","","U"],
  ["Craw Wurm","Creature — Wurm","{4}{G}{G}",6,"","6/4","G"],
  ["Cryptic Command","Instant","{1}{U}{U}{U}",4,"Choose two —\n• Counter target spell.\n• Return target permanent to its owner's hand.\n• Tap all creatures your opponents control.\n• Draw a card.","","U"],
  ["Cylian Elf","Creature — Elf Scout","{1}{G}",2,"","2/2","G"],
  ["Day of Judgment","Sorcery","{2}{W}{W}",4,"Destroy all creatures.","","W"],
  ["Deadly Recluse","Creature — Spider","{1}{G}",2,"Reach (This creature can block creatures with flying.)\nDeathtouch (Any amount of damage this deals to a creature is enough to destroy it.)","1/2","G"],
  ["Devoted Hero","Creature — Elf Soldier","{W}",1,"","1/2","W"],
  ["Divination","Sorcery","{2}{U}",3,"Draw two cards.","","U"],
  ["Doom Blade","Instant","{1}{B}",2,"Destroy target nonblack creature.","","B"],
  ["Druid of the Spade","Creature — Rabbit Druid","{2}{G}",3,"As long as you control a token, this creature gets +2/+0 and has trample.","2/3","G"],
  ["Durkwood Boars","Creature — Boar","{4}{G}",5,"","4/4","G"],
  ["Elite Vanguard","Creature — Human Soldier","{W}",1,"","2/1","W"],
  ["Elvish Archers","Creature — Elf Archer","{1}{G}",2,"First strike","2/1","G"],
  ["Elvish Mystic","Creature — Elf Druid","{G}",1,"{T}: Add {G}.","1/1","G"],
  ["Elvish Ranger","Creature — Elf Ranger","{2}{G}",3,"","4/1","G"],
  ["Elvish Visionary","Creature — Elf Shaman","{1}{G}",2,"When this creature enters, draw a card.","1/1","G"],
  ["Elvish Warrior","Creature — Elf Warrior","{G}{G}",2,"","2/3","G"],
  ["Enormous Baloth","Creature — Beast","{6}{G}",7,"","7/7","G"],
  ["Essence Scatter","Instant","{1}{U}",2,"Counter target creature spell.","","U"],
  ["Fangren Hunter","Creature — Beast","{3}{G}{G}",5,"Trample","4/4","G"],
  ["Fecund Greenshell","Creature — Elemental Turtle","{3}{G}{G}",5,"Reach\nAs long as you control ten or more lands, creatures you control get +2/+2.\nWhenever this creature or another creature you control with toughness greater than its power enters, look at the top card of your library. If it's a land card, you may put it onto the battlefield tapped. Otherwise, put it into your hand.","4/6","G"],
  ["Finneas, Ace Archer","Legendary Creature — Rabbit Archer","{G}{W}",2,"Reach, vigilance\nWhenever Finneas attacks, put a +1/+1 counter on each other creature you control that's a token or a Rabbit. Then if creatures you control have total power 10 or greater, draw a card.","2/2","GW"],
  ["Fire Elemental","Creature — Elemental","{3}{R}{R}",5,"","5/4","R"],
  ["Flame Lash","Instant","{3}{R}",4,"Flame Lash deals 4 damage to any target.","","R"],
  ["Flametongue Kavu","Creature — Kavu","{3}{R}",4,"When this creature enters, it deals 4 damage to target creature.","4/2","R"],
  ["Foot Soldiers","Creature — Human Soldier","{3}{W}",4,"","2/4","W"],
  ["Forest","Basic Land — Forest","",0,"({T}: Add {G}.)","","G"],
  ["Forest Bear","Creature — Bear","{1}{G}",2,"","2/2","G"],
  ["Garruk's Companion","Creature — Beast","{G}{G}",2,"Trample (This creature can deal excess combat damage to the player or planeswalker it's attacking.)","3/2","G"],
  ["Giant Growth","Instant","{G}",1,"Target creature gets +3/+3 until end of turn.","","G"],
  ["Giant Scorpion","Creature — Scorpion","{2}{B}",3,"Deathtouch (Any amount of damage this deals to a creature is enough to destroy it.)","1/3","B"],
  ["Giant Spider","Creature — Spider","{3}{G}",4,"Reach (This creature can block creatures with flying.)","2/4","G"],
  ["Glorious Anthem","Enchantment","{1}{W}{W}",3,"Creatures you control get +1/+1.","","W"],
  ["Glory Seeker","Creature — Human Soldier","{1}{W}",2,"","2/2","W"],
  ["Goblin Piker","Creature — Goblin Warrior","{1}{R}",2,"","2/1","R"],
  ["Goblin Roughrider","Creature — Goblin Knight","{2}{R}",3,"","3/2","R"],
  ["Golden Bear","Creature — Bear","{3}{G}",4,"","4/3","G"],
  ["Gorilla Warrior","Creature — Ape Warrior","{2}{G}",3,"","3/2","G"],
  ["Gray Ogre","Creature — Ogre","{2}{R}",3,"","2/2","R"],
  ["Griffin Sentinel","Creature — Griffin","{2}{W}",3,"Flying\nVigilance (Attacking doesn't cause this creature to tap.)","1/3","W"],
  ["Grizzled Outrider","Creature — Elf Warrior","{4}{G}",5,"","5/5","G"],
  ["Grizzly Bears","Creature — Bear","{1}{G}",2,"","2/2","G"],
  ["Highland Game","Creature — Elk","{1}{G}",2,"When this creature dies, you gain 2 life.","2/1","G"],
  ["Hill Giant","Creature — Giant","{3}{R}",4,"","3/3","R"],
  ["Hop to It","Sorcery","{2}{W}",3,"Create three 1/1 white Rabbit creature tokens.","","W"],
  ["Horned Turtle","Creature — Turtle","{2}{U}",3,"","1/4","U"],
  ["Ironroot Treefolk","Creature — Treefolk","{4}{G}",5,"","3/5","G"],
  ["Isamaru, Hound of Konda","Legendary Creature — Dog","{W}",1,"","2/2","W"],
  ["Island","Basic Land — Island","",0,"({T}: Add {U}.)","","U"],
  ["Jace Beleren","Legendary Planeswalker — Jace","{1}{U}{U}",3,"+2: Each player draws a card.\n−1: Target player draws a card.\n−10: Target player mills twenty cards.","","U"],
  ["Jasmine Boreal","Legendary Creature — Human","{3}{G}{W}",5,"","4/5","GW"],
  ["Jungle Weaver","Creature — Spider","{5}{G}{G}",7,"Reach (This creature can block creatures with flying.)\nCycling {2} ({2}, Discard this card: Draw a card.)","5/6","G"],
  ["Kalonian Behemoth","Creature — Beast","{5}{G}{G}",7,"Shroud (This creature can't be the target of spells or abilities.)","9/9","G"],
  ["Kalonian Tusker","Creature — Beast","{G}{G}",2,"","3/3","G"],
  ["Leatherback Baloth","Creature — Beast","{G}{G}{G}",3,"","4/5","G"],
  ["Lightning Bolt","Instant","{R}",1,"Lightning Bolt deals 3 damage to any target.","","R"],
  ["Lightning Elemental","Creature — Elemental","{3}{R}",4,"Haste (This creature can attack and {T} as soon as it comes under your control.)","4/1","R"],
  ["Llanowar Elves","Creature — Elf Druid","{G}",1,"{T}: Add {G}.","1/1","G"],
  ["Mahamoti Djinn","Creature — Djinn","{4}{U}{U}",6,"Flying (This creature can't be blocked except by creatures with flying or reach.)","5/6","U"],
  ["Mana Leak","Instant","{1}{U}",2,"Counter target spell unless its controller pays {3}.","","U"],
  ["Mass of Ghouls","Creature — Zombie Warrior","{3}{B}{B}",5,"","5/3","B"],
  ["Merfolk of the Pearl Trident","Creature — Merfolk","{U}",1,"","1/1","U"],
  ["Mesa Pegasus","Creature — Pegasus","{1}{W}",2,"Flying; banding (Any creatures with banding, and up to one without, can attack in a band. Bands are blocked as a group. If any creatures with banding you control are blocking or being blocked by a creature, you divide that creature's combat damage, not its controller, among any of the creatures it's being blocked by or is blocking.)","1/1","W"],
  ["Mind Rot","Sorcery","{2}{B}",3,"Target player discards two cards.","","B"],
  ["Mind Spring","Sorcery","{X}{U}{U}",2,"Draw X cards.","","U"],
  ["Mockingbird","Creature — Bird Bard","{X}{U}",1,"Flying\nYou may have this creature enter as a copy of any creature on the battlefield with mana value less than or equal to the amount of mana spent to cast this creature, except it's a Bird in addition to its other types and it has flying.","1/1","U"],
  ["Moss Monster","Creature — Elemental","{3}{G}{G}",5,"","3/6","G"],
  ["Mountain","Basic Land — Mountain","",0,"({T}: Add {R}.)","","R"],
  ["Murder","Instant","{1}{B}{B}",3,"Destroy target creature.","","B"],
  ["Nessian Courser","Creature — Centaur Warrior","{2}{G}",3,"","3/3","G"],
  ["Nettle Swine","Creature — Boar","{3}{G}",4,"","4/3","G"],
  ["Norwood Ranger","Creature — Elf Scout Ranger","{G}",1,"","1/2","G"],
  ["Order of the Sacred Bell","Creature — Human Monk","{3}{G}",4,"","4/3","G"],
  ["Oreskos Swiftclaw","Creature — Cat Warrior","{1}{W}",2,"","3/1","W"],
  ["Pacifism","Enchantment — Aura","{1}{W}",2,"Enchant creature\nEnchanted creature can't attack or block.","","W"],
  ["Panther Warriors","Creature — Cat Warrior","{4}{G}",5,"","6/3","G"],
  ["Pearl of Wisdom","Sorcery","{2}{U}",3,"This spell costs {1} less to cast if you control an Otter.\nDraw two cards.","","U"],
  ["Pearled Unicorn","Creature — Unicorn","{2}{W}",3,"","2/2","W"],
  ["Phantom Warrior","Creature — Illusion Warrior","{1}{U}{U}",3,"This creature can't be blocked.","2/2","U"],
  ["Pheres-Band Centaurs","Creature — Centaur Warrior","{4}{G}",5,"","3/7","G"],
  ["Pileated Provisioner","Creature — Bird Scout","{4}{W}",5,"Flying\nWhen this creature enters, put a +1/+1 counter on target creature you control without flying.","3/4","W"],
  ["Pillarfield Ox","Creature — Ox","{3}{W}",4,"","2/4","W"],
  ["Plains","Basic Land — Plains","",0,"({T}: Add {W}.)","","W"],
  ["Plated Wurm","Creature — Wurm","{4}{G}",5,"","4/5","G"],
  ["Prey Upon","Sorcery","{G}",1,"Target creature you control fights target creature you don't control. (Each deals damage equal to its power to the other.)","","G"],
  ["Pyroclasm","Sorcery","{1}{R}",2,"Pyroclasm deals 2 damage to each creature.","","R"],
  ["Quaketusk Boar","Creature — Elemental Boar","{3}{R}{R}",5,"Reach, trample, haste","5/5","R"],
  ["Rabbit Response","Instant","{2}{W}{W}",4,"Creatures you control get +2/+1 until end of turn. If you control a Rabbit, scry 2. (Look at the top two cards of your library, then put any number of them on the bottom and the rest on top in any order.)","","W"],
  ["Rabid Bite","Sorcery","{1}{G}",2,"Target creature you control deals damage equal to its power to target creature you don't control.","","G"],
  ["Rabid Gnaw","Instant","{1}{R}",2,"Target creature you control gets +1/+0 until end of turn. Then it deals damage equal to its power to target creature you don't control.","","R"],
  ["Raging Goblin","Creature — Goblin Berserker","{R}",1,"Haste (This creature can attack and {T} as soon as it comes under your control.)","1/1","R"],
  ["Raise the Alarm","Instant","{1}{W}",2,"Create two 1/1 white Soldier creature tokens.","","W"],
  ["Rampant Growth","Sorcery","{1}{G}",2,"Search your library for a basic land card, put that card onto the battlefield tapped, then shuffle.","","G"],
  ["Rancor","Enchantment — Aura","{G}",1,"Enchant creature\nEnchanted creature gets +2/+0 and has trample.\nWhen this Aura is put into a graveyard from the battlefield, return it to its owner's hand.","","G"],
  ["Repel Calamity","Instant","{1}{W}",2,"Destroy target creature with power or toughness 4 or greater.","","W"],
  ["Ruinous Path","Sorcery","{1}{B}{B}",3,"Destroy target creature or planeswalker.\nAwaken 4—{5}{B}{B} (If you cast this spell for {5}{B}{B}, also put four +1/+1 counters on target land you control and it becomes a 0/0 Elemental creature with haste. It's still a land.)","","B"],
  ["Rumbling Baloth","Creature — Beast","{2}{G}{G}",4,"","4/4","G"],
  ["Runeclaw Bear","Creature — Bear","{1}{G}",2,"","2/2","G"],
  ["Savannah Lions","Creature — Cat","{W}",1,"","2/1","W"],
  ["Scaled Wurm","Creature — Wurm","{7}{G}",8,"","7/6","G"],
  ["Sengir Vampire","Creature — Vampire","{3}{B}{B}",5,"Flying (This creature can't be blocked except by creatures with flying or reach.)\nWhenever a creature dealt damage by this creature this turn dies, put a +1/+1 counter on this creature.","4/4","B"],
  ["Sentinel Spider","Creature — Spider","{3}{G}{G}",5,"Reach, vigilance","4/4","G"],
  ["Serra Angel","Creature — Angel","{3}{W}{W}",5,"Flying\nVigilance (Attacking doesn't cause this creature to tap.)","4/4","W"],
  ["Serra Redeemer","Creature — Angel Soldier","{3}{W}{W}",5,"Flying\nWhenever another creature you control with power 2 or less enters, put two +1/+1 counters on that creature.","2/4","W"],
  ["Shivan Dragon","Creature — Dragon","{4}{R}{R}",6,"Flying\n{R}: This creature gets +1/+0 until end of turn.","5/5","R"],
  ["Shock","Instant","{R}",1,"Shock deals 2 damage to any target.","","R"],
  ["Siege Mastodon","Creature — Elephant","{4}{W}",5,"","3/5","W"],
  ["Silvercoat Lion","Creature — Cat","{1}{W}",2,"","2/2","W"],
  ["Snapping Drake","Creature — Drake","{3}{U}",4,"Flying (This creature can't be blocked except by creatures with flying or reach.)","3/2","U"],
  ["Sol Ring","Artifact","{1}",1,"{T}: Add {C}{C}.","",""],
  ["Spined Wurm","Creature — Wurm","{4}{G}",5,"","5/4","G"],
  ["Stalking Tiger","Creature — Cat","{3}{G}",4,"This creature can't be blocked by more than one creature.","3/3","G"],
  ["Stampeding Rhino","Creature — Rhino","{4}{G}",5,"Trample (This creature can deal excess combat damage to the player or planeswalker it's attacking.)","4/4","G"],
  ["Standing Troops","Creature — Human Soldier","{2}{W}",3,"Vigilance","1/4","W"],
  ["Storm Crow","Creature — Bird","{1}{U}",2,"Flying (This creature can't be blocked except by creatures with flying or reach.)","1/2","U"],
  ["Stormcatch Mentor","Creature — Otter Wizard","{U}{R}",2,"Haste\nProwess (Whenever you cast a noncreature spell, this creature gets +1/+1 until end of turn.)\nInstant and sorcery spells you cast cost {1} less to cast.","1/1","RU"],
  ["Stormfront Pegasus","Creature — Pegasus","{1}{W}",2,"Flying","2/1","W"],
  ["Suntail Hawk","Creature — Bird","{W}",1,"Flying","1/1","W"],
  ["Swamp","Basic Land — Swamp","",0,"({T}: Add {B}.)","","B"],
  ["Swiftwater Cliffs","Land","",0,"This land enters tapped.\nWhen this land enters, you gain 1 life.\n{T}: Add {U} or {R}.","","RU"],
  ["Sword of Vengeance","Artifact — Equipment","{3}",3,"Equipped creature gets +2/+0 and has first strike, vigilance, trample, and haste.\nEquip {3}","",""],
  ["Swords to Plowshares","Instant","{W}",1,"Exile target creature. Its controller gains life equal to its power.","","W"],
  ["Swordwise Centaur","Creature — Centaur Warrior","{G}{G}",2,"","3/2","G"],
  ["Terra Stomper","Creature — Beast","{3}{G}{G}{G}",6,"This spell can't be countered.\nTrample (This creature can deal excess combat damage to the player or planeswalker it's attacking.)","8/8","G"],
  ["Thieving Otter","Creature — Otter","{2}{U}",3,"Whenever this creature deals damage to an opponent, draw a card.","2/2","U"],
  ["Thornhide Wolves","Creature — Wolf","{4}{G}",5,"","4/5","G"],
  ["Thraben Inspector","Creature — Human Soldier","{W}",1,"When this creature enters, investigate. (Create a Clue token. It's an artifact with \"{2}, Sacrifice this token: Draw a card.\")","1/2","W"],
  ["Thrun, the Last Troll","Legendary Creature — Troll Shaman","{2}{G}{G}",4,"This spell can't be countered.\nHexproof (This creature can't be the target of spells or abilities your opponents control.)\n{1}{G}: Regenerate Thrun.","4/4","G"],
  ["Trained Armodon","Creature — Elephant","{1}{G}{G}",3,"","3/3","G"],
  ["Trained Caracal","Creature — Cat","{W}",1,"Lifelink (Damage dealt by this creature also causes you to gain that much life.)","1/1","W"],
  ["Treeguard Duo","Creature — Frog Rabbit","{3}{G}",4,"When this creature enters, until end of turn, target creature you control gains vigilance and gets +X/+X, where X is the number of creatures you control.","3/4","G"],
  ["Tundra Wolves","Creature — Wolf","{W}",1,"First strike (This creature deals combat damage before creatures without first strike.)","1/1","W"],
  ["Typhoid Rats","Creature — Rat","{B}",1,"Deathtouch (Any amount of damage this deals to a creature is enough to destroy it.)","1/1","B"],
  ["Unsummon","Instant","{U}",1,"Return target creature to its owner's hand.","","U"],
  ["Vampire Nighthawk","Creature — Vampire Shaman","{1}{B}{B}",3,"Flying\nDeathtouch (Any amount of damage this deals to a creature is enough to destroy it.)\nLifelink (Damage dealt by this creature also causes you to gain that much life.)","2/3","B"],
  ["Vastwood Gorger","Creature — Wurm","{5}{G}",6,"","5/6","G"],
  ["Walking Corpse","Creature — Zombie","{1}{B}",2,"","2/2","B"],
  ["Warpath Ghoul","Creature — Zombie","{2}{B}",3,"","3/2","B"],
  ["Warren Elder","Creature — Rabbit Cleric","{1}{W}",2,"{3}{W}: Creatures you control get +1/+1 until end of turn.","2/2","W"],
  ["Waterspout Warden","Creature — Frog Soldier","{2}{U}",3,"Whenever this creature attacks, if another creature entered the battlefield under your control this turn, this creature gains flying until end of turn.","3/2","U"],
  ["White Knight","Creature — Human Knight","{W}{W}",2,"First strike (This creature deals combat damage before creatures without first strike.)\nProtection from black (This creature can't be blocked, targeted, dealt damage, or enchanted by anything black.)","2/2","W"],
  ["Wild Griffin","Creature — Griffin","{2}{W}",3,"Flying","2/2","W"],
  ["Wind Drake","Creature — Drake","{2}{U}",3,"Flying","2/2","U"],
  ["Yavimaya Wurm","Creature — Wurm","{4}{G}{G}",6,"Trample (This creature can deal excess combat damage to the player or planeswalker it's attacking.)","6/4","G"],
  ["Youthful Knight","Creature — Human Knight","{1}{W}",2,"First strike","2/1","W"],
  ["Zombie Goliath","Creature — Zombie Giant","{4}{B}",5,"","4/3","B"]];
const id = n => `${String(n).padStart(8, '0')}-2222-4222-8222-222222222222`, K = new Map(), N = {};
FIX.forEach(([name, typ, kosten, mw, text, pt, farben], i) => { const k = { id: id(i + 1), name, typ, kosten, mw, text, pt, farben: [...farben] }; K.set(k.id, k); N[name] = k; });
const F = n => lies(N[n]);

// ---- Leser ----
const fx = n => F(n).spruch.map(f => f.t).join();
as.equal(fx('Flame Lash'), 'schaden'); as.equal(F('Flame Lash').spruch[0].n, 4); as.equal(F('Flame Lash').spruch[0].ziel.art, 'alles');
as.deepEqual(F('Repel Calamity').spruch[0].ziel.bed, { was: 'stwd', n: 4, min: true });
as.equal(fx('Rabid Bite'), 'biss'); as.equal(fx('Rabid Gnaw'), 'pump,biss'); as.equal(fx('Hop to It'), 'stein'); as.equal(F('Hop to It').spruch[0].n, 3);
as.equal(fx('Rabbit Response'), 'pump,scry'); as.deepEqual(F('Rabbit Response').spruch[1].wenn, { kontrolliert: 'rabbit' });
as.equal(fx('Pearl of Wisdom'), 'zieh'); as.deepEqual(F('Pearl of Wisdom').rabatt, [{ n: 1, typ: 'otter' }]); as.equal(F('Mind Spring').spruch[0].n, 'x');
as.equal(fx('Counterspell'), 'gegen'); as.equal(F('Essence Scatter').spruch[0].art, 'creature'); as.equal(F('Mana Leak').spruch[0].zahlt, 3);
as.equal(fx('Day of Judgment'), 'alle'); as.equal(F('Pyroclasm').spruch[0].an, 'kreaturen'); as.equal(fx('Murder'), 'weg'); as.equal(F('Swords to Plowshares').stufe, 'nicht');
as.equal(fx('Unsummon'), 'weg'); as.equal(F('Unsummon').spruch[0].wie, 'hand'); as.equal(fx('Rampant Growth'), 'landsuche'); as.equal(fx('Prey Upon'), 'biss');
as.equal(F('Llanowar Elves').mana.farben.join(), 'G'); as.equal(F('Sol Ring').mana.anzahl, 2);
as(F('Swiftwater Cliffs').getappt); as.equal(F('Swiftwater Cliffs').ausloeser[0].fx[0].t, 'leben');
as.equal(F('Sword of Vengeance').equip, '{3}'); as.deepEqual(F('Sword of Vengeance').statisch[0].kw, ['first strike', 'vigilance', 'trample', 'haste']);
as(F('Pacifism').statisch[0].nichtAn && F('Pacifism').statisch[0].nichtBlock && F('Pacifism').verzaubert); as(F('Charmed Sleep').statisch[0].schlaeft);
as.equal(F('Shivan Dragon').aktiv[0].mana, '{R}'); as.equal(F('Warren Elder').aktiv[0].mana, '{3}{W}'); as(F('Carrot Cake').aktiv[0].opfern);
as.deepEqual(F('Carrot Cake').ausloeser.map(a => a.t), ['eintritt', 'opfer']);
as.deepEqual(F('Thieving Otter').ausloeser[0].t, 'schaden'); as.equal(F('Coruscation Mage').offspring, '{2}');
as(F('White Knight').schutz.includes('B')); as.equal(F('Glorious Anthem').statisch[0].t, 'bonus');
// Neun Decks: nur diese drei Karten sind nicht vollständig
const deckNamen = new Set([...CD.DECKS.flatMap(CD.namen), ...FIX.map(f => f[0])]);
const precon = ['Alania, Divergent Storm', 'Mockingbird', 'Mesa Pegasus'];
for (const n of CD.DECKS.flatMap(CD.namen)) if (N[n] && !precon.includes(n)) as.equal(F(n).stufe, 'voll', `${n}: ${F(n).offen}`);
as.equal(F('Alania, Divergent Storm').stufe, 'nicht'); as.equal(F('Mockingbird').stufe, 'teil'); as.equal(F('Mesa Pegasus').stufe, 'nicht');
// Nie raten: ein unbekannter Teil sperrt den Spruch, Sätze werden nur ganz erkannt
for (const t of ['Destroy target creature unless its controller pays {2}', 'Destroy target creature. Its controller loses 2 life and you win', 'Draw a card for each creature you control', 'Lightning deals 3 damage to any target and you become the monarch', 'Return target creature to the battlefield']) as.equal(wirkungen(t.toLowerCase()), null, t);
as.equal(F('Boros Charm').stufe, 'nicht'); as.equal(F('Jace Beleren').stufe, 'nicht'); as.equal(F('Blood Artist').stufe, 'nicht');

// ---- Ausführung ----
let lfd = 0;
const leer = pid => Object.assign(T.neu(pid, [], 20), { stufe: pid === 'du' ? 0 : 3, runde: 1 });
const leg = (S, z, n, m = {}) => { const c = { u: `${S.pid}-${++lfd}`, id: N[n].id, foil: 0, own: S.pid, tap: 0, m: {}, ...m }; S[z].push(c); return c; };
const land = (S, n, z) => { for (let i = 0; i < n; i++) leg(S, 'bf', z); };
const tisch = (stufe = 3) => { const S = leer('c1'), D = leer('du'), log = []; S.stufe = stufe; const w = { alle: { c1: S, du: D }, sag: t => log.push(t), name: p => p, warte: false }; return { S, D, log, w, welt: () => W.welt({ ...w, K }, S), zaubern: () => C.zaubern(S, K, stufe, () => 1, w) }; };
const namen = l => l.map(c => K.get(c.id)?.name || c.name).sort().join();

// Entfernung trifft die gefährlichste passende Kreatur
let t = tisch(); land(t.S, 2, 'Plains'); leg(t.S, 'hand', 'Repel Calamity'); leg(t.D, 'bf', 'Grizzly Bears'); leg(t.D, 'bf', 'Serra Angel'); leg(t.D, 'bf', 'Craw Wurm'); leg(t.S, 'bf', 'Yavimaya Wurm');
t.w.warte = true; let r = C.antwort(t.S, K, 3, t.w); as(r.stapel); as.equal(K.get(t.D.bf.find(c => c.u === r.stapel.ziele[0][0].u).id).name, 'Craw Wurm'); as.equal(t.S.st.length, 1); as.equal(t.D.bf.length, 3, 'erst beim Verrechnen');
W.verrechne(t.welt(), r.stapel); as.equal(namen(t.D.gy), 'Craw Wurm'); as.equal(t.S.gy.length, 1); as.equal(t.S.st.length, 0);
// Ziel weg, bevor verrechnet wird
t = tisch(); land(t.S, 4, 'Mountain'); leg(t.S, 'hand', 'Flame Lash'); const opfer = leg(t.D, 'bf', 'Serra Angel'); t.w.warte = true; r = C.antwort(t.S, K, 3, t.w); T.bewege(t.D, opfer.u, 'hand'); W.verrechne(t.welt(), r.stapel); as.equal(t.D.leben, 20); as(t.log.some(x => x.includes('nicht mehr gültig')));
// Schaden: tödlich ins Gesicht geht vor
t = tisch(); land(t.S, 4, 'Mountain'); leg(t.S, 'hand', 'Flame Lash'); leg(t.D, 'bf', 'Serra Angel'); t.D.leben = 4; t.zaubern(); as.equal(t.D.leben, 0);
// Hexproof wird nicht gezielt
t = tisch(); land(t.S, 3, 'Swamp'); leg(t.S, 'hand', 'Murder'); leg(t.D, 'bf', 'Thrun, the Last Troll'); as.equal(t.zaubern(), null);
// Biss: eigene Kreatur schlägt die größte, die sie schafft
t = tisch(); land(t.S, 2, 'Forest'); leg(t.S, 'hand', 'Rabid Bite'); leg(t.S, 'bf', 'Kalonian Tusker'); leg(t.D, 'bf', 'Grizzly Bears'); leg(t.D, 'bf', 'Centaur Courser'); leg(t.D, 'bf', 'Craw Wurm'); t.zaubern(); as.equal(namen(t.D.gy), 'Centaur Courser');
// Rabid Gnaw: erst +1/+0, dann beißen
t = tisch(1); land(t.S, 2, 'Mountain'); leg(t.S, 'hand', 'Rabid Gnaw'); leg(t.S, 'bf', 'Goblin Piker'); leg(t.D, 'bf', 'Centaur Courser'); C.antwort(t.S, K, 2, t.w); as.equal(namen(t.D.gy), 'Centaur Courser');
// Pump wird nicht in der Hauptphase verschwendet, sondern im Kampf benutzt
t = tisch(); land(t.S, 1, 'Forest'); leg(t.S, 'hand', 'Giant Growth'); const a = leg(t.S, 'bf', 'Grizzly Bears'), b = leg(t.D, 'bf', 'Centaur Courser');
as.equal(t.zaubern(), null); as.equal(t.S.hand.length, 1);
W.berechne(t.welt()); C.trick(t.welt(), 'c1', 'c1', 'du', [a.u], { [a.u]: [b.u] }); as.equal(t.S.hand.length, 0); C.kampf(t.S, t.D, [a.u], { [a.u]: [b.u] }, K, t.w.alle, t.w); as.equal(namen(t.D.gy), 'Centaur Courser'); as.equal(namen(t.S.bf), 'Forest,Grizzly Bears');
W.aufraeumen(t.welt()); as.equal(C.werte(a, K).st, 2); as(!a.dmg);
// kein Trick, wenn er nichts ändert
t = tisch(); land(t.S, 1, 'Forest'); leg(t.S, 'hand', 'Giant Growth'); const a1 = leg(t.S, 'bf', 'Grizzly Bears'), b1 = leg(t.D, 'bf', 'Kalonian Behemoth'); as.equal(C.trick(t.welt(), 'c1', 'c1', 'du', [a1.u], { [a1.u]: [b1.u] }), null);
// Eintritt: Treeguard Duo, Byrke, Pileated Provisioner, Bellowing Crier, Carrot Cake
t = tisch(); land(t.S, 4, 'Forest'); const bear = leg(t.S, 'bf', 'Grizzly Bears'); leg(t.S, 'hand', 'Treeguard Duo'); t.zaubern();
{ const ziel = t.S.bf.find(c => c.bis); W.berechne(t.welt()); const w = C.werte(ziel, K); as(w.wachsam); as.equal(w.st, Number(K.get(ziel.id).pt[0]) + 2); }
t = tisch(); land(t.S, 5, 'Plains'); const flieger = leg(t.S, 'bf', 'Suntail Hawk'), fuss = leg(t.S, 'bf', 'Grizzly Bears'); leg(t.S, 'hand', 'Pileated Provisioner'); t.zaubern(); as.equal(fuss.m.plus, 1); as(!flieger.m.plus);
t = tisch(); land(t.S, 2, 'Island'); leg(t.S, 'lib', 'Forest'); leg(t.S, 'hand', 'Bellowing Crier'); t.zaubern(); as.equal(t.S.hand.length, 0); as.equal(t.S.gy.length, 1);
t = tisch(); land(t.S, 2, 'Plains'); leg(t.S, 'hand', 'Carrot Cake'); t.zaubern(); as.equal(t.S.bf.filter(c => c.marke).length, 1);
t.S.leben = 5; land(t.S, 3, 'Plains'); C.zugEnde(t.S, K, 3, t.w); as.equal(t.S.leben, 8); as.equal(t.S.bf.filter(c => c.marke).length, 2, 'Opfern erzeugt noch einen Hasen');
// statisch: Druid of the Spade mit Token, Burrowguard Mentor zählt Kreaturen, Anthem auch beim Menschen
t = tisch(); const druide = leg(t.S, 'bf', 'Druid of the Spade'); W.aktualisiere(t.welt()); as.equal(C.werte(druide, K).st, 2); T.spielstein(t.S, { name: 'Rabbit', pt: '1/1' }); W.aktualisiere(t.welt()); as.equal(C.werte(druide, K).st, 4); as(C.werte(druide, K).trampel);
const mentor = leg(t.S, 'bf', 'Burrowguard Mentor'); W.aktualisiere(t.welt()); as.equal(C.werte(mentor, K).wd, 3);
const meiner = leg(t.D, 'bf', 'Grizzly Bears'); leg(t.D, 'bf', 'Glorious Anthem'); W.aktualisiere(t.welt()); as.equal(C.werte(meiner, K).st, 3);
// Auren: Charmed Sleep auf die beste gegnerische Kreatur, Colossification auf die eigene; Aura fällt ab
t = tisch(); land(t.S, 3, 'Island'); leg(t.S, 'hand', 'Charmed Sleep'); const engel = leg(t.D, 'bf', 'Serra Angel'); leg(t.D, 'bf', 'Grizzly Bears'); t.zaubern(); as.equal(engel.tap, 1);
const aura = t.S.bf.find(c => c.an); as.equal(aura.an, engel.u); T.bewege(t.D, engel.u, 'gy'); W.aktualisiere(t.welt()); as.equal(namen(t.S.gy), 'Charmed Sleep');
// Ausrüstung
t = tisch(); land(t.S, 3, 'Plains'); const schwert = leg(t.S, 'bf', 'Sword of Vengeance'), traeger = leg(t.S, 'bf', 'Grizzly Bears'); as(C.nebenbei(t.S, K, 3, t.w)); as.equal(schwert.an, traeger.u); as.equal(C.werte(traeger, K).st, 4); as(C.werte(traeger, K).erst);
// Toughness 0 durch -1/-1-Marken, Schaden und Pumps enden am Zugende
t = tisch(); const s1 = leg(t.S, 'bf', 'Grizzly Bears', { m: { minus: 2 } }); W.aktualisiere(t.welt()); as(!t.S.bf.includes(s1));
// Manakreatur, Ermäßigung, getapptes Land, X-Zauber
t = tisch(); land(t.S, 1, 'Forest'); leg(t.S, 'bf', 'Llanowar Elves'); leg(t.S, 'hand', 'Grizzly Bears'); as(t.zaubern()); as.equal(namen(t.S.bf), 'Forest,Grizzly Bears,Llanowar Elves');
t = tisch(); land(t.S, 2, 'Island'); leg(t.S, 'bf', 'Thieving Otter'); for (let i = 0; i < 3; i++) leg(t.S, 'lib', 'Island'); leg(t.S, 'hand', 'Pearl of Wisdom'); t.zaubern(); as.equal(t.S.hand.length, 2);
t = tisch(); leg(t.S, 'hand', 'Swiftwater Cliffs'); C.landLegen(t.S, K, 3, undefined, t.w); as.equal(t.S.bf[0].tap, 1); as.equal(t.S.leben, 21);
t = tisch(); land(t.S, 6, 'Island'); for (let i = 0; i < 9; i++) leg(t.S, 'lib', 'Island'); leg(t.S, 'hand', 'Mind Spring'); t.zaubern(); as.equal(t.S.hand.length, 4);
// Nichtkreaturzauber: Bravour und Coruscation Mage
t = tisch(); land(t.S, 3, 'Plains'); leg(t.S, 'bf', 'Coruscation Mage'); leg(t.S, 'hand', 'Hop to It'); t.zaubern(); as.equal(t.D.leben, 19); as.equal(t.S.bf.filter(c => c.marke).length, 3);
// Angriffs- und Schadensauslöser
t = tisch(); const finneas = leg(t.S, 'bf', 'Finneas, Ace Archer'), hase = T.spielstein(t.S, { name: 'Rabbit', pt: '1/1' }); C.angriffsAusloeser(t.welt(), 'c1', [finneas.u]); as.equal(hase.m.plus, 1); as(!finneas.m.plus);
t = tisch(); const otter = leg(t.S, 'bf', 'Thieving Otter'); leg(t.S, 'lib', 'Island'); C.kampf(t.S, t.D, [otter.u], {}, K, t.w.alle, t.w); as.equal(t.S.hand.length, 1); as.equal(t.D.leben, 18);
// Gegenzauber
t = tisch(); land(t.S, 2, 'Island'); leg(t.S, 'hand', 'Counterspell'); as.equal(C.konter(t.S, K, N['Forest'], 3, t.w), null); as(C.konter(t.S, K, N['Serra Angel'], 3, t.w)); as.equal(t.S.gy.length, 1); as.equal(t.S.bf.filter(c => c.tap).length, 2); as.equal(C.konter(t.S, K, N['Serra Angel'], 3, t.w), null);
// Experte hält das Mana für den Gegenzauber offen
t = tisch(4); land(t.S, 4, 'Island'); leg(t.S, 'hand', 'Counterspell'); leg(t.S, 'hand', 'Snapping Drake'); leg(t.S, 'hand', 'Storm Crow'); while (t.zaubern()); as.equal(t.S.bf.filter(c => !c.tap).length >= 2, true); as.equal(namen(t.S.hand), 'Counterspell,Snapping Drake');
// Nicht Verstandenes wird gemeldet, nicht geraten
t = tisch(); land(t.S, 2, 'Plains'); leg(t.S, 'hand', 'Mesa Pegasus'); t.zaubern(); as(t.log.some(x => x.includes('Nicht ausgeführt') && x.includes('banding')));

// ---- ganze Partien Computer gegen Computer mit allen Decks ----
const BLB = {
  otter: 'Bria, Riptide Rogue;Mockingbird;Mind Spring;Alania, Divergent Storm;Sword of Vengeance;Thieving Otter*3;Bellowing Crier*3;Waterspout Warden*3;Pearl of Wisdom*3;Charmed Sleep*2;Alania\'s Pathmaker*3;Flame Lash*3;Coruscation Mage*2;Quaketusk Boar*2;Rabid Gnaw*2;Stormcatch Mentor*2;Swiftwater Cliffs*4;Island*11;Mountain*12',
  hasen: 'Byrke, Long Ear of the Law;Serra Redeemer;Colossification;Fecund Greenshell;Finneas, Ace Archer;Pileated Provisioner*3;Warren Elder*3;Rabbit Response*2;Carrot Cake*2;Repel Calamity*2;Hop to It*2;Druid of the Spade*3;Treeguard Duo*3;Rabid Bite*2;Giant Growth*2;Clifftop Lookout*2;Burrowguard Mentor*2;Blossoming Sands*4;Plains*12;Forest*11',
  regeln: 'Lightning Bolt*3;Counterspell*3;Day of Judgment*2;Pyroclasm;Pacifism*3;Sol Ring;Rampant Growth*2;Unsummon*2;Murder*3;Raise the Alarm*2;Glorious Anthem;Flametongue Kavu*2;Mana Leak*2;Mind Rot;Serra Angel*3;Shivan Dragon*2;Thrun, the Last Troll;Sengir Vampire*2;White Knight*2;Plains*7;Island*6;Swamp*6;Mountain*6;Forest*6',
};
const liste = s => s.split(';').map(x => { const [n, m] = x.split('*'); as(N[n], n); return { id: N[n].id, n: +(m || 1), foil: false, zone: 'main' }; });
const DECKS = [...Object.values(BLB).map(liste)];
const index = new Map([...K.values()].map(k => [k.id, k]));
for (const d of CD.DECKS) DECKS.push((await CD.baue(d, index, () => {})).karten);
let zaehl = {};
/** mitStapel: wie am Tisch, jeder Zauber und jede Fähigkeit wartet und übersteht das Speichern */
function partie(decks, stufen, mitStapel) {
  const alle = Object.fromEntries(decks.map((d, i) => [`c${i + 1}`, Object.assign(C.neu(`c${i + 1}`, d, 20, K), { stufe: stufen[i] })])), ids = Object.keys(alle), lebt = p => !C.verloren(alle[p]);
  const w = { alle, sag: () => { zaehl.meldungen = (zaehl.meldungen || 0) + 1; }, name: p => p, warte: false, ...(mitStapel ? { stapel: [] } : {}) }, groesse = Object.fromEntries(ids.map(p => [p, ['lib', 'hand', 'bf', 'gy', 'ex', 'cz', 'st'].reduce((a, z) => a + alle[p][z].length, 0)]));
  const leer = () => { for (let n = 0; w.stapel?.length; n++) { as(n < 300, 'Stapel wird nicht leer'); const e = JSON.parse(JSON.stringify(w.stapel.pop())); zaehl[e.art] = (zaehl[e.art] || 0) + 1; W.verrechne(W.welt({ ...w, K }, alle[e.pid]), e); } if (w.stapel) for (const p of ids) as.equal(alle[p].st.length, 0, 'Stapel'); };
  let zug = 0;
  for (; zug < 600 && ids.filter(lebt).length > 1; zug++) {
    const me = ids[zug % ids.length]; if (!lebt(me)) continue; const S = alle[me], st = S.stufe, gegner = () => ids.filter(p => p !== me && lebt(p));
    C.anfang(S, zug > 0, { ...w, K }); leer(); C.landLegen(S, K, st, T.zufall, w); leer();
    let n = 0; while (C.zaubern(S, K, st, T.zufall, w) || C.nebenbei(S, K, st, w)) { leer(); as(++n < 60, 'Endlosschleife'); }
    const an = C.angriff(S, Object.fromEntries(gegner().map(p => [p, alle[p]])), K, st);
    if (an) {
      C.angriffsAusloeser(W.welt({ ...w, K }, S), me, an.angreifer); leer();
      const D = alle[an.ziel], welt = W.welt({ ...w, K }, S); C.antwort(D, K, D.stufe, w, an.angreifer); leer();
      const u = an.angreifer.filter(u => S.bf.some(c => c.u === u)); W.berechne(welt);
      const blocks = C.blocke(D, u.map(u => { const c = T.karte(S, u); return { c, w: C.werte(c, K) }; }), K, D.stufe, C.bedrohung(D, S, K));
      C.trick(welt, an.ziel, me, an.ziel, u, blocks); leer(); C.trick(welt, me, me, an.ziel, u, blocks); leer();
      C.kampf(S, D, u, blocks, K, alle, w); leer();
    }
    if (mitStapel) { for (let n = 0; C.naechsteFaehigkeit(S, K, st, w); n++) { leer(); as(n < 200, 'Fähigkeiten ohne Ende'); } C.endsegment(S, K, w); leer(); } else C.zugEnde(S, K, st, w);
    C.abwerfen(S, K);
    for (const p of gegner()) C.antwort(alle[p], K, alle[p].stufe, w); leer();
    W.aufraeumen(W.welt({ ...w, K }, S)); leer();
    // keine echte Karte geht verloren oder entsteht neu
    for (const p of ids) as.equal(ids.flatMap(q => ['lib', 'hand', 'bf', 'gy', 'ex', 'cz', 'st'].flatMap(z => alle[q][z])).filter(c => c.own === p && !c.marke).length, groesse[p], 'Kartenzahl');
  }
  return ids.filter(lebt).length <= 1;
}
let ende = 0, n = 0;
for (let i = 0; i < DECKS.length; i++) for (let j = 0; j < DECKS.length; j++) { n++; ende += partie([DECKS[i], DECKS[j]], [1 + (i + j) % 4, 1 + (j + 2) % 4]); }
for (let i = 0; i < 6; i++) { n++; ende += partie([0, 1, 2, i + 3].map(x => DECKS[x % DECKS.length]), [1, 2, 3, 4]); }
console.log(`${ende} von ${n} Partien zu Ende gespielt`); as(ende >= n * 0.9);
{ let ende = 0, n = 0; zaehl = {}; for (let i = 0; i < DECKS.length; i++) for (let j = i; j < DECKS.length; j++) { n++; ende += partie([DECKS[i], DECKS[j]], [1 + (i + j) % 4, 1 + (j + 2) % 4], true); }
  console.log(`${ende} von ${n} Partien über den Stapel, ${zaehl.zauber} Zauber, ${zaehl.faehig} Fähigkeiten`); as(ende >= n * 0.9 && zaehl.faehig > 50); }
console.log('Kartentexte in Ordnung');
