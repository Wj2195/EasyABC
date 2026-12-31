const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const {execFileSync}=require('node:child_process');

const source=fs.readFileSync(path.join(__dirname,'index.html'),'utf8').match(/<script>([\s\S]*?)<\/script>/)[1];
const NOW=Date.parse('2026-11-24T06:20:00Z');
const pairs=Object.keys(JSON.parse(fs.readFileSync(path.join(__dirname,'data/snapshot.json'),'utf8')).rows);
function fixture(){
  const rows={};
  for(const pair of pairs){
    const timeframes={};
    for(const [tf,start]of Object.entries({'15m':NOW/1000-1200,'1h':NOW/1000-4800,'1d':Date.parse('2026-11-23T00:00:00Z')/1000})){
      timeframes[tf]={status:'Updated',price:1.2,candle_epoch:start,candle_time:new Date(start*1000).toISOString(),
        candles:[{t:start-900,o:1,h:1.2,l:.9,c:1.1},{t:start,o:1.1,h:1.3,l:1,c:1.2}],
        forecasts:Object.fromEntries([1,3,6,12].map(h=>[h,{bias:'BUY',up:30,down:20,sideways:50,signal:30,gap:10,top_outcome:'SIDEWAYS'}])),
        validation:{}};
    }
    rows[pair]={timeframes,activity:{state:'active',closed_at:NOW/1000,distinct_closes:3,median_range_pips:3},alignments:Object.fromEntries([1,3,6,12].map(h=>[h,{bias:'BUY',aligned:true}])),
      alert_alignment:{bias:'BUY',scope:'intraday',total:8,minimum_agreement:7,agreement:8,eligible:true,low_strength:true,reason:'Sideways exceeds directional score'}};
  }
  return {updated_at:new Date(NOW).toISOString(),rows,settings:{alert_rule:'intraday_7_of_8',activity_rule:'minute_activity_v1'},
    status:{pairs_checked_this_run:28,errors:[]},history:[],
    news:{usable:true,status:'Updated',checked_at:new Date(NOW).toISOString(),events:[],history:[]}};
}
function harness(snapshot=fixture()){
  let now=NOW;const nodes={},timers=[];
  class Clock extends Date{constructor(...args){super(...(args.length?args:[now]))}static now(){return now}}
  const document={getElementById(id){return nodes[id]??={value:id==='filterState'?'all':'',innerHTML:'',textContent:'',
    addEventListener(){},querySelectorAll(){return []}}}};
  const context={document,Date:Clock,AbortController,URL,setTimeout(){return 1},clearTimeout(){},
    setInterval(cb,delay){timers.push({cb,delay})},fetch:()=>new Promise(()=>{})};
  vm.createContext(context);vm.runInContext(source,context);
  vm.runInContext('snapshot='+JSON.stringify(snapshot)+';render()',context);
  return {nodes,context,timers,run:code=>vm.runInContext(code,context),setNow:value=>{now=value}};
}

test('fresh data renders scores, sideways outcome and low-strength qualification',()=>{
  const h=harness();
  assert.equal(h.nodes.status.textContent,'Intraday only');
  assert.equal(h.nodes.strongCount.textContent,28);
  assert.match(h.nodes.pairBadge.textContent,/Low strength/);
  assert.match(h.nodes.matrix.innerHTML,/SIDEWAYS/);
  assert.match(h.nodes.matrix.innerHTML,/30.0%/);
  assert.doesNotMatch(h.nodes.validation.innerHTML,/—%/);
});

test('data expires on the render timer while fetch is stalled',()=>{
  const h=harness();h.setNow(NOW+1801000);
  h.timers.find(t=>t.delay===30000).cb();
  assert.equal(h.nodes.status.textContent,'Snapshot stale');
  assert.equal(h.nodes.strongCount.textContent,0);
  assert.match(h.nodes.dataHealth.textContent,/0\/28 pairs current/);
  assert.match(h.nodes.matrix.innerHTML,/STALE/);
  assert.doesNotMatch(h.nodes.matrix.innerHTML,/30.0%|SIDEWAYS/);
  assert.match(h.nodes.chartNote.textContent,/Historical chart only/);
  assert.doesNotMatch(h.nodes.chartNote.textContent,/Updated/);
});

test('late daily chart is historical and never changes intraday signals',()=>{
  const s=fixture();s.rows['EUR/USD'].timeframes['1d'].candle_epoch=Date.parse('2026-11-20T00:00:00Z')/1000;
  const h=harness(s);
  assert.equal(h.nodes.status.textContent,'Intraday only');
  assert.match(h.nodes.dataHealth.textContent,/28\/28 pairs current/);
  assert.equal(h.run("intradayConsensus('EUR/USD').eligible"),true);
  assert.doesNotMatch(h.nodes.matrix.innerHTML,/>1D</);
  h.run("chartTF='1d';chart()");
  assert.match(h.nodes.chartNote.textContent,/reference only.*Stale candle.*Historical chart only/);
});

test('failed refresh retains cached data and recovery clears the failure',async()=>{
  const h=harness();h.context.fetch=async()=>{throw Error('offline')};
  await h.run('load()');
  assert.match(h.nodes.status.textContent,/Refresh failed/);
  assert.match(h.nodes.dataHealth.textContent,/offline/);
  h.context.fetch=async()=>({ok:true,json:async()=>fixture()});
  await h.run('load()');
  assert.equal(h.nodes.status.textContent,'Intraday only');
  h.context.fetch=async()=>({ok:true,json:async()=>({updated_at:'invalid'})});
  await h.run('load()');
  assert.match(h.nodes.dataHealth.textContent,/Invalid snapshot/);
  assert.match(h.nodes.matrix.innerHTML,/30.0%/);
});

test('news expiry, rolling 24-hour limit and missed warnings remain distinct',()=>{
  const s=fixture();s.news.events=[1,25].map(hours=>({epoch:NOW/1000+hours*3600,pairs:['EUR/USD'],title:'Future '+hours,currency:'USD',impact:'High',at:new Date(NOW+hours*3600000).toISOString()}));
  s.news.missed_warnings=[{currency:'USD',title:'Past release',at:new Date(NOW-3600000).toISOString()}];
  const h=harness(s);
  assert.equal(h.run('liveNews().length'),1);
  assert.match(h.nodes.newsHistory.innerHTML,/MISSED WARNING/);
  assert.match(h.nodes.dataHealth.textContent,/1 news warning missed/);
  h.setNow(NOW+10801000);h.run('render()');
  assert.equal(h.run('liveNews().length'),0);
  assert.equal(h.nodes.newsStatus.textContent,'Unavailable / stale');
});

test('Python and dashboard freshness policies agree on weekday, DST and expiry boundaries',()=>{
  const cases=[
    ['2026-11-20T00:00:00Z','1d','2026-11-23T22:16:00Z'],
    ['2026-11-19T00:00:00Z','1d','2026-11-23T22:16:00Z'],
    ['2026-11-20T00:00:00Z','1d','2026-11-22T12:00:00Z'],
    ['2026-11-20T00:00:00Z','1d','2026-11-24T01:59:59Z'],
    ['2026-11-20T00:00:00Z','1d','2026-11-24T02:00:00Z'],
    ['2026-11-23T00:00:00Z','1d','2026-11-24T02:00:00Z'],
    ['2026-07-05T23:00:00Z','1d','2026-07-07T06:00:00Z'],
    ['2026-07-05T22:59:59Z','1d','2026-07-07T06:00:00Z'],
    ['2026-11-24T05:00:00Z','15m','2026-11-24T05:45:00Z'],
    ['2026-11-24T05:00:00Z','15m','2026-11-24T05:45:01Z'],
    ['2026-11-24T05:00:00Z','1h','2026-11-24T08:00:00Z'],
    ['2026-11-24T05:00:00Z','1h','2026-11-24T08:00:01Z']
  ].map(([start,tf,now])=>[Date.parse(start)/1000,tf,Date.parse(now)/1000]);
  const python=JSON.parse(execFileSync('python',['-c',
    'import json,sys;from freshness import is_fresh;print(json.dumps([is_fresh(*x) for x in json.load(sys.stdin)]))'],
    {cwd:__dirname,input:JSON.stringify(cases),encoding:'utf8'}));
  const h=harness();assert.deepEqual(cases.map(c=>h.run('candleFresh(...'+JSON.stringify(c)+')')),python);
});

function expertFixture(){
  const s=fixture(),updated=new Date(NOW-60000).toISOString();
  s.experts={usable:true,checked_at:new Date(NOW).toISOString(),accounts:[{
    rank:1,owner:'alice',name:'Alice <script>alert(1)</script>',profile_url:'https://www.myfxbook.com/members/alice/strategy/123',
    gain_pct:50,drawdown_pct:10,verified:true,source_updated_at:updated,source_update_label:'1 minute ago',
    status:'Published forex positions',positions:[{pair:'EUR/USD',direction:'BUY',entry:1.1,take_profit:1.2,stop_loss:null,
      estimate:{take_profit:1.15,stop_loss:1.05,reference_price:1.1,candle_time:s.rows['EUR/USD'].timeframes['1h'].candle_time}},
      {pair:'XAU/USD',direction:'SELL',entry:2000,take_profit:1900,stop_loss:2100}]}]};
  return s;
}

test('expert section excludes Gold and separates disclosed orders from illustrative levels',()=>{
  const h=harness(expertFixture());
  assert.match(h.nodes.expertTrades.innerHTML,/EUR\/USD/);
  assert.doesNotMatch(h.nodes.expertTrades.innerHTML,/XAU|>2000/);
  assert.match(h.nodes.expertTrades.innerHTML,/1.20000/);
  assert.match(h.nodes.expertTrades.innerHTML,/Not disclosed/);
  assert.match(h.nodes.expertTrades.innerHTML,/1.15000 \/ 1.05000/);
  assert.match(h.nodes.expertAccounts.innerHTML,/&lt;script&gt;/);
  assert.doesNotMatch(h.nodes.expertAccounts.innerHTML,/<script>/);
  assert.match(h.nodes.expertAccounts.innerHTML,/href="https:\/\/www.myfxbook.com\/members\/alice/);
});

test('unverified, delayed and stale expert snapshots never display positions or levels',()=>{
  for(const kind of ['unverified','delayed','stale']){
    const s=expertFixture();
    if(kind==='unverified')s.experts.accounts[0].verified=false;
    if(kind==='delayed')s.experts.accounts[0].source_updated_at=new Date(NOW-1801000).toISOString();
    if(kind==='stale')s.experts.checked_at=new Date(NOW-1801000).toISOString();
    const h=harness(s);
    assert.doesNotMatch(h.nodes.expertTrades.innerHTML,/1.20000|1.15000|badge buy/);
  }
});

function intradayFixture(){
  const s=fixture();
  for(const r of Object.values(s.rows)){
    r.timeframes['1d'].status='Old / closed';
    r.timeframes['1d'].validation['3']={direction_hit_rate:91,samples:40};
    r.alert_alignment={scope:'intraday',total:8,minimum_agreement:7,agreement:8,bias:'BUY',
      eligible:true,low_strength:true,reason:'Daily data excluded.'};
    r.full_alignment={eligible:false,bias:'WAIT'};
  }
  return s;
}

test('intraday coverage, filter, 2/2 horizon, history and stale daily scores',()=>{
  const s=intradayFixture(),r=s.rows['EUR/USD'];
  r.timeframes['1h'].forecasts['1'].bias='SELL';
  r.alert_alignment.agreement=7;
  s.history=[{pair:'EUR/USD',rule:'intraday_7_of_8',agreement:7,bias:'BUY',at:s.updated_at}];
  const h=harness(s);
  assert.equal(h.nodes.status.textContent,'Intraday only');
  assert.match(h.nodes.dataHealth.textContent,/28\/28 pairs current.*15m \+ 1h/);
  assert.match(h.nodes.history.innerHTML,/7\/8 intraday/);
  assert.match(h.nodes.pairName.textContent,/Intraday/);
  assert.match(h.nodes.signalGate.textContent,/7\/8 ALERT-QUALIFIED/);
  assert.equal(h.nodes.strongCount.textContent,28);
  assert.equal(h.nodes.buyCount.textContent,28);
  h.run("E('filterState').value='strong';renderPairs()");
  assert.match(h.nodes.pairs.innerHTML,/2\/2/);
  assert.match(h.nodes.pairs.innerHTML,/7\/8/);
  assert.doesNotMatch(h.nodes.pairs.innerHTML,/7\/12/);
  assert.equal(h.nodes.matrix.innerHTML.match(/30.0%/g).length,8);
  assert.doesNotMatch(h.nodes.validation.innerHTML,/91.0%/);
  h.run("chartTF='1d';chart()");
  assert.match(h.nodes.chartNote.textContent,/Historical chart only/);
});

test('incomplete, forged, mismatched and expired intraday inputs block alerts',()=>{
  const s=intradayFixture();
  delete s.rows[pairs[0]].timeframes['1h'].forecasts['6'];
  s.rows[pairs[1]].timeframes['15m'].candles[1].l=2;
  s.rows[pairs[2]].timeframes['1h'].candles[1].t-=3600;
  s.rows[pairs[3]].alert_alignment.agreement=6;
  s.rows[pairs[4]].alert_alignment.scope='full';
  delete s.rows[pairs[5]].timeframes['1d'];
  const h=harness(s);
  assert.equal(h.nodes.strongCount.textContent,23);
  h.setNow(NOW+600000);h.run('render()');
  assert.equal(h.nodes.strongCount.textContent,0);
  assert.equal(h.nodes.buyCount.textContent,0);
  assert.match(h.nodes.dataHealth.textContent,/0\/28 pairs current/);
});

test('daily recovery and disagreement cannot change 7/8, 2/2 or displayed strength',()=>{
  const s=intradayFixture(),r=s.rows['EUR/USD'];
  r.timeframes['15m'].forecasts['12'].bias='SELL';
  r.alert_alignment.agreement=7;
  const h=harness(s);
  const initial=h.nodes.pairs.innerHTML;
  h.run("row(selected).timeframes['1d'].status='Updated';for(const f of Object.values(row(selected).timeframes['1d'].forecasts))f.bias='SELL';render()");
  assert.equal(h.nodes.status.textContent,'Intraday only');
  assert.equal(h.nodes.pairs.innerHTML,initial);
  assert.match(h.nodes.signalGate.textContent,/7\/8 ALERT-QUALIFIED/);
  assert.match(h.nodes.pairBadge.textContent,/Low strength/);
  h.run("delete row(selected).timeframes['1d'];render()");
  assert.equal(h.nodes.pairs.innerHTML,initial);
});

test('a previous 10/12 scan can only appear in history',()=>{
  const s=fixture();
  s.settings.alert_rule='at_least_10_of_12';
  s.history=[{pair:'EUR/USD',rule:s.settings.alert_rule,agreement:10,bias:'BUY',at:s.updated_at}];
  const h=harness(s);
  assert.equal(h.nodes.strongCount.textContent,0);
  assert.equal(h.nodes.buyCount.textContent,0);
  assert.match(h.nodes.history.innerHTML,/10\/12 · previous rule/);
  assert.doesNotMatch(h.nodes.pairs.innerHTML,/10\/12/);
  assert.equal(h.nodes.signalGate.textContent,'NO CONSENSUS ALERT');
});

test('quiet, unavailable and contradictory activity hold even unanimous votes',()=>{
  const s=fixture();
  s.rows[pairs[0]].activity={state:'quiet',closed_at:NOW/1000,distinct_closes:2,median_range_pips:5,reason:'Only two closes'};
  s.rows[pairs[0]].alert_alignment.eligible=false;
  s.rows[pairs[1]].activity={state:'unavailable',reason:'Need 20 consecutive closed minutes'};
  delete s.rows[pairs[2]].activity;
  s.rows[pairs[3]].activity.median_range_pips=2.999;
  s.rows[pairs[4]].activity.closed_at+=60;
  const h=harness(s);
  assert.equal(h.nodes.strongCount.textContent,23);
  assert.equal(h.nodes.buyCount.textContent,28);
  assert.equal(h.nodes.pairBadge.textContent,'WAIT');
  assert.match(h.nodes.consensusReason.textContent,/Only two closes/);
  assert.match(h.nodes.signalGate.textContent,/WAIT · Quiet/);
  assert.match(h.nodes.pairs.innerHTML,/No 1m data/);
  h.run("E('filterState').value='strong';renderPairs()");
  assert.doesNotMatch(h.nodes.pairs.innerHTML,/EUR\/USD/);
});

test('expired activity removes alert eligibility but retains 15m and 1h forecast coverage',()=>{
  const h=harness();
  h.setNow(NOW+90000);h.run('render()');
  assert.equal(h.nodes.strongCount.textContent,28);
  h.setNow(NOW+91000);h.run('render()');
  assert.equal(h.nodes.strongCount.textContent,0);
  assert.equal(h.nodes.buyCount.textContent,28);
  assert.match(h.nodes.dataHealth.textContent,/28\/28 pairs current/);
  assert.match(h.nodes.signalGate.textContent,/1m expired/);
  assert.match(h.nodes.matrix.innerHTML,/30.0%/);
});

test('the forward panel reports only measured windows and labels simulation and empty samples',()=>{
  const s=fixture(),empty={total:0,measured:0,pending:0,missing:0,correct:0,above_cost:0,mean_net_pips:null};
  const sent={total:5,measured:3,pending:1,missing:1,correct:2,above_cost:1,mean_net_pips:-.25};
  s.five_minute={sent,baseline:{...sent,total:7,pending:3},sent_7:sent,sent_8:empty,cost_pips:1,first_start:NOW/1000-1200};
  const h=harness(s);
  assert.match(h.nodes.outcomeRows.innerHTML,/2\/3 · 66.7%/);
  assert.match(h.nodes.outcomeRows.innerHTML,/1\/3 · 33.3%/);
  assert.match(h.nodes.outcomeRows.innerHTML,/-0.25/);
  assert.match(h.nodes.outcomeRows.innerHTML,/Votes only · sim/);
  assert.doesNotMatch(h.nodes.outcomeRows.innerHTML,/0\/0|NaN/);
  h.run('snapshot.five_minute.sent.correct=4;render()');
  assert.equal(h.nodes.outcomeRows.innerHTML,'');
});

function markedFixture(){
  const s=fixture();
  s.settings.strict_rule='steady_minutes_v1';
  const r=s.rows['EUR/USD'];
  r.strict_check={closed_at:NOW/1000,bias:'BUY',passed:true,distinct:18,mean_pips:1.2,signed_move_pips:2};
  s.history=[{at:s.updated_at,pair:'EUR/USD',bias:'BUY',rule:'intraday_7_of_8',agreement:8,
              strict_rule:s.settings.strict_rule,strict_passed:true}];
  const group={total:6,measured:4,correct:2,above_cost:1,pending:1,missing:1,mean_net_pips:-.25};
  s.strict_results={rule:s.settings.strict_rule,since:NOW/1000-7200,days:30,cost_pips:1,
                    marked:group,unmarked:{...group,correct:3}};
  return s;
}

test('strict is optional and never changes which intraday alerts are eligible',()=>{
  const h=harness(markedFixture());
  assert.equal(h.nodes.strongCount.textContent,28);
  assert.match(h.nodes.strictDetail.textContent,/✓ STRICT/);
  assert.match(h.nodes.history.innerHTML,/✓ STRICT/);
  h.run("E('filterState').value='strict';renderPairs()");
  assert.equal(h.nodes.pairs.innerHTML.match(/data-pair=/g).length,1);
  assert.match(h.nodes.pairs.innerHTML,/EUR\/USD/);
  h.setNow(NOW+91000);h.run('render()');
  assert.doesNotMatch(h.nodes.pairs.innerHTML,/✓ STRICT/);
  assert.equal(h.nodes.strictDetail.textContent,'');
  assert.match(h.nodes.history.innerHTML,/✓ STRICT/);
});

test('stale, inconsistent or malformed extra checks cannot display a marker',()=>{
  for(const invalid of [{closed_at:NOW/1000-60},{distinct:17},{mean_pips:.99},{bias:'SELL'},
                        {signed_move_pips:3},{mean_pips:null},{passed:false}]){
    const s=markedFixture();
    Object.assign(s.rows['EUR/USD'].strict_check,invalid);
    const h=harness(s);
    assert.doesNotMatch(h.nodes.pairs.innerHTML,/✓ STRICT/);
    assert.equal(h.nodes.strongCount.textContent,28);
  }
});

test('actual tagged groups use complete windows and stay separate from older alerts',()=>{
  const h=harness(markedFixture());
  assert.match(h.nodes.strictRows.innerHTML,/2\/4 · 50.0%/);
  assert.match(h.nodes.strictRows.innerHTML,/3\/4 · 75.0%/);
  assert.match(h.nodes.strictRows.innerHTML,/1\/4 · 25.0%/);
  assert.match(h.nodes.strictNote.textContent,/6 marked and 6 unmarked/);
  h.run("snapshot.strict_results.marked.correct=5;render()");
  assert.equal(h.nodes.strictRows.innerHTML,'');
  const older=harness();
  assert.equal(older.nodes.strictRows.innerHTML,'');
  assert.equal(older.nodes.strongCount.textContent,28);
});

function trialFixture(){
  const s=markedFixture(),r=s.rows['EUR/USD'];
  s.settings.trial_rule='direction_5m_dec2026_v1';
  r.alert_alignment.sideways_count=7;
  r.timeframes['1h'].forecasts['6'].top_outcome='BUY';
  r.direction_trial={trial_rule:s.settings.trial_rule,trial_passed:true,trial_close:NOW/1000};
  s.history[0].sideways_count=5;
  s.trial_results={rule:s.settings.trial_rule,days:30,cost_pips:1,since:NOW/1000-3600,
    matched:s.strict_results.marked,other:s.strict_results.unmarked};
  return s;
}

test('current and delivered sideways counts follow the correct eight forecasts',()=>{
  const h=harness(trialFixture());
  assert.match(h.nodes.pairs.innerHTML,/SIDEWAYS 7\/8/);
  assert.match(h.nodes.trialDetail.textContent,/SIDEWAYS 7\/8/);
  assert.match(h.nodes.history.innerHTML,/SIDEWAYS 5\/8/);
  assert.match(h.nodes.history.innerHTML,/✓ STRICT/);
  h.run("snapshot.rows['EUR/USD'].timeframes['1d'].status='Unavailable';horizon=12;render()");
  assert.match(h.nodes.trialDetail.textContent,/SIDEWAYS 7\/8/);
  h.setNow(NOW+91000);h.run('render()');
  assert.doesNotMatch(h.nodes.pairs.innerHTML,/SIDEWAYS 7\/8|5m match/);
  assert.equal(h.nodes.trialDetail.textContent,'');
  assert.match(h.nodes.history.innerHTML,/SIDEWAYS 5\/8/);
});

test('model match filter cannot promote expired or inconsistent data',()=>{
  const h=harness(trialFixture());
  h.run("E('filterState').value='trial';renderPairs()");
  assert.equal(h.nodes.pairs.innerHTML.match(/data-pair=/g).length,1);
  assert.match(h.nodes.pairs.innerHTML,/5m match · trial/);
  assert.equal(h.nodes.strongCount.textContent,28);
  h.run("snapshot.rows['EUR/USD'].direction_trial.trial_close-=60;render()");
  assert.doesNotMatch(h.nodes.pairs.innerHTML,/data-pair=/);
  h.run("snapshot.rows['EUR/USD'].direction_trial.trial_close+=60;snapshot.rows['EUR/USD'].alert_alignment.sideways_count=8;render()");
  assert.doesNotMatch(h.nodes.pairs.innerHTML,/data-pair=/);
  assert.doesNotMatch(h.nodes.trialDetail.textContent,/SIDEWAYS/);
  h.run("snapshot.history[0].sideways_count='<script>';render()");
  assert.doesNotMatch(h.nodes.history.innerHTML,/SIDEWAYS|<script>/);
});

test('a standalone trial report compares the same deliveries, excluding pending and missing results',()=>{
  const s=trialFixture(),h=harness(s);
  assert.match(h.nodes.trialNote.textContent,/6 of 12/);
  assert.match(h.nodes.trialRows.innerHTML,/5\/8 · 62.5%/);
  assert.match(h.nodes.trialRows.innerHTML,/2\/4 · 50.0%/);
  assert.match(h.nodes.trialRows.innerHTML,/3\/4 · 75.0%/);
  h.run("snapshot.trial_results.other.measured=10;render()");
  assert.equal(h.nodes.trialRows.innerHTML,'');
  assert.match(h.nodes.strictRows.innerHTML,/✓ STRICT/);
  const old=harness(markedFixture());
  assert.equal(old.nodes.trialRows.innerHTML,'');
  assert.doesNotMatch(old.nodes.history.innerHTML,/SIDEWAYS/);
});

test('zero, missing and point-only quotes are distinguished from negative outcomes',()=>{
  const s=trialFixture(),r=s.rows['EUR/USD'];
  r.activity.point_quotes=true;
  s.trial_results.matched={total:1,pending:1,measured:0,correct:0,above_cost:0,missing:0,mean_net_pips:null};
  const h=harness(s);
  assert.match(h.nodes.trialDetail.textContent,/Intraminute ranges are unknown/);
  assert.doesNotMatch(h.nodes.trialRows.innerHTML,/NaN|0\/0/);
  h.run("snapshot.rows['EUR/USD'].activity={state:'unavailable',reason:'Only 10/20 minutes available.'};render()");
  assert.match(h.nodes.consensusReason.textContent,/10\/20/);
  assert.equal(h.nodes.trialDetail.textContent,'');
});

function shortlistFixture(){
  const s=trialFixture(),r=s.rows['EUR/USD'];
  s.settings.shortlist_rule='shortlist_5m_dec2026_v1';
  r.shortlist={shortlist_rule:s.settings.shortlist_rule,shortlist_close:NOW/1000,shortlist_passed:true,low_move:false};
  Object.assign(s.history[0],r.shortlist);
  const g={...s.strict_results.marked,within_cost:2};
  s.shortlist_results={rule:s.settings.shortlist_rule,days:30,cost_pips:1,since:NOW/1000-3600,
                       shortlisted:g,other:{...g,correct:3},low:{...g,within_cost:3}};
  return s;
}

test('5m trial filter follows either current check and leaves the Telegram history intact',()=>{
  const s=shortlistFixture(),h=harness(s);
  h.run("E('filterState').value='shortlist';filterPairs()");
  assert.match(h.nodes.pairs.innerHTML,/5m trial/);
  assert.match(h.nodes.shortlistCount.textContent,/1 of 1/);
  assert.match(h.nodes.shortlistDetail.textContent,/both checks/);
  assert.equal(h.nodes.pairs.innerHTML.match(/data-pair=/g).length,1);
  h.run("row('EUR/USD').direction_trial.trial_passed=false;render()");
  assert.match(h.nodes.shortlistDetail.textContent,/✓ STRICT/);
  h.run("row('EUR/USD').direction_trial.trial_passed=true;Object.assign(row('EUR/USD').strict_check,{distinct:16,passed:false});render()");
  assert.match(h.nodes.shortlistDetail.textContent,/direction model/);
  h.run("Object.assign(row('EUR/USD').shortlist,{low_move:true,shortlist_passed:false});render()");
  assert.doesNotMatch(h.nodes.pairs.innerHTML,/data-pair=/);
  assert.match(h.nodes.shortlistDetail.textContent,/within one pip/);
  assert.equal(h.nodes.strongCount.textContent,28);
  h.run("E('filterState').value='all';render()");
  assert.match(h.nodes.pairs.innerHTML,/Low move/);
  h.setNow(NOW+91000);h.run('render()');
  assert.doesNotMatch(h.nodes.pairs.innerHTML,/Low move|5m trial/);
  assert.equal(h.nodes.shortlistDetail.textContent,'');
  assert.match(h.nodes.history.innerHTML,/5m trial/);
});

test('stale or contradictory shortlist data cannot change signal eligibility',()=>{
  for(const changes of [{shortlist_rule:'older'},{shortlist_passed:'yes'}, {low_move:1},
     {shortlist_close:NOW/1000-60},{low_move:true},{shortlist_passed:false}]){
    const s=shortlistFixture();
    Object.assign(s.rows['EUR/USD'].shortlist,changes);
    const h=harness(s);
    assert.doesNotMatch(h.nodes.pairs.innerHTML,/5m trial|Low move/);
    assert.equal(h.nodes.strongCount.textContent,28);
    assert.match(h.nodes.pairs.innerHTML,/✓ STRICT/);
  }
  const old=harness(trialFixture());
  assert.equal(old.nodes.shortlistInfo.hidden,true);
  assert.doesNotMatch(old.nodes.history.innerHTML,/5m trial/);
});

test('shortlist results keep the low group separate and show actual completions only',()=>{
  const h=harness(shortlistFixture());
  assert.match(h.nodes.shortlistRows.innerHTML,/7\/12 · 58.3%/);
  assert.match(h.nodes.shortlistNote.textContent,/6 of 18/);
  assert.match(h.nodes.lowResults.textContent,/3 of 4.*75.0%.*7 of 12/);
  h.run("snapshot.shortlist_results.low.within_cost=4;render()");
  assert.equal(h.nodes.shortlistRows.innerHTML,'');
  assert.equal(h.nodes.lowResults.textContent,'');
  assert.match(h.nodes.trialRows.innerHTML,/5\/8/);
  const s=shortlistFixture();
  for(const k of ['low','other','shortlisted']){
    s.shortlist_results[k]={total:1,pending:1,measured:0,correct:0,above_cost:0,within_cost:0,missing:0,mean_net_pips:null};
  }
  const empty=harness(s);
  assert.doesNotMatch(empty.nodes.shortlistRows.innerHTML,/0\/0|NaN|Infinity/);
  assert.equal(empty.nodes.lowResults.textContent,'');
});

function relatedFixture(){
  const s=shortlistFixture(),r=s.rows['EUR/USD'];
  s.status.checked_pairs=pairs;
  Object.assign(s.shortlist_results.shortlisted,{total:8,measured:6,correct:3,above_cost:2});
  s.settings.related_rule='related_pairs_5m_v1';
  r.shortlist.move_cutoff_met=true;
  r.related={related_rule:s.settings.related_rule,related_close:NOW/1000,related_bias:'BUY',below_cutoff:false,
    related_passed:true,related_net:{'15m':24,'1h':24}};
  const g={total:2,measured:2,correct:1,above_cost:1,mean_net_pips:-.4,pending:0,missing:0};
  s.related_results={rule:s.settings.related_rule,since:NOW/1000-600,days:30,cost_pips:1,
    both:{...g,correct:2},mixed:g,lower:{...g,correct:0,above_cost:0}};
  return s;
}

test('related pairs filter verifies both fresh signed totals and leaves base shortlist intact',()=>{
  const h=harness(relatedFixture());
  h.run("E('filterState').value='related';filterPairs()");
  assert.match(h.nodes.pairs.innerHTML,/EUR\/USD/);
  assert.match(h.nodes.shortlistDetail.textContent,/\+24 on 15m and \+24 on 1h/);
  assert.equal(h.nodes.strongCount.textContent,28);
  h.run("row('GBP/JPY').timeframes['15m'].status='Unavailable';render()");
  assert.match(h.nodes.pairs.innerHTML,/EUR\/USD/);
  h.run("row('USD/JPY').timeframes['1h'].status='Unavailable';render()");
  assert.doesNotMatch(h.nodes.pairs.innerHTML,/data-pair=/);
  h.run("E('filterState').value='shortlist';filterPairs()");
  assert.match(h.nodes.pairs.innerHTML,/EUR\/USD/);
  assert.match(h.nodes.history.innerHTML,/5m trial/);
});

test('missing, expired or inconsistent related data never promotes a trial',()=>{
  for(const bad of ["snapshot.settings.related_rule='old'", "snapshot.status.checked_pairs=['EUR/USD']",
    "row('EUR/USD').related.related_net['1h']=23","row('EUR/USD').shortlist.move_cutoff_met=false",
    "row('EUR/USD').related.related_bias='SELL'","row('EUR/USD').related.related_close-=60",
    "row('USD/JPY').timeframes['1h'].forecasts['6'].bias='SELL'"]){
    const h=harness(relatedFixture());
    h.run("E('filterState').value='related';"+bad+";render()");
    assert.doesNotMatch(h.nodes.pairs.innerHTML,/data-pair=/);
  }
  const h=harness(relatedFixture());
  h.setNow(NOW+91000);
  h.run("E('filterState').value='related';render()");
  assert.doesNotMatch(h.nodes.pairs.innerHTML,/data-pair=/);
});

test('related pair results compare nested samples and hide incompatible statistics',()=>{
  const h=harness(relatedFixture());
  assert.equal(h.nodes.relatedResults.hidden,false);
  assert.match(h.nodes.relatedRows.innerHTML,/3\/6 · 50.0%/);
  assert.match(h.nodes.relatedRows.innerHTML,/3\/4 · 75.0%/);
  assert.match(h.nodes.relatedRows.innerHTML,/2\/2 · 100.0%/);
  h.run('snapshot.related_results.both.total=3;render()');
  assert.equal(h.nodes.relatedResults.hidden,true);
  assert.equal(h.nodes.relatedRows.innerHTML,'');
  assert.match(h.nodes.shortlistRows.innerHTML,/5m trial/);
  const old=harness(shortlistFixture());
  assert.equal(old.nodes.relatedResults.hidden,true);
});

function performanceFixture(){
  const s=relatedFixture();
  s.settings.performance_rule='performance_5m_v1';
  const matches={measured:50,correct:31,missing:0,mean_net_pips:.1};
  const others={measured:50,correct:21,missing:0,mean_net_pips:-.2};
  const periods=[['2026-11-12','2026-11-16'],['2026-11-17','2026-11-21']].map(([from,through])=>({
    from,through,status:'pass',days_ahead:3,matches,others
  }));
  const checks=Object.fromEntries(['shortlist','strict','trial','related'].map(k=>[k,
    {days:1,rule:s.settings[k+'_rule'],periods:[],status:'building'}]));
  Object.assign(checks.shortlist,{days:10,status:'pass',periods});
  s.performance={rule:s.settings.performance_rule,as_of:NOW/1000,cost_pips:1,active:'shortlist',checks};
  Object.assign(s.shortlist_results,{
    since:NOW/1000-14*86400,
    shortlisted:{...matches,measured:100,correct:62,total:100,within_cost:22,above_cost:40,pending:0},
    other:{...others,measured:100,correct:42,total:100,within_cost:40,above_cost:30,pending:0}
  });
  // The related experiment needs a separate, smaller subset of the full trial results.
  s.related_results.lower={total:1,measured:1,correct:0,missing:0,pending:0,above_cost:0,mean_net_pips:-1};
  return s;
}

test('performance check gates only its optional view and keeps current pair validation',()=>{
  const h=harness(performanceFixture());
  assert.equal(h.nodes.performance.hidden,false);
  assert.match(h.nodes.performanceRows.innerHTML,/62.0%/);
  assert.match(h.nodes.performanceStatus.textContent,/5m trial active/);
  h.run("E('filterState').value='performance';filterPairs()");
  assert.equal(h.nodes.pairs.innerHTML.match(/data-pair=/g).length,1);
  assert.match(h.nodes.signalGate.textContent,/PERFORMANCE MATCH/);
  assert.match(h.nodes.periodDetails.textContent,/31\/50 vs 21\/50/);
  h.setNow(NOW+91000);h.run('render()');
  assert.doesNotMatch(h.nodes.pairs.innerHTML,/data-pair=/);
  assert.match(h.nodes.signalGate.textContent,/REFERENCE ONLY/);
  assert.match(h.nodes.history.innerHTML,/5m trial/);
});

test('bad evidence, insufficient samples and overlapping periods cannot activate a view',()=>{
  for(const edit of ["p.active=null","p.cost_pips=0","p.as_of++","p.checks.shortlist.days=9",
    "p.checks.shortlist.status='below'","p.checks.shortlist.rule='old'","b.days_ahead=2",
    "b.from='2026-11-15'","b.through='2026-11-24'","b.matches.measured=49","b.matches.missing=5",
    "b.matches.correct=25","b.matches.mean_net_pips=0","b.others.correct=32","b.others.mean_net_pips=.2"]){
    const h=harness(performanceFixture());
    h.run("const p=snapshot.performance,b=p.checks.shortlist.periods[1];"+edit+";E('filterState').value='performance';render()");
    assert.doesNotMatch(h.nodes.pairs.innerHTML,/data-pair=/,edit);
    assert.equal(h.nodes.strongCount.textContent,28);
    h.run("E('filterState').value='shortlist';filterPairs()");
    assert.match(h.nodes.pairs.innerHTML,/EUR\/USD/);
  }
});

test('initial performance view shows actual results without implying a pass or a zero hit rate',()=>{
  const s=performanceFixture();
  s.performance.active=null;
  Object.assign(s.performance.checks.shortlist,{status:'building',days:1,periods:[]});
  const h=harness(s);
  assert.match(h.nodes.performanceRows.innerHTML,/1\/10 days/);
  assert.match(h.nodes.performanceText.textContent,/No filter qualifies/);
  assert.equal(h.nodes.performanceAudit.hidden,true);
  h.run("E('filterState').value='performance';filterPairs()");
  assert.match(h.nodes.pairs.innerHTML,/Telegram alerts continue/);
  assert.doesNotMatch(h.nodes.performanceRows.innerHTML,/0\/0|NaN|Infinity/);
  const old=harness(shortlistFixture());
  assert.equal(old.nodes.performance.hidden,true);
  assert.equal(old.nodes.performanceHint.hidden,true);
});

test('forward comparison excludes unavailable data and displays real measured counts',()=>{
  const s=performanceFixture(),group={total:3,measured:2,correct:1,above_cost:1,missing:0,pending:1,mean_net_pips:-.2};
  s.performance_results={rule:s.settings.performance_rule,days:30,cost_pips:1,since:NOW/1000,selected:group,other:{...group}};
  const h=harness(s);
  assert.equal(h.nodes.performanceAudit.hidden,false);
  assert.match(h.nodes.performanceForward.innerHTML,/1\/2 · 50.0%/);
  h.run('snapshot.performance_results.selected.correct=3;render()');
  assert.equal(h.nodes.performanceAudit.hidden,true);
  assert.equal(h.nodes.performanceForward.innerHTML,'');
});
