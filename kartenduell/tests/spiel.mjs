import {serve,kontext,seite,start,fragen} from './basis.mjs';import as from 'assert';import {createRequire} from 'module';const {PeerServer}=createRequire('/root/np/')('peer');
PeerServer({port:9100,path:'/',host:'127.0.0.1'});serve(8300);const U='http://localhost:8300/kartenduell/';const b=await start(['--disable-features=WebRtcHideLocalIpsWithMdns']);const S=n=>`/root/e2e/${n}.png`;
const a=await kontext(b),g=await kontext(b),p=await seite(a,'A',U),q=await seite(g,'B',U);
const ueber=async(x,n)=>{const o=await x.evaluate(()=>[document.documentElement.scrollWidth>innerWidth,document.querySelector('#seite').scrollWidth>document.querySelector('#seite').clientWidth]);if(o.includes(true))console.log('ÜBERLAUF',n,o)};
const imp=async(x,t,name)=>{await x.click('[data-a=importAuf]');await x.fill('#wText',t);await x.click('[data-b=text]');await x.waitForSelector('#wZiel');await x.fill('#wName',name);await x.screenshot({path:S('import')});await x.click('[data-b=ok]')};
p.setDefaultTimeout(9000);q.setDefaultTimeout(9000);await p.screenshot({path:S('scan')});await imp(p,'Commander\n1 Lyra Dawnbringer\n\nDeck\n20 Plains\n4 Serra Angel (FDN) 147\n8 Savannah Lions\n3 Pacifism\n4 Quatschkarte','Engel');await p.waitForSelector('.kurve');await p.screenshot({path:S('deck')});await ueber(p,'deck');
// CSV aus der Kartenkiste
await p.click('#leiste [data-s=sammlung]');await p.setInputFiles('#datei',{name:'kartenkiste-2026-12-30.csv',mimeType:'text/csv',buffer:Buffer.from('"Count","Tradelist Count","Name","Edition","Condition","Language","Foil","Tags","Last Modified","Collector Number","Alter","Proxy","Purchase Price"\n"2","0","Serra Angel","dom","Near Mint","German","foil","","","33","False","False",""\n"3","0","Shock","fdn","Near Mint","English","","","","203","False","False",""\n')});
await p.waitForSelector('#wZiel');as.equal(await p.inputValue('#wZiel'),'sammlung');await p.click('[data-b=ok]');await p.waitForSelector('.gitter button');const w=await p.textContent('.wert');console.log('Sammlung',w);as(w.includes('6,90'));await p.screenshot({path:S('sammlung')});await ueber(p,'sammlung');
await p.click('.gitter button');await p.click('[data-b=druck]');await p.waitForSelector('[data-b=w]');as.equal(await p.locator('[data-b=w]').count(),2);await p.keyboard.press('Escape');
const d=p.waitForEvent('download');await p.click('[data-a=csvRaus]');console.log((await d).suggestedFilename());
await imp(q,'20 Mountain\n20 Shock\n4 Savannah Lions','Rot').catch(async()=>{});await q.waitForSelector('.kurve');
await p.click('#leiste [data-s=spielen]');await p.fill('#spName','Klaas');await p.click('[data-a=eroeffnen]');await p.waitForSelector('.code');const code=await p.textContent('.code');
await q.goto('about:blank');await q.goto(U+'#'+code);await q.waitForSelector('#spCode');as.equal(await q.inputValue('#spCode'),code);await q.fill('#spName','Gast<b>');await q.screenshot({path:S('beitreten')});await q.click('[data-a=beitreten]');
await p.waitForSelector('[data-a=los]:not([disabled])',{timeout:15000});await p.screenshot({path:S('lobby')});await p.selectOption('#spLeben','40');await p.click('[data-a=los]');
await p.waitForSelector('#blatt[open]');await p.screenshot({path:S('hand')});await q.waitForSelector('#blatt[open]');await p.click('[data-b=zu]');await q.click('[data-b=zu]');
await p.waitForFunction(()=>document.querySelector('.kopf .leb')?.textContent==='40');
const aus=async(x,n)=>{for(let i=0;i<n;i++){await x.waitForTimeout(60);const l=await x.locator('.hand .k').count();if(!l)break;await x.locator('.hand .k').first().click();const k=x.locator('#blatt button.haupt').first();await k.click()}};
await aus(p,6);await aus(q,4);await p.waitForTimeout(600);
const zug=async()=>{const x=await p.locator('[data-a=zugEnde]:not([disabled])').count()?p:q;await x.click('[data-a=zugEnde]');await p.waitForTimeout(400)};await zug();await zug();
await p.locator('.brett:not(.geg) .k').first().click();await p.waitForTimeout(300);as.equal(await p.locator('.brett:not(.geg) .k.t').count(),1);as.equal(await q.locator('.geg .k.t').count(),1);
// lange drücken -> Marke
const lang=async(x,sel)=>{const r=await x.locator(sel).first().boundingBox();await x.mouse.move(r.x+r.width/2,r.y+r.height/2);await x.mouse.down();await x.waitForTimeout(550);await x.mouse.up();await x.waitForSelector('#blatt[open]')};
await lang(p,'.brett:not(.geg) .k');await p.screenshot({path:S('karte')});await p.click('[data-k=plus][data-d="1"]');await p.click('[data-k=plus][data-d="1"]');await p.mouse.click(195,20);await q.waitForFunction(()=>document.querySelector('.geg .mk .p')?.textContent==='+2/+2');
// Kontrolle abgeben und zurück
const vor=await q.locator('.brett:not(.geg) .k').count();await lang(p,'.brett:not(.geg) .k');await p.click('[data-b=geben]');await q.waitForFunction(n=>document.querySelectorAll('.brett:not(.geg) .k').length===n,vor+1);
const mp=(await p.locator('.hand .k, .brett:not(.geg) .k').first().getAttribute('data-u')).split('-')[0];const u=await q.locator(`.brett:not(.geg) .k[data-u^="${mp}-"]`).first().getAttribute('data-u');await lang(q,`.brett:not(.geg) .k[data-u="${u}"]`);await q.click('[data-b=gy]');await p.waitForFunction(()=>document.querySelector('[data-z=gy] span').textContent==='1');
// Spielstein, Leben, Bibliothek
await p.click('[data-a=steine]');await p.waitForTimeout(900);await p.screenshot({path:S('steine')});await p.click('#blatt [data-b=eigen]');await p.click('[data-a=leben]');await p.click('[data-d="-5"]');await p.click('[data-k][data-d="1"] >> nth=1');await p.screenshot({path:S('leben')});await p.click('[data-b=zu]');await q.waitForFunction(()=>document.querySelector('.kopf .leb').textContent==='34');
await p.click('[data-a=bib]');await p.fill('#wN','3');await p.click('[data-b=oben]');as.equal(await p.locator('#blatt [data-b=k]').count(),3);await p.click('#blatt [data-b=k]');await p.click('[data-b=unten]');as.equal(await p.locator('#blatt [data-b=k]').count(),3);await p.click('[data-b=zu]');
await p.screenshot({path:S('tischA')});await q.screenshot({path:S('tischB')});await ueber(p,'tisch');
const html=await p.evaluate(()=>document.querySelector('.kopf').innerHTML);as(!html.includes('<b>'),'Name nicht maskiert');
// Gast lädt neu: Partie geht weiter
const hv=await q.locator('.hand .k').count();await q.reload();await q.waitForSelector('#tisch .k');as.equal(await q.locator('.hand .k').count(),hv);await q.waitForFunction(()=>!document.querySelector('.mitte .schlecht')&&document.querySelectorAll('.geg .k').length>2,null,{timeout:20000});console.log('Gast neu geladen, weiter');
// Gastgeber lädt neu
await p.reload();await p.waitForSelector('#tisch .k');await p.waitForFunction(()=>!document.querySelector('.kopf .aus'),null,{timeout:20000});console.log('Gastgeber neu geladen, weiter');
await p.click('[data-a=leben]');await p.click('[data-d="-1"][data-b=l]');await p.click('[data-b=zu]');await q.waitForFunction(()=>document.querySelector('.kopf .leb').textContent==='33',null,{timeout:10000});
let eng=0;for(let i=1;i<fragen.length;i++)if(fragen[i][0]-fragen[i-1][0]<480)eng++;console.log('Fragen',fragen.length,'zu dicht (zwei Handys zusammen)',eng);console.log('FERTIG Fehler',p.fehler.length+q.fehler.length);await b.close();process.exit();
