import as from 'node:assert';
import { listeLesen, csvSchreiben, deckText } from '../js/listen.js';
import { Namen, sicher } from '../js/namen.js';
const kk = '"Count","Tradelist Count","Name","Edition","Condition","Language","Foil","Tags","Last Modified","Collector Number","Alter","Proxy","Purchase Price"\n"3","0","Serra Angel","fdn","Near Mint","German","foil","a ""b"", c","2026-12-30 10:00:00","147","False","False",""\n"1","0","Fire // Ice","apc","Lightly Played","English","","","","128","False","False",""\n';
let r = listeLesen(kk); as.equal(r.zeilen.length, 2); as.deepEqual([r.zeilen[0].n, r.zeilen[0].set, r.zeilen[0].nr, r.zeilen[0].foil, r.zeilen[0].lang], [3, 'fdn', '147', true, 'de']);
r = listeLesen('Name;Set code;Collector number;Foil;Quantity;Scryfall ID\r\nShock;FDN;203;normal;4;abc\r\n'); as.deepEqual([r.zeilen[0].name, r.zeilen[0].n, r.zeilen[0].foil, r.zeilen[0].set], ['Shock', 4, false, 'fdn']);
r = listeLesen('Commander\n1 Lyra Dawnbringer\n\nDeck\n17 Plains\n4x Serra Angel (FDN) 147 *F*\n\nSideboard:\n2 Shock'); as.deepEqual(r.zeilen.map(z => [z.n, z.name, z.zone, z.set, z.nr, z.foil]), [[1, 'Lyra Dawnbringer', 'chef', '', '', false], [17, 'Plains', 'main', '', '', false], [4, 'Serra Angel', 'main', 'fdn', '147', true], [2, 'Shock', 'side', '', '', false]]);
const m = new Map([['x', { name: 'Fire // Ice', set: 'apc', nr: '128', lang: 'en' }]]); const csv = csvSchreiben([{ n: 2, id: 'x', foil: true }], m); as.equal(listeLesen(csv).zeilen[0].name, 'Fire // Ice'); as.equal(deckText([{ n: 2, id: 'x', zone: 'main' }], m), 'Deck\n2 Fire // Ice');
const N = new Namen(['Serra Angel', 'Shock', 'Shocking Grasp', 'Savannah Lions', 'Llanowar Elves', 'Opt', 'Dwynen\u2019s Elite', "Ajani's Pridemate", 'Lightning Strike', 'Lightning Helix', 'Fire // Ice']);
for (const [t, n] of [['Serra Ange1 3 @®', 'Serra Angel'], ['Shock e', 'Shock'], ['. Savannah Llons', 'Savannah Lions'], ['Ajanis Pridernate 1W', "Ajani's Pridemate"], ['Lightning Strlke', 'Lightning Strike'], ['Opt 0', 'Opt']]) { const f = N.finde(t); as.equal(f[0].name, n, t); as(sicher(f), t + JSON.stringify(f)); }
as(!sicher(N.finde('xq zzrt b'))); as.equal(N.beginnt('sav')[0], 'Savannah Lions');
console.log('Listen und Namen in Ordnung');
