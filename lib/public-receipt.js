import {defaultScenario, setAdoption} from './scenario.js';
import {simulateStats} from './simulate.js';
import {economicDiagnosis} from './economic-diagnosis.js';

export const SAMPLE_KEY='可乐 + 鸡腿饭';
export const baseInputs={discount:'12',adoption:'12'};
const ratio=/^(?:0(?:\.\d{1,6})?|1(?:\.0{1,6})?)$/;
export function readReceipt(search){
  const query=new URLSearchParams(search);
  const invalid=['v','sample','discount','adoption'].some(k=>query.getAll(k).length>1)
    ||(query.has('v')&&query.get('v')!=='1')
    ||(query.has('sample')&&query.get('sample')!=='cola-rice')
    ||['discount','adoption'].some(k=>query.has(k)&&!ratio.test(query.get(k)));
  if(invalid)return {inputs:baseInputs,invalid:true};
  const inputs={...baseInputs};
  for(const key of Object.keys(inputs)){
    if(query.has(key))inputs[key]=String(+(Number(query.get(key))*100).toFixed(4));
  }
  return {inputs,invalid:false};
}
export function validPercent(text){
  return /^(?:\d{1,3}(?:\.\d{1,4})?|\.\d{1,4})$/.test(text)&&Number(text)<=100;
}
export function publicReceipt(bundle,inputs){
  if(bundle?.key!==SAMPLE_KEY||!validPercent(inputs.discount)||!validPercent(inputs.adoption))return null;
  const start=defaultScenario([bundle]);
  const adoption=setAdoption(start.adoption,'neutral',Number(inputs.adoption)/100);
  function evaluate(rate){
    const assumptions={...start,adoption,discount:rate/100};
    const sim=simulateStats(bundle,assumptions);
    return {assumptions,net:sim.scenarios.neutral,breakEven:sim.breakEven};
  }
  const active=evaluate(Number(inputs.discount));
  return {...active,alternatives:[evaluate(6),evaluate(8)],
    boundary:economicDiagnosis(bundle,active.assumptions).discountBoundary};
}
