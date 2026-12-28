/* =============================================================================
   CADDY-PRUEFUNG — IST DER RAT GUT, NICHT NUR RICHTIG GERECHNET?
   -----------------------------------------------------------------------------
   ANLASS 28.12.2026: 5.361 gruene Tests, und der Caddy zielte trotzdem in den
   Wald und legte auf offenen Bahnen vor. Gefunden hat es der Spieler.
   VIER TEILE:
     1 REGELN     node caddy-pruefung.js
                  fragt den Caddy von vielen Stellen aller Bahnen, in allen
                  Spielweisen, mit und ohne Wind. Verstoesse duerfen je Regel
                  nie mehr werden als in GRENZEN (nur senken!).
     2 TURNIER    node caddy-pruefung.js --turnier
                  der virtuelle Spieler (`caddy-spieler.js`, ohne App-Code)
                  spielt den Rat gegen einfache Strategien und sucht je Bahn
                  den besten Abschlag durch Ausprobieren.
     3 VERGLEICH  laeuft bei 1 mit: Was raet die Fassung anders als die
                  gemerkte in `caddy-stand.json`?  --merken schreibt sie neu.
     4 MUSTER     laeuft immer mit: `caddy-muster.json`, von Lars bestaetigt.
   SCHALTER: --platz Fehmarn · --laeufe 400 · --bericht datei.html ·
             --app ordner (andere index.html pruefen) · --echt (Abgleich mit
             den gespielten Runden) · --wind (Turnier bei 6,5 m/s aus West)
   ZUM EINSTELLEN: --setze "SPIELWEISE.safe.lie.rough=0.1;…" probiert Werte aus,
             ohne index.html anzufassen · --nur safe,bal spielt nur diese,
             ohne Abschlagssuche (eine Minute je Spielweise) · --same 5000
             nimmt andere Zufallsfolgen (Gegenprobe gegen Glueckstreffer).
   EXITCODE 0 nur, wenn keine Regel ueber ihrer Grenze liegt. Das Turnier hat
   eine eigene Grenze (TURNIER_GRENZE).
   ============================================================================= */
"use strict";
const fs=require("fs"),path=require("path"),cp=require("child_process"),os=require("os");
const arg=(n,v)=>{ const i=process.argv.indexOf("--"+n); return i<0?v:(process.argv[i+1]&&!process.argv[i+1].startsWith("--")?process.argv[i+1]:true); };
const HIER=__dirname, APP=path.resolve(String(arg("app",HIER))), MODI=["safe","bal","aggr"], LAB={safe:"sicher",bal:"normal",aggr:"offensiv"};
const WIND={temp:9,windMs:6.5,windDir:270,gustMs:11};

/* Verstoesse je 1.000 Fragen. NUR SENKEN. */
const GRENZEN={stumm:0, ziel:0.5, fremd:0.2, weit:6.5, baeume:30, stummel:0.5, rueckwaerts:0.2, uneinig:0, haltung:0.5, par3:0, umweg:0.5};
const REGEL={stumm:"keine Empfehlung", ziel:"Ziel in Wald, Wasser, Aus oder Bunker", fremd:"Ziel auf einer fremden Bahn (über 75 m neben der Spiellinie)", weit:"Schläger trägt nicht bis zum Ziel",
  baeume:"Linie mitten durch Bäume", stummel:"Vorlegen auf unter 25 m, obwohl das Grün erreichbar ist", rueckwaerts:"Schlag bringt nicht näher ans Grün",
  uneinig:"Karte und Caddy-Zeile nennen verschiedene Schläger", haltung:"offensiv kürzer als normal oder normal kürzer als sicher",
  par3:"Par 3 nicht direkt aufs Grün", umweg:"normal/offensiv planen einen Schlag mehr als nötig"};
const TURNIER_GRENZE=0.06;      // so viele Schlaege je Bahn darf „normal" im Schnitt hinter dem besten Abschlag liegen

/* ---------- App laden und befragen ---------- */
function app(){
  const alt=process.cwd(), log=console.log; process.chdir(APP); console.log=()=>{};
  const h=require(path.join(HIER,"runde-harness.js")); process.chdir(alt); console.log=log;
  h.sandbox.console={log(){},warn(){},error(){},info(){},debug(){}};
  h.sandbox.__d=fs.readFileSync(path.join(HIER,"trainingsdaten.json"),"utf8");
  h.R(`DB=JSON.parse(__d); ensureDefaults(DB);
  function __bahnen(){ return DB.courses.filter(c=>c.geo&&c.geo.holes).map(c=>{ const tee=c.tees.Gelb?"Gelb":Object.keys(c.tees)[0];
      return {name:c.name,tee,holes:activeHoles(c.name,tee,"18 Loch").map(x=>{ const hr=holeRef(c.geo,x.hole);
        return hr&&hr.tee&&hr.green?{hole:x.hole,par:x.par,len:x.len,tee:hr.tee,green:hr.green,line:hr.line}:null; }).filter(Boolean),
        features:(c.geo.features||[]).concat(c.geo.mine||[])}; }); }
  const __hs={};
  function __rat(name,tee,n,modus,p,wind){ DB.profile=DB.profile||{}; DB.profile.caddyMode=modus; WEATHER=wind||null;
    const hs=__hs[name]||(__hs[name]=activeHoles(name,tee,"18 Loch"));
    PLAY=Object.assign(playDefaults(),{active:true,course:name,tee,side:"18 Loch",holes:hs.map(x=>({...x})),idx:hs.findIndex(x=>x.hole===n),here:p});
    const ch=playAimChain(true); if(!ch||!ch.legs||!ch.legs.length) return null;
    const c=caddyFuerPunkt(p,false);
    return {zeile:c&&c.club||null, legs:ch.legs.map(l=>({club:l.club,dist:Math.round(l.dist),to:l.to}))}; }
  function __bag(){ return caddyClubs(null,true).map(c=>{ const s=STRAT.sigmaFor(c)||{}; return {name:c.name,carry:c.carry||c.dist,total:c.dist,sigL:s.sigL||9,sigD:s.sigD||8}; }); }
  "ok"`);
  if(typeof arg("setze",null)==="string"){ const e=h.R(arg("setze")+';"ok"'); if(e!=="ok") throw new Error("--setze: "+JSON.stringify(e)); }
  const rat=(P,n,m,p,w)=>{ h.sandbox.__a=[P.name,P.tee,n,m,p,w||null]; const r=h.R("__rat(...__a)"); if(r&&r.FEHLER) throw new Error(r.FEHLER); return r; };
  return {bahnen:h.G("__bahnen()"),bag:h.G("__bag()"),rat,version:h.G("APP_VERSION"),h};
}
const S=require("./caddy-spieler.js"), kurz=n=>String(n||"").replace(/\s+\d+(,\d+)?°.*$/,"");

/* ---------- 1 · Regeln ---------- */
function regeln(A,P){
  const z={fragen:0}, bsp=[]; Object.keys(GRENZEN).forEach(k=>z[k]=0);
  const reach=Math.max(...A.bag.filter(c=>!/driver|2 iron|driving/i.test(c.name)).map(c=>c.total));
  P.holes.forEach(h=>{ const b=S.bahn({...h,features:P.features});
    const L=b.linie, orte=[[0,0,"Abschlag"]]; let weg=0;
    for(let k=1;k<L.length;k++){ const u=L[k-1],v=L[k],l=Math.hypot(v[0]-u[0],v[1]-u[1]),ex=(v[0]-u[0])/l,ey=(v[1]-u[1])/l;
      for(let m=0;m<l;m+=45){ if(weg+m<70)continue; for(const q of [-25,0,25]) orte.push([u[0]+ex*m+ey*q,u[1]+ey*m-ex*q,"Bahn"]); } weg+=l; }
    orte.forEach(o=>{ const p=[o[0],o[1]],r0=b.rest(p),am=o[2]==="Abschlag",lg=b.lage(p[0],p[1]); if(r0<65||(!am&&(lg===4||b.aus(p[0],p[1]))))return;
      for(const w of [null,WIND]){ const nach={};
        for(const m of MODI){ z.fragen++; const melde=(k,t)=>{ z[k]++; if(bsp.length<3000)bsp.push([k,`${P.name} · Loch ${h.hole} · ${am?"Abschlag":Math.round(r0)+" m, "+S.NAME[lg]} · ${LAB[m]}${w?" · Wind":""}: ${t}`]); };
          const a=A.rat(P,h.hole,m,b.grad(p),w); if(!a||!a.zeile||!a.legs[0].club){ melde("stumm","—"); continue; }
          const e=a.legs[0],zi=b.xy(e.to),gr=b.rest(zi)<3,c=A.bag.find(x=>x.name===e.club),txt=a.legs.map(l=>kurz(l.club)+" "+l.dist).join(" → ");
          /* Ziel: eigenes Raster, mit den Nachbarn — ein halber Meter Baumrand zaehlt nicht. */
          const boese=q=>[3,4,5].indexOf(b.lage(q[0],q[1]))>=0||b.aus(q[0],q[1]);
          if(!gr&&boese(zi)&&[[3,0],[-3,0],[0,3],[0,-3]].filter(d=>boese([zi[0]+d[0],zi[1]+d[1]])).length>=3) melde("ziel",txt);
          { const z0=b.naechster(zi[0],zi[1])[0]; if(!gr&&z0>75&&z0>b.naechster(p[0],p[1])[0]-15) melde("fremd",Math.round(z0)+" m daneben, "+txt); }
          const lf=S.lageWerte(lg,am)[0], dx=(zi[0]-p[0])/(e.dist||1),dy=(zi[1]-p[1])/(e.dist||1), wl=w?6.5*dx:0;
          if(c&&e.dist>c.total*lf*(1+(wl<0?.014:.009)*wl)+18) melde("weit",txt);
          if(c&&e.dist>60){ let tief=0; const cc=Math.min(c.carry*lf,e.dist); for(let d=12;d<cc;d+=2){ const t=b.baum(p[0]+dx*d,p[1]+dy*d); if(t&&t[0]>4&&S.hoeheBei(c.carry*lf,d)<t[0]-3) tief++; } if(tief>=4) melde("baeume",txt); }
          if(!am&&!w&&a.legs.slice(0,-1).some((l,i)=>{ const v=i?b.xy(a.legs[i-1].to):p,k=A.bag.find(x=>x.name===l.club); return b.rest(b.xy(l.to))<25&&k&&b.rest(v)<=k.total*(i?S.lageWerte(b.lage(v[0],v[1]),false)[0]:lf); })) melde("stummel",txt);
          if(b.rest(zi)>r0-15&&!gr) melde("rueckwaerts",txt);
          if(kurz(a.zeile)!==kurz(e.club)) melde("uneinig",a.zeile+" / "+e.club);
          if(am&&h.par===3&&a.legs.length>1) melde("par3",txt);
          const noetig=r0<=reach*lf*0.97?1:Math.ceil((r0-(am?Math.max(...A.bag.map(x=>x.total)):0))/(reach*0.97))+(am?1:0);
          if(m!=="safe"&&!w&&a.legs.length>noetig+1) melde("umweg",txt);
          nach[m]=b.rest(zi); }
        if(am&&h.par>3&&nach.safe!=null&&nach.bal!=null&&nach.aggr!=null&&(nach.aggr>nach.bal+15||nach.bal>nach.safe+15)){ z.haltung++; bsp.push(["haltung",`${P.name} · Loch ${h.hole}${w?" · Wind":""}: Rest ${MODI.map(m=>LAB[m]+" "+Math.round(nach[m])).join(" / ")}`]); }
      } }); });
  return {z,bsp};
}

/* ---------- 3 · Stand merken und vergleichen ---------- */
function stand(A,P){ const o={}; P.holes.forEach(h=>{ const b=S.bahn({...h,features:P.features});
    const orte={T:[0,0]}, m=b.voraus([0,0],h.par>3?Math.max(130,b.rest([0,0])-240):1e9); if(h.par>3) orte.F=m;
    for(const ort in orte) for(const w of [null,WIND]) for(const mo of MODI){ const a=A.rat(P,h.hole,mo,b.grad(orte[ort]),w);
      o[[P.name,h.hole,ort,w?"W":"-",mo].join("|")]=a?a.legs.map(l=>{ const q=b.xy(l.to); return [kurz(l.club),l.dist,Math.round(q[0]),Math.round(q[1])]; }):null; } });
  return o; }
function anders(a,b){ if(!a||!b) return !!a!==!!b; const x=a[0],y=b[0]; return a.length!==b.length||x[0]!==y[0]||Math.hypot(x[2]-y[2],x[3]-y[3])>12; }

/* ---------- 2 · Turnier ---------- */
function turnier(A,P,laeufe,wind){
  const W=wind?WIND:null, wv=wind?[6.5,0]:null, aus=[], tee=A.bag, boden=A.bag.filter(c=>!/driver|2 iron|driving/i.test(c.name));
  P.holes.forEach(h=>{ const b=S.bahn({...h,features:P.features}), memo={};
    const passend=(p,lg)=>{ const d=b.rest(p),f=S.lageWerte(lg,false)[0]; return boden.reduce((a,c)=>Math.abs((c.carry+c.total)/2*f-d)<Math.abs((a.carry+a.total)/2*f-d)?c:a); };
    const caddy=m=>(p,nr,lg)=>{ const k=m+"|"+(nr===0?"T":Math.round(p[0]/11)+","+Math.round(p[1]/11)+","+lg);
      if(!(k in memo)){ const a=A.rat(P,h.hole,m,b.grad(p),W), e=a&&a.legs[0]; memo[k]=e&&e.club?{club:A.bag.find(c=>c.name===e.club)||passend(p,lg),ziel:b.xy(e.to)}:{club:passend(p,lg),ziel:b.gruen}; }
      return memo[k]; };
    /* Einfache Spieler: immer der Spiellinie nach */
    const linie=(erster,rest)=>(p,nr,lg)=>{ const c0=nr===0&&h.par>3?erster:null,d=b.rest(p),f=S.lageWerte(lg,nr===0)[0];
      const max=rest.total*f; if(!c0&&d<=max+5) return {club:passend(p,nr===0?1:lg),ziel:b.gruen};
      const c=c0||rest; return {club:c,ziel:d<c.total*f?b.gruen:b.voraus(p,c.total*f)}; };
    const laengster=l=>l.reduce((a,c)=>c.total>a.total?c:a), e6=boden.find(c=>/^6/.test(c.name))||boden[Math.floor(boden.length/2)];
    const str={safe:caddy("safe"),bal:caddy("bal"),aggr:caddy("aggr"),lang:linie(laengster(tee),laengster(boden)),kurz:linie(e6,e6)};
    const NUR=typeof arg("nur",null)==="string"?arg("nur").split(","):null, s0=+arg("same",0);
    const N=laeufe, erg={}; for(const s in str){ if(NUR&&NUR.indexOf(s)<0) continue; const v=[]; for(let i=0;i<N;i++) v.push(S.spiele(b,str[s],s0+i+1,wv)); erg[s]=v; }
    const mw=v=>v.reduce((a,x)=>a+x.n,0)/v.length, r={platz:P.name,hole:h.hole,par:h.par,len:Math.round(b.rest([0,0]))};
    for(const s in erg){ const v=erg[s]; r[s]={m:mw(v),dbl:v.filter(x=>x.n>=h.par+2).length/N,straf:v.reduce((a,x)=>a+x.straf,0)/N,putts:v.reduce((a,x)=>a+x.putts,0)/N}; }
    if(NUR){ aus.push(r); return; }
    /* Bester Abschlag durch Ausprobieren: danach spielen alle wie „normal". Auswahl und Wertung mit VERSCHIEDENEN Samen, sonst gewinnt das Glueck. */
    const erst=memo["bal|T"], nz=[Math.max(120,Math.floor(N*0.3)),N*2];
    const teste=(c,ziel,n,s0)=>{ let s=0; const v=[]; for(let i=0;i<n;i++){ const q=S.spiele(b,(p,nr,lg)=>nr===0?{club:c,ziel}:str.bal(p,nr,lg),s0+i,wv).n; s+=q; v.push(q); } teste.v=v; return s/n; };
    const kand=[]; const L0=h.par>3?tee.filter(c=>c.total>=118).slice(0,9):tee.filter(c=>Math.abs(c.total-r.len)<=22);
    L0.forEach(c=>{ const w=h.par>3?b.voraus([0,0],Math.min(c.total,r.len)):b.gruen, br=Math.atan2(w[0],w[1]), d=Math.min(c.total,Math.hypot(w[0],w[1]));
      for(let g=-12;g<=12;g+=4){ const t=br+g*Math.PI/180; kand.push({c,ziel:[Math.sin(t)*d,Math.cos(t)*d]}); } });
    kand.forEach(k=>k.w=teste(k.c,k.ziel,nz[0],50001)); kand.sort((a,c)=>a.w-c.w);
    const fin=kand.slice(0,4).map(k=>({...k,w:teste(k.c,k.ziel,nz[1],90001)})).sort((a,c)=>a.w-c.w);
    const eig=teste(erst.club,erst.ziel,nz[1],90001);
    /* Und noch einmal frisch, nur fuer die beiden Besten */
    const ende=teste(fin[0].c,fin[0].ziel,nz[1],200001), v1=teste.v, eig2=teste(erst.club,erst.ziel,nz[1],200001), v2=teste.v;
    { const n=v1.length,m=eig2-ende; r.fehler=Math.sqrt(v1.reduce((a,x,i)=>a+(v2[i]-x-m)**2,0)/n/n); }
    r.caddyTee=[kurz(erst.club.name),Math.round(erst.ziel[0]),Math.round(erst.ziel[1])]; r.best=[kurz(fin[0].c.name),Math.round(fin[0].ziel[0]),Math.round(fin[0].ziel[1])];
    r.verschenkt=(eig-fin[0].w)<=0?Math.min(0,eig2-ende):eig2-ende; aus.push(r); });
  return aus;
}

/* ---------- 4 · Musterloesungen ----------
   Von Lars bestaetigte Abschlaege (`caddy-muster.json`), Spielweise normal, ohne
   Wind. Erfuellt, wenn der Caddy hoechstens 25 m neben den bestaetigten Punkt
   zielt — ein Schlaeger mehr oder weniger ist damit in Ordnung. */
const MUSTER_GRENZE=5;      // so viele duerfen hoechstens verfehlt werden. NUR SENKEN.
function muster(A){ return JSON.parse(fs.readFileSync(path.join(HIER,"caddy-muster.json"),"utf8")).muster.map(m=>{
    const P=A.bahnen.find(p=>p.name===m.platz),h=P&&P.holes.find(x=>x.hole===m.hole); if(!h) return {m,ab:999,txt:"Bahn fehlt"};
    const b=S.bahn({...h,features:[]}),a=A.rat(P,m.hole,"bal",b.grad([0,0]),null),z=a?b.xy(a.legs[0].to):[0,0];
    return {m,ab:Math.hypot(z[0]-m.ziel[0],z[1]-m.ziel[1]),txt:a?kurz(a.legs[0].club)+" ["+z.map(Math.round)+"]":"—"}; }); }

/* ---------- Arbeit auf die Kerne verteilen ---------- */
if(process.send){ const A=app(); const tu=j=>{ const P=A.bahnen.find(p=>p.name===j.platz), Q={...P,holes:P.holes.filter(h=>j.holes.indexOf(h.hole)>=0)};
    return j.art==="regeln"?regeln(A,Q):j.art==="stand"?stand(A,Q):turnier(A,Q,j.laeufe,j.wind); };
  process.on("message",j=>{ try{ process.send({id:j.id,r:tu(j)}); }catch(e){ process.send({id:j.id,fehler:e.stack}); } }); process.send({bereit:1});
} else haupt().catch(e=>{ console.error(e); process.exit(2); });

function verteile(jobs){ return new Promise((ja,nein)=>{ const n=Math.max(1,Math.min(os.cpus().length,jobs.length)),out=[]; let k=0,fertig=0;
    for(let i=0;i<n;i++){ const c=cp.fork(__filename,process.argv.slice(2),{stdio:["ignore","ignore","inherit","ipc"]});
      const los=()=>{ if(k<jobs.length){ const id=k++; c.send({...jobs[id],id}); } else c.kill(); };
      c.on("message",m=>{ if(m.bereit) return los(); if(m.fehler){ nein(new Error(m.fehler)); return; } out[m.id]=m.r; if(++fertig===jobs.length) ja(out); los(); }); } }); }

async function haupt(){
  const A=app(), nur=arg("platz",null), PL=A.bahnen.filter(p=>!nur||p.name.toLowerCase().includes(String(nur).toLowerCase()));
  const jobs=(art,x)=>PL.flatMap(p=>[0,1,2,3,4,5].map(i=>({art,platz:p.name,holes:p.holes.map(h=>h.hole).filter((_,k)=>k%6===i),...x})));
  const t0=Date.now(), dauer=()=>Math.round((Date.now()-t0)/1000)+" s"; let rot=0;
  console.log(`Caddy-Prüfung · App ${A.version} · ${PL.length} Plätze`);
  const bericht={version:A.version,wann:new Date().toISOString()};

  if(!arg("turnier",false)&&!arg("echt",false)){
    if(!arg("merken",false)){
      const R=await verteile(jobs("regeln")), z={}; const bsp=R.flatMap(r=>r.bsp); R.forEach(r=>Object.keys(r.z).forEach(k=>z[k]=(z[k]||0)+r.z[k]));
      console.log(`\n── 1 · Regeln (${z.fragen} Fragen, ${dauer()})`);
      Object.keys(GRENZEN).forEach(k=>{ const q=z[k]/z.fragen*1000, schlecht=q>GRENZEN[k]; if(schlecht)rot++;
        console.log(`  ${schlecht?"✗":"✓"} ${REGEL[k]}: ${z[k]} (${q.toFixed(1)} von 1.000, erlaubt ${GRENZEN[k]})`);
        const b=bsp.filter(x=>x[0]===k); if(b.length&&(schlecht||arg("alles",false))) b.filter((_,i)=>i%Math.ceil(b.length/6)===0).forEach(x=>console.log("      "+x[1])); });
      bericht.regeln={z,bsp};
    }
    const neu=Object.assign({},...await verteile(jobs("stand"))), datei=path.join(HIER,"caddy-stand.json");
    if(arg("merken",false)){ const alt=fs.existsSync(datei)?JSON.parse(fs.readFileSync(datei,"utf8")):{rat:{}};
      fs.writeFileSync(datei,JSON.stringify({version:A.version,rat:Object.assign(nur?alt.rat:{},neu)}).replace(/\],"/g,'],\n"')+"\n"); console.log("Stand gemerkt: "+Object.keys(neu).length+" Empfehlungen"); }
    else if(fs.existsSync(datei)){ const alt=JSON.parse(fs.readFileSync(datei,"utf8")), d=Object.keys(neu).filter(k=>anders(alt.rat[k],neu[k]));
      console.log(`\n── 3 · Vergleich mit Fassung ${alt.version}: ${d.length} von ${Object.keys(neu).length} Empfehlungen anders`);
      const t=a=>a?a.map(l=>l[0]+" "+l[1]).join(" → "):"—"; d.slice(0,arg("alles",false)?1e9:12).forEach(k=>{ const q=k.split("|"); console.log(`  ${q[0]} · Loch ${q[1]} · ${q[2]==="T"?"Abschlag":"2. Schlag"}${q[3]==="W"?" · Wind":""} · ${LAB[q[4]]}\n      vorher  ${t(alt.rat[k])}\n      jetzt   ${t(neu[k])}`); });
      if(d.length>12&&!arg("alles",false)) console.log("  … alle mit --alles oder --bericht datei.html"); bericht.vergleich={version:alt.version,liste:d.map(k=>[k,alt.rat[k],neu[k]])}; }
  }

  if(!arg("merken",false)&&!nur){ const M=muster(A), ver=M.filter(x=>x.ab>25), schlecht=ver.length>MUSTER_GRENZE; if(schlecht)rot++;
    console.log(`\n── 4 · Musterlösungen: ${M.length-ver.length} von ${M.length} getroffen ${schlecht?"✗":"✓"} (höchstens ${MUSTER_GRENZE} verfehlt)`);
    if(!arg("nur",false)||arg("alles",false)) ver.forEach(x=>console.log(`  ${x.m.nr}. ${x.m.platz} · Loch ${x.m.hole}: Muster ${x.m.club} [${x.m.ziel}] · Caddy ${x.txt}, ${Math.round(x.ab)} m daneben`)); }

  if(arg("turnier",false)||arg("echt",false)){
    const N=+arg("laeufe",400), T=(await verteile(jobs("turnier",{laeufe:N,wind:!!arg("wind",false)}))).flat();
    const NM={safe:"Caddy sicher",bal:"Caddy normal",aggr:"Caddy offensiv",lang:"immer lang",kurz:"immer Eisen 6"}, mw=(l,f)=>l.reduce((a,x)=>a+f(x),0)/l.length;
    console.log(`\n── 2 · Turnier (${T.length} Bahnen × ${N} Runden${arg("wind",false)?", Wind 6,5 m/s aus West":""}, ${dauer()})\n  je 18 Löcher           Schläge ü. Par   Doppelbogey+   Strafen   Putts`);
    for(const s in NM) if(T[0][s]) console.log(`  ${NM[s].padEnd(22)} ${("+"+(18*mw(T,x=>x[s].m-x.par)).toFixed(2)).padStart(8)} ${(18*mw(T,x=>x[s].dbl)).toFixed(2).padStart(14)} ${(18*mw(T,x=>x[s].straf)).toFixed(2).padStart(11)} ${(18*mw(T,x=>x[s].putts)).toFixed(1).padStart(8)}`);
    if(typeof arg("daten",null)==="string") fs.writeFileSync(arg("daten"),JSON.stringify({...bericht,turnier:T}));
    if(arg("nur",false)){ console.log("  (Teillauf, keine Bewertung)"); process.exit(0); }
    const P45=T.filter(x=>x.par>3), v=mw(T,x=>Math.max(0,x.verschenkt)), schlecht=v>TURNIER_GRENZE; if(schlecht)rot++;
    console.log(`\n  ${schlecht?"✗":"✓"} Abschlag „normal" gegen den besten ausprobierten: ${v.toFixed(3)} Schläge je Bahn verschenkt (erlaubt ${TURNIER_GRENZE}); Par 4/5 ${mw(P45,x=>Math.max(0,x.verschenkt)).toFixed(3)}`);
    { const so=k=>18*mw(T,x=>x[k].m-x.par), vor=Math.min(so("lang"),so("kurz"))-so("bal"); if(vor<=0&&!nur)rot++;
      console.log(`  ${vor>0?"✓":"✗"} Caddy „normal" gegen die beste einfache Regel: ${vor>0?"spart":"kostet"} ${Math.abs(vor).toFixed(1)} Schläge je Runde`); }
    console.log("  Die strittigsten Abschläge:"); T.slice().sort((a,b)=>b.verschenkt-a.verschenkt).slice(0,15).forEach(x=>console.log(`    ${x.verschenkt.toFixed(2)} ±${x.fehler.toFixed(2)}  ${x.platz} · Loch ${x.hole} (Par ${x.par}, ${x.len} m): Caddy ${x.caddyTee[0]} [${x.caddyTee.slice(1)}] · besser ${x.best[0]} [${x.best.slice(1)}]`));
    bericht.turnier=T;
    if(arg("echt",false)){ const db=JSON.parse(fs.readFileSync(path.join(HIER,"trainingsdaten.json"),"utf8")); console.log("\n── Echtheitsprobe: gespielt gegen simuliert (über Par je Loch)");
      PL.forEach(p=>{ const e=db.rounds.filter(r=>r.course===p.name).flatMap(r=>r.holes).filter(h=>h.score&&h.par); if(e.length<40) return; const t=T.filter(x=>x.platz===p.name);
        for(const par of [3,4,5,0]){ const E=e.filter(h=>!par||+h.par===par),X=t.filter(x=>!par||x.par===par), g=E.filter(h=>h.putts!=null); if(!E.length)continue;
          console.log(`  ${p.name.slice(-9)} ${par?"Par "+par:"alle "}: gespielt +${mw(E,h=>h.score-h.par).toFixed(2)} (${E.length} Löcher, ${mw(g,h=>+h.putts).toFixed(2)} Putts, ${(100*mw(E,h=>h.score>=+h.par+2?1:0)).toFixed(0)} % Doppelbogey+) · simuliert +${mw(X,x=>x.bal.m-x.par).toFixed(2)} (${mw(X,x=>x.bal.putts).toFixed(2)} Putts, ${(100*mw(X,x=>x.bal.dbl)).toFixed(0)} %)`); } }); }
  }
  if(typeof arg("daten",null)==="string") fs.writeFileSync(arg("daten"),JSON.stringify(bericht));
  if(typeof arg("bericht",null)==="string"){ fs.writeFileSync(arg("bericht"),require("./caddy-bericht.js")(bericht,PL,S)); console.log("Bericht: "+arg("bericht")); }
  console.log(`\n${rot?"✗ "+rot+" Grenze(n) überschritten":"✓ alles in den Grenzen"} · ${dauer()}`); process.exit(rot?1:0);
}
