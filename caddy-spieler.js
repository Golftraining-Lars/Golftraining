/* =============================================================================
   DER VIRTUELLE SPIELER — BEWUSST OHNE EINE ZEILE AUS DER APP
   -----------------------------------------------------------------------------
   WOZU: `tests.js` prueft, ob der Caddy richtig RECHNET. Ob sein Rat GUT ist,
   kann er sich nicht selbst bescheinigen. Dieser Spieler spielt den Rat aus und
   zaehlt Schlaege. Er rechnet deshalb alles selbst: Lage am Boden, Ballflug
   ueber Baeume, Fehlschlaege, Wasser, Aus, kurzes Spiel, Putts.
   REGEL: Hier darf nichts aus `index.html` aufgerufen werden (kein STRAT, kein
   Raster, keine Erwartungstabelle). Sonst bestaetigt der Caddy sich selbst. Der
   Pruefstand (`tests.js`, Gruppe 24ca) wacht darueber.
   GEMEINSAM SIND NUR FAKTEN: Kartenflaechen, Schlaegerlaengen, Streuung je
   Schlaeger.
   ANNAHMEN (keine Messung): alle Zahlen in ANNAHMEN. Sie sind so gewaehlt, dass
   ein Spieler mit Vorgabe um 20 herauskommt; `--echt` in caddy-pruefung.js
   vergleicht das Ergebnis mit den gespielten Runden.
   Koordinaten: Meter, x = Ost, y = Nord, Ursprung = Abschlag.
   ============================================================================= */
"use strict";
const L={ROUGH:0,FAIRWAY:1,GRUEN:2,SAND:3,WASSER:4,WALD:5,HOCH:6};
const NAME=["Rough","Fairway","Grün","Bunker","Wasser","Wald","hohes Rough"];
const ANNAHMEN={
  /*            Laenge  Streuung  Fehlschlag (Anteil, der nur 25-75 % weit geht) */
  lage:{ tee:[1.00,1.00,0.05], 1:[1.00,1.00,0.08], 2:[1.00,1.00,0.08], 0:[0.92,1.20,0.11],
         6:[0.80,1.50,0.16], 3:[0.80,1.45,0.16], 5:[0.75,1.50,0.17] },
  /* Baumhoehe in m und Chance, dass drei Meter Laub den Ball stoppen */
  baum:{wald:[14,0.25], einzel:[10,0.35], reihe:[10,0.35], busch:[3,0.30], hecke:[2,0.40], haus:[8,0.90]},
  verlorenImWald:0.12,
  /* Chip/Pitch: mittlerer Abstand zum Loch je Meter, dazu Anteil Grobfehler */
  kurz:{1:[0.19,0.08], 2:[0.15,0.04], 0:[0.25,0.13], 6:[0.32,0.19], 3:[0.33,0.20], 5:[0.34,0.21]},
  kurzAb:60,
  /* Putts: Entfernung, Chance auf einen, Chance auf drei */
  putt:[[0.5,0.97,0],[1,0.82,0.01],[2,0.44,0.03],[3,0.26,0.04],[5,0.13,0.07],[8,0.06,0.13],[12,0.04,0.21],[20,0.02,0.36],[35,0.01,0.55]],
  roll:{0:0.45,1:1,2:0.8,3:0,4:0,5:0.2,6:0.15},
  maxSchlaege:12
};
/* Fester Zufall: gleicher Same, gleiche Schlaege — Strategien werden mit
   DENSELBEN guten und schlechten Tagen verglichen. */
function zufall(a){ return ()=>{ a|=0; a=a+0x6D2B79F5|0; let t=Math.imul(a^a>>>15,1|a);
  t=t+Math.imul(t^t>>>7,61|t)^t; return ((t^t>>>14)>>>0)/4294967296; }; }
const normal=r=>Math.sqrt(-2*Math.log(1-r()))*Math.cos(2*Math.PI*r());
function imRing(x,y,q){ let d=false; for(let i=0,j=q.length-1;i<q.length;j=i++){
  const a=q[i],b=q[j]; if((a[1]>y)!==(b[1]>y) && x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0]) d=!d; } return d; }
function abstand(x,y,a,b){ const dx=b[0]-a[0],dy=b[1]-a[1],l=dx*dx+dy*dy;
  const t=l?Math.max(0,Math.min(1,((x-a[0])*dx+(y-a[1])*dy)/l)):0, px=a[0]+t*dx,py=a[1]+t*dy;
  return [Math.hypot(x-px,y-py),px,py]; }
function kreuzt(p,q,a,b){ const s=(u,v,w)=>(v[0]-u[0])*(w[1]-u[1])-(v[1]-u[1])*(w[0]-u[0]);
  return s(p,q,a)*s(p,q,b)<0 && s(a,b,p)*s(a,b,q)<0; }

/* Die Bahn als eigenes 2-m-Raster. `o`: {tee,green,line,features,hole} in Grad. */
function bahn(o){
  const mLat=110540, mLng=111320*Math.cos(o.tee[0]*Math.PI/180);
  const xy=p=>[(p[1]-o.tee[1])*mLng,(p[0]-o.tee[0])*mLat], grad=p=>[o.tee[0]+p[1]/mLat,o.tee[1]+p[0]/mLng];
  const gruen=xy(o.green), roh=(o.line||[]).map(xy);
  const linie=[[0,0]].concat(roh.slice(1,-1)).concat([gruen]);
  const xs=linie.map(p=>p[0]),ys=linie.map(p=>p[1]),R=110;
  const x0=Math.min(...xs)-R,y0=Math.min(...ys)-R,c=2,
        Nx=Math.ceil((Math.max(...xs)+R-x0)/c),Ny=Math.ceil((Math.max(...ys)+R-y0)/c);
  const lage=new Uint8Array(Nx*Ny), hoch=new Uint8Array(Nx*Ny), stopp=new Float32Array(Nx*Ny), rang=new Uint8Array(Nx*Ny);
  const F=o.features.filter(f=>!Array.isArray(f.nur)||!f.nur.length||f.nur.indexOf(+o.hole)>=0);
  const setze=(i,code,r)=>{ if(r>=rang[i]){ rang[i]=r; lage[i]=code; } };
  const baum=(i,b)=>{ if(b[0]>hoch[i]){ hoch[i]=b[0]; stopp[i]=b[1]; } };
  const zellen=(ax,ay,bx,by,fn)=>{ const i0=Math.max(0,Math.floor((ax-x0)/c)),i1=Math.min(Nx-1,Math.floor((bx-x0)/c)),
      j0=Math.max(0,Math.floor((ay-y0)/c)),j1=Math.min(Ny-1,Math.floor((by-y0)/c));
    for(let j=j0;j<=j1;j++)for(let i=i0;i<=i1;i++)fn(j*Nx+i,x0+(i+.5)*c,y0+(j+.5)*c); };
  const A=ANNAHMEN.baum, aus=[];
  /* Rang: Gruen > Sand > Wasser > Fairway > Wald > hohes Rough */
  const art={green:[L.GRUEN,9],bunker:[L.SAND,8],water:[L.WASSER,7],penalty:[L.WASSER,7],fairway:[L.FAIRWAY,6],tee:[L.FAIRWAY,6],
    wood:[L.WALD,5,A.wald],building:[L.WALD,5,A.haus],scrub:[L.WALD,5,A.busch],highrough:[L.HOCH,3]};
  F.forEach(f=>{
    if(f.ring&&f.ring.length>2&&art[f.kind]){ const q=f.ring.map(xy),a=art[f.kind],qx=q.map(p=>p[0]),qy=q.map(p=>p[1]);
      zellen(Math.min(...qx),Math.min(...qy),Math.max(...qx),Math.max(...qy),(i,x,y)=>{ if(imRing(x,y,q)){ setze(i,a[0],a[1]); if(a[2])baum(i,a[2]); } }); }
    else if(f.line&&f.line.length>1){ const q=f.line.map(xy);
      if(f.kind==="ob"){ aus.push(q); return; }
      const b={treerow:[L.WALD,5,4,A.reihe],hedge:[L.WALD,5,1.5,A.hecke],water:[L.WASSER,7,1.5],penalty:[L.WASSER,7,1.5]}[f.kind]; if(!b)return;
      for(let k=1;k<q.length;k++){ const u=q[k-1],v=q[k],w=b[2];
        zellen(Math.min(u[0],v[0])-w,Math.min(u[1],v[1])-w,Math.max(u[0],v[0])+w,Math.max(u[1],v[1])+w,(i,x,y)=>{
          if(abstand(x,y,u,v)[0]<=w){ setze(i,b[0],b[1]); if(b[3])baum(i,b[3]); } }); } }
    else if(f.pt&&f.kind==="tree"){ const p=xy(f.pt); zellen(p[0]-3,p[1]-3,p[0]+3,p[1]+3,(i,x,y)=>{
        if(Math.hypot(x-p[0],y-p[1])<=3){ setze(i,L.WALD,5); baum(i,A.einzel); } }); }
  });
  const ix=(x,y)=>{ const i=Math.floor((x-x0)/c),j=Math.floor((y-y0)/c); return i<0||j<0||i>=Nx||j>=Ny?-1:j*Nx+i; };
  const b={xy,grad,gruen,linie,par:o.par,hole:o.hole};
  b.lage=(x,y)=>{ const i=ix(x,y); return i<0?L.ROUGH:lage[i]; };
  b.baum=(x,y)=>{ const i=ix(x,y); return i<0?null:(hoch[i]?[hoch[i],stopp[i]]:null); };
  b.naechster=(x,y)=>{ let best=[1e9,0,0]; for(let k=1;k<linie.length;k++){ const a=abstand(x,y,linie[k-1],linie[k]); if(a[0]<best[0])best=a; } return best; };
  /* AUS: Wer von der Spiellinie zum Ball eine Ausgrenze ueberquert, liegt im Aus. */
  b.aus=(x,y)=>{ if(!aus.length)return false; const n=b.naechster(x,y); let z=0;
    aus.forEach(q=>{ for(let k=1;k<q.length;k++) if(kreuzt([n[1],n[2]],[x,y],q[k-1],q[k])) z++; }); return z%2===1; };
  b.rest=p=>Math.hypot(p[0]-gruen[0],p[1]-gruen[1]);
  /* Punkt auf der Spiellinie, `m` Meter hinter der Stelle, die p am naechsten liegt */
  b.voraus=(p,m)=>{ let best=[1e9],k0=1; for(let k=1;k<linie.length;k++){ const a=abstand(p[0],p[1],linie[k-1],linie[k]); if(a[0]<best[0]){best=a;k0=k;} }
    /* Luftlinie zaehlt: weitergehen, bis der Punkt m Meter vom BALL entfernt ist */
    let u=[best[1],best[2]]; for(let k=k0;k<linie.length;k++){ const v=linie[k],l=Math.hypot(v[0]-u[0],v[1]-u[1]);
      for(let s=0;s<=l;s+=2){ const q=[u[0]+(v[0]-u[0])*s/(l||1),u[1]+(v[1]-u[1])*s/(l||1)]; if(Math.hypot(q[0]-p[0],q[1]-p[1])>=m) return q; } u=v; }
    return gruen; };
  return b;
}
const lageWerte=(lage,tee)=>ANNAHMEN.lage[tee?"tee":lage];
/* Flughoehe: Parabel mit Scheitel bei 58 % — Amateure fliegen 20 bis 26 m hoch. */
function hoeheBei(carry,d){ const H=Math.min(26,8+carry*0.13),s=0.58*carry,t=(d-s)/(d<s?s:carry-s); return Math.max(0,H*(1-t*t)); }
/* Ein voller oder verkuerzter Schlag. `s`: {carry,total,sigL,sigD}, `weite`: gewollte Gesamtweite. */
function schlag(b,p,ziel,weite,s,tee,r,wind){
  const lg=b.lage(p[0],p[1]),w=lageWerte(lg,tee), fz=r(),zq=normal(r),zl=normal(r),fw=r();
  const voll=s.total*w[0], teil=Math.min(1,Math.max(0.2,weite/voll)); const f=teil>0.93?1:teil;
  let carry=s.carry*w[0]*f, quer=zq*s.sigL*w[1]*(0.35+0.65*f), laengs=zl*s.sigD*0.85*w[1]*(0.35+0.65*f);
  if(laengs>0)laengs*=0.8;
  if(fz<w[2]){ carry*=0.25+0.5*fw; quer*=0.7; laengs=0; } else carry+=laengs;
  const dx=ziel[0]-p[0],dy=ziel[1]-p[1],n=Math.hypot(dx,dy)||1,ex=dx/n,ey=dy/n;
  if(wind){ const l=wind[0]*ex+wind[1]*ey,q=wind[0]*ey-wind[1]*ex; carry*=1+(l<0?0.014:0.009)*l; quer+=q*carry/200*3.2; }
  carry=Math.max(3,carry);
  const an=[p[0]+ex*carry+ey*quer,p[1]+ey*carry-ex*quer];
  /* Flug: trifft er Baeume, faellt er dort herunter. */
  const wx=an[0]-p[0],wy=an[1]-p[1],W=Math.hypot(wx,wy); let ende=an,frei=[p[0],p[1]],getroffen=false;
  for(let d=9;d<W;d+=3){ const x=p[0]+wx*d/W,y=p[1]+wy*d/W,t=b.baum(x,y);
    if(t && hoeheBei(W,d)<t[0] && r()<t[1]){ ende=[x+(r()-.5)*8,y+(r()-.5)*8]; getroffen=true; break; } }
  if(!getroffen){ const g=(s.total-s.carry)*(ANNAHMEN.roll[b.lage(an[0],an[1])]||0)*f; ende=[an[0]+ex*g,an[1]+ey*g]; }
  /* Wo war der Ball zuletzt ueber spielbarem Boden? (Drop) */
  const vx=ende[0]-p[0],vy=ende[1]-p[1],V=Math.hypot(vx,vy);
  for(let d=0;d<V;d+=3){ const x=p[0]+vx*d/V,y=p[1]+vy*d/V; if(b.lage(x,y)!==L.WASSER) frei=[x,y]; }
  return {ende,frei,getroffen};
}
function putts(d,r){ const T=ANNAHMEN.putt; let a=T[0],e=T[T.length-1]; if(d>=e[0])a=e; else for(let k=1;k<T.length;k++) if(d<=T[k][0]){ const u=T[k-1],t=Math.max(0,(d-u[0])/(T[k][0]-u[0]));
    a=[d,u[1]+t*(T[k][1]-u[1]),u[2]+t*(T[k][2]-u[2])]; break; }
  const z=r(); return z<a[1]?1:(z>1-a[2]?3:2); }
/* Eine Bahn. `rat(p,nr,lage)` -> {club:{carry,total,sigL,sigD},ziel:[x,y]} */
function spiele(b,rat,same,wind,spur){
  let p=[0,0],n=0,straf=0,pu=0,nr=0;
  while(n<ANNAHMEN.maxSchlaege){
    const r=zufall(Math.imul(same,7919)+nr*104729+b.hole*31|0); nr++;
    const d=b.rest(p),lg=b.lage(p[0],p[1]);
    if(lg===L.GRUEN&&d<45){ pu=putts(d,r); n+=pu; break; }
    if(d<=ANNAHMEN.kurzAb){ n++; const k=ANNAHMEN.kurz[lg]||ANNAHMEN.kurz[0];
      if(r()<k[1]){ const t=0.25+0.4*r(); p=[p[0]+(b.gruen[0]-p[0])*t,p[1]+(b.gruen[1]-p[1])*t]; if(b.lage(p[0],p[1])===L.WASSER){n++;straf++;} }
      else { const a=(1.0+k[0]*d)*0.8, wi=r()*2*Math.PI,q=Math.sqrt(-2*Math.log(1-r()*0.98))*a; p=[b.gruen[0]+Math.cos(wi)*q,b.gruen[1]+Math.sin(wi)*q]; }
      if(b.lage(p[0],p[1])===L.WASSER) p=[b.gruen[0]+(p[0]-b.gruen[0])*0.7,b.gruen[1]+(p[1]-b.gruen[1])*0.7];
      continue; }
    const v=rat(p,nr-1,lg); if(!v) return null;
    const e=schlag(b,p,v.ziel,Math.hypot(v.ziel[0]-p[0],v.ziel[1]-p[1]),v.club,nr===1,r,wind); n++;
    if(spur)spur.push({von:p,ziel:v.ziel,ende:e.ende,club:v.club.name});
    const z=b.lage(e.ende[0],e.ende[1]);
    if(b.aus(e.ende[0],e.ende[1])||(z===L.WALD&&r()<ANNAHMEN.verlorenImWald)){ n++; straf++; continue; }   // noch einmal von hier
    if(z===L.WASSER){ n++; straf++; p=e.frei; if(b.rest(p)>b.rest(e.ende)+200) p=e.frei; continue; }
    p=e.ende;
  }
  return {n:Math.min(n,ANNAHMEN.maxSchlaege),straf,putts:pu};
}
module.exports={bahn,spiele,schlag,hoeheBei,putts,zufall,lageWerte,L,NAME,ANNAHMEN};
