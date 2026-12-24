import test from 'node:test';
import assert from 'node:assert/strict';
import { initialManual, manualBundle } from '../lib/manual-scenario.js';
import { simulateStats } from '../lib/simulate.js';
import { emptyStrategies, createStrategy, addStrategy, removeStrategy, chooseStrategy, decodeStrategies, strategyToManual, strategyResult, differences, strategiesMarkdown, sensitivityGrid, sensitivityPoint, createSensitivityPreview, sensitivityPreviewIsCurrent, confirmSensitivityPreview } from '../lib/strategies.js';
const source = { kind: 'manual', label: '用户自建假设；未经观测验证' };
const make = (discount = .12, id = 'a') => { const d = initialManual(); return createStrategy(manualBundle(d), { ...d, discount }, source, { id, name: `方案 ${id.toUpperCase()}`, createdAt: '2026-11-01T10:00:00.000Z' }); };
test('snapshots are independent, max three, and duplicate input is not saved twice', () => {
  const d = initialManual(), b = manualBundle(d), s = createStrategy(b, d, source);
  d.adoption.neutral = .8; b.items[0] = 'modified'; assert.equal(s.assumptions.adoption.neutral, .12); assert.equal(s.bundle.items[0], '商品 A');
  let state = addStrategy(emptyStrategies(), make()); assert.throws(() => addStrategy(state, make(.12, 'duplicate')), /已经保留/);
  const copied = strategyToManual(state.snapshots[0]), same = createStrategy(manualBundle(copied), copied, source, { id: 'copy' });
  assert.throws(() => addStrategy(state, same), /已经保留/);
  state = addStrategy(addStrategy(state, make(.1, 'b')), make(.2, 'c')); assert.throws(() => addStrategy(state, make(.3, 'd')), /最多/);
});
test('selection, removal, reload and reports preserve provenance and exact source model results', () => {
  const a = make(), b = make(.08, 'b'), state = chooseStrategy(addStrategy(addStrategy(emptyStrategies(), a), b), 'b', '减少对原有顾客让利');
  const decoded = decodeStrategies(JSON.stringify(state)); assert.equal(decoded.selectedId, 'b'); assert.equal(decoded.reason, state.reason);
  const manual = strategyToManual(b), result = simulateStats(manualBundle(manual), manual).scenarios.neutral;
  assert.ok(Math.abs(result.marginLift * 100 - strategyResult(b).marginLift) < 1e-8);
  assert.match(manual.provenance, /原来源/); assert.ok(differences(a, b).some(x => x.includes('折扣率')));
  const md = strategiesMarkdown(state); assert.match(md, /相对 A 的变化/); assert.match(md, /减少对原有顾客让利/); assert.match(md, /不是价格弹性预测/);
  assert.equal(removeStrategy(state, 'b').selectedId, null); assert.equal(state.snapshots.length, 2);
});
test('corrupt, oversized, version-drifted and untrusted snapshots reject without altering valid state', () => {
  const state = addStrategy(emptyStrategies(), make()), raw = JSON.stringify(state);
  const incomplete = JSON.parse(raw); delete incomplete.snapshots[0].assumptions.discount;
  for (const bad of ['{', 'x'.repeat(60001), JSON.stringify({ ...state, selectedId: 'missing' }), JSON.stringify(incomplete), raw.replace('two-population-v2-2026-10-25', 'old-model'), raw.replace('"prices":[20,8]', '"prices":[2,8]')]) assert.throws(() => decodeStrategies(bad));
  assert.equal(JSON.stringify(state), raw);
});
test('every sensitivity cell uses canonical model, exact current input is included, preview does not mutate assumptions', () => {
  const d = initialManual(), b = manualBundle(d), before = JSON.stringify(d), grid = sensitivityGrid(b, d);
  assert.ok(grid.discounts.includes(d.discount)); assert.ok(grid.adoptions.includes(d.adoption.neutral));
  for (const row of grid.rows) for (const point of row) {
    const expected = simulateStats(b, point.assumptions); assert.equal(point.marginLift, expected.scenarios.neutral.marginLift * 100); assert.deepEqual(point.breakEven, expected.breakEven);
    assert.ok(point.assumptions.adoption.conservative <= point.adoption); assert.ok(point.assumptions.adoption.optimistic >= point.adoption);
  }
  assert.equal(JSON.stringify(d), before);
  assert.ok(sensitivityPoint(b, d, .1, 0).marginLift < 0);
  const allFull = manualBundle({ ...d, fullShare: '100' }); assert.equal(sensitivityPoint(allFull, d, .1, 1).breakEven.rate, null);
});
test('sensitivity preview freezes its result and requires the full baseline to stay current through confirmation', () => {
  const d = initialManual(), b = manualBundle(d), preview = createSensitivityPreview(b, d, .2, .4), frozen = JSON.stringify(preview);
  assert.equal(sensitivityPreviewIsCurrent(preview, b, d), true);
  const changedBundles = [{ ...b, prices: [25, 8], listPrice: 33 }, { ...b, hitRate: .4 }, { ...b, partialSpend: b.partialSpend + 1 }];
  for (const changed of changedBundles) {assert.equal(sensitivityPreviewIsCurrent(preview, changed, d), false);assert.throws(() => confirmSensitivityPreview(preview, changed, d), /失效/);}
  for (const changed of [{ ...d, costRatio: .5 }, { ...d, existingRedemption: .5 }, { ...d, discount: .1 }, { ...d, adoption: { ...d.adoption, conservative: .04 } }]) {assert.equal(sensitivityPreviewIsCurrent(preview, b, changed), false);assert.throws(() => confirmSensitivityPreview(preview, b, changed), /失效/);}
  assert.equal(JSON.stringify(preview), frozen, 'old preview must not silently recalculate');
  const changed = { ...d, costRatio: .5 }, fresh = createSensitivityPreview(b, changed, .2, .4);
  assert.equal(sensitivityPreviewIsCurrent(fresh, b, changed), true);assert.equal(confirmSensitivityPreview(fresh, b, changed).marginLift, sensitivityPoint(b, changed, .2, .4).marginLift);
  const confirmation = confirmSensitivityPreview(preview, b, d);confirmation.assumptions.costRatio = .9;assert.equal(JSON.stringify(preview), frozen);
});

import { strategiesReport } from '../lib/strategies.js';

test('confirmed reasons follow snapshot IDs, not column index or the last selected text',()=>{
  const initial=addStrategy(addStrategy(emptyStrategies(),make(.06)),make(.12,'b'));
  const a=chooseStrategy(initial,'a','A 是唯一盈利方案');
  const b=decodeStrategies(JSON.stringify(chooseStrategy(a,'b')));
  assert.equal(b.reason,'');
  assert.equal(strategiesReport(b).reasonStatus,'missing');
  assert.doesNotMatch(strategiesMarkdown(b),/唯一盈利/);
  assert.doesNotMatch(JSON.stringify(strategiesReport(b)),/唯一盈利/);
  const both=chooseStrategy(b,'b','B 只作为压力情境');
  assert.equal(chooseStrategy(decodeStrategies(JSON.stringify(both)),'a').reason,a.reason);
  assert.equal(removeStrategy(both,'a').reason,'B 只作为压力情境');
  assert.equal(chooseStrategy(chooseStrategy(both,'b',''),'a').reason,a.reason);
  assert.throws(()=>decodeStrategies(JSON.stringify({...both,selectedId:'a'})),/不匹配/);
});

test('V1 global reason stays recoverable locally but never becomes a V2 decision',()=>{
  const initial=addStrategy(addStrategy(emptyStrategies(),make(.06)),make(.12,'b'));
  const old={version:1,snapshots:initial.snapshots,selectedId:'b',reason:'仅支持 A'};
  const fresh=decodeStrategies(JSON.stringify(old));
  assert.equal(fresh.unassigned,old.reason);
  assert.equal(fresh.reason,'');
  assert.doesNotMatch(JSON.stringify(strategiesReport(fresh)),/仅支持/);
  assert.deepEqual(decodeStrategies(JSON.stringify(fresh)),fresh);
});
