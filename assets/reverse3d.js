(function(root){'use strict';
const doc=root.document,host=doc.getElementById('paperBets'),view=doc.getElementById('view-picks'),pane=doc.getElementById('gb-paper-pane-reverse3d');
if(!host||!view||!pane)return;
const make=(tag,value,cls)=>{const n=doc.createElement(tag);if(value!==undefined)n.textContent=String(value);if(cls)n.className=cls;return n};
const number=new Intl.NumberFormat('en-GB',{minimumFractionDigits:2,maximumFractionDigits:2});
const units=n=>Number.isFinite(Number(n))?number.format(Number(n))+' u':'—';
const signed=n=>(Number(n)>0?'+':'')+units(n);
const seasonName=s=>s&&s.length===4?'20'+s.slice(0,2)+'/'+s.slice(2):s||'—';
const leagues={SP1:'Spain',I1:'Italy',F1:'France',T1:'Turkey',P1:'Portugal'};
const markets={A:'Away win',O25:'Over 2.5 goals'};
const statuses={active:'Eligible · played this season',awaiting_selection:'Eligible · awaiting selection',outside_model:'Outside qualifying leagues',unconfirmed:'League status unconfirmed'};
const finite=n=>typeof n==='number'&&Number.isFinite(n);
function validReport(r){
 if(!r||r.version!=='reverse3d_v1'||r.model!=='reverse3d'||!Array.isArray(r.records)||!Array.isArray(r.open_sequences)||!r.summary)return false;
 const s=r.summary;
 if(!['bets','wins','losses','stake','pnl','open','open_loss','open_target','shortfall','target','drawdown','max_stake','max_daily','max_level','eligible','outside_or_unconfirmed'].every(k=>finite(s[k])))return false;
 const ids=new Set();
 for(const x of r.records){
  if(!x||typeof x.id!=='string'||ids.has(x.id)||typeof x.home!=='string'||typeof x.away!=='string'||typeof x.won!=='boolean'||!finite(x.stake)||x.stake<0||!finite(x.pnl)||!finite(x.odds)||x.odds<=1||!Array.isArray(x.parts)||x.parts.length!==2||!x.parts.every(t=>Number.isInteger(t.level)&&t.level>=1&&finite(t.stake)&&finite(t.prior_loss)))return false;
  ids.add(x.id);
 }
 if(r.open_sequences.some(x=>!x||typeof x.team!=='string'||!Number.isInteger(x.level)||x.level<2||!finite(x.loss)||!finite(x.target_profit)||!finite(x.shortfall)||!Object.hasOwn(statuses,x.status)))return false;
 const close=(a,b)=>Math.abs(a-b)<0.025;
 return s.bets===r.records.length&&s.wins===r.records.filter(x=>x.won).length&&s.losses===s.bets-s.wins&&s.open===r.open_sequences.length&&s.eligible+s.outside_or_unconfirmed===s.open&&close(s.stake,r.records.reduce((a,x)=>a+x.stake,0))&&close(s.pnl,r.records.reduce((a,x)=>a+x.pnl,0))&&close(s.target-s.pnl,s.shortfall)&&close(s.shortfall,r.open_sequences.reduce((a,x)=>a+x.shortfall,0));
}
function aggregate(rows){
 const a={bets:0,wins:0,losses:0,stake:0,pnl:0,max_stake:0,max_level:0,drawdown:0,max_daily:0};
 const days=new Map();
 for(const r of rows){
  a.bets++;a.wins+=r.won?1:0;a.losses+=r.won?0:1;a.stake+=r.stake;a.pnl+=r.pnl;
  a.max_stake=Math.max(a.max_stake,r.stake);a.max_level=Math.max(a.max_level,...r.parts.map(x=>x.level));
  const d=days.get(r.date)||{pnl:0,stake:0};d.pnl+=r.pnl;d.stake+=r.stake;days.set(r.date,d);
 }
 let cum=0,peak=0;
 for(const [,d] of [...days].sort((a,b)=>a[0].localeCompare(b[0]))){cum+=d.pnl;peak=Math.max(peak,cum);a.drawdown=Math.max(a.drawdown,peak-cum);a.max_daily=Math.max(a.max_daily,d.stake);}
 a.roi=a.stake?100*a.pnl/a.stake:null;return a;
}
const section=make('section',undefined,'card'),title=make('h2','Reverse3D · Continuous team recovery');
const intro=make('p','Historical paper research only. Each team has its own recovery sequence, carried across seasons. Both teams contribute to each qualifying V3 selection. No bets are placed; results are based on settled records only. Historical returns do not guarantee recovery.','muted');
const updated=make('p','Loading verified database report…','muted');updated.setAttribute('role','status');
const refresh=make('button','Refresh report','secondary');refresh.type='button';
const actions=make('div',undefined,'actions');actions.append(refresh);
section.append(title,intro,actions,updated);
const filter=make('div',undefined,'controls');
function selectField(label,items){
 const wrap=make('div'),caption=make('label',label),sel=make('select');sel.setAttribute('aria-label',label);
 for(const [v,t]of items){const o=make('option',t);o.value=v;sel.append(o);}
 wrap.append(caption,sel);filter.append(wrap);return sel;
}
const season=selectField('Season',[['','All seasons']]);
const league=selectField('League',[['','All leagues'],...Object.entries(leagues)]);
const month=selectField('Month',[['','All months']]);
const searchWrap=make('div'),search=make('input');search.type='search';search.placeholder='Find a team';search.setAttribute('aria-label','Find a team');searchWrap.append(make('label','Search match history'),search);filter.append(searchWrap);
section.append(filter);
const stats=make('div',undefined,'grid');section.append(stats);
const chart=make('section',undefined,'card'),chartTitle=make('h2','Monthly P&L'),chartBody=make('div');chart.append(chartTitle,chartBody);
const seasonsCard=make('section',undefined,'card');seasonsCard.append(make('h2','Season comparison · continuous carry-over'),make('p','All seasons. The team state is never reset by a display filter.','muted'));
const recovery=make('section',undefined,'card');recovery.append(make('h2','Outstanding team sequences'),make('p','Current recovery state across all seasons, not just the displayed match filter. Teams outside the qualifying leagues are dormant; unconfirmed teams lack current-season match evidence.','muted'));
const recStats=make('div',undefined,'grid'),recSelect=make('select');recSelect.setAttribute('aria-label','Recovery status');
for(const [v,t]of [['','All open sequences'],...Object.entries(statuses)]){const o=make('option',t);o.value=v;recSelect.append(o);}
recovery.append(recStats,recSelect);
const history=make('section',undefined,'card');history.append(make('h2','Verified match history'));
const recTable=table(['Team','League','Started','Next level','Unrecovered stakes','Missed profit','Shortfall','Last selection','Status']);
const seasonTable=table(['Season','Bets','Wins','Losses','Staked','P&L','ROI','Largest stake','Max level']);
const betsTable=table(['Date','Match','League','Market','Odds','Team levels','Paper stake','Result','P&L','Source']);
recovery.append(recTable.wrap);seasonsCard.append(seasonTable.wrap);history.append(betsTable.wrap);
function table(columns){
 const wrap=make('div',undefined,'scroll'),t=make('table'),thead=make('thead'),tr=make('tr'),body=make('tbody');
 for(const c of columns)tr.append(make('th',c));thead.append(tr);t.append(thead,body);wrap.append(t);return {wrap,body,columns:columns.length};
}
function fill(t,rows){
 t.body.replaceChildren();
 if(!rows.length){const tr=make('tr'),td=make('td','No matching records.','muted');td.colSpan=t.columns;tr.append(td);t.body.append(tr);return;}
 for(const cells of rows){const tr=make('tr');for(const value of cells)tr.append(make('td',value));t.body.append(tr);}
}
function tiles(host,entries){
 host.replaceChildren();
 for(const [name,value] of entries){const card=make('div',undefined,'card'),v=make('div',value,'value');card.append(make('label',name),v);host.append(card);}
}
const pageLabel=make('span','','muted'),prev=make('button','Previous','secondary'),next=make('button','Next','secondary'),pager=make('div',undefined,'actions');
prev.type=next.type='button';pager.append(prev,pageLabel,next);history.append(pager);
pane.append(section,chart,seasonsCard,recovery,history);
let report=null,page=0,lastLoaded=0,controller=null;const PAGE=50;
function options(sel,items){const value=sel.value;sel.replaceChildren();for(const [v,t]of items){const o=make('option',t);o.value=v;sel.append(o);}sel.value=items.some(x=>x[0]===value)?value:'';}
function filtered(){const q=search.value.trim().toLowerCase();return report.records.filter(r=>(!season.value||r.season===season.value)&&(!league.value||r.league===league.value)&&(!month.value||r.date.slice(0,7)===month.value)&&(!q||(r.home+' '+r.away).toLowerCase().includes(q)));}
function render(){
 if(!report)return;
 const rows=filtered(),a=aggregate(rows),s=report.summary;
 tiles(stats,[['Net P&L',signed(a.pnl)],['ROI',a.roi===null?'—':number.format(a.roi)+'%'],['Bets',a.bets],['Wins / losses',a.wins+' / '+a.losses],['Total staked',units(a.stake)],['Largest match stake',units(a.max_stake)],['Largest daily stake',units(a.max_daily)],['Drawdown (daily closes)',units(a.drawdown)],['Highest level',a.max_level]]);
 const groups=new Map();
 for(const r of rows){const key=r.date.slice(0,7);groups.set(key,(groups.get(key)||0)+r.pnl);}
 chartBody.replaceChildren();const monthly=[...groups].sort((a,b)=>a[0].localeCompare(b[0])),scale=Math.max(1,...monthly.map(x=>Math.abs(x[1])));
 if(!monthly.length)chartBody.append(make('p','No matching months.','muted'));
 for(const [key,value]of monthly){const row=make('div');row.style.cssText='display:grid;grid-template-columns:80px minmax(30px,1fr) 100px;gap:12px;align-items:center;margin:6px 0';
  const track=make('div');track.style.cssText='background:#21344a;height:12px;border-radius:6px;overflow:hidden';
  const bar=make('div');bar.style.cssText='height:100%;border-radius:6px;background:'+(value>=0?'#70d7ac':'#ff8795')+';width:'+Math.min(100,Math.abs(value)/scale*100)+'%';track.append(bar);row.append(make('span',key,'muted'),track,make('span',signed(value),value>=0?'positive':'negative'));chartBody.append(row);}
 const bySeason=[...new Set(report.records.map(r=>r.season))].sort();
 fill(seasonTable,bySeason.map(key=>{const x=aggregate(report.records.filter(r=>r.season===key));return [seasonName(key),x.bets,x.wins,x.losses,units(x.stake),signed(x.pnl),x.roi===null?'—':number.format(x.roi)+'%',units(x.max_stake),x.max_level];}));
 const outside=report.open_sequences.filter(x=>x.status==='outside_model'),unknown=report.open_sequences.filter(x=>x.status==='unconfirmed');
 const dormant=outside.concat(unknown),dormantLoss=dormant.reduce((n,x)=>n+x.loss,0),dormantGap=dormant.reduce((n,x)=>n+x.shortfall,0);
 tiles(recStats,[['Open sequences',s.open],['Eligible',s.eligible],['Outside qualifying leagues',outside.length],['League status unconfirmed',unknown.length],['Unrecovered stakes',units(s.open_loss)],['Missed target profit',units(s.open_target)],['Total shortfall',units(s.shortfall)],['Outside / unconfirmed losses',units(dormantLoss)],['Outside / unconfirmed shortfall',units(dormantGap)]]);
 fill(recTable,report.open_sequences.filter(x=>!recSelect.value||x.status===recSelect.value).map(x=>[x.team,leagues[x.league]||x.league,seasonName(x.origin),x.level,units(x.loss),units(x.target_profit),units(x.shortfall),x.last_day,statuses[x.status]]));
 const sorted=[...rows].sort((a,b)=>b.date.localeCompare(a.date)||b.id.localeCompare(a.id)),maxPage=Math.max(0,Math.ceil(sorted.length/PAGE)-1);page=Math.max(0,Math.min(page,maxPage));
 fill(betsTable,sorted.slice(page*PAGE,(page+1)*PAGE).map(r=>[r.date,r.home+' v '+r.away,leagues[r.league]||r.league,markets[r.market]||r.market,number.format(r.odds),r.parts.map(x=>x.team+' L'+x.level).join(' / '),units(r.stake),r.won?'Won':'Lost',signed(r.pnl),r.retrospective?'Retrospective':'Recorded selection']));
 pageLabel.textContent=sorted.length?'Page '+(page+1)+' of '+(maxPage+1)+' · '+sorted.length+' matches':'0 matches';prev.disabled=page===0;next.disabled=page>=maxPage;
}
function active(){return !view.hidden&&host.dataset.paperTab==='reverse3d';}
async function load(force=false){
 if(!active()||(!force&&report&&Date.now()-lastLoaded<60000))return;
 controller?.abort();const ctrl=new AbortController();controller=ctrl;refresh.disabled=true;updated.textContent='Refreshing verified database report…';
 try{
  const url=CLOUD_URL+'/rest/v1/gerball_reverse3d_snapshot?id=eq.1&select=report,refreshed_at';
  const response=await root.fetch(url,{headers:{apikey:CLOUD_KEY},signal:AbortSignal.any([ctrl.signal,AbortSignal.timeout(20000)]),cache:'no-store'});
  if(!response.ok)throw new Error('report unavailable');const data=await response.json();
  if(!Array.isArray(data)||data.length!==1||!validReport(data[0].report))throw new Error('invalid report');
  if(controller!==ctrl||!active())return;
  report=data[0].report;lastLoaded=Date.now();
  options(season,[['','All seasons'],...[...new Set(report.records.map(r=>r.season))].sort().reverse().map(s=>[s,seasonName(s)])]);
  options(month,[['','All months'],...[...new Set(report.records.map(r=>r.date.slice(0,7)))].sort().reverse().map(m=>[m,m])]);
  updated.textContent='Verified through '+report.through_date+' · refreshed '+new Date(data[0].refreshed_at).toLocaleString('en-GB',{timeZone:'Europe/London'})+' UK · '+report.summary.pending+' unsettled V3 records excluded · '+report.summary.excluded_conflicts+' conflicting same-day records excluded.';
  render();
 }catch(e){if(controller===ctrl&&!ctrl.signal.aborted)updated.textContent=report?'Refresh failed. Showing the previously loaded report.':'Reverse3D report is temporarily unavailable.';}
 finally{if(controller===ctrl)refresh.disabled=false;}
}
for(const control of [season,league,month,search,recSelect])control.addEventListener(control===search?'input':'change',()=>{page=0;render();});
prev.addEventListener('click',()=>{page--;render();});next.addEventListener('click',()=>{page++;render();});
refresh.addEventListener('click',()=>load(true));
function activate(){if(active())load();else controller?.abort();}
root.addEventListener('gerball:paper-tabchange',activate);root.addEventListener('gerball:viewchange',activate);
doc.addEventListener('visibilitychange',()=>{if(!doc.hidden&&active())load();});
activate();
})(window);
