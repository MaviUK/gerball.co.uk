(function(root){'use strict';
const doc=root.document,host=doc.getElementById('paperBets'),view=doc.getElementById('view-picks'),pane=doc.getElementById('gb-paper-pane-reverse3d');
if(!host||!view||!pane)return;
const make=(tag,value,cls)=>{const n=doc.createElement(tag);if(value!==undefined)n.textContent=String(value);if(cls)n.className=cls;return n};
const number=new Intl.NumberFormat('en-GB',{minimumFractionDigits:2,maximumFractionDigits:2});
const units=n=>n!==null&&n!==undefined&&Number.isFinite(Number(n))?number.format(Number(n))+' u':'—';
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
function dayUK(value=new Date()){
 const p=Object.fromEntries(new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/London',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(value).map(x=>[x.type,x.value]));
 return p.year+'-'+p.month+'-'+p.day;
}
const dayLabel=d=>new Intl.DateTimeFormat('en-GB',{dateStyle:'long',timeZone:'Europe/London'}).format(new Date(d+'T12:00:00Z'));
const timeLabel=d=>Number.isFinite(Date.parse(d))?new Intl.DateTimeFormat('en-GB',{hour:'2-digit',minute:'2-digit',timeZone:'Europe/London'}).format(new Date(d))+' UK':'—';
function monthDays(m){const last=new Date(Date.UTC(+m.slice(0,4),+m.slice(5,7),0)).getUTCDate();return Array.from({length:last},(_,i)=>m+'-'+String(i+1).padStart(2,'0'))}
function validDaily(r,date){
 if(!r||r.version!=='reverse3d_daily_v1'||r.model!=='reverse3d'||r.date!==date||typeof r.late!=='boolean'||!Array.isArray(r.rows)||!Number.isInteger(r.additional_source_rows)||r.additional_source_rows<0||!Number.isFinite(Date.parse(r.captured_at)))return false;
 const ids=new Set();
 for(const x of r.rows){
  if(!x||typeof x.id!=='string'||ids.has(x.id)||x.date!==date||typeof x.home!=='string'||typeof x.away!=='string'||!Object.hasOwn(leagues,x.league)||x.market!==(x.league==='P1'?'O25':'A')||!finite(x.odds)||x.odds<=1||!Array.isArray(x.parts)||!['captured','after_kickoff','unavailable','same_day_conflict','prior_unsettled'].includes(x.allocation_status)||!['pending','review','settled','odds_unavailable'].includes(x.source_status)||!(x.won===null||typeof x.won==='boolean')||!(x.paper_pnl===null||finite(x.paper_pnl)))return false;
  ids.add(x.id);
  if(x.allocation_status==='captured'){
   if(!finite(x.stake)||x.stake<=0||x.parts.length!==2||!x.parts.every(p=>typeof p.team==='string'&&Number.isInteger(p.level)&&p.level>=1&&finite(p.prior_loss)&&p.prior_loss>=0&&finite(p.stake)&&p.stake>0&&Math.abs(p.stake-(p.prior_loss+p.level)/(x.odds-1))<0.0001)||Math.abs(x.parts.reduce((n,p)=>n+p.stake,0)-x.stake)>0.0001)return false;
  }else if(x.stake!==null||x.parts.length!==0)return false;
 }
 return true;
}
function dayRows(r,snapshots,date,league='',query=''){
 const d=snapshots.get(date);
 const rows=d?d.rows.map(x=>({...x,frozen:true,pnl:x.paper_pnl,status:x.source_status})):r.records.filter(x=>x.date===date).map(x=>({...x,frozen:false,status:'settled'}));
 return rows.filter(x=>(!league||league===x.league)&&(!query||(x.home+' '+x.away+' '+(leagues[x.league]||'')+' '+(markets[x.market]||'')).toLowerCase().includes(query)));
}
function dailyTotals(rows){
 const a={bets:rows.length,wins:0,losses:0,pending:0,unallocated:0,stake:0,settledStake:0,pnl:0,roi:null};
 for(const x of rows){
  if(!finite(x.stake)){a.unallocated++;continue;}
  a.stake+=x.stake;
  if(finite(x.pnl)&&typeof x.won==='boolean'){a.wins+=x.won?1:0;a.losses+=x.won?0:1;a.pnl+=x.pnl;a.settledStake+=x.stake;}
  else a.pending++;
 }
 a.roi=a.settledStake>0?100*a.pnl/a.settledStake:null;return a;
}
const section=make('section',undefined,'card');
section.className='gb-pnl-summary-card';
const dashboard=make('div',undefined,'gb-pnl-dashboard');dashboard.id='gb-reverse3d-dashboard';
const button=(label,cls='secondary')=>{const b=make('button',label,cls);b.type='button';return b;};
const today=button('Today'),overall=button('Show overall'),refresh=button('Refresh');
const head=make('div',undefined,'gb-pnl-heading'),heading=make('div'),actions=make('div',undefined,'gb-pnl-actions');
heading.append(make('h2','Reverse3D'),make('p','Continuous team recovery · paper research only','gb-pnl-subtitle'));
actions.append(today,overall,refresh);head.append(heading,actions);
const updated=make('p','Loading saved results…','gb-pnl-status');updated.setAttribute('role','status');
const summary=make('div',undefined,'gb-pnl-overview'),net=make('div',undefined,'gb-pnl-net'),netValue=make('strong','—');
net.append(make('span','Overall historical replay P&L'),netValue);
const stats=make('div',undefined,'gb-pnl-stats'),statValues={};
for(const [id,label]of [['bets','Bets'],['wins','Wins'],['losses','Losses'],['stake','Units staked']]){
 const v=make('strong','—'),item=make('div',undefined,'gb-pnl-stat');item.append(make('span',label),v);stats.append(item);statValues[id]=v;
}
summary.append(net,stats);
const summaryMeta=make('p','','gb-pnl-summary-meta');
const filters=make('div',undefined,'controls');
function selectField(label,items){const wrap=make('div'),s=make('select');s.setAttribute('aria-label',label);for(const [v,t]of items){const o=make('option',t);o.value=v;s.append(o);}wrap.append(make('label',label),s);filters.append(wrap);return s;}
const season=selectField('Replay season',[['','All seasons']]),league=selectField('Country / league',[['','All leagues'],...Object.entries(leagues)]);
const searchWrap=make('div'),search=make('input');search.type='search';search.placeholder='Team or market';search.setAttribute('aria-label','Search selections');searchWrap.append(make('label','Search'),search);filters.append(searchWrap);
section.append(head,filters,summary,summaryMeta,updated);
const dailyCard=make('section',undefined,'gb-pnl-ledger'),dailyHead=make('div',undefined,'gb-pnl-ledger-head'),dailyTitle=make('h3',"Today's paper bets"),datePicker=make('input');datePicker.type='date';datePicker.setAttribute('aria-label','Match date');datePicker.min='2023-08-01';datePicker.max=dayUK();datePicker.style.width='auto';
dailyHead.append(dailyTitle,datePicker);
const dailyMeta=make('p','Loading saved daily selections…','gb-pnl-list-meta');dailyMeta.setAttribute('role','status');
const dailyUnits=make('p','Total paper units: —','gb-pnl-list-meta');dailyUnits.style.cssText='font-size:16px;font-weight:750;color:var(--pnl-ink);margin:8px 0 4px';
const dailyStats=make('div',undefined,'gb-pnl-month-stats'),dailyValues={};
function periodTiles(parent,values,entries){for(const [k,label]of entries){const v=make('strong','—'),tile=make('div',undefined,'gb-pnl-month-stat');tile.append(make('span',label),v);parent.append(tile);values[k]=v;}}
const periodFields=[['pnl','Net P&L'],['roi','ROI'],['bets','Selections'],['wins','Wins'],['losses','Losses'],['stake','Paper units']];
periodTiles(dailyStats,dailyValues,periodFields);
const dailyEmpty=make('p','Loading…','gb-pnl-empty'),dailyList=make('div',undefined,'gb-pnl-bet-list');
dailyCard.append(dailyHead,dailyMeta,dailyUnits,dailyList,dailyEmpty,dailyStats);
const chart=make('section',undefined,'gb-pnl-chart-card'),chartHead=make('div',undefined,'gb-pnl-chart-head'),chartHeading=make('div'),chartCaption=make('p','','gb-pnl-chart-summary');
chartHeading.append(make('h3','Daily P&L'),chartCaption);
const monthNav=make('div',undefined,'gb-pnl-month-nav'),previousMonth=button('Previous'),nextMonth=button('Next'),month=make('input',undefined,'gb-pnl-month-picker');month.type='month';month.setAttribute('aria-label','Chart month');month.min='2023-08';month.max=dayUK().slice(0,7);
monthNav.append(previousMonth,month,nextMonth);chartHead.append(chartHeading,monthNav);
const chartStats=make('div',undefined,'gb-pnl-month-stats'),chartValues={};periodTiles(chartStats,chartValues,periodFields);
const chartNote=make('p','Tap a day to view its selections and paper units directly below. Captured dates use frozen paper results; earlier dates use retrospective replay.','gb-pnl-chart-note');
const periodMeta=make('p','','gb-pnl-month-meta');
const legend=make('div',undefined,'gb-pnl-chart-legend');for(const [label,cls]of [['Profit','is-profit'],['Loss','is-loss'],['Pending','is-pending']])legend.append(make('span',label,cls));
const area=make('div',undefined,'gb-pnl-chart-area'),axis=make('div',undefined,'gb-pnl-axis'),axisTop=make('span','—'),axisBottom=make('span','—');axis.append(axisTop,make('span','0'),axisBottom);
const scroll=make('div',undefined,'gb-pnl-chart-scroll'),plot=make('div',undefined,'gb-pnl-plot'),bars=make('div',undefined,'gb-pnl-bars');plot.append(make('div',undefined,'gb-pnl-zero-line'),bars);scroll.append(plot);area.append(axis,scroll);
chart.append(chartHead,chartStats,periodMeta,legend,area,chartNote);
function disclosure(label){const d=make('details',undefined,'gb-pnl-secondary'),body=make('section',undefined,'gb-pnl-ledger');d.append(make('summary',label),body);return{d,body};}
const seasons=disclosure('Season comparison & risk statistics'),recovery=disclosure('Outstanding team sequences'),history=disclosure('Verified replay match history');
function table(columns){const wrap=make('div',undefined,'scroll'),t=make('table'),thead=make('thead'),tr=make('tr'),body=make('tbody');for(const c of columns)tr.append(make('th',c));thead.append(tr);t.append(thead,body);wrap.append(t);return{wrap,body,columns:columns.length};}
function fill(t,rows){t.body.replaceChildren();if(!rows.length){const tr=make('tr'),td=make('td','No matching records.','muted');td.colSpan=t.columns;tr.append(td);t.body.append(tr);return;}for(const cells of rows){const tr=make('tr');for(const value of cells)tr.append(make('td',value));t.body.append(tr);}}
const seasonTable=table(['Season','Bets','Wins','Losses','Staked','P&L','ROI','Largest stake','Max level']);
const recTable=table(['Team','League','Started','Next level','Unrecovered stakes','Missed profit','Shortfall','Last selection','Status']);
const betsTable=table(['Date','Match','League','Market','Odds','Team levels','Paper stake','Result','P&L','Source']);
const risk=make('p','','gb-pnl-list-meta');seasons.body.append(risk,seasonTable.wrap);
const recMeta=make('p','','gb-pnl-list-meta'),recSelect=make('select');recSelect.setAttribute('aria-label','Recovery status');for(const [v,t]of [['','All open sequences'],...Object.entries(statuses)]){const o=make('option',t);o.value=v;recSelect.append(o);}
recovery.body.append(make('p','Recovery state is reconstructed from settled results across all seasons. Outside-league teams are dormant; unconfirmed teams lack current-season match evidence.','gb-pnl-list-meta'),recMeta,recSelect,recTable.wrap);
const pageLabel=make('span','','gb-pnl-list-meta'),prev=button('Previous'),next=button('Next'),pager=make('div',undefined,'gb-pnl-actions');pager.append(prev,pageLabel,next);history.body.append(betsTable.wrap,pager);
dashboard.append(section,chart,dailyCard,seasons.d,recovery.d,history.d);pane.append(dashboard);
let report=null,snapshots=new Map(),selectedDay=dayUK(),selectedMonth=selectedDay.slice(0,7),page=0,lastLoaded=0,controller=null,loadedDate='';const PAGE=50;
const query=()=>search.value.trim().toLowerCase();
function options(sel,items){const value=sel.value;sel.replaceChildren();for(const [v,t]of items){const o=make('option',t);o.value=v;sel.append(o);}sel.value=items.some(x=>x[0]===value)?value:'';}
function replayRows(){return report.records.filter(r=>(!season.value||r.season===season.value)&&(!league.value||r.league===league.value)&&(!query()||(r.home+' '+r.away+' '+(leagues[r.league]||'')+' '+(markets[r.market]||'')).toLowerCase().includes(query())));}
function paintNet(el,n){el.classList.toggle('gb-pnl-positive',finite(n)&&n>0);el.classList.toggle('gb-pnl-negative',finite(n)&&n<0);}
function paintPeriod(values,a){for(const [k,v]of Object.entries(values)){v.textContent=k==='pnl'?signed(a[k]):k==='roi'?(a[k]===null?'—':number.format(a[k])+'%'):k==='stake'?units(a[k]):String(a[k]);if(k==='pnl'||k==='roi')paintNet(v,a[k]);}}
function betCard(r){
 const card=make('article',undefined,'gb-pnl-bet'),fixture=make('div',undefined,'gb-pnl-bet-fixture'),pick=make('div',undefined,'gb-pnl-bet-selection'),stake=make('div',undefined,'gb-pnl-bet-stake'),result=make('div',undefined,'gb-pnl-bet-result');
 fixture.append(make('h4',r.home+' v '+r.away),make('small',[leagues[r.league]||r.league,r.frozen?timeLabel(r.kickoff_at):r.date,r.frozen?'Frozen paper selection':'Historical replay'].join(' · ')));
 const chosen=r.market==='A'?r.away+' to win':markets[r.market]||r.market;
 pick.append(make('strong',chosen),make('small',r.bookmaker||'Archived price'));
 if(r.parts.length)pick.append(make('small',r.parts.map(p=>p.team+' · L'+p.level+' · '+units(p.stake)).join(' / ')));
 stake.append(make('strong',units(r.stake)),make('small','Paper units · odds '+number.format(r.odds)));
 if(r.frozen&&r.source_changed)stake.append(make('small','Source changed; original paper price retained'));
 const labels={after_kickoff:'Captured too late',unavailable:'Unavailable',same_day_conflict:'Overlapping team',prior_unsettled:'Prior result unverified'};
 const label=r.frozen&&r.allocation_status!=='captured'?labels[r.allocation_status]:r.status==='settled'&&r.won===true?'Won':r.status==='settled'&&r.won===false?'Lost':r.status==='review'?'Needs review':'Pending';
 const value=make('strong',finite(r.pnl)?signed(r.pnl):'—');paintNet(value,r.pnl);result.append(value,make('span',label,'gb-pnl-outcome '+(label==='Won'?'is-won':label==='Lost'?'is-lost':label==='Needs review'?'is-review':'is-pending')));
 card.append(fixture,pick,stake,result);return card;
}
function getDay(date){return dayRows(report,snapshots,date,league.value,query());}
function renderDaily(){
 const date=selectedDay||dayUK(),r=snapshots.get(date),rows=getDay(date),a=dailyTotals(rows);
 dailyTitle.textContent=date===dayUK()?"Today's paper bets":'Paper bets · '+dayLabel(date);
 datePicker.value=date;datePicker.max=dayUK();today.setAttribute('aria-pressed',String(date===dayUK()&&selectedDay!==null));
 if(r){dailyMeta.textContent=(r.late?'Published after 10am UK · ':'Published by 10am UK · ')+'Frozen '+timeLabel(r.captured_at)+' · '+a.bets+' selections · '+a.pending+' awaiting verified results'+(r.additional_source_rows?' · '+r.additional_source_rows+' later source selections excluded':'')+(a.unallocated?' · '+a.unallocated+' without a paper stake':'');}
 else dailyMeta.textContent=date===dayUK()?'No daily batch captured yet. An empty list does not confirm that the source feed is complete.':'No frozen batch for this date. Showing settled historical replay, if available.';
 dailyUnits.textContent='Total paper units: '+units(a.stake)+' · '+a.bets+' '+(a.bets===1?'selection':'selections');
 paintPeriod(dailyValues,a);dailyList.replaceChildren();for(const x of rows)dailyList.append(betCard(x));dailyEmpty.hidden=rows.length>0;dailyEmpty.textContent=r?'No selections match these filters.':date===dayUK()?'No frozen selections available for today.':'No settled replay selections for this date.';
}
function renderChart(){
 month.value=selectedMonth;month.max=dayUK().slice(0,7);previousMonth.disabled=selectedMonth<=month.min;nextMonth.disabled=selectedMonth>=month.max;
 const days=monthDays(selectedMonth),byDay=days.map(date=>({date,...dailyTotals(getDay(date))}));
 const chosen=selectedDay&&selectedDay.slice(0,7)===selectedMonth?selectedDay:null;
 const totals=dailyTotals(chosen?getDay(chosen):days.flatMap(getDay));paintPeriod(chartValues,totals);
 chartCaption.textContent=chosen?dayLabel(chosen)+' · selected day':new Intl.DateTimeFormat('en-GB',{month:'long',year:'numeric',timeZone:'Europe/London'}).format(new Date(selectedMonth+'-01T12:00:00Z'))+' · monthly totals';
 periodMeta.textContent=totals.pending+' pending · '+totals.unallocated+' without a paper stake · captured results and historical replay';
 const max=Math.max(1,...byDay.map(d=>Math.abs(d.pnl)));axisTop.textContent='+'+number.format(max);axisBottom.textContent='−'+number.format(max);bars.replaceChildren();bars.style.setProperty('--days',String(days.length));plot.style.minWidth=days.length*30+'px';
 for(const d of byDay){const b=button(undefined,'gb-pnl-day');b.disabled=d.date>dayUK();b.dataset.date=d.date;b.setAttribute('aria-pressed',String(d.date===chosen));b.classList.toggle('is-selected',d.date===chosen);b.classList.toggle('is-today',d.date===dayUK());b.title=dayLabel(d.date)+' · '+signed(d.pnl)+' · '+d.bets+' selections';b.setAttribute('aria-label',b.title+(d.pending?' · '+d.pending+' pending':''));
  const track=make('span',undefined,'gb-pnl-track'),bar=make('span',undefined,'gb-pnl-bar');bar.classList.toggle('is-negative',d.pnl<0);bar.classList.toggle('is-zero',d.pnl===0);bar.classList.toggle('is-pending',d.pnl===0&&d.pending>0);bar.style.setProperty('--bar-height',Math.abs(d.pnl)/max*85+'px');track.append(bar);b.append(track,make('span',String(Number(d.date.slice(-2))),'gb-pnl-day-label'));b.addEventListener('click',()=>{selectedDay=chosen===d.date?null:d.date;render();});bars.append(b);
 }
}
function render(){
 if(!report)return;
 const rows=replayRows(),a=aggregate(rows),s=report.summary;
 netValue.textContent=signed(a.pnl);paintNet(netValue,a.pnl);for(const [k,v]of Object.entries(statValues))v.textContent=k==='stake'?units(a[k]):String(a[k]);
 summaryMeta.textContent=(a.roi===null?'No settled stakes':number.format(a.roi)+'% ROI')+' · Settled replay through '+report.through_date+' · Captured paper results are shown separately by date. Historical performance is not a guarantee of future recovery.';
 overall.setAttribute('aria-pressed',String(!selectedDay&&!season.value&&!league.value&&!query()));
 renderDaily();renderChart();
 risk.textContent='Largest stake '+units(a.max_stake)+' · largest day '+units(a.max_daily)+' · max daily-close drawdown '+units(a.drawdown)+' · highest level '+a.max_level;
 fill(seasonTable,[...new Set(rows.map(r=>r.season))].sort().map(k=>{const z=aggregate(rows.filter(r=>r.season===k));return[seasonName(k),z.bets,z.wins,z.losses,units(z.stake),signed(z.pnl),z.roi===null?'—':number.format(z.roi)+'%',units(z.max_stake),z.max_level]}));
 const outside=report.open_sequences.filter(x=>x.status==='outside_model'),unknown=report.open_sequences.filter(x=>x.status==='unconfirmed');
 recMeta.textContent=s.open+' open · '+s.eligible+' eligible · '+outside.length+' outside qualifying leagues · '+unknown.length+' unconfirmed · unrecovered stakes '+units(s.open_loss)+' · missed target '+units(s.open_target)+' · total shortfall '+units(s.shortfall);
 fill(recTable,report.open_sequences.filter(x=>!recSelect.value||x.status===recSelect.value).map(x=>[x.team,leagues[x.league]||x.league,seasonName(x.origin),x.level,units(x.loss),units(x.target_profit),units(x.shortfall),x.last_day,statuses[x.status]]));
 const sorted=[...rows].sort((a,b)=>b.date.localeCompare(a.date)||b.id.localeCompare(a.id)),maxPage=Math.max(0,Math.ceil(sorted.length/PAGE)-1);page=Math.max(0,Math.min(page,maxPage));
 fill(betsTable,sorted.slice(page*PAGE,(page+1)*PAGE).map(r=>[r.date,r.home+' v '+r.away,leagues[r.league]||r.league,markets[r.market]||r.market,number.format(r.odds),r.parts.map(x=>x.team+' L'+x.level).join(' / '),units(r.stake),r.won?'Won':'Lost',signed(r.pnl),r.retrospective?'Retrospective':'Recorded selection replay']));
 pageLabel.textContent=sorted.length?'Page '+(page+1)+' of '+(maxPage+1)+' · '+sorted.length+' matches':'0 matches';prev.disabled=page===0;next.disabled=page>=maxPage;
}
function active(){return !view.hidden&&host.dataset.paperTab==='reverse3d';}
async function getJson(path,ctrl){const response=await root.fetch(CLOUD_URL+'/rest/v1/'+path,{headers:{apikey:CLOUD_KEY},signal:AbortSignal.any([ctrl.signal,AbortSignal.timeout(20000)]),cache:'no-store'});if(!response.ok)throw Error('report unavailable');return response.json();}
async function fetchDaily(ctrl){
 const all=new Map(),size=200;
 for(let offset=0;offset<=20000;offset+=size){
  const items=await getJson('gerball_reverse3d_daily?select=match_date,report,refreshed_at&order=match_date.desc&limit='+size+'&offset='+offset,ctrl);
  if(!Array.isArray(items)||items.some(x=>!validDaily(x.report,x.match_date)||all.has(x.match_date)))throw Error('invalid daily report');
  for(const x of items)all.set(x.match_date,x.report);
  if(items.length<size)return all;
 }
 throw Error('daily history limit');
}
async function load(force=false){
 if(!active()||(!force&&report&&loadedDate===dayUK()&&Date.now()-lastLoaded<60000))return;
 controller?.abort();const ctrl=new AbortController();controller=ctrl;refresh.disabled=true;updated.textContent='Refreshing saved reports…';
 try{
  const [data,daily]=await Promise.all([getJson('gerball_reverse3d_snapshot?id=eq.1&select=report,refreshed_at',ctrl),fetchDaily(ctrl)]);
  if(!Array.isArray(data)||data.length!==1||!validReport(data[0].report))throw Error('invalid replay report');
  if(controller!==ctrl||!active())return;
  const oldDate=loadedDate;report=data[0].report;snapshots=daily;lastLoaded=Date.now();loadedDate=dayUK();
  if(oldDate&&selectedDay===oldDate&&oldDate!==loadedDate){selectedDay=loadedDate;selectedMonth=loadedDate.slice(0,7);}
  options(season,[['','All seasons'],...[...new Set(report.records.map(r=>r.season))].sort().reverse().map(s=>[s,seasonName(s)])]);
  updated.textContent='Database refreshed '+new Date(data[0].refreshed_at).toLocaleString('en-GB',{timeZone:'Europe/London'})+' UK · '+report.summary.pending+' unsettled V3 records excluded from replay · '+report.summary.excluded_conflicts+' conflicts excluded.';
  render();
 }catch(e){if(controller===ctrl&&!ctrl.signal.aborted){updated.textContent=report?'Refresh failed. Showing previously loaded reports.':'Reverse3D data is temporarily unavailable.';dailyMeta.textContent=updated.textContent;dailyEmpty.textContent='Daily capture could not be refreshed.';}}
 finally{if(controller===ctrl)refresh.disabled=false;}
}
function selectDate(d){if(!d||d>dayUK()||d<'2023-08-01')return;selectedDay=d;selectedMonth=d.slice(0,7);render();}
function moveMonth(n){const d=new Date(selectedMonth+'-01T12:00:00Z');d.setUTCMonth(d.getUTCMonth()+n);const m=d.toISOString().slice(0,7);if(m<month.min||m>month.max)return;selectedMonth=m;selectedDay=null;render();}
today.addEventListener('click',()=>{league.value='';search.value='';selectDate(dayUK());});overall.addEventListener('click',()=>{season.value='';league.value='';search.value='';selectedDay=null;selectedMonth=dayUK().slice(0,7);page=0;render();});
datePicker.addEventListener('change',()=>selectDate(datePicker.value));month.addEventListener('change',()=>{if(month.value>=month.min&&month.value<=month.max){selectedMonth=month.value;selectedDay=null;render();}});previousMonth.addEventListener('click',()=>moveMonth(-1));nextMonth.addEventListener('click',()=>moveMonth(1));
for(const control of [season,league,search,recSelect])control.addEventListener(control===search?'input':'change',()=>{page=0;render();});
prev.addEventListener('click',()=>{page--;render();});next.addEventListener('click',()=>{page++;render();});refresh.addEventListener('click',()=>load(true));
function activate(){if(active())load();else controller?.abort();}
root.addEventListener('gerball:paper-tabchange',activate);root.addEventListener('gerball:viewchange',activate);doc.addEventListener('visibilitychange',()=>{if(!doc.hidden&&active())load();});
activate();
})(window);
