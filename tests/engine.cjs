const assert=require('node:assert/strict'),fs=require('fs');
const path=require('node:path');
const src=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
const engine=src.split('<script>')[1].split('</script>')[0];
const {CFG,simulateRound,initialState,dispatch,computeCounterfactual,validateAction,inspectionCost,pendingBatches}=Function(engine+'; return {CFG,simulateRound,initialState,dispatch,computeCounterfactual,validateAction,inspectionCost,pendingBatches}')();
const counts={full:0,partial:0,delayed:0,scrap:0,multi:0,starved:0,leaks:0,top:0};
let first,best=0;
for(let seed=0;seed<1000;seed++){
 let st=initialState(CFG,seed),hist=[];
 for(let r=1;r<=6;r++){
  const a={strategy:'DELIVERY',utilization:1,allocation:'DUE_FIRST',review:r===2||(r===3&&st.sources.INIT.quarantined>0),overtime:r===4,inspectMode:seed%2?'full':'basic'};
  if(r===1)a.purchase={supplierId:'B',qty:2000};
  if(r===2&&seed%3===0)a.purchase={supplierId:'C',qty:1200};
  if(r===2&&seed%3===1)a.purchase={supplierId:'B',qty:1400};
  if(r===5)assert.equal(validateAction(st,{...a,overtime:true},CFG).ok,false);
  if(r===3&&a.review)counts.partial++;
  if(pendingBatches(st).length>1)counts.multi++;
  const fee=inspectionCost(st,a.inspectMode,CFG);
  const cmd={commandId:'R'+r,type:'CONFIRM_ROUND',payload:a};
  const res=dispatch(st,cmd,CFG);
  assert.ok(res.ok,JSON.stringify(res.error));
  hist.push({round:r,state:st,action:a});
  st=res.state;
  assert.equal(dispatch(st,cmd,CFG).error.code,'ALREADY_COMMITTED');
  const get=reason=>res.changes.filter(e=>e.reasonCode===reason).reduce((n,e)=>n+e.delta,0);
  assert.equal(-get('INSPECTION_FEE')||0,fee);
  assert.equal(-get('OVERTIME')||0,r===4?6000000:0);
  assert.equal(-get('PROCUREMENT_PAID')||0,a.purchase?a.purchase.qty*CFG.suppliers[a.purchase.supplierId].unitPriceCents:0);
  assert.equal(st.cashCents,CFG.initialCashCents+st.ledger.filter(e=>e.category==='CASH').reduce((t,e)=>t+e.delta,0));
  assert.equal(st.ledger.filter(e=>e.category==='PREPAID').reduce((t,e)=>t+e.delta,0),st.batches.filter(b=>['IN_TRANSIT','ARRIVED_PENDING_INSPECTION'].includes(b.status)).reduce((t,b)=>t+b.paidCents,0));
  for(const s of Object.values(st.sources))assert.equal(s.initial+s.arrived,s.available+s.consumed+s.quarantined+s.scrapped);
  assert(st.cashCents>=0);
  st=dispatch(st,{type:'NEXT_ROUND',commandId:'N'+r},CFG).state;
 }
 if(st.batches.some(b=>b.delayed))counts.delayed++;
 if(st.rawScrapped>0)counts.scrap++;
 if(st.escapedDefects)counts.leaks++;
 if(st.starvedRounds)counts.starved++;
 if(st.score.onTime===8000){counts.full++;if(first===undefined)first=seed;}
 if(st.score.score>=90)counts.top++;
 best=Math.max(best,st.score.score);
 if(seed<10)assert.equal(computeCounterfactual(hist,CFG).baseScore,st.score.score);
}
console.log(counts,{first,best});
