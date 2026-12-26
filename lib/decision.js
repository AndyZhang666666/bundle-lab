import { simulateStats } from './simulate.js';

// Per 100 exposed baskets. Find a conservative, executable point on the
// 0.01 percentage-point grid using the same two-population model as the table.
export function valueAt(bundle, s, discount, rate) {
  const adoption = { conservative:rate, neutral:rate, optimistic:rate };
  return simulateStats(bundle, {...s, discount, adoption}).scenarios.neutral.marginLift * 100;
}
export function validGoal(value) {
  return /^(?:0|[1-9]\d{0,6})(?:\.\d{1,2})?$/.test(String(value));
}
function boundary(profit, goal, reverse) {
  // Both levers are affine when the rest of the worksheet is fixed. Walking
  // discount from high to low also handles flat and infeasible cases.
  const rate = index => (reverse ? 10000-index : index) / 10000;
  const meets = index => profit(rate(index)) >= goal - 1e-8;
  if (meets(0)) return rate(0);
  if (!meets(10000)) return null;
  let low=0, high=10000;
  while (high-low>1) {
    const mid=Math.floor((low+high)/2);
    if (meets(mid)) high=mid; else low=mid;
  }
  return rate(high);
}
export function decision(bundle,s,fee,target) {
  if (!validGoal(target)) return null;
  const goal=Number(target), cost=fee?1:0, d=s.discount, a=s.adoption.neutral;
  const base=valueAt(bundle,s,d,a);
  const after=base-cost;
  const minimum=boundary(r=>valueAt(bundle,s,d,r),goal+cost,false);
  const maximum=boundary(r=>valueAt(bundle,s,r,a),goal+cost,true);
  return {unit:'CNY per 100 covered orders',base,feePerCoveredOrder:cost/100,cost,after,goal,
    attained:after>=goal-1e-8,minimum,maximum,
    emptyAudience:bundle.hitRate===1,
    gainPerConversion: (bundle.hitRate===1?null:(valueAt(bundle,s,d,1)-valueAt(bundle,s,d,0))/(100*(1-bundle.hitRate)))};
}
export const percentage = n=>n===null?'不可达':+(100*n).toFixed(4)+'%';
export const cash = n=>(n<0?'−':n>0?'+':'')+'¥'+Math.abs(n).toFixed(2);
export function decisionNote(x) {
  return [
    '## 每 100 个覆盖订单 · 目标检验',
    '基准增量毛利 '+cash(x.base),
    x.cost?'每个覆盖订单另计 ¥0.01，合计 −¥1.00。扣后 '+cash(x.after):'本轮未计额外处理费。',
    '目标 ¥'+x.goal.toFixed(2)+'，当前条件'+(x.attained?'达到':'未达到')+'。'+
    (x.emptyAudience?'没有未买齐者。':'固定折扣，最低采纳率 '+percentage(x.minimum)+'。')+
    '固定采纳，最高折扣 '+percentage(x.maximum)+'。',
    '两个边界分别试算，步长为 0.01 个百分点。假设需验证，不能推断真实销量。历史快照与下文基础账均按未扣额外处理费展示。'
  ].join('\n\n');
}
export function tradeOff(bundle,s) {
  const d=s.discount, a=s.adoption.neutral;
  if (d>.98) return null;
  const next=+(d+.02).toFixed(6), current=valueAt(bundle,s,d,a);
  const minimum=boundary(r=>valueAt(bundle,s,next,r),current,false);
  return {next,minimum,additional:minimum==null?null:Math.max(0,(minimum-a)*100*(1-bundle.hitRate))};
}
