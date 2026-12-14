import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHmac} from 'node:crypto';
import {verifySignature,paymentMatches} from './verify.mjs';
const raw='{"id":"evt_test"}', secret='whsec_test', t=Math.floor(Date.now()/1000);
const sig=createHmac('sha256',secret).update(`${t}.${raw}`).digest('hex');
test('valid signed webhook, including rotated signature',async()=>assert.equal(await verifySignature(raw,`t=${t},v1=bad,v1=${sig}`,secret),true));
test('reject tampered body, wrong secret, stale and missing signatures',async()=>{
 for(const args of [[raw+' ',`t=${t},v1=${sig}`,secret],[raw,`t=${t},v1=${sig}`,'wrong'],[raw,`t=${t},v1=${sig}`,secret,Date.now()+600000],[raw,'',secret]]) assert.equal(await verifySignature(...args),false);
});
const order={id:'order1',provider_ref:'cs_test',amount:39};
const session={id:'cs_test',metadata:{order_id:'order1'},client_reference_id:'order1',currency:'myr',amount_total:3900,mode:'payment'};
test('match exact order, reference, currency and amount',()=>{
 assert.equal(paymentMatches(session,order),true);
 for(const patch of [{id:'cs_other'},{amount_total:1},{currency:'usd'},{metadata:{order_id:'other'}},{client_reference_id:'other'},{mode:'subscription'}]) assert.equal(paymentMatches({...session,...patch},order),false);
});
