import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const html=fs.readFileSync(new URL('../index.html',import.meta.url),'utf8');
const tabs=fs.readFileSync(new URL('../assets/paper-model-tabs.js',import.meta.url),'utf8');
const js=fs.readFileSync(new URL('../assets/reverse3d.js',import.meta.url),'utf8');
new vm.Script(js,{filename:'assets/reverse3d.js'});
assert(tabs.includes("id:'reverse_v3'")&&tabs.includes("id:'reverse3d'"),'Separate V3 and Reverse3D tabs required');
assert(html.includes('/assets/reverse3d.js?'),'Reverse3D script must load');
assert(html.indexOf('/assets/paper-model-tabs.js?')<html.indexOf('/assets/reverse3d.js?'),'Tab container must initialize first');
const url=html.match(/const CLOUD_URL='([^']+)'/)?.[1],key=html.match(/const CLOUD_KEY='([^']+)'/)?.[1];
assert(url&&key);
const response=await fetch(url+'/rest/v1/gerball_reverse3d_snapshot?id=eq.1&select=report,refreshed_at',{headers:{apikey:key},signal:AbortSignal.timeout(15000)});
assert.equal(response.status,200,'Public read-only snapshot unavailable');
const payload=await response.json();assert.equal(payload.length,1);
const r=payload[0].report,s=r.summary;
assert.equal(r.version,'reverse3d_v1');assert.equal(r.model,'reverse3d');
assert.equal(r.records.length,s.bets);assert.equal(r.open_sequences.length,s.open);
assert.equal(new Set(r.records.map(x=>x.id)).size,r.records.length);
assert.equal(r.records.filter(x=>x.won).length,s.wins);
assert.equal(s.bets,s.wins+s.losses);
assert.equal(s.target,2*s.bets);
const close=(a,b)=>assert(Math.abs(a-b)<0.025,'Reconciliation mismatch: '+a+' vs '+b);
close(r.records.reduce((n,x)=>n+x.stake,0),s.stake);
close(r.records.reduce((n,x)=>n+x.pnl,0),s.pnl);
close(r.open_sequences.reduce((n,x)=>n+x.loss,0),s.open_loss);
close(r.open_sequences.reduce((n,x)=>n+x.shortfall,0),s.shortfall);
close(s.target-s.pnl,s.shortfall);
assert.equal(s.open,s.eligible+s.outside_or_unconfirmed);
const state=new Map();
for(const row of [...r.records].sort((a,b)=>a.date.localeCompare(b.date))){
 assert(['A','O25'].includes(row.market));
 assert((row.odds>=1.5&&row.odds<2)||(row.odds>=2.5&&row.odds<4));
 assert.equal(row.market,row.league==='P1'?'O25':'A');
 assert.equal(row.parts.length,2);
 close(row.parts.reduce((n,p)=>n+p.stake,0),row.stake);
 for(const p of row.parts){
  const k=row.league+'|'+p.team,t=state.get(k)||{level:1,loss:0};
  assert.equal(p.level,t.level);
  close(p.prior_loss,t.loss);
  close(p.stake,(t.loss+t.level)/(row.odds-1));
  state.set(k,row.won?{level:1,loss:0}:{level:t.level+1,loss:t.loss+p.stake});
 }
}
const unresolved=[...state.values()].filter(t=>t.level>1);
assert.equal(unresolved.length,s.open);
close(unresolved.reduce((n,t)=>n+t.loss,0),s.open_loss);
// Run the actual dashboard's validation and aggregation against the database.
const marker="const section=make('section',undefined,'card')";
assert(js.includes(marker),'Dashboard test seam missing');
const root={document:{getElementById:()=>({})}};
new vm.Script(js.replace(marker,"root.__reverse3dQA={validReport,aggregate,validDaily,dayRows,dailyTotals,dayUK,monthDays};return;\n"+marker)).runInNewContext({window:root});
assert(root.__reverse3dQA.validReport(r),'Frontend must accept reconciled server report');
close(root.__reverse3dQA.aggregate(r.records).pnl,s.pnl);
assert(!root.__reverse3dQA.validReport({...r,summary:{...s,open:s.open+1}}),'Frontend must reject corrupted totals');
console.log('Reverse3D: '+s.bets+' historical bets, '+s.open+' open sequences, carry-over and UI contract verified.');

// Frozen daily selections have their own public read-only history, separate from the replay.
const dailyResponse=await fetch(url+'/rest/v1/gerball_reverse3d_daily?select=match_date,report&order=match_date.desc&limit=3',{headers:{apikey:key},signal:AbortSignal.timeout(15000)});
assert.equal(dailyResponse.status,200,'Daily paper capture unavailable');
const captured=await dailyResponse.json();assert(Array.isArray(captured));
const qa=root.__reverse3dQA;
for(const x of captured)assert(qa.validDaily(x.report,x.match_date),'Invalid frozen capture');
const today=qa.dayUK(),fixture={version:'reverse3d_daily_v1',model:'reverse3d',date:today,captured_at:today+'T09:00:00Z',late:false,additional_source_rows:0,rows:[{
 id:'test',date:today,home:'Home Test',away:'Away Test',league:'F1',market:'A',odds:2.5,bookmaker:'Test archive',kickoff_at:today+'T19:45:00Z',
 allocation_status:'captured',source_status:'pending',won:null,paper_pnl:null,stake:4,parts:[{team:'Home Test',level:1,prior_loss:0,stake:2/3},{team:'Away Test',level:3,prior_loss:2,stake:10/3}]
}]};
assert(qa.validDaily(fixture,today));
assert(!qa.validDaily({...fixture,rows:[{...fixture.rows[0],stake:400}]},today),'Reject invalid frozen stake');
assert(!qa.validDaily({...fixture,rows:[fixture.rows[0],fixture.rows[0]]},today),'Reject duplicated selections');
const pending=qa.dayRows(r,new Map([[today,fixture]]),today);
assert.equal(pending.length,1);assert.equal(pending[0].frozen,true);
assert.equal(qa.dailyTotals(pending).pending,1);
assert.equal(qa.dailyTotals(pending).stake,4);
assert.equal(qa.dailyTotals(pending).settledStake,0);
assert.equal(qa.dailyTotals(pending).roi,null);
const settled={...pending[0],won:true,pnl:6,status:'settled'};
assert.equal(qa.dailyTotals([settled]).pnl,6);
assert.equal(qa.dailyTotals([settled]).wins,1);
assert.equal(qa.dailyTotals([settled]).roi,150);
assert.equal(qa.dayRows(r,new Map([[today,fixture]]),today,'P1').length,0);
assert.equal(qa.monthDays('2024-02').length,29);
// Exercise actual page initialization, navigation and rendering without network or a browser.
class Element{
 constructor(tag){this.tagName=tag;this.children=[];this.dataset={};this.value='';this.hidden=false;this.textContent='';this.listeners={};this.style={setProperty(){}};this.classList={toggle(){}};}
 append(...items){this.children.push(...items);}
 replaceChildren(...items){this.children=items;}
 setAttribute(k,v){this[k]=v;}
 addEventListener(k,fn){this.listeners[k]=fn;}
}
const uiPane=new Element('section'),uiHost=new Element('div'),uiView=new Element('div');
uiHost.dataset.paperTab='reverse3d';
const doc={getElementById:id=>({'paperBets':uiHost,'view-picks':uiView,'gb-paper-pane-reverse3d':uiPane}[id]),createElement:tag=>new Element(tag),addEventListener(){}};
const uiRoot={document:doc,addEventListener(){},fetch:async path=>({ok:true,json:async()=>path.includes('gerball_reverse3d_daily')?[{match_date:today,report:fixture}]:[{report:r,refreshed_at:new Date().toISOString()}]})};
new vm.Script(js).runInNewContext({window:uiRoot,CLOUD_URL:'https://test.invalid',CLOUD_KEY:'test',AbortController,AbortSignal});
await new Promise(resolve=>setImmediate(resolve));
const tree=node=>[node,...node.children.flatMap(tree)];
const nodes=tree(uiPane),texts=nodes.map(x=>x.textContent);
assert(texts.includes("Today's paper bets"),'Today-first heading missing');
assert(texts.includes('Home Test v Away Test'),'Pending selection must render');
assert(texts.includes('Away Test to win'),'Selection text missing');
assert(texts.includes('4.00 u'),'Frozen paper stake missing');
assert(texts.includes('Pending'),'Pending result missing');
assert(texts.some(x=>x.includes('Away Test · L3')),'Team recovery level missing');
assert(nodes.some(x=>x.dataset.date===today),'Clickable day missing');
const sections=uiPane.children[0].children;
assert.equal(sections[0].className,'gb-pnl-summary-card','Overall summary first');
assert.equal(sections[1].className,'gb-pnl-chart-card','Chart second');
assert.equal(sections[2].className,'gb-pnl-ledger','Selected-day paper bets immediately after the chart');
assert(texts.includes('Total paper units: 4.00 u · 1 selection'),'Prominent total paper units must render');
assert(texts.includes('Paper units · odds 2.50'),'Per-match units and odds label missing');
assert(sections[2].children.findIndex(x=>x.className==='gb-pnl-bet-list')<sections[2].children.findIndex(x=>x.className==='gb-pnl-month-stats'),'Selection cards must precede detailed day totals');
const oldDay=nodes.find(x=>x.dataset.date&&x.dataset.date<today);
if(oldDay){oldDay.listeners.click();assert(tree(uiPane).some(x=>x.textContent.startsWith('Paper bets · ')),'Day navigation must update daily list');}
console.log('Reverse3D: frozen daily capture, chart-following cards, explicit units, pending state and calendar navigation verified.');
