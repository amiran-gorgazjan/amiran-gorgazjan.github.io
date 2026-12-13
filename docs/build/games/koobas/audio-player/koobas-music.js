var x=Object.defineProperty;var M=(A)=>A;function T(A,e){this[A]=M.bind(null,e)}var U=(A,e)=>{for(var G in e)x(A,G,{get:e[G],enumerable:!0,configurable:!0,set:T.bind(e,G)})};var q=(A,e)=>()=>(A&&(e=A(A=0)),e);var p=22050,v={C:60,D:62,E:64,F:65,G:67,A:69,B:71},R={Ddor:{},Gmix:{},Am:{},Em:{F:1},Dm:{B:-1},D:{F:1,C:1}};function u(A,e){let G=[],E=A.meter==="4/4"?16:12,z=A[e].split("|");for(let[F,s]of z.entries()){let o=new Map,c=s.replace(/\s/g,""),n=/(\^?)([A-Ga-gz])(,*)(\d+|\/)?/y,r=0;while(n.lastIndex<c.length){let t=n.exec(c);if(!t)throw Error(`${A.title}: invalid ${e} bar ${F+1}`);let[,d,D,B,a]=t,l=a==="/"?1:2*Number(a??1);if(D!=="z"){let C=D.toUpperCase();if(d)o.set(D+B,1);let i=o.get(D+B)??R[A.key][C]??0,m=v[C]+(C===D?0:12)-12*B.length+i;G.push({start:F*E+r,length:l,midi:m})}r+=l}if(r!==E)throw Error(`${A.title}: ${e} bar ${F+1} has ${r}/16`)}return{notes:G,ticks:z.length*E}}function h(A){return(Math.abs(Math.floor(A*32)-15.5)-8)/7.5}function w(A,e,G){if(A<e)return A/e-G;if(A<G)return 1-G;if(A<G+e)return 1-(A-G)/e-G;return-G}function f(A,e,G,E,z){let F=Math.round(G.start*E),s=Math.floor(G.length*E*(e==="bass"?0.92:0.96)),o=440*2**((G.midi-69)/12)/22050,c=e==="lead",n=e==="bass",t=(G.start%4===0?1:0.87)*(n?0.36:c?0.48:0.33),d=n?0.66:c?0.46:0.06,D=c?0.99944:n?0.999:0.9988,B=0,a=1,l=0;for(let C=0;C<s;C++){let i=c&&C>3800?0.004*Math.sin((C-3800)*0.00145):0,m=n?h(B):w(B,o,c?z:0.25);if(B+=o*(1+i),B>=1)B--;l+=(m-l)*(c?0.55:0.4);let K=Math.min(1,C/90,(s-C)/360)*a;A[F+C]+=l*t*K,a+=(d-a)*(1-D)}}function N(A,e,G){let E=1;for(let z=0;z*G<A.length;z++){let F=e[z%e.length];if(F===".")continue;let s=F==="K",o=F==="S",c=Math.round(z*G),n=Math.min(A.length-c,s?3500:o?2700:F==="o"?2200:850),r=0,t=0.008,d=s?0.49:o?0.21:0.08;for(let D=0;D<n;D++){if(!o||D%2===0)E=E>>1|((E^E>>1)&1)<<14;let B=E&1?1:-1,a=s?h(r):o?B*0.7+h(r)*0.5:B;if(A[c+D]+=d*a*Math.min(1,D/25),r=(r+t)%1,s)t+=(0.0023-t)*0.003;d*=1-5/n}}}function b(A){let e=330750/A.bpm,G=u(A,"lead"),E=Math.round(G.ticks*e),z=new Float32Array(E),F=new Float32Array(E),s=A.bpm>=140?0.25:0.5;for(let t of G.notes)f(z,"lead",t,e,s);for(let t of["pluck","bass"]){let d=u(A,t);if(d.ticks!==G.ticks)throw Error(`${A.title}: mismatched ${t} length`);for(let D of d.notes)f(F,t,D,e,s)}if(A.drums)N(F,A.drums.join(""),e);let o=Math.round(e*3),c=new Float32Array(E+(A.ending?2*o:0)),n=new Float32Array(c.length),r=(t)=>A.ending?z[t]??0:z[(t+E)%E];for(let t=0;t<c.length;t++){let d=t<E?F[t]+z[t]:0,D=r(t-o),B=r(t-2*o);c[t]=d+0.09*D+0.14*B,n[t]=d+0.26*D+0.04*B}return{left:c,right:n}}var g={title:"The Window in the Mountain",meter:"6/8",key:"Ddor",bpm:87,lead:`
        A2d e2c | A3 z GE | G2B A2G | E3 z3 |
        A2d e2g | f3 edc | B2G A2E | D3 z2E |
        F2A c2d | e2c G2A | B2d g2e | d3 z de |
        f2e d2A | c2B A2G | E2G A2c | d3 z3`,pluck:`
        DAF EAF | CEG cGE | DGB dBG | CEG cGE |
        DFA dAF | CFA cAF | DGB dBG | DAe dA/G/F/E/ |
        CFA cAF | CEG cGE | DGB dBG | DFA dAF |
        DFA cAF | EGB cBG | DEG cGE | DAF E z2`,bass:`
        D,3 A,3 | C,3 G,3 | G,,3 D,3 | C,3 G,,3 |
        D,3 A,3 | F,3 C,3 | G,,3 B,,3 | D,3 A,,3 |
        F,3 C,3 | E,3 C,3 | G,,3 D,3 | F,3 D,3 |
        B,,3 F,3 | C,3 G,,3 | A,,3 C,3 | D,3 z3`},V={title:"A Drop, Then Two",meter:"4/4",key:"Ddor",bpm:80,lead:`
        z2 A d e3 c | A4 z2 G E | z G2 A B2 A G | E4 z4 |
        z2 A d e2 g e | c3 A G2 z E | D3 E F2 A G | E4 z4 |
        z4 z d e g | a3 g e2 d2 | z B d G A3 B | c4 z4 |
        z2 c A G3 F | E2 G2 A3 E | F2 E D z2 E G | A4 z4 |
        d3 A z2 e c | A2 G E z4 | G3 D z G A B | c3 B G2 z2 |
        z A2 d e2 c A | G3 A B2 d2 | c2 A G E2 G E | D4 z4`,pluck:`
        D2 A z F2 E z | C2 G z E2 c z | B,2 D z G2 D z | C2 G c z G E z |
        D2 F z A2 F z | C2 E z G2 E z | B,2 F z D2 F z | A,2 E B z G E z |
        FA cA z2 F z | CE GE z2 c z | DG BG z2 D z | EG cG z E D z |
        FA cA z2 F z | EG cG z2 E z | DF AF z2 D z | CE AG z E C z |
        D A z F E A z F | C G z E D G z E | B, D z G D G z B | C E z G D G z E |
        D A z F E A z F | B, D z G B G z D | C G z E G c z G | D A z F E2 z2`,bass:`
        D,6 z2 | C,6 z2 | G,,6 z2 | C,4 G,,2 z2 |
        D,6 z2 | C,6 z2 | B,,6 z2 | A,,4 C,2 z2 |
        F,3 C, z2 A,,2 | C,3 G,, z2 E,2 | G,,3 D, z2 B,,2 | C,3 G,, z2 E,2 |
        F,3 C, z2 A,,2 | C,3 G,, z2 E,2 | B,,3 F, z2 D,2 | A,,3 E, z2 C,2 |
        D,4 z2 A,,2 | C,4 z2 G,,2 | G,,4 z2 D,2 | C,4 z2 E,2 |
        D,4 z2 A,,2 | G,,4 z2 B,,2 | C,4 z2 A,,2 | D,4 z4`,drums:["K.....h.....h...","....h.....h....h","K.....h.....h...","....h.....o....."]},H={title:"Moss on Tiptoe",meter:"6/8",key:"Gmix",bpm:126,lead:`
        z GB d2B | A G/E/ z D3 | z FA c2A | G3 z DE |
        G2B d2e | c2A z ED | E G/A/ B A2G | D3 z3 |
        d2g a2f | d3 z cA | c2e d2B | A3 z AB |
        c2B G2A | B2A E2G | A2G F2E | D3 z3 |
        G B/d/ z B2G | A G/E/ z D2E | F A/c/ z A2F | G3 z DE |
        G2B d2e | f2e c2A | B G/E/ D F2A | G3 z3`,pluck:`
        D z G B z G | C z E G z E | C z F A z F | D z G d B/A/G/F/ |
        D z G B z G | C z E A z E | C z E G z E | D GA cAF |
        GBD GBD | FAC FAC | EGC EGC | FAD FAD |
        EGC EGC | GBD GBD | FAC EGC | DFA dAF |
        D z G B z G | C z E G z E | C z F A z F | D z G d B/A/G/F/ |
        D z G B z G | C z F A z F | D z G C z F | D GB d z2`,bass:`
        G,,2 D, G,2 D, | C,2 G,, C,2 E, | F,2 C, F,2 C, | G,,2 D, G,2 D, |
        G,,2 D, G,2 B,, | A,,2 E, A,2 E, | C,2 G,, C,2 E, | D,2 A,, D,3 |
        G,,3 D,3 | F,3 C,3 | C,3 G,,3 | D,3 A,,3 |
        C,3 G,,3 | B,,3 D,3 | F,3 C,3 | D,3 A,,3 |
        G,,2 D, G,2 D, | C,2 G,, C,2 E, | F,2 C, F,2 C, | G,,2 D, G,2 D, |
        G,,2 D, G,2 B,, | F,2 C, F,2 C, | G,,2 D, F,2 C, | G,,3 D,3`,drums:["K...h.S..h..","K..h..S...hh","K...h.S..h..","K..h..S.o..."]},W={title:"The Violet Hour",meter:"3/4",key:"Am",bpm:94,lead:`
        e3 d c B | c2 A2 z2 | d3 c B A | B2 G2 z2 |
        A2 d2 e c | A3 G F E | D2 F2 B A | ^G4 z2 |
        z2 E A B G | E4 z2 | z2 G c d B | G4 z2 |
        F A c2 B A | G B d2 c B | A c e2 d c | B2 ^G2 E2 |
        e3 d c B | c2 A2 E2 | g3 f e d | e4 z2 |
        f2 e d c A | B3 c d F | E2 ^G2 B2 | A4 z2`,pluck:`
        E A c A c A | F A c A c A | D G B G B G | E G B G B G |
        D F A F A F | C F A F A F | D F B F B F | E B e B ^G B |
        C E A2 c2 | B, E G2 B2 | E G c2 e2 | D G B2 d2 |
        C F A2 c2 | D G B2 d2 | E A c2 e2 | E B ^G2 B2 |
        E A c A c A | F A c A c A | E G c G c G | E A c A c A |
        C F A F A F | D F A F A F | E B ^G B E B | E A c2 z2`,bass:`
        A,,4 E,2 | F,4 C,2 | G,,4 D,2 | E,4 B,,2 |
        D,4 A,,2 | F,4 C,2 | B,,4 D,2 | E,4 B,,2 |
        A,,6 | G,,6 | C,6 | B,,6 |
        F,4 C,2 | G,4 D,2 | A,4 E,2 | E,4 B,,2 |
        A,,4 E,2 | F,4 C,2 | C,4 G,,2 | A,,4 E,2 |
        F,4 C,2 | D,4 F,2 | E,4 B,,2 | A,,4 z2`},j={title:"Three Teeth Missing",meter:"4/4",key:"Em",bpm:116,lead:`
        B2 z B e2 f d | B3 G z2 E G | A2 z A d2 e c | A3 F z4 |
        B2 z B e2 f d | g3 e z2 B G | A2 B c B2 A F | E4 z4 |
        z2 G B c3 B | z2 F A B3 A | z2 E G A2 B c | B4 z4 |
        z2 c B G3 E | z2 d A F3 D | E G A B c B A G | F2 ^D2 B,2 z2 |
        e2 B e z2 f d | B3 G z G E G | d2 A d z2 e c | A3 F z2 A d |
        g2 f e z2 B d | e3 c z2 A G | F A B F ^D F B, D | E4 z4`,pluck:`
        EB,E GB,G FA | ECE GCE GC | DAD FDF EG | DAD FDF AF |
        EB,E GB,G FA | ECE GCE GC | EAE GEA cA | EB,E GB,G FB, |
        GcG EcE GC | FdF DAD FA | EcE ACE AE | EB,E GB,G BE |
        GcG EcE GC | FdF DAD FA | EAE ACE AE | FB,F ^DB,D FB, |
        EB,E GB,G FA | ECE GCE GC | DAD FDF EG | DAD FDF AF |
        EB,E GB,G BE | ECE ACE AE | FB,F ^DB,D FB, | EB,E GB,G z2`,bass:`
        E,2 E, B,,2 E, D,2 | C,2 C, G,,2 C, D,2 | D,2 D, A,,2 D, C,2 | D,2 D, A,,2 D, F,2 |
        E,2 E, B,,2 E, D,2 | C,2 C, G,,2 C, B,,2 | A,,2 A,, E,2 A,, D,2 | E,2 E, B,,2 E, D,2 |
        C,3 G,,3 E,2 | D,3 A,,3 F,2 | A,,3 E,3 C,2 | E,3 B,,3 D,2 |
        C,3 G,,3 E,2 | D,3 A,,3 F,2 | A,,3 E,3 C,2 | B,,3 F,3 B,,2 |
        E,2 E, B,,2 E, D,2 | C,2 C, G,,2 C, D,2 | D,2 D, A,,2 D, C,2 | D,2 D, A,,2 D, F,2 |
        E,2 E, B,,2 E, D,2 | A,,2 A,, E,2 A,, C,2 | B,,2 B,, F,2 B,, F,2 | E,2 E, B,,2 E, z2`,drums:["K..hS.K..hK.S.h.","K.h.S.K.h..KS.h.","K..hS.K..hK.S.h.","K.h.S.K.o...S.hh"]},I={title:"A Heart of Basalt",meter:"4/4",key:"Dm",bpm:148,lead:`
        D2 A z d2 e c | d3 A z2 G F | G2 B z d2 c B | A3 E z2 F G |
        A2 d e f2 e d | g3 f e2 c2 | d A B G A E F D | ^C2 E2 A2 z2 |
        f3 e d2 A2 | B3 A F2 D2 | e3 d c2 G2 | A4 z2 D E |
        F3 G A2 d2 | c3 B G2 E2 | F2 E D G2 F E | ^C2 E2 A4 |
        z A d A z A e c | z B d B z2 A F | z G d G z G e d | ^c3 A z2 G A |
        d2 e c d2 A G | B2 c A B2 G F | E F G E ^C E A, C | D3 z z2 A, C`,pluck:`
        D/A/D/A/ FA DA FA | D/B,/D/B,/ FB DF BF | D/G/D/G/ BG DG BG | E/A/E/A/ ^CA EA CA |
        D/A/D/A/ FA DA FA | E/G/E/G/ cG EG cG | D/B,/D/B,/ FB DF BF | E/A/E/A/ ^CA EA CA |
        DF AF dA FA | DF BF dB FB | CE GE cG EG | DF AF dA FA |
        DF BF dB FB | CE GE cG EG | DF BF DG BD | E^C AE ^cA EA |
        D2 z D F2 z E | B,2 z D F2 z D | G,2 z B, D2 z G | A,2 z ^C E2 z A |
        D/A/D/A/ FA DA FA | D/G/D/G/ BG DG BG | E/A/E/A/ ^CA EA CA | D/A/D/A/ FA DA z2`,bass:`
        D, D, z A,, D, D, F, E, | B,, B,, z F, B,, B,, C, D, | G,, G,, z D, G,, G,, B,, G,, | A,, A,, z E, A,, A,, E, A,, |
        D, D, z A,, D, D, F, D, | C, C, z G,, C, C, E, C, | B,, B,, z F, B,, B,, F, B,, | A,, A,, z E, A,, A,, E, A,, |
        D,3 A,, D,2 F,2 | B,,3 F, B,,2 D,2 | C,3 G,, C,2 E,2 | D,3 A,, D,2 E,2 |
        B,,3 F, B,,2 D,2 | C,3 G,, C,2 E,2 | G,,3 D, G,,2 B,,2 | A,,3 E, A,,2 E,2 |
        D,2 D, D, F,2 E,2 | B,,2 B,, B,, D,2 F,2 | G,,2 G,, G,, D,2 G,,2 | A,,2 A,, A,, E,2 A,,2 |
        D, D, z A,, D, D, F, D, | G,, G,, z D, G,, G,, B,, G,, | A,, A,, z E, A,, A,, E, A,, | D, D, z A,, D,2 z2`,drums:["K.h.S.h.K.K.S.h.","K.K.S.h.K.h.S.o.","K.h.S.h.K.K.S.h.","K.K.S.h.K..KS.SS"]},S={title:"Above the Clouds",meter:"6/8",key:"D",bpm:108,ending:!0,lead:"A2d e2c | d2f a3 | g2f e2c | d6",pluck:"DFA dAF | DFA dfa | Bdg Ace | DAd f3",bass:"D,3 A,,3 | F,3 D,3 | G,3 A,3 | D,6",drums:["K...h.S...hh","K.....o.....","K...h.S.S.S.","K.o........."]},y={title:"A Wick of Smoke",meter:"3/4",key:"Dm",bpm:66,ending:!0,lead:"A2 F E ^C2 | D4 z2",pluck:"z2 D2 A,2 | F,4 z2",bass:"D,2 B,,2 A,,2 | D,4 z2"},k=[V,H,W,j,I];self.onmessage=({data:A})=>{let e=typeof A==="number"?k[A-1]:{menu:g,death:y,victory:S}[A],{left:G,right:E}=b(e),z={cue:A,sampleRate:p,loop:!e.ending,left:G,right:E};self.postMessage(z,{transfer:[G.buffer,E.buffer]})};
