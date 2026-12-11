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
new vm.Script(js.replace(marker,"root.__reverse3dQA={validReport,aggregate};return;\n"+marker)).runInNewContext({window:root});
assert(root.__reverse3dQA.validReport(r),'Frontend must accept reconciled server report');
close(root.__reverse3dQA.aggregate(r.records).pnl,s.pnl);
assert(!root.__reverse3dQA.validReport({...r,summary:{...s,open:s.open+1}}),'Frontend must reject corrupted totals');
console.log('Reverse3D: '+s.bets+' historical bets, '+s.open+' open sequences, carry-over and UI contract verified.');
