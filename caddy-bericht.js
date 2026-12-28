/* Bericht der Caddy-Pruefung als eine HTML-Seite mit Lochkarten.
   Aufruf nur ueber `node caddy-pruefung.js --bericht datei.html`. */
"use strict";
const esc=s=>String(s).replace(/[&<>"']/g,c=>"&#"+c.charCodeAt(0)+";"), de=(x,n=2)=>x.toFixed(n).replace(".",",").replace("-","−");
const LAB={safe:"sicher",bal:"normal",aggr:"offensiv"};
/* Karte: Abschlag unten, Gruen oben. `pfade`: [{farbe,punkte:[[x,y]…],text,strich}] in Metern ab Abschlag. */
function karte(S,P,h,pfade){
  const b=S.bahn({...h,features:P.features}),g=b.gruen,D=Math.hypot(g[0],g[1])||1,ux=g[0]/D,uy=g[1]/D;
  const um=p=>[p[0]*uy-p[1]*ux,-(p[0]*ux+p[1]*uy)], alle=b.linie.concat(...pfade.map(p=>p.punkte)).map(um);
  const x0=Math.min(...alle.map(p=>p[0]))-38,x1=Math.max(...alle.map(p=>p[0]))+38,y0=Math.min(...alle.map(p=>p[1]))-24,y1=Math.max(...alle.map(p=>p[1]))+22;
  const r=q=>q.map(p=>p[0].toFixed(0)+" "+p[1].toFixed(0)).join("L"), F={rough:0,highrough:1,fairway:2,tee:2,wood:3,scrub:3,water:4,penalty:4,bunker:5,green:6}, lagen=[[],[],[],[],[],[],[]], linien=[];
  P.features.forEach(f=>{ if(Array.isArray(f.nur)&&f.nur.length&&f.nur.indexOf(h.hole)<0)return; const q=(f.ring||f.line||(f.pt&&[f.pt])||[]).map(p=>um(b.xy(p))); if(!q.length)return;
    const X=q.map(p=>p[0]),Y=q.map(p=>p[1]); if(Math.max(...X)<x0||Math.min(...X)>x1||Math.max(...Y)<y0||Math.min(...Y)>y1)return;
    if(f.ring&&F[f.kind]!=null) lagen[F[f.kind]].push("M"+r(q)+"Z"); else if(f.pt&&f.kind==="tree") lagen[3].push(`M${(q[0][0]-3).toFixed(0)} ${q[0][1].toFixed(0)}a3 3 0 1 0 6 0a3 3 0 1 0-6 0`);
    else if(f.line&&f.line.length>1){ if(f.kind==="ob")linien.push(`<path d="M${r(q)}" class="ob"/>`); else if(/treerow|hedge/.test(f.kind))linien.push(`<path d="M${r(q)}" class="hk"/>`); else if(/water|penalty/.test(f.kind))linien.push(`<path d="M${r(q)}" class="wl"/>`); } });
  const pf=pfade.map(p=>{ const q=p.punkte.map(um),e=q[Math.min(1,q.length-1)],links=e[0]>(x0+x1)/2;
    return `<path d="M${r(q)}" style="stroke:var(--${p.farbe})" class="pf"${p.strich?' stroke-dasharray="7 5"':""}/>`+q.slice(1).map(u=>`<circle cx="${u[0].toFixed(0)}" cy="${u[1].toFixed(0)}" r="5" style="fill:var(--${p.farbe})"/>`).join("")+
      `<text x="${(e[0]+(links?-9:9)).toFixed(0)}" y="${(e[1]+(p.strich?13:-3)).toFixed(0)}" text-anchor="${links?"end":"start"}" style="fill:var(--${p.farbe})">${esc(p.text)}</text>`; }).join("");
  return `<svg viewBox="${x0.toFixed(0)} ${y0.toFixed(0)} ${(x1-x0).toFixed(0)} ${(y1-y0).toFixed(0)}" role="img" aria-label="Karte ${esc(P.name)} Loch ${h.hole}">${lagen.map((l,i)=>l.length?`<path d="${l.join("")}" class="l${i}"/>`:"").join("")}${linien.join("")}${pf}</svg>`;
}
module.exports=function(B,PL,S){
  const finde=(n,l)=>{ const P=PL.find(p=>p.name===n); return [P,P&&P.holes.find(h=>h.hole===+l)]; }, T=B.turnier, teile=[];
  if(T){ const m=(f,l=T)=>l.reduce((a,x)=>a+f(x),0)/l.length, R=[["safe","Caddy, sicher"],["bal","Caddy, normal"],["aggr","Caddy, offensiv"],["lang","Immer der längste Schläger"],["kurz","Immer Eisen 6"]].map(([k,n])=>({n,c:k.length<5&&/safe|bal|aggr/.test(k),s:18*m(x=>x[k].m-x.par),d:18*m(x=>x[k].dbl),p:18*m(x=>x[k].straf)})), mx=Math.max(...R.map(r=>r.s));
    teile.push(`<section><h2>Schläge über Par je Runde</h2><p>Der virtuelle Lars spielt jede Bahn hundertfach, jedes Mal mit denselben guten und schlechten Schlägen.</p><div class="bars">${R.map(r=>`<div><b>${r.n}</b><i style="width:${(r.s/mx*100).toFixed(1)}%"${r.c?' class="c"':""}></i><span>+${de(r.s,1)}</span><small>${de(r.d,1)} Doppelbogeys oder schlechter, ${de(r.p,1)} Strafen</small></div>`).join("")}</div></section>`);
    const st=T.filter(x=>x.verschenkt>2.5*x.fehler&&x.verschenkt>=0.08&&(x.caddyTee[0]!==x.best[0]||Math.hypot(x.caddyTee[1]-x.best[1],x.caddyTee[2]-x.best[2])>10)).sort((a,b)=>b.verschenkt-a.verschenkt).slice(0,18);
    teile.push(`<section><h2>${st.length} strittige Abschläge</h2><p>Hier fand das Ausprobieren einen besseren Abschlag als die Spielweise „normal“. Rot gestrichelt ist der Rat des Caddys, blau der bessere Versuch.</p><div class="kt">${st.map((x,i)=>{ const [P,h]=finde(x.platz,x.hole);
      return `<article><h3>${i+1}. ${esc(x.platz)}, Loch ${x.hole}</h3><p>Par ${x.par}, ${x.len} m. Caddy <b class="r">${esc(x.caddyTee[0])}</b>, besser <b class="b">${esc(x.best[0])}</b>: ${de(x.verschenkt)} Schläge (±${de(x.fehler)}).</p>${karte(S,P,h,[{farbe:"r",strich:1,text:x.caddyTee[0],punkte:[[0,0],x.caddyTee.slice(1)]},{farbe:"b",text:x.best[0],punkte:[[0,0],x.best.slice(1)]}])}</article>`; }).join("")}</div></section>`); }
  if(B.regeln){ const z=B.regeln.z; teile.push(`<section><h2>Regeln</h2><p>${z.fragen} Fragen an den Caddy.</p><ul>${B.regeln.bsp.slice(0,40).map(b=>`<li>${esc(b[1])}</li>`).join("")||"<li>Keine Auffälligkeit</li>"}</ul></section>`); }
  if(B.vergleich){ const g={}; B.vergleich.liste.forEach(([k,a,n])=>{ const q=k.split("|"); (g[q[0]+"|"+q[1]]=g[q[0]+"|"+q[1]]||[]).push([q,a,n]); });
    const t=a=>a?a.map(l=>l[0]+" "+l[1]).join(" → "):"keine Empfehlung";
    teile.push(`<section><h2>Anders als in Fassung ${esc(B.vergleich.version)}: ${B.vergleich.liste.length}</h2><p>Rot gestrichelt vorher, blau jetzt.</p><div class="kt">${Object.values(g).slice(0,80).map(l=>{ const q=l[0][0],[P,h]=finde(q[0],q[1]), v=l.find(x=>x[0][2]==="T"&&x[1]&&x[2]);
      return `<article><h3>${esc(q[0])}, Loch ${q[1]}</h3>${l.map(([k,a,n])=>`<p><b>${LAB[k[4]]}${k[2]==="F"?", 2. Schlag":""}${k[3]==="W"?", Wind":""}</b><br><span class="r">${esc(t(a))}</span><br><span class="b">${esc(t(n))}</span></p>`).join("")}${v?karte(S,P,h,[{farbe:"r",strich:1,text:v[1][0][0],punkte:[[0,0]].concat(v[1].map(x=>x.slice(2)))},{farbe:"b",text:v[2][0][0],punkte:[[0,0]].concat(v[2].map(x=>x.slice(2)))}]):""}</article>`; }).join("")}</div></section>`); }
  return `<!DOCTYPE html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Caddy-Prüfung</title><meta name="claude:search" content="Prüfbericht für einen Golf-Caddy: Balken mit Schlägen über Par je Strategie und Lochkarten, die den Rat des Caddys mit einer besseren Alternative vergleichen."><style>
:root{color-scheme:light dark;--bg:light-dark(#fff,#0d1a12);--ink:light-dark(#10241a,#eaf3ec);--mut:light-dark(#4d6256,#a9bcb0);--feld:light-dark(#e3f0dc,#16281c);--r:light-dark(#c4122f,#ff7d8c);--b:light-dark(#0b3fc4,#9dc0ff)}
:root[data-theme=light]{color-scheme:light}:root[data-theme=dark]{color-scheme:dark}*{box-sizing:border-box;min-width:0}
body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.5 system-ui,sans-serif}header{background:#0f4d2a;color:#fff;padding:36px max(5vw,16px)}h1{font-size:clamp(32px,6vw,48px);line-height:1.05;margin:0 0 10px;max-width:22ch}header p{margin:0;max-width:60ch}
section{padding:32px max(5vw,16px)}h2{font-size:26px;line-height:1.15;margin:0 0 6px}section>p{margin:0 0 18px;color:var(--mut);max-width:65ch}h3{font-size:17px;margin:0 0 4px}
.bars>div{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:2px 10px;margin-bottom:14px}.bars b,.bars small{grid-column:1/-1}.bars i{height:22px;background:light-dark(#b9c4bc,#53675a)}.bars i.c{background:light-dark(#1c8a4b,#4fc47e)}.bars small{color:var(--mut);font-size:14px}
.kt{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,290px),1fr));gap:18px}article{background:var(--feld);padding:14px;border-radius:10px}article p{margin:0 0 10px;font-size:15px}svg{display:block;width:100%;max-height:560px;background:#a9b97c;border-radius:6px}
.r{color:var(--r)}.b{color:var(--b)}svg{--r:#b3001f;--b:#0a2fa0}.l0{fill:#a9b97c}.l1{fill:#8c9a55}.l2{fill:#8fd06f}.l3{fill:#2f5d34}.l4{fill:#5b9be0}.l5{fill:#f0dfa0}.l6{fill:#35a350}.ob{stroke:#fff;stroke-width:2.5;fill:none;stroke-dasharray:3 4}.hk{stroke:#2f5d34;stroke-width:5;fill:none}.wl{stroke:#5b9be0;stroke-width:3;fill:none}.pf{fill:none;stroke-width:3.5}svg text{font:700 14px system-ui;paint-order:stroke;stroke:#fff;stroke-width:4px}
</style></head><body><header><h1>${T?titel(T):"Prüfung des Caddys"}</h1><p>App ${esc(B.version)}, ${PL.length} ${PL.length===1?"Platz":"Plätze"}, ${new Date(B.wann).toLocaleDateString("de-DE")}. Annahmen des virtuellen Spielers stehen in caddy-spieler.js.</p></header>${teile.join("")}</body></html>`;
};
function titel(T){ const s=k=>18*T.reduce((a,x)=>a+x[k].m-x.par,0)/T.length, d=Math.min(s("lang"),s("kurz"))-s("bal");
  return d>0?`Der Caddy spart ${de(d,1)} Schläge je Runde gegenüber einfachen Regeln`:`Einfache Regeln schlagen den Caddy um ${de(-d,1)} Schläge je Runde`; }
