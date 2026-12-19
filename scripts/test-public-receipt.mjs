import test from 'node:test';
import assert from 'node:assert/strict';
import {rankedBundles} from '../lib/dataset.js';
import {SAMPLE_KEY, publicReceipt, readReceipt} from '../lib/public-receipt.js';

test('The receipt reads the real neutral scenario, including cent rounding and both boundaries',()=>{
  const example=rankedBundles().find(v=>v.key===SAMPLE_KEY);
  assert.ok(example);
  for(const [d,a,net,contribution,loss] of [[6,12,'13.44','61.25','47.81'],[8,12,'-7.54','56.20','63.74'],[12,12,'-49.51','46.11','95.61'],[12,25,'0.44','96.06','95.61']]){
    const reading=readReceipt('?v=1&sample=cola-rice&discount='+d/100+'&adoption='+a/100);
    assert.equal(reading.invalid,false);
    const card=publicReceipt(example,reading.inputs);
    assert.equal((100*card.net.marginLift).toFixed(2),net);
    assert.equal((100*card.net.addedMargin).toFixed(2),contribution);
    assert.equal((100*card.net.existingLoss).toFixed(2),loss);
    if(d===12)assert.equal((100*card.breakEven.rate).toFixed(1),'24.9');
    if(a===12){
      assert.equal((100*card.boundary.rate).toFixed(2),'7.28');
      assert.deepEqual(card.alternatives.map(v=>(100*v.net.marginLift).toFixed(2)),['13.44','-7.54']);
    }
  }
});
test('Unversioned adoption is a ratio. Invalid and ambiguous input cannot land on a different receipt unnoticed',()=>{
  assert.deepEqual(readReceipt('?adoption=0.25'),{inputs:{discount:'12',adoption:'25'},invalid:false});
  for(const tag of ['adoption=25','adoption=-1','adoption=0.2&adoption=0.5','discount=0.5foo','v=2','sample=mine','adoption=','discount=1.001','discount=Infinity']){
    assert.equal(readReceipt('?'+tag).invalid,true,tag);
  }
  for(const [discount,adoption] of [['','12'],['12',''],['101','15'],['1.5','-1'],['0xFF','24']]){
    assert.equal(publicReceipt({key:SAMPLE_KEY},{discount,adoption}),null);
  }
});

import {centCheck,suggestedChecks} from '../lib/public-receipt.js';
test('One cent applies to every exposed basket, separate from the strategy and threshold',()=>{
  const example=rankedBundles().find(v=>v.key===SAMPLE_KEY);
  const r=publicReceipt(example,{discount:'12',adoption:'25'}),before=JSON.stringify(r);
  assert.equal((centCheck(r).after*100).toFixed(2),'-0.56');
  assert.equal(centCheck(r).flips,true);
  assert.equal(centCheck(publicReceipt(example,{discount:'6',adoption:'25'})).flips,false);
  assert.equal(centCheck(null),null);
  assert.equal(JSON.stringify(r),before);
  assert.match(suggestedChecks(example.items).audience,/鸡腿饭/);
});
