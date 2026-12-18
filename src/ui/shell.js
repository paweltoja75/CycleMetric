// CycleMetric by SAZ — powłoka interfejsu przeniesiona z makiety „baza wyglądu”.
// Wartości rynkowe (cena, świece, ryzyko, synteza, faza cyklu) przychodzą z main.ts (window.__CM__).
// Dane bez realnego źródła są oznaczone w interfejsie jako przykładowe.
const LV=Object.assign({live:false,src:'demo',time:'—',risk:.17,riskPrev:null,regime:'Akumulacja',synth:32,phase:75,year:3,ath:-52,athPrice:126000,wk:58,d20:6.2,d200:0,chg:2.48,prices:null,weekly:null,daily:null},window.__CM__||{});
const fr=v=>v.toFixed(2).replace('.',',');
const rlab=r=>r<.3?'Niskie':r<.6?'Umiarkowane':r<.8?'Podwyższone':'Wysokie';
const rcls=r=>r<.3?'ok':r<.6?'wa':'er';
const R0=()=>Math.round(LV.risk*100);
const sg=(v,d=1)=>(v>=0?'+':'−')+Math.abs(v).toFixed(d).replace('.',',');
const mstr=r=>{const m=bands(r);return m>0?'+'+m+'x':m<0?'−'+(-m)+'y':'0'};
const esc=t=>String(t).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const snapObj=()=>({r:fr(LV.risk),d:mstr(LV.risk),p:f0(PX.BTC),s:LV.synth});
const srcTxt=()=>LV.live?'Dane aktualne':LV.src==='cache'?'Dane z cache':'Dane przykładowe';
const srcDot=()=>LV.live?'var(--ok)':'var(--wa)';
const synthTag=()=>LV.synth>10?'<span class="tag ok">▲ Wzrostowy</span>':LV.synth<-10?'<span class="tag er">▼ Spadkowy</span>':'<span class="tag wa">● Neutralny</span>';

const ic={
 home:'<path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z"/>',
 an:'<path d="M6 20V10M6 7V4M12 20v-6M12 11V6M18 20V9M18 6V3"/>',
 rep:'<path d="M7 3h8l4 4v14H7zM10 13h6M10 17h6"/>',
 more:'<circle cx="5" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="19" cy="12" r="1.3"/>',
 term:'<path d="M3 12h4l3-8 4 16 3-8h4"/>',
 shield:'<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M8.5 12l2.5 2.5 4.5-5"/>',
 bank:'<path d="M3 9l9-5 9 5M5 10v8M10 10v8M14 10v8M19 10v8M3 20h18"/>',
 gear:'<path d="M10.93 4.48 L10.80 1.87 L13.20 1.87 L13.07 4.48 L16.56 5.92 L18.31 3.99 L20.01 5.69 L18.08 7.44 L19.52 10.93 L22.13 10.80 L22.13 13.20 L19.52 13.07 L18.08 16.56 L20.01 18.31 L18.31 20.01 L16.56 18.08 L13.07 19.52 L13.20 22.13 L10.80 22.13 L10.93 19.52 L7.44 18.08 L5.69 20.01 L3.99 18.31 L5.92 16.56 L4.48 13.07 L1.87 13.20 L1.87 10.80 L4.48 10.93 L5.92 7.44 L3.99 5.69 L5.69 3.99 L7.44 5.92Z M15.3 12A3.3 3.3 0 1 0 8.7 12A3.3 3.3 0 1 0 15.3 12Z"/>',
 snow:'<path d="M12 2v20M4 7l16 10M20 7L4 17"/>',
 help:'<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 015 .5c0 1.5-2.5 2-2.5 3.5M12 17v.5"/>',
 srch:'<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>'};
const S=n=>`<svg viewBox="0 0 24 24"${n==='gear'?' class="gear"':''}>${ic[n]}</svg>`;
const tabs=[['start','Start','home'],['analiza','Analiza','an'],['raporty','Raporty','rep'],['wiecej','Więcej','more']];
let cur='start';
const startHTML=()=>`
<button class="fresh" data-info="data" style="width:100%"><span class="dot" style="background:${srcDot()}"></span><span>${srcTxt()}</span><span class="sm">· ${LV.time} · szczegóły</span><span style="margin-left:auto">›</span></button>
<div data-feat="update"></div><div data-feat="alerts"></div>
<section data-w="morning" class="card"><div data-feat="morning"></div></section>
<section data-w="asset" class="card"><div class="row"><span class="eb">Główne aktywo</span><button class="chip" data-info="asset" id="apc" style="min-height:36px">BTC / USD ▾</button></div>
 <div class="price" id="aprice">59 935,67</div><div class="up" id="achg">▲ +2,48% <span class="sm">(24h)</span></div>
 <div class="row sm" style="margin-top:8px"><b id="ard" style="color:var(--t);font-size:13px"></b></div><div id="as-root"></div></section>
<section data-w="metrics" class="grid">
 <div class="m"><span class="l">Ryzyko <button class="i" data-info="risk" aria-label="Informacje: Ryzyko">ⓘ</button></span><b>${fr(LV.risk)}</b><span class="tag ${rcls(LV.risk)}">● ${rlab(LV.risk)}</span></div>
 <div class="m"><span class="l">Indeks syntezy <button class="i" data-info="synth" aria-label="Informacje: Indeks syntezy">ⓘ</button></span><b>${LV.synth>0?"+":""}${LV.synth}</b>${synthTag()}</div>
 <div class="m"><span class="l">Faza cyklu <button class="i" data-info="cycle" aria-label="Informacje: Faza cyklu">ⓘ</button></span><b>${LV.phase}%</b><span class="tag wa">Rok ${LV.year}/4</span></div></section>
<section data-w="riskscale" class="card"><div class="row"><h2>Ryzyko 0,00–1,00</h2><button class="i" data-info="risk" aria-label="Informacje">ⓘ</button></div>
 <div class="scale"><div class="mk" id="mk" style="left:${R0()}%"></div></div>
 <div class="row sm"><span>0,00</span><b id="rtxt" style="color:var(--t);font-size:13px">0,17 · Niskie</b><span>1,00</span></div></section>
<button data-w="fng" data-lvl="s" class="card" style="width:100%;text-align:left;display:block" data-nav='{"page":"analiza","feat":"fng"}'><div data-feat="fng-gauge"></div></button>
<section data-w="quick" data-lvl="s" class="card"><div data-feat="quick"></div></section>
<section data-w="dca" class="card"><div class="row"><h2>Dynamic DCA</h2><span style="display:flex;align-items:center;gap:6px"><span class="chip" id="simlab" style="display:none;color:var(--wa)">Symulacja</span><button class="ib" data-cfg="dca" aria-label="Ustawienia DCA"><svg class="gear" viewBox="0 0 24 24"><path d="M10.93 4.48 L10.80 1.87 L13.20 1.87 L13.07 4.48 L16.56 5.92 L18.31 3.99 L20.01 5.69 L18.08 7.44 L19.52 10.93 L22.13 10.80 L22.13 13.20 L19.52 13.07 L18.08 16.56 L20.01 18.31 L18.31 20.01 L16.56 18.08 L13.07 19.52 L13.20 22.13 L10.80 22.13 L10.93 19.52 L7.44 18.08 L5.69 20.01 L3.99 18.31 L5.92 16.56 L4.48 13.07 L1.87 13.20 L1.87 10.80 L4.48 10.93 L5.92 7.44 L3.99 5.69 L5.69 3.99 L7.44 5.92Z M15.3 12A3.3 3.3 0 1 0 8.7 12A3.3 3.3 0 1 0 15.3 12Z"/></svg></button></span></div>
 <div class="row" style="align-items:end;margin-top:8px"><div><div class="sm" id="mlab">Mnożnik</div><div class="big" id="mult">+4x</div></div><div style="text-align:right"><div class="sm" id="alab" style="max-width:190px"></div><div class="big" id="amt">250 USD</div></div></div>
 <div class="zones" id="zones" style="grid-template-columns:repeat(11,1fr);align-items:end"></div>
 <div class="row sm"><b id="zname" style="color:var(--t)">DCA IN+</b><span>Pasma co ok. 0,09</span></div>
 <div class="eb" style="margin-top:14px">Symulator „co jeśli” · ryzyko</div>
 <input type="range" id="sim" min="0" max="100" value="${R0()}" aria-label="Ryzyko w symulatorze">
 <div class="row"><span class="sm">To symulacja, nie zlecenie. Aplikacja nie wykonuje transakcji.</span><button class="chip" id="simreset" style="min-height:36px">Reset</button></div></section>
<section data-w="avgs" data-lvl="s" class="card"><h2>Kluczowe średnie</h2><div class="row sm" style="margin-top:8px"><span>20W SMA</span><span>${LV.sma20?f0(LV.sma20)+" USD":"—"}</span></div><div class="row sm"><span>21W EMA</span><span>${LV.ema21?f0(LV.ema21)+" USD":"—"}</span></div><div class="row sm"><span>200W SMA</span><span>${LV.sma200?f0(LV.sma200)+" USD":"—"}</span></div></section>
<section data-w="cycle" data-lvl="s" class="card"><div class="row"><h2>Analiza cyklu</h2><span class="chip ${rcls(LV.risk)}">${LV.regime}</span></div>
 <div class="row" style="margin-top:12px;justify-content:flex-start;gap:18px">
 <svg class="ring" viewBox="0 0 84 84"><circle cx="42" cy="42" r="34" stroke="var(--d)"/><circle cx="42" cy="42" r="34" stroke="var(--ok)" stroke-dasharray="160 214" transform="rotate(-90 42 42)" stroke-linecap="round"/></svg>
 <div class="mut" style="font-size:14px">Spadek od ATH: ${sg(LV.ath,0)}%<br>Pasmo: ${mstr(LV.risk)} (ryzyko ${fr(LV.risk)})<br>Dystans do 200W SMA: ${sg(LV.d200)}%</div></div></section>
<section data-w="today" data-lvl="s" class="card"><div class="row"><h2>Dziś w skrócie</h2><span class="chip">na żywo</span></div><div data-feat="today"></div><p class="sm" style="margin:8px 0 0">Każdy punkt prowadzi do metryki źródłowej. To nie jest prognoza ceny.</p></section>
<button data-w="macro" class="card" data-macro="1" style="width:100%;text-align:left;display:block"><div data-feat="next-event"></div></button>
<section data-w="snow" data-lvl="s" class="card"><div class="row"><div style="display:flex;gap:12px;align-items:center"><span style="color:var(--p)">${S('snow')}</span><div><h2>Kula Śnieżna</h2><span class="sm">Wartość portfela w USD</span></div></div><button class="ib" data-cfg="hold" aria-label="Ustawienia Kuli Śnieżnej"><svg class="gear" viewBox="0 0 24 24"><path d="M10.93 4.48 L10.80 1.87 L13.20 1.87 L13.07 4.48 L16.56 5.92 L18.31 3.99 L20.01 5.69 L18.08 7.44 L19.52 10.93 L22.13 10.80 L22.13 13.20 L19.52 13.07 L18.08 16.56 L20.01 18.31 L18.31 20.01 L16.56 18.08 L13.07 19.52 L13.20 22.13 L10.80 22.13 L10.93 19.52 L7.44 18.08 L5.69 20.01 L3.99 18.31 L5.92 16.56 L4.48 13.07 L1.87 13.20 L1.87 10.80 L4.48 10.93 L5.92 7.44 L3.99 5.69 L5.69 3.99 L7.44 5.92Z M15.3 12A3.3 3.3 0 1 0 8.7 12A3.3 3.3 0 1 0 15.3 12Z"/></svg></button></div>
<div class="price" id="pv" style="font-size:28px">—</div><div id="pbar" style="display:flex;gap:3px;height:10px;margin:10px 0"></div><div id="prow"></div>
<div class="sm" id="ptick0" style="margin-top:6px">${(()=>{const k=snowCalc();return (k.pct==null?"":(k.pnl>=0?"Zysk ":"Strata ")+sg(k.pct)+"% · ")+"cel "+Math.round(k.prog*100)+"% z "+f0(GOAL.target)+" USD"})()}</div>
<div data-feat="snowchart"></div><button class="sbtn" data-go="wiecej" style="margin-top:10px;background:transparent">Szczegóły Kuli Śnieżnej ›</button></section>
<section data-w="radar" data-lvl="s" class="card"><div class="row"><h2>Radar strukturalny</h2><span class="chip">spokojna sugestia</span></div><p class="mut" style="margin:8px 0 0;font-size:14px">${esc((LV.radar&&LV.radar.length?LV.radar.join(" "):"Cena testuje pasmo 20W/21W."))} To kontekst do obserwacji, nie sygnał transakcji.</p></section>
${NOTES.length?`<button class="card" data-lvl="s" data-go="raporty" style="width:100%;text-align:left;display:block"><div class="row"><span class="eb">Ostatnia notatka BRIEF</span><span class="chip">${esc(NOTES[0][3])}</span></div><b style="display:block;margin-top:6px">${esc(NOTES[0][0])}</b><span class="sm">${esc(NOTES[0][2])} · ${esc(NOTES[0][1])}</span></button>`:""}
<button class="sbtn" id="snap" data-lvl="s" style="margin-top:12px">+ Zapisz migawkę do BRIEF</button>
`;
function render(){
 const v=document.getElementById('view');
 v.innerHTML=cur==='start'?startHTML():cur==='analiza'?anHTML():cur==='raporty'?repHTML():cur==='wiecej'?moreHTML():`<p class="eb">${tabs.find(t=>t[0]===cur)[1]}</p><h1>${tabs.find(t=>t[0]===cur)[1]}</h1><div class="ph">Ekran w budowie.<br>Najpierw ustalamy wygląd Startu.</div>`;
 document.getElementById('nav').innerHTML=tabs.map(t=>`<button data-go="${t[0]}" ${t[0]===cur?'aria-current="page"':''}>${S(t[2])}${t[1]}</button>`).join('');
 v.querySelectorAll('[data-go]').forEach(b=>b.onclick=()=>go(b.dataset.go));bind();bindA();bindB();paint();if(window.__CM_FEAT__)window.__CM_FEAT__(v);
 document.querySelectorAll('#nav [data-go]').forEach(b=>b.onclick=()=>go(b.dataset.go));
}
function toast(m){const t=$('toast');t.textContent=m;t.classList.add('on');clearTimeout(toast.h);toast.h=setTimeout(()=>t.classList.remove('on'),2600)}
function bands(r){const e=[.09,.18,.27,.36,.45];for(let i=0;i<5;i++)if(r<e[i])return 5-i;if(r<.55)return 0;const s=[.64,.73,.82,.91];for(let i=0;i<4;i++)if(r<s[i])return-(i+1);return-5}
function sim(v){const r=v/100;$('mk').style.left=v+'%';const st=r<.3?'Niskie':r<.6?'Umiarkowane':r<.8?'Podwy\u017cszone':'Wysokie';$('rtxt').textContent=r.toFixed(2).replace('.',',')+' \u00b7 '+st+(v!==R0()?' (symulacja)':'');
 const m=bands(r),btc=(HOLD.find(x=>x.t==='BTC')||{a:0}).a,sy=sellPct>0?btc*sellPct/100*PX.BTC:sellBase,mu=$('mult'),am=$('amt');
 $('mlab').textContent=m>0?'Mno\u017cnik zakupu (x)':m<0?'Mno\u017cnik sprzeda\u017cy (y)':'Mno\u017cnik';
 mu.textContent=m>0?'+'+m+'x':m<0?'\u2212'+(-m)+'y':'0';mu.style.color=m>0?'var(--ok)':m<0?'var(--er)':'';
 am.textContent=m>0?'Kup '+f0(m*baseUsd)+' USD':m<0?'Sprzedaj '+f0(-m*sy)+' USD':'0 USD';am.style.color=mu.style.color;
 $('alab').textContent=m>0?'Sugestia (x = '+f0(baseUsd)+' USD)':m<0?'Sugestia (y = '+f0(sy)+' USD'+(sellPct>0?', '+sellPct+'% BTC':'')+')':'Trzymaj: nie kupuj i nie sprzedawaj';
 $('zname').textContent=m>0?(m===5?'ALL-IN':'KUP '+m+'x'):m<0?'SPRZEDAJ '+(-m)+'y':'HOLD';
 const ai=m>0?5-m:m===0?5:5-m;$('zones').innerHTML=Array.from({length:11},(_,i)=>`<span style='height:${i===ai?16:8}px;background:${i<5?'var(--ok)':i===5?'var(--t3)':'var(--er)'};opacity:${i===ai?1:.3}'></span>`).join('');
 $('simlab').style.display=v!==R0()?'inline-flex':'none'}
const INFO={
 risk:['Ryzyko 0,00–1,00','','Wzrost oznacza rosnące przegrzanie, spadek chłodzenie. Strefy decydują o mnożniku DCA: poniżej 0,45 kupujesz więcej, 0,45–0,55 trzymasz, powyżej 0,55 stopniowo sprzedajesz.','To model oparty na historii. Zwroty maleją z cyklu na cykl, więc stare progi mogą mylić. Nie jest prognozą ceny. Model i wygładzanie zmienisz w Analiza → Ryzyko pod wykresem ryzyka.'],
 synth:['Indeks syntezy','Łączy kilka składowych (średnie, struktura, ryzyko) w jedną skalę od −100 do +100.','Powyżej 0 przewaga sygnałów wzrostowych, poniżej 0 spadkowych. Liczy się też tempo zmiany.','Zgodność składowych nie jest pewnością. Gdy wskaźniki się rozjeżdżają, indeks gubi niuanse.'],
 ma:['Cena a kluczowe średnie','Procentowy dystans ceny BTC od średnich: 20W SMA i 21W EMA (wstęga wsparcia hossy, BMSB), 50W SMA (trend średni), 200W SMA (historyczna podłoga bessy) i 200D SMA (Mayer Multiple).','Cena nad wstęgą BMSB zwykle oznacza hossę, długie przebywanie pod nią bessę. Zbliżanie się do 200W SMA historycznie dawało najlepsze okazje długoterminowe.','Średnie są opóźnione i nie przewidują przyszłości. W każdym cyklu reagowały trochę inaczej, a malejące zwroty przesuwają progi.'],
 cycle:['Faza cyklu','Pozycja w orientacyjnym rytmie halvingowym (rok 3 z 4 ≈ 75%).','Rośnie wraz z upływem czasu, nie z ceną. To oś czasu, a nie sygnał.','Historyczny rytm nie gwarantuje powtórzenia. Traktuj jako kontekst.']};
window.__CM_SHEET2__=(t,h)=>sheet2(t,h);
function sheet2(t,h){$('s2t').textContent=t;$('s2b').innerHTML=h;closeAll();$('sheet2').classList.add('on');$('scrim').classList.add('on')}
function info(k){
 if(INFO[k]){const i=INFO[k].slice();if(k==='risk'){let m='cowen';try{m=JSON.parse(localStorage.getItem('cm_risk_model')||'"cowen"')}catch(e){}i[0]+=m==='pl'?' (Power Law)':m==='mix'?' (Cowen + Power Law)':' (w stylu Cowena)';i[1]=m==='pl'?'Położenie ceny względem długoterminowego trendu potęgowego BTC (Power Law), przeskalowane na historii od 2017: 0 to najtańsze obszary, 1 to najbardziej przegrzane.':(m==='mix'?'Średnia dwóch modeli: w stylu Cowena i Power Law. ':'')+'Model w stylu wskaźnika ryzyka Benjamina Cowena: logarytm ceny do średniej z 374 dni, skalowany czasem od bloku genezy, przeskalowany na całej historii od 2010 r. 0 to dna cykli (2011, 2015, 2018, 2022), 1 to szczyty. Otwarta replika, nie jego oryginalna formuła.'}return sheet2(i[0],`<h3>Co to mierzy?</h3><p>${i[1]}</p><h3>Jak czytać ruch w górę i w dół?</h3><p>${i[2]}</p><h3>Pułapki i zastrzeżenia</h3><p>${i[3]}</p><p class="sm" style="margin-top:12px">${LV.live?(k==='risk'?'Liczone z dziennych i tygodniowych zamknięć BTC/USD (Bitstamp, Binance; przed 2011 r. CoinDesk).':'Liczone z tygodniowych świec BTC/USD (Binance).'):'Wartości przykładowe, brak danych rynkowych.'}</p>`)}
 if(k==='data'){const X=LV.ext||{},st=(o,ok)=>o?[ok(o),'ok']:['Niedostępne','wa'];
 const rows=[['Rynek BTC/USD · Binance',LV.live?'Aktualne · '+LV.time:LV.src==='cache'?'Z cache · '+LV.time:'Brak połączenia',LV.live?'ok':'wa'],
 ['On-chain · mempool.space',...st(X.chain,o=>'Blok '+o.height.toLocaleString('pl-PL')+' · hashrate '+fx(o.hashrate,0)+' EH/s')],
 ['Sentyment · Fear & Greed',...st(X.fng,o=>o.value+'/100 · '+o.label)],
 ['Dominacja BTC · CoinGecko',...st(X.dom,o=>fx(o,1)+'%')],
 ['ETF Spot BTC',X.etf?'Ręcznie · '+X.etf:'Brak darmowego źródła · wpis ręczny','wa'],
 ['Makro · FRED',X.fred?'Aktualne · '+Object.keys(X.fred).length+' serii':LV.fredKey?'Błąd pobierania':'Wymaga klucza FRED','wa']];
 const kKey=load('cm_fred_key',''),etf=load('cm_etf_manual','');
 void rows;sheet2('Centrum danych',`<div data-feat="datacenter"></div>`+
 `<div class="eb" style="margin-top:14px">ETF Spot BTC · przepływ netto (ręcznie, gdy BGeometrics nie działa)</div><input class="fld" id="etf-in" placeholder="np. +243 mln USD (12.12)" value="${esc(etf)}">
 <div class="eb">Klucz API FRED (opcjonalny: daty publikacji po 2027 r.)</div><input class="fld" id="fred-in" placeholder="darmowy klucz z fred.stlouisfed.org" value="${esc(kKey)}"><button class="sbtn" id="ds-save">Zapisz</button>
 <p class="sm" style="margin-top:10px">Klucz zostaje tylko na telefonie. Każde źródło ma własny status, tekstem, nie tylko kolorem.</p>`);if(window.__CM_FEAT__)window.__CM_FEAT__($('s2b'));
 $('ds-save').onclick=()=>{save('cm_etf_manual',$('etf-in').value.trim());save('cm_fred_key',$('fred-in').value.trim());toast('Zapisano. Dane odświeżą się przy następnym pobraniu.');window.__CM_REFRESH__&&window.__CM_REFRESH__()};return}
 if(k==='asset')return assetSheet();
}
function bind(){
 document.querySelectorAll('[data-info]').forEach(b=>b.onclick=()=>info(b.dataset.info));
 const s=$('sim');if(s){s.oninput=()=>sim(+s.value);sim(+s.value);$('simreset').onclick=()=>{s.value=R0();sim(R0())}}
 const sn=$('snap');if(sn)sn.onclick=()=>{NOTES.unshift(['Migawka BTC/USD',new Date().toLocaleString('pl-PL',{dateStyle:'short',timeStyle:'short'}),'Cena '+f0(PX.BTC)+' USD · ryzyko '+fr(LV.risk)+' · DCA '+mstr(LV.risk)+' · synteza '+LV.synth,'MIGAWKA',0,snapObj()]);save('cm_notes',NOTES);toast('Migawka zapisana w BRIEF: ryzyko '+fr(LV.risk)+' · '+mstr(LV.risk))};
}
document.addEventListener('click',e=>{const b=e.target.closest('[data-p]');if(!b)return;const a=document.querySelector('[data-info=asset]');if(a)a.textContent=b.dataset.p+' ▾';closeAll();toast('Wybrano '+b.dataset.p+' (demo)')});
function go(t){cur=t;closeAll();render();scrollTo(0,0)}
let an='kompas',SUB={},PICK=load('cm_sw',{}),ivl=60,tool='cur',hide=0,hl=[],lay={s20:1,s50:1},cyc={h:1,p:1,b:1,k:0,r:0},G=null;
const mapAn=t=>/Kompas|Terminal/.test(t)?'kompas':/Chart/.test(t)?'chart':/Ryzyko|Risk/.test(t)?'risk':/Makro|Macro/.test(t)?'macro':/Cykl/.test(t)?'cycles':'kompas';
const f0=n=>Math.round(n).toLocaleString('pl-PL');
const rnd=(()=>{let s=7;return()=>(s=s*16807%2147483647)/2147483647})();
const C=[];(()=>{let p=60000;for(let i=0;i<120;i++){const o=p,c=o*(1+(rnd()-.46)*.06);C.push([o,Math.max(o,c)*(1+rnd()*.02),Math.min(o,c)*(1-rnd()*.02),c]);p=c}})();
let TS=C.map((_,i)=>Date.now()-(C.length-1-i)*7*864e5);if(LV.weekly&&LV.weekly.length>=100){C.length=0;LV.weekly.forEach(k=>C.push([k[1],k[2],k[3],k[4]]));TS=LV.weekly.map(k=>k[0])}
const SM=n=>C.map((_,i)=>i<n-1?null:C.slice(i-n+1,i+1).reduce((a,x)=>a+x[3],0)/n);const S20=SM(20),S50=SM(50);
function chartSvg(){const n=ivl,o=C.length-n,V=C.slice(o),W=340,H=440,pr=44,ph=385,cw=(W-pr)/n;let lo=Math.min(...V.map(x=>x[2])),hi=Math.max(...V.map(x=>x[1]));const pd=(hi-lo)*.06;lo-=pd;hi+=pd;const y=p=>8+(hi-p)/(hi-lo)*(ph-8),X=i=>i*cw+cw/2,T=(x,yy,t,c,a)=>`<text x='${x}' y='${yy}' font-size='10' fill='${c||'var(--t3)'}' text-anchor='${a||'start'}'>${t}</text>`;
 let s=`<svg id='ch' viewBox='0 0 ${W} ${H}' style='width:100%;touch-action:pan-y;display:block'>`;
 for(let g=0;g<=5;g++){const p=lo+(hi-lo)*g/5;s+=`<line x1='0' x2='${W-pr}' y1='${y(p)}' y2='${y(p)}' stroke='var(--d)'/>`+T(W-4,y(p)+3,f0(p),0,'end')}
 V.forEach((k,i)=>{const c=k[3]>=k[0]?'var(--ok)':'var(--er)',x=X(i),vh=VOL[o+i]*45;s+=`<line x1='${x}' x2='${x}' y1='${y(k[1])}' y2='${y(k[2])}' stroke='${c}'/><rect x='${x-cw*.35}' y='${y(Math.max(k[0],k[3]))}' width='${cw*.7}' height='${Math.max(1,Math.abs(y(k[0])-y(k[3])))}' fill='${c}'/><rect x='${x-cw*.35}' y='${H-18-vh}' width='${cw*.7}' height='${vh}' fill='${c}' opacity='.4'/>`});
 const ln=(a,col,d)=>`<polyline points='${a.slice(o).map((v,i)=>v==null?'':`${X(i)},${y(v)}`).filter(Boolean).join(' ')}' fill='none' stroke='${col}' stroke-width='1.8' ${d?`stroke-dasharray='${d}'`:''}/>`;
 if(lay.s50)s+=ln(S50,'var(--wa)','5 3');if(lay.s20)s+=ln(S20,'var(--p)');
 if(!hide)hl.forEach(p=>{if(p>lo&&p<hi)s+=`<line x1='0' x2='${W-pr}' y1='${y(p)}' y2='${y(p)}' stroke='var(--t2)' stroke-dasharray='4 3'/><text x='4' y='${y(p)-3}' font-size='10' fill='var(--t2)'>${f0(p)}</text>`});
 const lp=V[n-1][3];s+=`<rect x='${W-pr}' y='${y(lp)-8}' width='${pr}' height='16' rx='4' fill='var(--ok)'/>`+T(W-pr/2,y(lp)+4,f0(lp),'var(--bg)','middle');
 for(let g=0;g<5;g++)s+=T(X(Math.round(g*(n-1)/4)),H-4,g===4?'teraz':`-${n-Math.round(g*(n-1)/4)} \u015bw.`,0,g===0?'start':g===4?'end':'middle');
 s+=`<line id='cx' y1='0' y2='${H-18}' stroke='var(--t2)' opacity='0'/></svg>`;return{s,o,cw,W,H,lo,hi,ph}}
const pl=(a,arr,c)=>`<div class='pills'>${arr.map((t,i)=>`<button data-${a}='${i}' class='${c===i?'on':''}'>${t}</button>`).join('')}</div>`;
const mcard=(l,v,u,ch,src,upd,st)=>`<div class='card'><div class='row'><span class='eb'>${l}</span><span class='chip'>${st}</span></div><div style='display:flex;align-items:baseline;gap:8px;margin-top:6px'><span class='big'>${v}</span><span class='mut'>${u}</span></div><div class='${ch[0]==='+'?'up':'mut'}' style='font-size:13px'>${ch}</div><div class='sm' style='margin-top:6px'>Źródło: ${src} · ${upd}</div></div>`;
const CY=[['h','Halving','empiryczny',null,.9,0],['p','Prezydencki','empiryczny','6 3',1,.25],['b','Benner','teoretyczny','2 3',.6,.5],['k','Kondratiew (surowce)','empiryczny','8 3',.35,.1],['r','Cykl 18-letni','empiryczny','1 4',.45,.7]];
const cycl=()=>{const col={h:'var(--p)',p:'var(--wa)',b:'var(--ok)',k:'var(--t2)',r:'var(--er)'};let s=`<svg viewBox='0 0 300 120' style='width:100%'>`;CY.forEach(c=>{if(!cyc[c[0]])return;let pts='';for(let i=0;i<=60;i++){const x=i/60;pts+=`${x*300},${60-45*Math.sin(2*Math.PI*(x*c[4]+c[5]))} `}s+=`<polyline points='${pts}' fill='none' stroke='${col[c[0]]}' stroke-width='2' ${c[3]?`stroke-dasharray='${c[3]}'`:''}/>`});s+='</svg>';return `<div class='card'><h2>Porównywarka cykli</h2>${s}<div class='pills'>${CY.map(c=>`<button data-cy='${c[0]}' class='${cyc[c[0]]?'on':''}'>${c[1]} · ${c[2]}</button>`).join('')}</div><p class='sm'>Serie znormalizowane do 0–1 w obrębie własnego okresu. Kształty to ilustracja, nie dane rynkowe. Historyczny rytm nie gwarantuje powtórzenia.</p></div>`};
const LY=window.__CM_LAYOUT__;
const SHF={
wycena:()=>`<div class='card'><div class='row'><h2>Szczegóły wyceny</h2><span class='chip'>zamknięta świeca</span></div>${[['Wycena cyklu',rlab(LV.risk),'Ryzyko '+fr(LV.risk)+' · pasmo '+mstr(LV.risk)+'.'],['Dystans do średnich',sg(LV.d20)+'% / 20W','Odległość ceny od 20W SMA, 21W EMA i 200W SMA.'],['Tempo DCA i bufor',mstr(LV.risk),'Pasma ryzyka: kupno x do 5x, HOLD 0,45–0,55, sprzedaż y do 5y. Bufor histerezy ogranicza skakanie na granicy pasma.'],['Zegar cyklu','Tydz. '+LV.wk,'Tygodni od szczytu cyklu. Dna cyklu 4-letniego wypadały w oknie ok. 52–59 tygodni, to nie jest dokładna data. Kontekst, nie sygnał.'],['Spadek od ATH',sg(LV.ath,0)+'%','Odległość ceny od szczytu (ATH zamknięcia tygodnia '+f0(LV.athPrice)+' USD).']].map(r=>`<details class='rw'><summary><span>${r[0]}</span><b>${r[1]}</b></summary><p class='sm'>${r[2]}</p></details>`).join('')}</div>`,
kalkulator:()=>`<div class='card'><h2>Szybki kalkulator</h2><label class='sm' for='ca'>Kwota (USD)</label><input class='fld' id='ca' inputmode='decimal' value='250'><label class='sm' for='cp'>Cena wejścia</label><input class='fld' id='cp' inputmode='decimal' value='${Math.round(PX.BTC)}'><div class='row'><span class='mut'>Ilość</span><b class='big' id='cu'>—</b></div><p class='sm'>Symulacja. Aplikacja nie wykonuje zleceń.</p></div>`,
poziomy:()=>lvl(),season:()=>season(),know:()=>know(),mapa:()=>mapa(),snow:()=>snowHTML(),
chartlab:()=>`<div class='card cc' style='padding:10px 0'><div id='cl-root'></div><p class='sm' style='padding:0 12px'>Jeden palec: przewijanie. Dwa palce: powiększenie. Przytrzymaj: kursor z ceną i datą. Przeciągnij oś cen w górę/dół: skala. Dotknij rysunku, żeby go przenieść, zablokować albo usunąć.</p></div>`,
risknow:()=>`<div class='card'><div class='row'><h2>Wskaźnik ryzyka</h2><button class='i' data-info='risk' aria-label='Informacje'>ⓘ</button></div><div class='big' style='margin-top:6px'>${fr(LV.risk)} <span class='chip ${rcls(LV.risk)}' style='vertical-align:middle'>${rlab(LV.risk)}</span></div><div class='scale'><div class='mk' style='left:${R0()}%'></div></div><div class='sm'>${LV.riskPrev==null?'Brak poprzedniego odczytu':'Zmiana w 7 dni: '+sg(LV.risk-LV.riskPrev,2)}</div></div>`,
markers:()=>`<div class='card'><h2>Markery na wykresie</h2>${(window.__CM_CHART__?window.__CM_CHART__.markers():[]).map(m=>`<label class='src'><span>${esc(m.label)}<br><span class='sm'>${new Date(m.t).toLocaleDateString('pl-PL')}</span></span><input type='checkbox' data-mk='${m.id}' ${m.on?'checked':''} style='margin-left:auto;width:22px;height:22px;accent-color:var(--p)'>${m.custom?`<button class='ib' data-mkdel='${m.id}' aria-label='Usuń marker'><svg viewBox='0 0 24 24'><path d='M6 6l12 12M18 6L6 18'/></svg></button>`:''}</label>`).join('')}<div class='eb' style='margin-top:12px'>Własny marker</div><input class='fld' id='mk-d' type='date'><input class='fld' id='mk-l' placeholder='Opis, np. CPI, FOMC, moje wejście'><button class='sbtn' id='mk-add'>+ Dodaj marker</button><p class='sm'>Włączone markery pokazują się w Chart Lab jako pionowe linie.</p></div>`,
workspace:()=>`<div class='card'><div class='row'><h2>Workspace</h2><span class='chip'>układ pulpitu</span></div>${pl('ws',['Terminal','Analiza techniczna','Monitor ryzyka','Makro','Własny'],ws)}<p class='sm'>Profil wybiera, które karty widać na ekranie Start. Obliczenia się nie zmieniają.</p>${ws===4?WSN.map(w=>`<label class='src'>${w[1]}<input type='checkbox' data-wsc='${w[0]}' ${WSC.includes(w[0])?'checked':''} style='margin-left:auto;width:22px;height:22px;accent-color:var(--p)'></label>`).join(''):`<p class='sm'>Widoczne: ${(WSP[ws]||WSN.map(w=>w[0])).map(k=>WSN.find(w=>w[0]===k)[1]).join(', ')}.</p>`}<button class='sbtn' data-go='start' style='margin-top:8px'>Pokaż Start</button></div>`,
datacard:()=>`<button class='card' data-info='data' style='width:100%;text-align:left;display:block'><div class='row'><h2>Centrum danych</h2><span class='mut'>›</span></div><div class='sm' style='margin-top:6px'>Rynek, on-chain, sentyment, dominacja, ETF, makro</div></button>`,
helpcard:()=>`<div class='card'><label class='row' style='min-height:48px'><span><b>Samouczek</b><br><span class='sm'>Podpowiedzi grupami tematycznymi</span></span><input type='checkbox' checked style='width:22px;height:22px;accent-color:var(--p)'></label><button class='src' data-help style='width:100%;background:none;border:0;color:inherit;text-align:left'>Pomoc i aktualizacje<span class='s mut'>›</span></button><div class='src'>O aplikacji<span class='s mut'>${window.__CM_VER__||''}</span></div></div>`};
const blkK=k=>SHF[k]?SHF[k]():`<div data-feat='${k}'></div>`;
const blk=b=>{if(typeof b==='string')return blkK(b);const i=Math.min(PICK[b.sw]||0,b.items.length-1),ks=[].concat(b.items[i][1]);return `<div class='swh'><span class='eb'>${b.title}</span><div class='pills sw'>${b.items.map((x,j)=>`<button data-swp='${b.sw}:${j}' class='${j===i?'on':''}'>${x[0]}</button>`).join('')}</div></div>`+ks.map(blkK).join('')};
const tabOf=id=>LY.LAYOUT.find(t=>t.id===id);
const subHTML=t=>{const s=t.subs.find(x=>x.id===SUB[t.id])||t.subs[0];return (t.subs.length>1?`<div class='pills sub'>${t.subs.map(x=>`<button data-sub='${t.id}:${x.id}' class='${x===s?'on':''}'>${x.label}</button>`).join('')}</div>`:'')+s.blocks.map(blk).join('')};
function anHTML(){const T=LY.LAYOUT.filter(t=>t.page==='analiza');if(!tabOf(an))an=T[0].id;return `<div class='pills antop'>${T.map(t=>`<button data-an='${t.id}' class='${an===t.id?'on':''}'>${t.label}</button>`).join('')}</div><div class='fresh' style='margin-bottom:4px'><span class='dot' style='background:${srcDot()}'></span>Cena i świece BTC/USD: ${LV.live?'Binance':'przykładowe'} · makro: FRED · sieć: mempool.space · nastroje: alternative.me</div>${subHTML(tabOf(an))}`}
function layersSheet(){sheet2('Warstwy',`<div class='src'>Świece<span class='s ok'>zawsze włączone</span></div>`+[['s20','SMA 20 (linia ciągła)'],['s50','SMA 50 (kreskowana)']].map(l=>`<button class='src' style='width:100%' data-l='${l[0]}'>${l[1]}<span class='s ${lay[l[0]]?'ok':''}'>${lay[l[0]]?'WŁ':'WYŁ'}</span></button>`).join(''));document.querySelectorAll('[data-l]').forEach(b=>b.onclick=()=>{lay[b.dataset.l]^=1;render();layersSheet()})}
function bindA(){
 document.querySelectorAll('.mod').forEach(b=>b.onclick=()=>{an=mapAn(b.textContent);go('analiza')});
 document.querySelectorAll('[data-an]').forEach(b=>b.onclick=()=>{an=b.dataset.an;render()});
 document.querySelectorAll('[data-sub]').forEach(b=>b.onclick=()=>{const [t,x]=b.dataset.sub.split(':');SUB[t]=x;render()});
 document.querySelectorAll('[data-swp]').forEach(b=>b.onclick=()=>{const [w,j]=b.dataset.swp.split(':');PICK[w]=+j;save('cm_sw',PICK);render()});
 document.querySelectorAll('[data-cy]').forEach(b=>b.onclick=()=>{cyc[b.dataset.cy]^=1;render()});
 document.querySelectorAll('[data-iv]').forEach(b=>b.onclick=()=>{ivl=+b.dataset.iv;render()});
 document.querySelectorAll('[data-tool]').forEach(b=>b.onclick=()=>{tool=tool===b.dataset.tool?'cur':b.dataset.tool;render()});
 document.querySelectorAll('[data-act]').forEach(b=>b.onclick=()=>{const a=b.dataset.act;if(a==='hide'){hide^=1;render()}else if(a==='clr'){hl=[];render()}else if(a==='full')openFull();else layersSheet()});
 const ca=$('ca'),cp=$('cp');if(ca){const u=()=>{const a=+ca.value.replace(',','.'),p=+cp.value.replace(',','.');$('cu').textContent=a>0&&p>0?(a/p).toFixed(6).replace('.',',')+' BTC':'—'};ca.oninput=cp.oninput=u;u()}
 if(window.__CM_CHART__&&$('cl-root'))window.__CM_CHART__.lab($('cl-root'));
 const el=null;if(el&&G){const g=G;el.onpointermove=e=>{const r=el.getBoundingClientRect(),i=Math.max(0,Math.min(ivl-1,Math.floor((e.clientX-r.left)/r.width*g.W/g.cw))),k=C[g.o+i],x=i*g.cw+g.cw/2,l=$('cx');l.setAttribute('x1',x);l.setAttribute('x2',x);l.setAttribute('opacity',1);$('rd').textContent=`O ${f0(k[0])} · H ${f0(k[1])} · L ${f0(k[2])} · C ${f0(k[3])}`};
  el.onclick=e=>{if(tool!=='hl')return;const r=el.getBoundingClientRect();hl.push(g.hi-((e.clientY-r.top)/r.height*g.H-8)/(g.ph-8)*(g.hi-g.lo));hide=0;tool='cur';render()}}
}
let sn=0,ws=load('cm_ws',0);
const WSP=[null,['morning','asset','metrics','quick','avgs','radar'],['morning','metrics','riskscale','fng','quick','dca','cycle','today'],['morning','asset','macro','today','quick','cycle','metrics'],null];
const WSN=[['morning','Rano w 30 s'],['asset','Główne aktywo'],['metrics','Metryki'],['riskscale','Skala ryzyka'],['fng','Strach i chciwość'],['quick','Szybki podgląd'],['dca','Dynamic DCA'],['avgs','Kluczowe średnie'],['cycle','Analiza cyklu'],['today','Dziś w skrócie'],['macro','Wydarzenie makro'],['snow','Kula Śnieżna'],['radar','Radar strukturalny']];
let WSC=load('cm_ws_custom',WSN.map(x=>x[0]));
function applyWs(){const allow=ws===4?WSC:WSP[ws];document.querySelectorAll('#view [data-w]').forEach(el=>el.style.display=!allow||allow.includes(el.dataset.w)?'':'none')}
const VOL=LV.weekly&&LV.weekly.length===C.length?(()=>{const m=Math.max(...LV.weekly.map(k=>k[5]))||1;return LV.weekly.map(k=>.08+.92*k[5]/m)})():C.map(()=>.25+rnd()*.75),E21=(()=>{let e=C[0][3];return C.map(k=>e+=(k[3]-e)*2/22)})();
function bigChart(){const n=90,o=C.length-n,V=C.slice(o),W=360,H=500,pr=46,ph=395,cw=(W-pr)/n;let lo=Math.min(...V.map(x=>x[2])),hi=Math.max(...V.map(x=>x[1]));const dd=(hi-lo)*.08;lo-=dd;hi+=dd;const y=p=>10+(hi-p)/(hi-lo)*(ph-10),X=i=>i*cw+cw/2,T=(x,yy,t,c,a)=>`<text x='${x}' y='${yy}' font-size='9' fill='${c||'var(--t3)'}' text-anchor='${a||'start'}'>${t}</text>`;
 let s=`<svg viewBox='0 0 ${W} ${H}' style='flex:1;min-height:0;width:100%'>`;
 for(let g=0;g<=4;g++){const p=lo+(hi-lo)*g/4;s+=`<line x1='0' x2='${W-pr}' y1='${y(p)}' y2='${y(p)}' stroke='var(--d)'/>`+T(W-4,y(p)+3,f0(p),0,'end')}
 const zh=lo+(hi-lo)*.3,zl=lo+(hi-lo)*.16;s+=`<rect x='${X(8)}' y='${y(zh)}' width='${W-pr-X(8)}' height='${y(zl)-y(zh)}' fill='var(--p)' opacity='.13'/>`+T(X(9),y(zh)+11,'Strefa wsparcia','var(--p)');
 const a=40,b=70,pa=V[a][3],pb=V[b][3],mc=pb>=pa?'var(--ok)':'var(--er)';s+=`<rect x='${X(a)}' y='${y(Math.max(pa,pb))}' width='${X(b)-X(a)}' height='${Math.abs(y(pa)-y(pb))}' fill='${mc}' opacity='.14' stroke='${mc}' stroke-dasharray='3 2'/>`+T(X(a)+4,y(Math.max(pa,pb))-4,`Δ ${pb>=pa?'+':''}${((pb/pa-1)*100).toFixed(1).replace('.',',')}% · ${b-a} św.`,mc);
 [[22,'CPI'],[63,'FOMC']].forEach(m=>{s+=`<line x1='${X(m[0])}' x2='${X(m[0])}' y1='0' y2='${ph}' stroke='var(--t3)' stroke-dasharray='2 4'/><rect x='${X(m[0])-17}' y='${ph-16}' width='34' height='14' rx='7' fill='var(--ps)'/>`+T(X(m[0]),ph-6,m[1],'var(--p)','middle')});
 V.forEach((k,i)=>{const c=k[3]>=k[0]?'var(--ok)':'var(--er)',x=X(i);s+=`<line x1='${x}' x2='${x}' y1='${y(k[1])}' y2='${y(k[2])}' stroke='${c}'/><rect x='${x-cw*.35}' y='${y(Math.max(k[0],k[3]))}' width='${cw*.7}' height='${Math.max(1,Math.abs(y(k[0])-y(k[3])))}' fill='${c}'/><rect x='${x-cw*.35}' y='${470-VOL[o+i]*60}' width='${cw*.7}' height='${VOL[o+i]*60}' fill='${c}' opacity='.4'/>`});
 const ln=(a,c,d)=>`<polyline points='${a.slice(o).map((v,i)=>v==null?'':X(i)+','+y(v)).filter(Boolean).join(' ')}' fill='none' stroke='${c}' stroke-width='1.7' ${d?`stroke-dasharray='${d}'`:''}/>`;
 s+=ln(S50,'var(--t2)','5 3')+ln(E21,'var(--wa)')+ln(S20,'var(--p)');
 const hp=lo+(hi-lo)*.62;s+=`<line x1='0' x2='${W-pr}' y1='${y(hp)}' y2='${y(hp)}' stroke='var(--t2)' stroke-dasharray='6 3'/>`+T(4,y(hp)-3,'Opór '+f0(hp),'var(--t2)');
 const L=Math.max(...V.slice(44,52).map(k=>k[1]));s+=`<line x1='${X(44)}' x2='${X(57)}' y1='${y(L)}' y2='${y(L)}' stroke='var(--ok)' stroke-dasharray='1 3'/><path d='M${X(55)} ${y(L)-3}l-4 -7h8z' fill='var(--ok)'/>`+T(X(55),y(L)-16,'BoS','var(--ok)','middle');
 const lp=V[n-1][3],ci=n-14,cp=V[ci][3],k=V[ci];s+=`<line x1='${X(ci)}' x2='${X(ci)}' y1='0' y2='470' stroke='var(--t2)' stroke-dasharray='3 3'/><line x1='0' x2='${W-pr}' y1='${y(cp)}' y2='${y(cp)}' stroke='var(--t2)' stroke-dasharray='3 3'/><rect x='${W-pr}' y='${y(cp)-8}' width='${pr}' height='16' rx='4' fill='var(--s2)' stroke='var(--b)'/>`+T(W-pr/2,y(cp)+3,f0(cp),'var(--t)','middle')+`<rect x='${W-pr}' y='${y(lp)-8}' width='${pr}' height='16' rx='4' fill='var(--ok)'/>`+T(W-pr/2,y(lp)+3,f0(lp),'var(--bg)','middle');
 s+=T(6,14,`O ${f0(k[0])}  H ${f0(k[1])}  L ${f0(k[2])}  C ${f0(k[3])}`,'var(--t2)')+[['SMA 20','var(--p)'],['EMA 21','var(--wa)'],['SMA 50','var(--t2)']].map((l,i)=>`<circle cx='${10+i*62}' cy='27' r='3' fill='${l[1]}'/>`+T(17+i*62,30,l[0])).join('');
 for(let g=0;g<6;g++){const d=new Date(TS[o+g*17]);s+=T(X(g*17),H-10,MN[d.getMonth()]+' '+String(d.getFullYear()).slice(2),0,'middle')}
 return s+'</svg>'}
function openFull(){let f=$('fs');if(!f){f=document.createElement('div');f.id='fs';f.className='fs';document.body.appendChild(f)}
 f.innerHTML=`<div class='fsh'><button class='ib' id='fsx' aria-label='Zamknij'><svg viewBox='0 0 24 24'><path d='M6 6l12 12M18 6L6 18'/></svg></button><b>BTC/USD</b><span class='chip'>1W</span><span class='chip'>USD</span><span class='chip ${LV.live?'ok':'wa'}' style='margin-left:auto'>${LV.live?'Binance · adnotacje przykładowe':'przykład'}</span></div>${bigChart()}<div class='tb8'>${['Kursor','Trend','Linia','Strefa','Pomiar','Cofnij','Warstwy','Oko'].map((t,i)=>`<button class='${i===0?'on':''}'>${t}</button>`).join('')}</div>`;f.style.display='flex';$('fsx').onclick=()=>f.style.display='none'}
const NOTES=load('cm_notes',[]);window.__CM_NOTES__=NOTES;
const PIN="<svg class='pin' viewBox='0 0 24 24'><path d='M9 3h6l-1 6 3 3H7l3-3zM12 12v9'/></svg>";
function repHTML(){return subHTML(tabOf('raporty'))}
function moreHTML(){return subHTML(tabOf('wiecej'))}
function bindB(){drawAsset();applyWs();if(window.__CM_CHART__){const C2=window.__CM_CHART__;document.querySelectorAll('[data-mk]').forEach(b=>b.onchange=()=>{const l=C2.markers();const m=l.find(x=>x.id===b.dataset.mk);if(m)m.on=b.checked;C2.setMarkers(l)});document.querySelectorAll('[data-mkdel]').forEach(b=>b.onclick=e=>{e.preventDefault();C2.setMarkers(C2.markers().filter(x=>x.id!==b.dataset.mkdel));render()});const ma=$('mk-add');if(ma)ma.onclick=()=>{const d=$('mk-d').value,l=$('mk-l').value.trim();if(!d||!l)return toast('Podaj datę i opis');const L2=C2.markers();L2.push({id:'u'+Date.now(),t:Date.parse(d+'T00:00:00Z'),label:l,on:true,custom:true});C2.setMarkers(L2);toast('Dodano marker');render()}}{const b=$('nt-save');if(b)b.onclick=()=>{const t=$('nt-t').value.trim(),x=$('nt-b').value.trim();if(!t&&!x)return toast('Wpisz tytuł albo treść');NOTES.unshift([t||'Notatka',new Date().toLocaleString('pl-PL',{dateStyle:'short',timeStyle:'short'}),x,$('nt-c').value,0,$('nt-s').checked?snapObj():null]);save('cm_notes',NOTES);toast('Zapisano notatkę');render()}}document.querySelectorAll('[data-mf]').forEach(b=>b.onclick=()=>{mf=+b.dataset.mf;render()});
 document.querySelectorAll('[data-sn]').forEach(b=>b.onclick=()=>{sn=+b.dataset.sn;render()});
 document.querySelectorAll('[data-ws]').forEach(b=>b.onclick=()=>{ws=+b.dataset.ws;save('cm_ws',ws);render();toast('Układ pulpitu: '+b.textContent+'. Zobacz ekran Start.')});document.querySelectorAll('[data-wsc]').forEach(b=>b.onchange=()=>{const k=b.dataset.wsc;WSC=b.checked?[...new Set(WSC.concat(k))]:WSC.filter(x=>x!==k);save('cm_ws_custom',WSC)});
 document.querySelectorAll('[data-toast]').forEach(b=>b.onclick=()=>toast(b.dataset.toast));
 document.querySelectorAll('[data-cfg]').forEach(b=>b.onclick=()=>b.dataset.cfg==='dca'?cfgDca():cfgHold());
 document.querySelectorAll('[data-macro]').forEach(b=>b.onclick=()=>window.__CM_NAV__({page:'analiza',feat:b.dataset.macro==='liq'?'liquidity':'calendar'}));
}
function load(k,d){try{const v=localStorage.getItem(k);return v?JSON.parse(v):d}catch(e){return d}}
function save(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}}
let HOLD=load('cm_hold',[{t:'BTC',a:0}]),baseUsd=load('cm_base',100);
const PX=Object.assign({BTC:59935.67,ETH:3120,SOL:148,LINK:14.2,XRP:2.1,ADA:.62,DOGE:.17,AVAX:34},LV.prices||{});
const num=v=>+String(v).replace(',','.')||0;
function paint(){const val=h=>PX[h.t]?h.a*PX[h.t]:null,tot=HOLD.reduce((s,h)=>s+(val(h)||0),0);window.__CM_PV__={tot,live:!!LV.live};
 paintAsset();const pv=$('pv');if(pv)pv.textContent=f0(tot)+' USD';
 const pr=$('prow');if(pr)pr.innerHTML=HOLD.map(h=>{const v=val(h);return `<div class='row sm' style='min-height:28px'><span><b style='color:var(--t)'>${h.t}</b> ${h.a.toLocaleString('pl-PL',{maximumFractionDigits:6})}</span><span>${v==null?'brak wyceny':f0(v)+' USD'+(tot?' \u00b7 '+Math.round(v/tot*100)+'%':'')}</span></div>`}).join('')||`<div class='sm'>Dodaj aktywa w ustawieniach (\u2699).</div>`;
 const pb=$('pbar');if(pb)pb.innerHTML=HOLD.filter(val).map((h,i)=>`<span style='flex:${val(h)};background:var(--p);opacity:${Math.max(.3,1-i*.2)};border-radius:4px'></span>`).join('');
 const pt=$('ptick');if(pt)pt.textContent=LV.live?'Ceny z Binance \u00b7 '+LV.time:'Ceny przyk\u0142adowe, symulowane';
 const sv=$('sval');if(sv)sv.textContent=f0(tot)+' USD'}
setInterval(()=>{if(!LV.live){Object.keys(PX).forEach(k=>PX[k]*=1+(rnd()-.5)*.003)}paint()},3000);
function setBase(v){if(!(v>0))return;baseUsd=v;save('cm_base',v);if($('sim'))sim(+$('sim').value)}
function setSell(b,pc){if(b>0)sellBase=b;sellPct=pc;save('cm_sb',sellBase);save('cm_sp',sellPct);if($('sim'))sim(+$('sim').value)}
function cfgDca(){const pc=sellPct>0;sheet2('Dynamic DCA \u00b7 ustawienia',`<p class='sm'>Pasma co ok. 0,09: po lewej kupno x do 5x, na \u015brodku HOLD (0,45\u20130,55), po prawej sprzeda\u017c y do 5y. Parametry mo\u017cna dostroi\u0107.</p><label class='sm' for='bu'>Baza zakupu x (USD)</label><input class='fld' id='bu' inputmode='decimal' value='${baseUsd}'><div class='pills'>${[50,100,250,500,1000].map(v=>`<button data-bq='${v}'>${v}</button>`).join('')}</div><label class='sm' for='sb'>Baza sprzeda\u017cy y (USD)</label><input class='fld' id='sb' inputmode='decimal' value='${sellBase}'><div class='pills'>${[100,200,500,1000].map(v=>`<button data-sq='${v}'>${v}</button>`).join('')}</div><label class='sm'>albo procent posiadanych BTC${pc?' (teraz '+sellPct+'%)':''}</label><div class='pills' style='flex-wrap:wrap'>${[10,20,30,40,50,60,70,80,90,100].map(v=>`<button data-sp='${sellPct===v?0:v}' class='${sellPct===v?'on':''}'>${v}%</button>`).join('')}</div><p class='sm'>${pc?'Sprzedaż liczona jako '+sellPct+'% posiadanych BTC. Dotknij ponownie, żeby wrócić do kwoty w USD.':'Teraz: stała kwota w USD. Wybierz procent, żeby liczyć sprzedaż od posiadanych BTC.'}</p><p class='sm'>Aplikacja nie wykonuje zlece\u0144. To sugestia do Twojej decyzji.</p>`);
 $('bu').oninput=e=>setBase(num(e.target.value));$('sb').oninput=e=>setSell(num(e.target.value),0);
 document.querySelectorAll('[data-bq]').forEach(b=>b.onclick=()=>{setBase(+b.dataset.bq);$('bu').value=b.dataset.bq});
 document.querySelectorAll('[data-sq]').forEach(b=>b.onclick=()=>{setSell(+b.dataset.sq,0);cfgDca()});
 document.querySelectorAll('[data-sp]').forEach(b=>b.onclick=()=>{setSell(0,+b.dataset.sp);cfgDca()})}
window.__CM_HOLD_RELOAD__=()=>{HOLD=load('cm_hold',[{t:'BTC',a:0}]);if($('sheet2').classList.contains('on')&&$('s2b').querySelector('[data-feat=holdadd]'))cfgHold();paint();if(document.querySelector('.snowc'))render()};
window.__CM_CFG_HOLD__=()=>cfgHold();
function cfgHold(){sheet2('Kula \u015anie\u017cna \u00b7 aktywa',`<p class='sm'>Nowe zakupy dodawaj niżej: co, ile, po ile i kiedy. Trafiają do rejestru, a ilość i średnia cena poniżej liczą się same. Ręcznie możesz tu poprawić ilość i średnią cenę.</p><div class='row'><span class='sm'>Razem</span><b class='big' id='sval' style='font-size:22px'></b></div><div class='eb' style='margin-top:12px'>Masz teraz</div>`+(HOLD.length?`<div class='row sm' style='gap:8px;margin-top:6px;min-height:0'><span style='width:56px'>Aktywo</span><span style='flex:1'>Ilość (sztuk)</span><span style='flex:1'>Średnia cena zakupu (USD)</span><span style='width:44px'></span></div>`:'')+HOLD.map((h,i)=>`<div class='row' style='gap:8px;margin-top:8px'><b style='width:56px'>${h.t}</b><input class='fld' style='margin:0' inputmode='decimal' data-h='${i}' value='${String(h.a).replace('.',',')}' aria-label='Ilość ${h.t}' placeholder='Ilość'><input class='fld' style='margin:0' inputmode='decimal' data-hc='${i}' value='${h.c?String(+h.c.toFixed(h.c<10?4:2)).replace('.',','):''}' aria-label='Średnia cena zakupu ${h.t}' placeholder='Śr. cena USD'><button class='ib' data-del='${i}' aria-label='Usu\u0144 ${h.t}'><svg viewBox='0 0 24 24'><path d='M6 6l12 12M18 6L6 18'/></svg></button></div>`).join('')+`<div data-feat='holdadd'></div><div class='sm' id='ptick'></div><div class='eb' style='margin-top:16px'>Cel</div><label class='sm' for='g-t'>Cel nominalny (USD)</label><input class='fld' id='g-t' inputmode='decimal' value='${GOAL.target}'><label class='sm' for='g-m'>Wpłata miesięczna (USD)</label><input class='fld' id='g-m' inputmode='decimal' value='${GOAL.monthly}'><label class='sm' for='g-r'>Zakładany zwrot roczny (%)</label><input class='fld' id='g-r' inputmode='decimal' value='${GOAL.ret}'><label class='sm' for='g-i'>Inflacja (%)</label><input class='fld' id='g-i' inputmode='decimal' value='${GOAL.infl}'>`);
 ['g-t','g-m','g-r','g-i'].forEach(id=>$(id).oninput=()=>{GOAL={target:num($('g-t').value),monthly:num($('g-m').value),ret:num($('g-r').value),infl:num($('g-i').value)};save('cm_goal',GOAL)});
 document.querySelectorAll('[data-hc]').forEach(i=>i.oninput=()=>{HOLD[+i.dataset.hc].c=num(i.value);save('cm_hold',HOLD)});
 document.querySelectorAll('[data-h]').forEach(i=>i.oninput=()=>{HOLD[+i.dataset.h].a=num(i.value);save('cm_hold',HOLD);paint()});
 document.querySelectorAll('[data-del]').forEach(b=>b.onclick=()=>{HOLD.splice(+b.dataset.del,1);save('cm_hold',HOLD);cfgHold();paint()});
 if(window.__CM_FEAT__)window.__CM_FEAT__($('s2b'));paint()}

let GOAL=load('cm_goal',{target:1000000,monthly:250,ret:15,infl:3});
function snowCalc(){const priced=HOLD.filter(h=>PX[h.t]),val=priced.reduce((s,h)=>s+h.a*PX[h.t],0),wc=priced.filter(h=>h.c>0),cost=wc.reduce((s,h)=>s+h.a*h.c,0),valc=wc.reduce((s,h)=>s+h.a*PX[h.t],0),pnl=valc-cost,pct=cost>0?pnl/cost*100:null,prog=GOAL.target>0?val/GOAL.target:0;
 let v=val,m=0;const r=GOAL.ret/100/12;while(v<GOAL.target&&m<1200){v=v*(1+r)+GOAL.monthly;m++}
 const when=m<1200?new Date(new Date().getFullYear(),new Date().getMonth()+m,1):null,realT=when?GOAL.target/Math.pow(1+GOAL.infl/100,m/12):null;
 return{val,cost,pnl,pct,prog,m,when,realT,missing:Math.max(0,GOAL.target-val)}}
function snowHTML(){const k=snowCalc(),pc=Math.min(100,k.prog*100);
 return `<div class='card snowc'><div class='row'><h2>Kula Śnieżna</h2>${k.pct==null?`<span class='chip'>dodaj cenę zakupu</span>`:`<span class='chip ${k.pnl>=0?'ok':'er'}'>${k.pnl>=0?'Zysk':'Strata'} ${sg(k.pct)}%</span>`}</div>
<div class='grid' style='grid-template-columns:1fr 1fr'><div class='m'><span class='l'>Wartość portfela</span><b style='font-size:20px'>${f0(k.val)}</b><span class='sm'>USD</span></div><div class='m'><span class='l'>Wynik</span><b style='font-size:20px' class='${k.pnl>=0?'ok':'er'}'>${k.pct==null?'—':(k.pnl>=0?'+':'−')+f0(Math.abs(k.pnl))}</b><span class='sm'>USD${k.cost>0?' · koszt '+f0(k.cost):''}</span></div></div>
${HOLD.map(h=>{const v=PX[h.t]?h.a*PX[h.t]:null,p=h.c>0&&PX[h.t]?(PX[h.t]/h.c-1)*100:null;return `<div class='src sm'><span><b style='color:var(--t)'>${esc(h.t)}</b> ${h.a.toLocaleString('pl-PL',{maximumFractionDigits:8})}</span><span class='s ${p==null?'':p>=0?'ok':'er'}'>${v==null?'brak wyceny':f0(v)+' USD'}${p==null?'':' · '+sg(p)+'%'}</span></div>`}).join('')}
<div class='eb' style='margin-top:16px'>Cel nominalny</div>
<div class='row'><b class='big' style='font-size:22px'>${f0(GOAL.target)} USD</b><span class='sm'>${Math.round(pc)}%</span></div>
<div style='height:10px;border-radius:6px;background:var(--d);margin:8px 0'><div style='width:${pc}%;height:100%;border-radius:6px;background:${pc>=100?'var(--ok)':'var(--p)'}'></div></div>
<div class='row sm'><span>Brakuje</span><b style='color:var(--t)'>${f0(k.missing)} USD</b></div>
<div class='row sm'><span>Przy ${f0(GOAL.monthly)} USD/mies. i ${GOAL.ret}% rocznie</span><b style='color:var(--t)'>${k.missing<=0?'cel osiągnięty':k.when?k.when.toLocaleDateString('pl-PL',{month:'long',year:'numeric'}):'powyżej 100 lat'}</b></div>
${k.when&&k.missing>0?`<div class='row sm'><span>Za</span><b style='color:var(--t)'>${Math.floor(k.m/12)} lat ${k.m%12} mies.</b></div><div class='row sm'><span>Cel w dzisiejszych pieniądzach (inflacja ${GOAL.infl}%)</span><b style='color:var(--t)'>≈ ${f0(k.realT)} USD</b></div>`:''}
<button class='sbtn' data-cfg='hold' style='margin-top:10px'>Edytuj aktywa i cel</button><p class='sm'>Symulacja, nie prognoza. Wartość i postęp zmieniają się z cenami Twoich aktywów.</p></div>`}
const IC=(t,v,s,c)=>`<div class='row' style='min-height:44px;gap:8px;border-top:1px solid var(--d)'><span style='flex:1'>${t}<br><span class='sm'>${s}</span></span><b class='${c||''}'>${v}</b></div>`;

const season=()=>`<div class='card'><h2>Kontekst sezonowy</h2>${[['Lato i Q4','Letnie odbicie bywa normalne. W Q4 korekta akcji cz\u0119sto zamyka\u0142a cykl spadkowy BTC.'],['Szczyt apatyczny','Mniej entuzjazmu przy szczycie to wolniejsza kapitulacja i wi\u0119cej fa\u0142szywych wybi\u0107 w obie strony.'],['Rok midterm','Got\u00f3wka bywa rozs\u0105dna w roku midterm, ale nie na 20 lat.']].map(r=>`<details class='rw'><summary><span>${r[0]}</span><span class='mut'>\u203a</span></summary><p class='sm'>${r[1]}</p></details>`).join('')}<p class='sm'>Wzorce historyczne to kontekst, nie sygna\u0142.</p></div>`;
const KN=[['Cykle, nie proste linie','Cowen \u00b7 keynote','M2 na rekordzie i akcje blisko szczytu, a BTC ok. \u221250% od ATH. Zwi\u0105zek p\u0142ynno\u015bci z cen\u0105 nie jest lini\u0105 prost\u0105.','Macro \u203a P\u0142ynno\u015b\u0107: M2 zawsze obok ceny i spadku od ATH'],['Szczyt apatyczny','Cowen \u00b7 panel o cyklu 4-letnim','Gdy detal nie kupuje szczytu, kapitulacja dna te\u017c jest wolniejsza, wi\u0119c rosn\u0105 fa\u0142szywe wybicia (2015, 2019/20).','Chart Lab: wybicie potwierdzane dopiero zamkni\u0119ciem \u015bwiecy'],['Dno to okno, nie data','Cowen \u00b7 panel o cyklu 4-letnim','Bessy trwa\u0142y ok. 52\u201359 tygodni. Nie ma dok\u0142adnej daty.','Terminal: Zegar cyklu z zakresem tygodni'],['Q4 i akcje','Cowen \u00b7 panel o cyklu 4-letnim','BTC to aktywo risk-on. Korekta Nasdaq w Q4 cz\u0119sto \u0142\u0105czy\u0142a si\u0119 z dnem cyklu.','Macro: korelacja z Nasdaq i alert opisowy'],['Poziomy on-chain jako strefy resetu','Panel techniczny','Cena realizowana (\u015brednia cena wej\u015bcia posiadaczy) bywa celem \u201eresetu\u201d. Terminal price to poziom teoretyczny.','Risk \u203a On-chain: cena vs cena realizowana'],['10Y dyskontuje wszystko','Cowen \u00b7 keynote','Wzrost rentowno\u015bci d\u0142ugich to wiatr w twarz dla BTC. Rentowno\u015b\u0107 2Y cz\u0119sto prowadzi Fed.','Macro \u203a P\u0142ynno\u015b\u0107: 2Y, 10Y, 2Y\u201310Y'],['W\u0142asny wska\u017anik p\u0142ynno\u015bci','Cowen \u00b7 keynote','Dolar, globalna p\u0142ynno\u015b\u0107 netto i spready kredytowe w jednym wska\u017aniku. Wy\u017cej oznacza ci\u0105\u017cniejsze warunki.','Macro \u203a P\u0142ynno\u015b\u0107: wska\u017anik napi\u0119cia'],['Cykle d\u0142ugie','Panel makro','Benner, Kondratiew (surowce 20\u201330 lat), cykl 18-letni i biznesowy bywaj\u0105 wskazywane razem. To hipoteza, nie pewnik.','Macro \u203a Cykle: dodatkowe serie i zgodno\u015b\u0107']];
const know=()=>KN.map(k=>`<div class='card nt'><div class='row'><span class='chip'>${k[1]}</span></div><h3 style='margin-top:8px'>${k[0]}</h3><p>${k[2]}</p><p class='sm'><b style='color:var(--p)'>W aplikacji:</b> ${k[3]}</p></div>`).join('')+`<p class='sm'>Streszczenia w\u0142asnymi s\u0142owami z notatek z konferencji. Nie s\u0105 rekomendacj\u0105 inwestycyjn\u0105.</p>`;
let sellBase=load('cm_sb',100),sellPct=load('cm_sp',0),pair='BTC/USD',CP=load('cm_pairs',[]);
// Notowania par: BTC/USD na żywo z modelu, pozostałe z Binance przez most wykresów (cache 30 min). Bez wartości przykładowych.
const CH=()=>window.__CM_CHART__;
const PQ=p=>p==='BTC/USD'?{v:PX.BTC,ch:LV.chg,dec:2,unit:''}:(CH()&&CH().quote?CH().quote(p,()=>paintAsset()):null);
const PLIST=()=>CH()&&CH().pairs?CH().pairs():['BTC/USD'];
const fx=(n,d)=>n.toLocaleString('pl-PL',{minimumFractionDigits:d,maximumFractionDigits:d});
function ser(name){let s=1;for(const c of name)s=(s*31+c.charCodeAt(0))%2147483647||1;const r=()=>(s=s*16807%2147483647)/2147483647;let v=50,a=[];for(let i=0;i<60;i++){v+=(r()-.46)*6;a.push(v)}return a}
function paintAsset(){const c=$('apc');if(c)c.textContent=pair+' \u25be';const pe=$('aprice');if(!pe)return;const d=PQ(pair),ch=$('achg');
 if(d&&d.v){pe.textContent=fx(d.v,d.v>=1000&&!d.unit.includes('%')?0:d.dec)+d.unit;if(!isFinite(d.ch)){ch.className='mut';ch.style.color='';ch.textContent='zmiana: od jutra (zapisuję odczyty)'}else{ch.className='up';ch.style.color=d.ch>=0?'':'var(--er)';ch.textContent=(d.ch>=0?'\u25b2 +':'\u25bc \u2212')+fx(Math.abs(d.ch),2)+'% ('+(d.per||'24h')+')'}}
 else{pe.textContent='\u2014';ch.className='mut';ch.style.color='';ch.textContent='pobieram dane z Binance\u2026'}
 }
function assetSheet(){const ST=CH()&&CH().start?CH().start():[['BTC/USD','Bitcoin / dolar']],all=ST.concat(CP.filter(p=>!ST.some(x=>x[0]===p)).map(p=>[p,'para własna']));sheet2('Wybierz aktywo',`<div class='pairs'>${all.map(([p,l])=>`<button data-pair='${p}' style='${p===pair?'border-color:var(--p);color:var(--p)':''}'><b>${p}</b> <span class='sm' style='font-weight:400;color:var(--t3)'>${l}</span></button>`).join('')}</div><div class='row' style='gap:8px;margin-top:14px'><input class='fld' id='cpi' style='margin:0;text-transform:uppercase' placeholder='W\u0142asna para np. DOGE/USD'><button class='sbtn' id='cpa' style='width:60px'>+</button></div><p class='sm'>W\u0142asne pary pobieram z Binance: X/USD, X/BTC, X/ETH oraz X/XAU (z\u0142oto przez PAXG). Pojawi\u0105 si\u0119 te\u017c w Chart Lab.</p>`);
 document.querySelectorAll('[data-pair]').forEach(b=>b.onclick=()=>{pair=b.dataset.pair;save('cm_pair',pair);closeAll();paintAsset();drawAsset()});
 $('cpa').onclick=()=>{const v=$('cpi').value.trim().toUpperCase();if(!/^[A-Z0-9.]{2,10}(\/[A-Z0-9.]{2,10})?$/.test(v))return toast('Format: BAZA/KWOTA, np. SOL/BTC');if(!PLIST().includes(v)&&!CP.includes(v)){CP.push(v);save('cm_pairs',CP)}pair=v;save('cm_pair',v);closeAll();paintAsset()}}
const NN=365,DT=LV.daily&&LV.daily.length===NN?LV.daily.map(k=>new Date(k[0])):Array.from({length:NN},(_,i)=>{const d=new Date();d.setDate(d.getDate()-(NN-1-i));return d}),MN=['sty','lut','mar','kwi','maj','cze','lip','sie','wrz','pa\u017a','lis','gru'],SER={};
let AV={a:NN-91,b:NN-1},AC=null;
function ser2(name){if(SER[name])return SER[name];if(name==='BTC/USD'&&LV.daily&&LV.daily.length===NN){const l=LV.daily[NN-1][4];return SER[name]=LV.daily.map(k=>k[4]/l)}let s=1;for(const c of name)s=(s*31+c.charCodeAt(0))%2147483647||1;const r=()=>(s=s*16807%2147483647)/2147483647;let v=1,a=[];for(let i=0;i<NN;i++){v*=1+(r()-.485)*.035;a.push(v)}const l=a[NN-1];return SER[name]=a.map(x=>x/l)}
function drawAsset(){if(window.__CM_CHART__&&$('as-root'))return window.__CM_CHART__.asset($('as-root'),pair,$('ard'));if(0){const el=$('aspark');if(!el)return;const W=320,H=220,pr=50,ph=186,d=PD[pair],rd=$('ard');
 if(!d){el.innerHTML=`<line x1='0' x2='${W-pr}' y1='100' y2='100' stroke='var(--b)' stroke-dasharray='4 4'/><text x='10' y='90' font-size='11' fill='var(--t3)'>Czeka na \u017ar\u00f3d\u0142o danych</text>`;if(rd)rd.textContent='';return}
 const cur=d[0](),dec=d[1],S=ser2(pair).map(x=>x*cur),a=Math.max(0,Math.floor(AV.a)),b=Math.min(NN-1,Math.ceil(AV.b)),sp=AV.b-AV.a;
 let lo=1e18,hi=-1e18;for(let i=a;i<=b;i++){lo=Math.min(lo,S[i]);hi=Math.max(hi,S[i])}const pd=(hi-lo)*.1||1;lo-=pd;hi+=pd;
 const X=i=>(i-AV.a)/sp*(W-pr),Y=p=>6+(hi-p)/(hi-lo)*(ph-6);let s=`<clipPath id='ac'><rect x='0' y='0' width='${W-pr}' height='${H}'/></clipPath>`;
 for(let g=0;g<=3;g++){const p=lo+(hi-lo)*g/3;s+=`<line x1='0' x2='${W-pr}' y1='${Y(p)}' y2='${Y(p)}' stroke='var(--d)'/><text x='${W-4}' y='${Y(p)+3}' font-size='9' text-anchor='end' fill='var(--t3)'>${fx(p,dec)}</text>`}
 const pts=[];for(let i=a;i<=b;i++)pts.push(`${X(i).toFixed(1)},${Y(S[i]).toFixed(1)}`);
 s+=`<g clip-path='url(#ac)'><polygon points='${X(a)},${ph} ${pts.join(' ')} ${X(b)},${ph}' fill='var(--p)' opacity='.1' stroke='none'/><polyline points='${pts.join(' ')}' fill='none' stroke='var(--p)' stroke-width='2'/></g>`;
 const tk=[];if(sp<=50){const st=Math.max(1,Math.round(sp/4));for(let i=Math.ceil(AV.a);i<=AV.b;i+=st)tk.push([i,DT[i].getDate()+'.'+('0'+(DT[i].getMonth()+1)).slice(-2)])}else for(let i=Math.ceil(AV.a);i<=AV.b;i++)if(DT[i].getDate()===1)tk.push([i,DT[i].getMonth()===0?String(DT[i].getFullYear()):MN[DT[i].getMonth()]]);
 s+=tk.map(t=>`<text x='${X(t[0])}' y='${ph+14}' font-size='9' fill='var(--t3)' text-anchor='middle'>${t[1]}</text>`).join('');
 const ci=Math.min(b,Math.max(a,AC==null?NN-1:AC)),cx=X(ci),cy=Y(S[ci]),last=ci===NN-1;
 s+=`<line x1='${cx}' x2='${cx}' y1='0' y2='${ph}' stroke='var(--t2)' stroke-dasharray='3 3'/><line x1='0' x2='${W-pr}' y1='${cy}' y2='${cy}' stroke='var(--t2)' stroke-dasharray='3 3'/><circle cx='${cx}' cy='${cy}' r='3.5' fill='var(--p)'/><rect x='${W-pr}' y='${cy-8}' width='${pr}' height='16' rx='4' fill='${last?'var(--ok)':'var(--s2)'}' stroke='var(--b)'/><text x='${W-pr/2}' y='${cy+3}' font-size='9' text-anchor='middle' fill='${last?'var(--bg)':'var(--t)'}'>${fx(S[ci],dec)}</text>`;
 el.innerHTML=s;const ch=(S[ci]/S[a]-1)*100;if(rd)rd.textContent=DT[ci].toLocaleDateString('pl-PL')+' \u00b7 '+fx(S[ci],dec)+d[3]+' \u00b7 '+(ch>=0?'+':'\u2212')+fx(Math.abs(ch),1)+'% od pocz\u0105tku okresu'}}
function initAsset(){const el=$('aspark');if(!el)return;const P=new Map();let st=null;
 const fr=e=>{const r=el.getBoundingClientRect();return Math.min(1,Math.max(0,(e.clientX-r.left)/r.width*320/270))};
 const idx=e=>Math.round(AV.a+fr(e)*(AV.b-AV.a));
 const win=(pa,pb,k,f0,f1)=>{const sp=Math.max(10,Math.min(NN-1,(pb-pa)*k)),an=pa+(pb-pa)*f0;let a=an-sp*f1;a=Math.max(0,Math.min(NN-1-sp,a));AV={a,b:a+sp}};
 el.onpointerdown=e=>{try{el.setPointerCapture(e.pointerId)}catch(x){}P.set(e.pointerId,e);if(P.size===1)AC=idx(e);else if(P.size===2){const[p,q]=[...P.values()];st={d:Math.abs(p.clientX-q.clientX)||1,a:AV.a,b:AV.b,f:(fr(p)+fr(q))/2}}drawAsset()};
 el.onpointermove=e=>{if(e.pointerType==='mouse'&&!P.size){AC=idx(e);return drawAsset()}if(!P.has(e.pointerId))return;P.set(e.pointerId,e);if(P.size>=2&&st){const[p,q]=[...P.values()];win(st.a,st.b,st.d/(Math.abs(p.clientX-q.clientX)||1),st.f,(fr(p)+fr(q))/2)}else AC=idx(e);drawAsset()};
 el.onpointerup=el.onpointercancel=e=>{P.delete(e.pointerId);st=null};
 el.onwheel=e=>{e.preventDefault();const f=fr(e);win(AV.a,AV.b,e.deltaY>0?1.15:.87,f,f);drawAsset()};
 document.querySelectorAll('[data-az]').forEach(b=>b.onclick=()=>{const n=+b.dataset.az;AV={a:NN-1-n,b:NN-1};drawAsset()})}
let mf=0;const DAY=864e5,NOW=()=>new Date();
const SUPPLY=h=>{let s=0,r=50,x=h+1;while(x>0&&r>1e-8){const b=Math.min(x,210000);s+=b*r;x-=b;r/=2}return s};
window.__CM_CUR__=()=>({page:cur,an,sub:SUB[cur==='analiza'?an:cur],picks:Object.fromEntries(LY.LAYOUT.flatMap(t=>t.subs.flatMap(x=>x.blocks.filter(b=>b.sw).map(b=>[b.sw,PICK[b.sw]||0])))),mf});
const navSet=t=>{const r=LY.resolve(t);if(r.an)an=r.an;if(r.sub)SUB[r.page==='analiza'?an:r.page]=r.sub;Object.assign(PICK,r.picks);if(r.mf!=null)mf=r.mf;cur=r.page};
window.__CM_NAV__=(t,quiet)=>{if(quiet){navSet(t);render();return}closeAll();navSet(t);render();scrollTo(0,0);setTimeout(()=>{if(t.sheet==='set')openSet();else if(t.sheet==='help')document.getElementById('d-help')?.click();else if(t.sheet==='dca')cfgDca();else if(t.sheet==='hold')cfgHold();else if(t.sheet&&t.sheet.indexOf('info:')===0)info(t.sheet.slice(5));if(t.find&&window.__CM_FIND__)window.__CM_FIND__(t.find)},80)};
const CYX=[
['Halving BTC','4 lata','Rynek','Obliczone',()=>(NOW()-new Date(2024,3,20))/(1461*DAY),()=>Math.round((NOW()-new Date(2024,3,20))/DAY)+' dni od halvingu (kwiecie\u0144 2024). Dno 2022 wypad\u0142o ok. 925 dni po poprzednim halvingu.','Kalendarz halving\u00f3w'],
['Zegar BTC od szczytu','52\u201358 tyg. bessy','Rynek','Obliczone',()=>(NOW()-new Date(2025,9,6))/(406*DAY),()=>Math.round((NOW()-new Date(2025,9,6))/DAY)+' dni od szczytu (pa\u017adziernik 2025). Trzy poprzednie dna: 363\u2013406 dni po szczycie. To okno, nie data.','Cena dzienna, data szczytu'],
['Cykl prezydencki USA','4 lata','Kalendarz','Obliczone',()=>(NOW()-new Date(2025,0,20))/(1461*DAY),()=>'Rok 2 z 4 (midterm), wybory 3.11.2026 za nami. Historycznie najs\u0142abszy rok cyklu, po wyborach statystycznie lepiej.','Kalendarz wybor\u00f3w'],
['Sezonowo\u015b\u0107 12-mies.','12 miesi\u0119cy','Kalendarz','Obliczone',()=>(NOW()-new Date(NOW().getFullYear(),0,1))/(365*DAY),()=>'Koniec roku. Wzorce sezonowe s\u0105 s\u0142abe statystycznie, to kontekst.','Ceny miesi\u0119czne'],
['FOMC','8 posiedze\u0144 rocznie','Kalendarz','Dane',null,'Ostatnie posiedzenie 8\u20139.12.2026 (wg raportu Cowena). Okresy przed i po decyzji zwi\u0119kszaj\u0105 zmienno\u015b\u0107.','Kalendarz Fed'],
['Kitchin (zapasy)','3\u20135 lat','Gospodarka','Dane',null,'Cykl zapas\u00f3w firm. Faza wymaga odczyt\u00f3w ISM i zapas\u00f3w.','ISM, zapasy (FRED)'],
['Juglar (inwestycje)','7\u201311 lat','Gospodarka','Dane',null,'Cykl biznesowy. Cowen opisuje fazy p\u00f3\u017anego cyklu przy bezrobociu ok. 4,1%.','Inwestycje, PKB, bezrobocie'],
['Merrill Lynch Investment Clock','4 fazy','Gospodarka','Dane',null,'Odbicie, przegrzanie, stagflacja, reflacja wg wzrostu i inflacji. Energia podbija inflacj\u0119 przy s\u0142abn\u0105cym zatrudnieniu (hipoteza).','Wzrost vs inflacja'],
['Rotacja sektorowa','zale\u017cna od fazy','Sektory','Dane',null,'Kt\u00f3re sektory prowadz\u0105 w danej fazie cyklu. Wymaga ETF-\u00f3w sektorowych.','Indeksy sektorowe'],
['P\u00f3\u0142przewodniki i technologia','3\u20135 lat','Sektory','Dane',null,'Cykl popytu na uk\u0142ady scalone i inwestycji technologicznych.','Sprzeda\u017c, zam\u00f3wienia, SOX'],
['Capex energia i przemys\u0142','7\u201310 lat','Sektory','Dane',null,'Cykl inwestycji w energi\u0119 i przemys\u0142. Ropa napina inflacj\u0119.','Capex, ropa'],
['Budowlany','10\u201320 lat','Sektory','Dane',null,'Pozwolenia i rozpocz\u0119te budowy.','Housing starts (FRED)'],
['Polityka monetarna','lata','Kredyt','Dane',null,'Wg raport\u00f3w Cowena Fed wznowi\u0142 podwy\u017cki jesieni\u0105 2026.','Stopa Fed, bilans'],
['Stopy procentowe','lata','Kredyt','Dane',null,'Szczyt rentowno\u015bci 10Y i 30Y w 2026 (wg raportu z wrze\u015bnia).','DGS10, DGS30'],
['Krzywa dochodowa','odwr\u00f3cenie \u2192 normalizacja','Kredyt','Dane',null,'Po g\u0142\u0119bokim i d\u0142ugim odwr\u00f3ceniu krzywa si\u0119 normalizuje. To bywa przedrecesyjne.','T10Y2Y (FRED)'],
['Kredytowy','8\u201310 lat','Kredyt','Dane',null,'25.11.2026: spready HY 377 pb, CCC 1417 pb (wg Cowena). Szerokie spready jeszcze niskie.','BAMLH0A0HYM2, CCC'],
['Upad\u0142o\u015bci i niewyp\u0142acalno\u015bci','zale\u017cny od kredytu','Kredyt','Dane',null,'Bankructwa zwykle zaczynaj\u0105 rosn\u0105\u0107 po rozszerzeniu spread\u00f3w.','Statystyki upad\u0142o\u015bci, CCC'],
['P\u0142ynno\u015b\u0107 globalna','ok. 5 lat','Kredyt','Dane',null,'M2 i bilanse bank\u00f3w centralnych. Rekord M2 nie gwarantuje wzrost\u00f3w.','M2, bilanse CB'],
['Dolar (DXY)','7\u201310 lat','Kredyt','Dane',null,'DXY ok. 102 pod koniec pa\u017adziernika, najwy\u017cej od marca 2025 (wg Cowena).','DXY'],
['Inflacja','zmienna','Gospodarka','Dane',null,'Energia i ceny producenckie napinaj\u0105 inflacj\u0119 (wg raport\u00f3w Cowena).','CPI, PPI'],
['Z\u0142oto i srebro','wiele lat','Rynek','Dane',null,'Z\u0142oto zwykle dochodzi do dna jako pierwsze po szoku st\u00f3p (wg raportu z wrze\u015bnia).','XAU, XAG, relacje'],
['IPO i emisje','falowy','Rynek','Dane',null,'Fale du\u017cych IPO bywaj\u0105 sygna\u0142em p\u00f3\u017anej fazy. Warto notowa\u0107 g\u0142o\u015bne debiuty.','Kalendarz IPO'],
['Sentyment i psychologia','kr\u00f3tki i d\u0142ugi','Rynek','Dane',null,'Fear & Greed, uwaga spo\u0142eczna. Szczyt apatyczny r\u00f3\u017cni si\u0119 od euforycznego.','Fear & Greed, Google'],
['Kuznets (infrastruktura)','15\u201325 lat','D\u0142ugie','Hipoteza',null,'Cykl budownictwa, infrastruktury i demografii.','Budownictwo, demografia'],
['D\u0142ug d\u0142ugoterminowy (Dalio)','50\u201375 lat','D\u0142ugie','Hipoteza',null,'D\u0142ug rz\u0105dowy ro\u015bnie, odsetki ok. 1 bln USD rocznie (wg panelu). P\u00f3\u017ana faza wg zwolennik\u00f3w.','D\u0142ug/PKB, odsetki'],
['Wielki cykl imperi\u00f3w (Dalio)','ok. 250 lat','D\u0142ugie','Hipoteza',null,'Rywalizacja USA\u2013Chiny, populizm, d\u0142ug.','Wska\u017aniki Dalio'],
['Demograficzny','dekady','D\u0142ugie','Dane',null,'Dywidenda demograficzna i starzenie. Bardzo wolna zmienna.','Dane ONZ']];
const GR=['Wszystkie','Rynek','Kalendarz','Gospodarka','Kredyt','Sektory','D\u0142ugie','Cywilizacyjne'];
const mapa=()=>{const l=CYX.filter(c=>mf===0||c[2]===GR[mf]);return `<div class='card'><button class='row' data-nav='{"page":"analiza","feat":"where"}' style='width:100%;background:none;border:0;color:inherit;padding:0;min-height:44px'><span><b>Gdzie jesteśmy teraz</b><br><span class='sm'>zegary cykli na żywych danych</span></span><span class='mut'>›</span></button></div>`+pl('mf',GR,mf)+l.map(c=>`<details class='card rw' style='padding:0 16px'><summary style='min-height:56px'><span><b>${c[0]}</b><br><span class='sm'>${c[1]}</span></span><span class='chip ${c[3]==='Obliczone'?'ok':c[3]==='Hipoteza'?'wa':''}'>${c[3]}</span></summary>${c[4]?`<div style='height:8px;border-radius:5px;background:var(--d);margin-bottom:10px'><div style='width:${Math.round(Math.min(1,c[4]())*100)}%;height:100%;border-radius:5px;background:var(--p)'></div></div>`:''}<p class='sm'>${typeof c[5]==='function'?c[5]():c[5]}</p><p class='sm'><b style='color:var(--p)'>Dane:</b> ${c[6]}</p></details>`).join('')+(mf===0||GR[mf]==='Cywilizacyjne'?`<div data-feat='longcycles'></div>`:'')};
const lvl=()=>{const L=[['Cena realizowana',LV.rpLive||53200,LV.rpLive?LV.rpDate+' (BGeometrics)':'23.11.2026'],['Cena zr\u00f3wnowa\u017cona (balanced)',38000,'30.10.2026'],['1. percentyl siatki kwantylowej',72100,'30.10.2026'],['Mediana siatki kwantylowej',127100,'30.10.2026']];return `<div class='card'><div class='row'><h2>Poziomy do obserwacji</h2><span class='chip'>z raport\u00f3w</span></div>${L.map(l=>IC(l[0],f0(l[1])+' USD',l[2]+' \u00b7 cena '+((PX.BTC/l[1]-1)*100>=0?'+':'\u2212')+fx(Math.abs((PX.BTC/l[1]-1)*100),1)+'% wzgl\u0119dem poziomu','')).join('')}${IC('Z\u0142oty kieszonek (golden pocket)','47\u201367 tys. USD','strefa, w kt\u00f3rej mie\u015bci si\u0119 cena realizowana','')}<p class='sm'>Poziomy z raport\u00f3w Cowena, nie liczone na \u017cywo. Daty przy poziomach.</p></div>`};
const items=[['start','Pulpit','Najważniejsze metryki','home'],['analiza','Kompas','Werdykt, dno i szczyt, Akademia','term'],['analiza','Chart Lab','Wykresy i narzędzia','an'],['analiza','Ryzyko','Ryzyko, nastroje, on-chain','shield'],['analiza','Makro','Płynność, kalendarz, rynki','bank'],['analiza','Cykle','Gdzie jesteśmy, cykle BTC, mapa','an'],['raporty','Raporty','BRIEF, scenariusze, trening','rep']];
document.getElementById('drawer').innerHTML=`<div class="brand" style="padding:6px 4px"><img class="logo" src="/logo.png" alt=""><div>CycleMetric<small>by SAZ</small></div></div>
<label class="search">${S('srch')}<input placeholder="Szukaj w aplikacji…" aria-label="Szukaj"></label>`+
items.map((i,k)=>`<button class="item ${k===0?'act':''}" data-go="${i[0]}">${S(i[3])}<span>${i[1]}<small>${i[2]}</small></span></button>`).join('')+
`<hr style="border:0;border-top:1px solid var(--d);width:100%"><button class="item" id="d-set">${S('gear')}<span>Ustawienia<small>Motyw, preferencje</small></span></button><button class="item" id="d-help">${S('help')}<span>Pomoc<small>Aktualizacje, co nowego, FAQ</small></span></button>
<div class="fresh" style="margin-top:auto"><span class="dot" style="background:${srcDot()}"></span>${srcTxt()} · wersja ${window.__CM_VER__||''}</div>`;
document.querySelectorAll('#drawer [data-go]').forEach(b=>b.onclick=()=>{if(b.dataset.go==='analiza')an=mapAn(b.textContent);go(b.dataset.go)});
const $=id=>document.getElementById(id);
function closeAll(){if(cur==='wiecej'&&$('sheet2').classList.contains('on')){setTimeout(render,0)}$('sheet2').classList.remove('on');$('drawer').classList.remove('on');$('sheet').classList.remove('on');$('scrim').classList.remove('on')}
$('menu').onclick=()=>{$('drawer').classList.add('on');$('scrim').classList.add('on')};
function openSet(){closeAll();$('sheet').classList.add('on');$('scrim').classList.add('on')}
$('gear').onclick=openSet;$('d-set').onclick=openSet;$('closeSheet').onclick=closeAll;$('close2').onclick=closeAll;$('scrim').onclick=closeAll;
let theme='system';
function setTheme(t){theme=t;save('cm_theme',t);const r=document.documentElement;t==='system'?r.removeAttribute('data-theme'):r.setAttribute('data-theme',t);document.querySelectorAll('#themeSeg button').forEach(b=>b.classList.toggle('on',b.dataset.t===t))}
document.querySelectorAll('#themeSeg button').forEach(b=>b.onclick=()=>setTheme(b.dataset.t));
document.querySelectorAll('#denSeg button').forEach(b=>b.onclick=()=>{document.body.dataset.density=b.dataset.d;save('cm_density',b.dataset.d);document.querySelectorAll('#denSeg button').forEach(x=>x.classList.toggle('on',x===b))});{const dn=load('cm_density','standard');document.body.dataset.density=dn;const db=document.querySelector('#denSeg [data-d='+dn+']');if(db)db.classList.add('on')}setTheme(load('cm_theme','dark'));render();{const sp=document.getElementById('splash'),hd=()=>{sp.classList.add('off');setTimeout(()=>sp.remove(),450)};sp.onclick=hd;setTimeout(hd,matchMedia('(prefers-reduced-motion:reduce)').matches?500:1500)}

{const bd=document.querySelector('.top .badge');const upd=()=>{if(!bd)return;bd.textContent=String(NOTES.length);bd.style.display=NOTES.length?'':'none'};upd();setInterval(upd,1500)}
{const bb=document.querySelector('.top [aria-label=BRIEF]');if(bb)bb.onclick=()=>window.__CM_NAV__({page:'raporty',feat:'brief'})}
window.__CM_TOAST__=toast;window.__CM_PX__=()=>PX;
window.__CM_BACK__=()=>{const open=['sheet','sheet2','drawer'].some(id=>$(id)&&$(id).classList.contains('on'));if(open){closeAll();return true}if(cur!=='start'){go('start');return true}return false};
window.__CM_APPLY__=(d,full)=>{Object.assign(LV,d);if(d.prices)Object.assign(PX,d.prices);if(typeof d.chg==='number')PD['BTC/USD'][2]=d.chg;full?render():paint()};
