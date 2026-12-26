import {tradeOff} from './decision.js';
import {defaultScenario, setAdoption} from './scenario.js';
import {simulateStats} from './simulate.js';
import {economicDiagnosis} from './economic-diagnosis.js';

export const SAMPLE_KEY='可乐 + 鸡腿饭';
export const baseInputs={discount:'12',adoption:'12'};
const ratio=/^(?:0(?:\.\d{1,6})?|1(?:\.0{1,6})?)$/;
export function readReceipt(search){
  const query=new URLSearchParams(search);
  const invalid=query.getAll('fee').length>1||(query.has('fee')&&!['0','1'].includes(query.get('fee')))||['v','sample','discount','adoption'].some(k=>query.getAll(k).length>1)
    ||(query.has('v')&&query.get('v')!=='1')
    ||(query.has('sample')&&query.get('sample')!=='cola-rice')
    ||['discount','adoption'].some(k=>query.has(k)&&!ratio.test(query.get(k)));
  if(invalid)return {inputs:baseInputs,invalid:true};
  const inputs={...baseInputs};
  for(const key of Object.keys(inputs)){
    if(query.has(key))inputs[key]=String(+(Number(query.get(key))*100).toFixed(4));
  }
  return {inputs,invalid:false,...(query.get('fee')==='1'?{fee:true}:{})};
}
export function validPercent(text){
  return /^(?:\d{1,3}(?:\.\d{1,4})?|\.\d{1,4})$/.test(text)&&Number(text)<=100;
}
export function publicReceipt(bundle,inputs){
  if(bundle?.key!==SAMPLE_KEY||!validPercent(inputs.discount)||!validPercent(inputs.adoption))return null;
  const start=defaultScenario([bundle]);
  const adoption=setAdoption(start.adoption,'neutral',Number(inputs.adoption)/100);
  if (adoption.optimistic===adoption.neutral && adoption.neutral<1) adoption.optimistic=Math.min(1,+(adoption.neutral+.1).toFixed(6));
  if (adoption.conservative===adoption.neutral && adoption.neutral>0) adoption.conservative=+(adoption.neutral/2).toFixed(6);
  function evaluate(rate){
    const assumptions={...start,adoption,discount:rate/100};
    const sim=simulateStats(bundle,assumptions);
    return {assumptions,net:sim.scenarios.neutral,breakEven:sim.breakEven};
  }
  const active=evaluate(Number(inputs.discount));
  const trade=tradeOff(bundle,active.assumptions);
  return {...active,trade,alternatives:trade?[active,evaluate(trade.next*100)]:null,
    boundary:economicDiagnosis(bundle,active.assumptions).discountBoundary};
}

// Stress the existing margin after calculation. Never change the basket, the
// break-even point or a saved strategy to model an unverified fulfilment cost.
export function centCheck(outcome) {
  if (!Number.isFinite(outcome?.net?.marginLift)) return null;
  const before = outcome.net.marginLift;
  return {before, after:before - 0.01, flips:before > 0 && before < 0.01};
}
export function suggestedChecks(items) {
  return {
    audience:'下单前购物车含「'+items.join('、')+'」中至少一项的订单。两组都计入已买齐者，按展示前的购物车分层。',
    guardrails:'单列既有让利、退款和新增处理费。核实每个覆盖订单是否多花 ¥0.01，按预定窗口复核，扣除实测额外成本后每百单增量不为正则暂停扩大。'
  };
}
