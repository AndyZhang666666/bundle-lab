import test from 'node:test';import assert from 'node:assert/strict';
import { breakEvenDiscount,economicDiagnosis } from '../lib/economic-diagnosis.js';
import { simulateOne } from '../lib/simulate.js';
import { initialManual,manualBundle,assumptionMarkdown,assumptionReport } from '../lib/manual-scenario.js';
test('discount boundary is a root of the original engine, with no change to its ledger',()=>{
 const d=initialManual(),b=manualBundle(d),x={listPrice:b.listPrice,partialSpend:b.partialSpend,hitRate:b.hitRate,costRatio:d.costRatio,existingRedemption:d.existingRedemption,adoption:d.adoption.neutral};
 const r=breakEvenDiscount(x); assert.ok(r.rate>0&&r.rate<1);
 const at=discount=>simulateOne({...x,bundleP:x.listPrice*(1-discount)}).marginLift;
 assert.ok(Math.abs(at(r.rate))<1e-10);assert.ok(at(r.rate+1e-6)<0);assert.ok(at(r.rate-1e-6)>0);
 const report=assumptionReport(b,d,'user');assert.match(assumptionMarkdown(report),/经营取舍诊断/);assert.equal(report.diagnosis.currentPerOrder.marginLift,simulateOne({...x,bundleP:x.listPrice*(1-d.discount)}).marginLift);
});
test('zero adoption/all full/zero redemption/zero cost do not invent unreachable or infinite values',()=>{
 const d=initialManual(),b=manualBundle(d),base={listPrice:b.listPrice,partialSpend:b.partialSpend,hitRate:b.hitRate,costRatio:d.costRatio,existingRedemption:1,adoption:0};
 assert.equal(breakEvenDiscount(base).rate,0);
 assert.equal(breakEvenDiscount({...base,hitRate:1,partialSpend:b.listPrice}).rate,0);
 assert.equal(breakEvenDiscount({...base,hitRate:1,partialSpend:b.listPrice,existingRedemption:0}).state,'flat');
 assert.equal(breakEvenDiscount({...base,hitRate:0,partialSpend:18,existingRedemption:0,adoption:0}).state,'flat');
 assert.ok(Number.isFinite(breakEvenDiscount({...base,costRatio:0,adoption:.9}).rate));
 assert.match(economicDiagnosis(b,{...d,discount:.9}).cause,/负增量毛利/);
});
import {adoptionStep,adoptionLabel,gapLabel} from '../lib/economic-diagnosis.js';
import {setAdoption} from '../lib/scenario.js';
test('actionable threshold rounds up without changing the actual break-even ratio',()=>{
 const d=initialManual(),b=manualBundle(d);
 const card=rate=>assumptionReport(b,{...d,adoption:setAdoption(d.adoption,'neutral',rate)},'测试');
 const at=card(.318), exact=at.resultPer100.breakEven.rate;
 assert.ok(Math.abs(exact-7/22)<1e-12);
 assert.equal(at.diagnosis.adoptionStepRate,.319);
 assert.equal(adoptionLabel(exact),'31.9%');
 assert.match(assumptionMarkdown(at),/平衡采纳率：31\.9%/);
 assert.match(at.diagnosis.text,/至少要到 31\.9%/);
 assert.equal(gapLabel((exact-.318)*100),'不足 0.1');
 assert.ok(at.resultPer100.marginLift<0 && card(adoptionStep(exact)).resultPer100.marginLift>0);
 assert.equal(adoptionStep(null),null);
 assert.equal(adoptionStep(0),0);
 assert.equal(adoptionStep(1),1);
 assert.equal(adoptionStep(.25+Number.EPSILON),.25);
});
