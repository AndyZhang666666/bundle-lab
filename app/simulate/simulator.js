"use client";
import {adoptionLabel,rateLabel} from "@/lib/economic-diagnosis";
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { simulateStats, validateAssumptions } from '@/lib/simulate';
import { setAdoption, downloadText } from '@/lib/scenario';
import { MANUAL_KEY, SOURCE_KEY, initialManual, manualBundle, decodeManual, copyToManual, assumptionReport, assumptionMarkdown } from '@/lib/manual-scenario';
import { strategyToManual } from '@/lib/strategies';
import { readProtectedDraft, writeProtectedDraft } from '@/lib/draft-guard';
import GoalCheck from './goal-check';
import {decision,decisionNote} from '@/lib/decision';
import TrialReceipt from './trial-receipt';
import {SAMPLE_KEY,baseInputs,publicReceipt} from '@/lib/public-receipt';
import useScenario from '@/components/use-scenario';
import { ScenarioBars } from '@/components/charts';
import MarginBridge from '@/components/margin-bridge';
import RateField from '@/components/rate-field';
import BreakEvenMeter from './break-even-meter';
import SensitivityMap from './sensitivity-map';
import InputBasis from "@/components/input-basis";
import StrategyBench from './strategy-bench';
import { discountBoundaryLabel } from '@/lib/economic-diagnosis';
import CsvBaseline from './csv-baseline';
import ValidationPlan from './validation-plan';
import {CSV_KEY,decodeCsvDraft,countsToShare} from '@/lib/csv-baseline';
import {useTabDraft} from '@/lib/use-tab-draft';
import {TARGETING_PRESETS,targetingPreset,applyTargetingPreset} from '@/lib/targeting';
import {validationPlanReport} from '@/lib/validation-plans';
const yuan = v => '¥' + v.toFixed(2), pct = v => v == null ? '不适用' : rateLabel(v);
const EMPTY_COUNTS = {covered:'',full:''};

const Slider = RateField;

export default function Simulator({ bundles }) {
  const exampleBundle=bundles.find(b=>b.key===SAMPLE_KEY);
  const [fee,setFee]=useState(false);
  const [worksheetFee,setWorksheetFee]=useState(false);
  const [goal,setGoal]=useState('0');
  const [receiptInputs,setReceiptInputs]=useState(baseInputs);
  const receipt=useMemo(()=>publicReceipt(exampleBundle,receiptInputs),[exampleBundle,receiptInputs]);
  const builtin = useScenario(bundles, exampleBundle ? receipt?.assumptions || null : undefined), [source, setSource] = useState('builtin'), [manual, setManual] = useState(initialManual), [ready, setReady] = useState(false), [manualWriteLocked, setManualWriteLocked] = useState(false), [storage, setStorage] = useState(''), [feedback, setFeedback] = useState(''), [invalid, setInvalid] = useState({}), [inputEpoch, setInputEpoch] = useState(0);
  const [trapOpen,setTrapOpen]=useState(false);
  const [aboveThreshold,setAboveThreshold]=useState(false);
  const [validationPlans,setValidationPlans]=useState([]),[redemptionEpoch,setRedemptionEpoch]=useState(0);
  const [csvDraft,setCsvDraft]=useState(null),[csvLocked,setCsvLocked]=useState(false);
  const [counts,setCounts,countStatus]=useTabDraft('baseline-counts',EMPTY_COUNTS);
  useEffect(() => {const c=readProtectedDraft(()=>globalThis.localStorage,CSV_KEY,decodeCsvDraft,()=>null);setCsvDraft(c.value);setCsvLocked(c.writeLocked);},[]);
  useEffect(()=>{if(!ready||!csvDraft)return;const r=writeProtectedDraft(()=>globalThis.localStorage,CSV_KEY,csvDraft,decodeCsvDraft,csvLocked);if(!r.saved)setStorage('CSV基线未写入本机；原记录未覆盖，仍可计算和导出。');},[ready,csvDraft,csvLocked]);
  useEffect(() => { const loaded = readProtectedDraft(()=>globalThis.localStorage, MANUAL_KEY, decodeManual, initialManual);setManual(loaded.value);setManualWriteLocked(loaded.writeLocked);if(loaded.writeLocked)setStorage('自建草稿无法恢复，已暂停自动保存；旧值未被覆盖，当前仍可计算与导出。');try { const last=localStorage.getItem(SOURCE_KEY);if(last==='manual')setSource('manual');if(last==='csv'){const c=readProtectedDraft(()=>globalThis.localStorage,CSV_KEY,decodeCsvDraft,()=>null);if(c.value)setSource('csv');} }catch { setManualWriteLocked(true);setStorage('自建草稿或来源选择无法读取，已暂停自动保存；当前仍可计算与导出。'); }setReady(true); }, []);
  useEffect(() => { if (!ready) return;const outcome = writeProtectedDraft(()=>globalThis.localStorage, MANUAL_KEY, manual, decodeManual, manualWriteLocked);if(outcome.reason==='locked'){setStorage('自建草稿自动保存已暂停；旧值未被覆盖，当前仍可计算与导出。');return;}if(!outcome.saved){setStorage(outcome.reason==='invalid'?'自建输入待补全，上一份有效草稿保留；请核实人群与参数。':'本机保存不可用，当前仍可计算与导出。');return;}try{localStorage.setItem(SOURCE_KEY,source);setStorage('');}catch{setStorage('来源选择无法保存，当前仍可计算与导出。');} }, [manual, source, ready, manualWriteLocked]);
  const isManual = source === 'manual',isCsv=source==='csv',isCustom=isManual||isCsv,s=isCsv?(csvDraft||initialManual()):isManual?manual:builtin.scenario,set=isCsv?setCsvDraft:isManual?setManual:builtin.setScenario;
  const pickedBuiltin = bundles.find(b => b.key === builtin.scenario.pickKey) || bundles[0];
  const mirroring = !isCustom && builtin.temporary;
  const incompleteReceipt = mirroring && !receipt;
  const state = useMemo(() => { try { if (incompleteReceipt) throw Error('上方试算未填完整，请补全折扣和采纳率，或直接调整本页工作台。'); if (Object.values(invalid).some(Boolean)) throw Error('请补全 0–100% 范围内的参数数值'); if(isCsv&&!csvDraft)throw Error('请先预览并确认CSV基线');const picked = isCustom ? {...manualBundle(s),...(isCsv?{baseline:csvDraft.baseline,source:'csv-baseline'}:{}),...(isManual&&manual.manualBaseline?{manualBaseline:manual.manualBaseline}:{})} : pickedBuiltin; return { picked, sim: simulateStats(picked, s), error: null }; } catch (e) { return { picked: null, sim: null, error: e.message }; } }, [isCustom,isCsv,isManual,csvDraft,manual,pickedBuiltin,s,invalid,incompleteReceipt]);
  const { picked, sim, error } = state, n = sim?.scenarios.neutral, be = sim?.breakEven;
  const sourceLabel = isCsv ? (csvDraft?.provenance||'CSV基线尚未确认') : isManual ? (typeof manual.provenance === 'string' ? manual.provenance.slice(0, 240) : manual.copied ? '从演示组合复制的待核实个人假设' : '用户自建假设；未经观测验证') : '内置合成订单 + 行为假设';
  const scenarioSource={kind:isCsv?'csv':isManual?'manual':'builtin',label:sourceLabel,...(isCsv?{baseline:csvDraft.baseline}:isManual&&manual.manualBaseline?{manualBaseline:manual.manualBaseline}:{})};
  useEffect(()=>{
    if(mirroring&&ready&&builtin.ready)setWorksheetFee(fee);
  },[fee,mirroring,ready,builtin.ready]);
  const applies=mirroring?fee:worksheetFee;
  const check=sim&&decision(picked,s,applies,goal);
  const ledger=sim&&assumptionReport(picked,s,sourceLabel,scenarioSource.kind);
  const report = check ? {decision:check,...ledger,validationPlans:validationPlans.map(validationPlanReport)} : null;
  const markdown = report ? assumptionMarkdown(report).replace('# 套餐假设卡','# 套餐假设卡\n\n'+decisionNote(check)) : '';
  const changeSource = v => { setSource(v); setInvalid({}); setFeedback(''); setInputEpoch(n => n + 1); };
  const onInvalid = (label, bad) => setInvalid(old => ({ ...old, [label]: bad }));
  const editItem = (i, k, v) => {setFeedback('');setManual(old => ({ ...old, manualBaseline:undefined, items: old.items.map((item, j) => i === j ? { ...item, [k]: v } : item) }));};
  const compare = useMemo(() => bundles.filter(b => builtin.scenario.compareKeys.includes(b.key)).map(b => simulateStats(b, builtin.scenario)).sort((a, b) => b.expectedValue - a.expectedValue), [bundles, builtin.scenario]);
  const loadSnapshot = snapshot => { setManual(strategyToManual(snapshot)); changeSource('manual'); setFeedback(`已把「${snapshot.name}」复制到输入。修改后另存一份，原快照保持不变。`); document.getElementById('scenario-input')?.scrollIntoView({ block: 'start' }); };

  const openAssumption = id => { const node = document.getElementById(id); if (!node) return; node.open = true; node.scrollIntoView({ block: 'nearest' }); };
  const share = isCustom ? (Number.isFinite(Number(s.fullShare)) && String(s.fullShare).trim() !== '' ? Number(s.fullShare) / 100 : null) : pickedBuiltin.hitRate;
  const currentCrossable = be?.rate != null && be.rate > 0 && be.rate < 1;
  const example = initialManual();
  const trapBundle=currentCrossable?picked:manualBundle(example);
  const trapBase=currentCrossable?s:example;
  const threshold=currentCrossable?be.rate:simulateStats(trapBundle,trapBase).breakEven.rate;
  const canReplay=threshold!=null && threshold>0 && threshold<1;
  const trapRate=canReplay?Math.max(0,Math.floor(threshold*500)/1000):0;
  const upperRate=canReplay?Math.min(1,threshold+(1-threshold)*.15):0;
  const previewRate=aboveThreshold?upperRate:trapRate;
  const trapResult=trapOpen&&canReplay?simulateStats(trapBundle,{...trapBase, adoption:setAdoption(trapBase.adoption,'neutral',previewRate)}).scenarios.neutral:null;
  useEffect(()=>{
    if(!trapResult){document.dispatchEvent(new CustomEvent('demo-insight',{detail:null}));return;}
    const gain=yuan(trapResult.addedMargin*100),loss=yuan(trapResult.existingLoss*100),net=yuan(trapResult.marginLift*100);
    const explain=()=>document.dispatchEvent(new CustomEvent('demo-insight',{detail:[
      `采纳率 ${pct(previewRate)}。每 100 单新增贡献 ${gain} − 既有让利 ${loss} = 净增毛利 ${net}。`,
      `At ${pct(previewRate)} adoption per 100 orders: ${gain} in added margin minus ${loss} in existing discounts gives ${net} net.`
    ]}));
    explain();document.addEventListener('demo-shell-ready',explain);return ()=>document.removeEventListener('demo-shell-ready',explain);
  },[previewRate,trapResult?.addedMargin,trapResult?.existingLoss,trapResult?.marginLift]);

  function openWorksheet() {
    requestAnimationFrame(()=>{const section=document.getElementById('full-ledger');section?.focus({preventScroll:true});section?.scrollIntoView({block:'start'});});
  }
  const sourceName=isCsv?'CSV':isManual?'自建':mirroring?'临时试算':'内置';
  return <>
    <TrialReceipt bundle={exampleBundle} inputs={receiptInputs} setInputs={setReceiptInputs} outcome={receipt}
      fee={fee} setFee={flag=>{setFee(flag);if(mirroring&&ready&&builtin.ready)setWorksheetFee(flag)}}
      onContinue={openWorksheet} worksheet={mirroring?null:{source,adoption:sim?s.adoption.neutral:null}} onAdopt={values=>{
      setWorksheetFee(fee);setGoal('0');builtin.setScenario(prior=>({...prior,...values,compareKeys:prior.compareKeys}));
      changeSource('builtin');setTrapOpen(false);
      setFeedback('已带入试算条件。下方为内置工作台，可继续调整、比较和导出。');
      openWorksheet();
    }}/>
    <header className="ledger-intro" id="full-ledger" tabIndex={-1}>
      <h2>完整工作台</h2>
      <p>{mirroring?'跟随上方试算，暂未保存。在这里编辑后将单独保存草稿。':'沿用你的'+sourceName+'输入。上方试算独立计算，确认带入后才替换内置条件。'}</p>
    </header>
    <section className="trap-entry"><div><strong>销量增加，套餐还会亏吗？</strong><p>{currentCrossable?'用当前成本和折扣，试一次低采纳率。':'当前条件没有可跨越的平衡点，可用独立示例试算。'}</p></div>
    {canReplay&&<button className="btn" aria-expanded={trapOpen} onClick={()=>{setAboveThreshold(false);setTrapOpen(!trapOpen);}}>{trapOpen?'收起预演':'试一次盈利陷阱 →'}</button>}
    {trapResult&&<div className="trap-ledger" data-profit={trapResult.marginLift>0} role="status"><p>{currentCrossable?'当前算例预演':'独立示例'} · 采纳率 {pct(previewRate)}，平衡点 {adoptionLabel(threshold)}</p><strong>每 100 覆盖单净增毛利 {yuan(trapResult.marginLift*100)}</strong><p>每 100 个覆盖订单，新增贡献 {yuan(trapResult.addedMargin*100)}，既有顾客让利 {yuan(trapResult.existingLoss*100)}。只有新增贡献超过让利，净毛利才转正。</p><BreakEvenMeter current={previewRate} threshold={threshold}/><button className="btn" onClick={()=>{setAboveThreshold(previewRate<=threshold);}}>{previewRate>threshold?'回到低采纳率':'跨过平衡点 →'}</button><MarginBridge result={trapResult}/>{currentCrossable&&<button className="btn" onClick={()=>{set(p=>({...p,adoption:setAdoption(p.adoption,'neutral',previewRate)}));setInputEpoch(v=>v+1);setTrapOpen(false);}}>应用到当前输入</button>}</div>}</section>
    <p className="scenario-feedback" role="status">{feedback || storage || builtin.notice}</p>
    {(builtin.writeLocked||manualWriteLocked||csvLocked)&&<div className="draft-recovery" role="group" aria-label="恢复草稿自动保存"><p>检测到无法恢复的旧草稿，当前计算和导出可用。只有点击对应按钮，才会用本页输入替换该来源的旧值。</p>{builtin.writeLocked&&<button className="btn" onClick={()=>builtin.resumeSaving()}>用当前内置输入替换旧草稿并恢复保存</button>}{manualWriteLocked&&<button className="btn" onClick={()=>{setManualWriteLocked(false);setStorage('已选择用当前有效自建输入替换旧草稿。');}}>用当前自建输入替换旧草稿并恢复保存</button>}{csvLocked&&(csvDraft?<button className="btn" onClick={()=>setCsvLocked(false)}>用当前CSV基线替换旧值并恢复保存</button>:<p>旧CSV基线无法恢复，原值仍保留；重新导入有效基线后，再明确确认是否替换。</p>)}</div>}
    <a className="scenario-result-jump" href="#scenario-result">{n ? <>{sourceName} · 采纳 {pct(s.adoption.neutral)} · 增量毛利 <strong>{yuan(n.marginLift * 100)}</strong> / 100覆盖单</> : '输入补全后可查看增量账本'}<span>查看账本 ↓</span></a>
    <div className="grid g2 sim-work">
      <section className="card scenario-input" id="scenario-input" aria-labelledby="scenario-input-title">
        <div className="section-title"><div><p className="desk-eyebrow">搭一组条件</p><h2 id="scenario-input-title" className="sub">卖什么，优惠多少？</h2></div><button className="btn" onClick={() => { setFeedback(''); setInvalid({}); setInputEpoch(v => v + 1); if(isCsv)changeSource('manual');else if (isManual) setManual(initialManual()); else builtin.reset(); }}>{isCsv?'回到手工算例':'恢复本来源默认'}</button></div>
        <fieldset className="scenario-source"><legend>从哪里开始</legend><label><input type="radio" name="scenario-source" value="builtin" checked={source==='builtin'} onChange={() => changeSource('builtin')} />内置订单</label><label><input type="radio" name="scenario-source" value="manual" checked={isManual} onChange={() => changeSource('manual')} />我的算例</label><label><input type="radio" name="scenario-source" value="csv" checked={isCsv} disabled={!csvDraft} onChange={()=>changeSource('csv')}/>CSV基线</label></fieldset><CsvBaseline assumptions={s} ready={ready} onApply={draft=>{setCsvDraft(draft);changeSource('csv');setFeedback('已应用独立CSV构成基线；手工草稿和保存方案保持不变。');}}/>
        <details className="source-method"><summary>核实输入来源</summary><p className="small source-origin">{isCustom ? sourceLabel : '合成订单 · 非真实经营记录'}。本页结果均为条件推演。</p>
        <InputBasis kind={isCsv?'csv':isManual?'manual':'builtin'}/></details>
        {isCsv&&<div className="csv-active-baseline"><p>导入 {s.baseline.totalOrders} 单，覆盖 {s.baseline.coveredOrders} 单，已买齐 {s.baseline.fullOrders} 单。以下商品与人群来自确认过的CSV构成，不代表行为采纳。</p><button className="text-action" onClick={()=>{setManual({...s,baseline:undefined,provenance:'从CSV基线复制后手动修改；原CSV基线保留'});changeSource('manual');}}>复制为可编辑的手工算例</button></div>}
        {isCustom ? <>
          <div className="manual-items">{s.items.map((item, i) => <div className="manual-item" key={i}><label>商品 {i + 1}<input aria-label={`商品 ${i + 1} 名称`} disabled={isCsv} maxLength={40} value={item.name} onChange={e => editItem(i, 'name', e.target.value)} /></label><label>单价 / 元<input aria-label={`商品 ${i + 1} 价格`} type="number" min="0" max="100000" step="0.01" disabled={isCsv} value={item.price} onChange={e => editItem(i, 'price', e.target.value)} /></label>{isManual&&manual.items.length === 3 && <button className="btn" aria-label={`移除商品 ${i + 1}`} onClick={() => setManual(old => ({ ...old, manualBaseline:undefined, items: old.items.filter((_, j) => i !== j) }))}>移除</button>}</div>)}</div>
          {isManual&&manual.items.length < 3 && <button className="text-action add-product" onClick={() => setManual(old => ({ ...old, manualBaseline:undefined, items: [...old.items, { name: '商品 C', price: '0' }] }))}>＋ 添加第三件商品</button>}
        </> : <><label className="fld" htmlFor="picked">演示组合</label><select id="picked" value={s.pickKey} onChange={e => set(p => ({ ...p, pickKey: e.target.value }))}>{bundles.map(b => <option key={b.key} value={b.key}>{b.items.join(' + ')}</option>)}</select><button className="text-action add-product" onClick={() => { setManual(copyToManual(pickedBuiltin, s)); changeSource('manual'); setFeedback('已复制商品和当前假设；请换成自己的商品并逐项核实。'); }}>复制为我的算例 →</button></>}
        <div className="baseline-strip" aria-label="当前基线摘要"><button type="button" onClick={() => openAssumption('population-settings')}><span>原本已买齐</span><strong>{pct(share)}</strong><small>{isCsv ? 'CSV构成' : isManual ? '手工假设' : '合成统计'}</small></button><button type="button" onClick={() => openAssumption('population-settings')}><span>食材成本</span><strong>{pct(s.costRatio)}</strong><small>假设 · 待核实</small></button><button type="button" onClick={() => openAssumption('targeting-settings')}><span>既有者领折扣</span><strong>{pct(s.existingRedemption)}</strong><small>触达假设</small></button></div><div className="primary-assumptions"><Slider key={`${source}-${inputEpoch}-discount`} label="套餐折扣率" value={s.discount} onInvalid={onInvalid} onChange={v => set(p => ({ ...p, discount: v }))} /><p className="assumption-context">{sim ? <>原价 {yuan(sim.listPrice)} → 套餐价 <strong>{yuan(sim.bundleP)}</strong></> : '商品有效后显示折后价'}</p>
          <Slider key={`${source}-${inputEpoch}-neutral`} label="中档采纳率" basis="假设 · 待验证" value={s.adoption.neutral} onInvalid={onInvalid} onChange={v => set(p => ({ ...p, adoption: setAdoption(p.adoption, 'neutral', v) }))} /><p className="assumption-context">只指原本未买齐的人中，预计有多少人补齐套餐。不是所有顾客的转化率。</p></div>
        <details className="targeting-disclosure" id="targeting-settings"><summary><span>核实领折扣率与触达方式</span><span className="settings-peek">当前 {pct(s.existingRedemption)} · {targetingPreset(s.existingRedemption)?.label || '自定义'}</span></summary><fieldset className="targeting-settings"><legend>减少存量让利 · 定向触达假设</legend><p className="small">仅调整「既有整套顾客领折扣率」。以下比例是估计值，渠道名称不证明能隔离顾客；不会改变采纳率、其他条件或来源。</p><div className="targeting-presets">{TARGETING_PRESETS.map(p=><button type="button" className="btn" key={p.id} aria-pressed={targetingPreset(s.existingRedemption)?.id===p.id} data-on={targetingPreset(s.existingRedemption)?.id===p.id} onClick={()=>{onInvalid('既有整套顾客领折扣率',false);setRedemptionEpoch(n=>n+1);set(past=>applyTargetingPreset(past,p.id));setFeedback(`${p.label}：既有整套顾客领折扣率假设改为${pct(p.rate)}；采纳率和来源保持原值。`);}}>{p.label} {pct(p.rate)}</button>)}</div><p className="small targeting-current">{targetingPreset(s.existingRedemption)?.description||`自定义 ${pct(s.existingRedemption)}：请核实既有整套顾客实际领折扣的比例。`}</p><Slider key={`${source}-${inputEpoch}-${redemptionEpoch}-redemption`} label="既有整套顾客领折扣率" basis="可自定义 · 假设待验证" value={s.existingRedemption} onInvalid={onInvalid} onChange={v=>set(p=>({...p,existingRedemption:v}))}/></fieldset></details>
        <details className="population-settings" id="population-settings"><summary><span>核实人群、成本与让利</span><span className="settings-peek">成本 {pct(s.costRatio)} · 领折扣 {pct(s.existingRedemption)}</span></summary>
          {isManual&&<details className="count-baseline" open><summary>先建立人群基线</summary><p>有同口径订单时，先填覆盖数与已买齐数；暂无订单也可直接修改下方占比，以100单归一推演。</p><label>覆盖订单数<input aria-label="覆盖订单数" type="number" min="1" max="1000000000" step="1" value={counts.covered} disabled={!countStatus.ready} onChange={e=>setCounts(v=>({...v,covered:e.target.value}))}/></label><label>原本已买齐订单数<input aria-label="原本已买齐订单数" type="number" min="0" max="1000000000" step="1" value={counts.full} disabled={!countStatus.ready} onChange={e=>setCounts(v=>({...v,full:e.target.value}))}/></label><button className="btn" disabled={!countStatus.ready} onClick={()=>{try{const share=countsToShare(counts.covered,counts.full);setManual(old=>({...old,fullShare:String(share),manualBaseline:{covered:Number(counts.covered),full:Number(counts.full)}}));setFeedback('已由你提供的计数得到比例；计数未经核验，不代表真实观测。');}catch(e){setFeedback(e.message);}}}>应用计数得到比例</button><p className="small">{s.manualBaseline?`当前比例来自你录入的${s.manualBaseline.covered}单中已买齐${s.manualBaseline.full}单；未经核验。`:'尚无计数基线，当前占比是待验证假设。'}{!countStatus.saved&&countStatus.notice}</p></details>}
          {isCustom ? <><div className="grid g2 manual-population"><label>原本已买齐者占比 / %<small className="assumption-tag">{isCsv?'CSV构成派生':s.manualBaseline?'录入计数派生 · 未核验':'待验证'}</small><input type="number" min="0" max="100" disabled={isCsv} value={s.fullShare} onChange={e => {setFeedback('');setManual(old => ({ ...old, manualBaseline:undefined,fullShare: e.target.value }));}} /></label><label>未买齐者原有平均消费 / 元<small className="assumption-tag">{isCsv?'确认参考价重算':'待验证'}</small><input type="number" min="0" disabled={isCsv} value={s.incompleteSpend} onChange={e => setManual(old => ({ ...old, incompleteSpend: e.target.value }))} /></label></div><p className="small">只含这组商品。已买齐者100%时，没有未买齐人群；手动假设不产生订单样本或关联排名。</p></> : <p className="small"><span className="assumption-tag">合成统计 · 非观测</span>内置组合已买齐 {pct(pickedBuiltin.hitRate)}。人群基线来自合成订单；需要修改时，先复制为我的算例。</p>}
          <Slider key={`${source}-${inputEpoch}-cost`} label="食材成本率" basis="假设 · 待验证" value={s.costRatio} onInvalid={onInvalid} onChange={v => set(p => ({ ...p, costRatio: v }))} />
        </details>
        <details className="population-settings"><summary><span>采纳率的不确定范围</span><span className="settings-peek">{pct(s.adoption.conservative)} / {pct(s.adoption.neutral)} / {pct(s.adoption.optimistic)}</span></summary><p className="small">三档是你给出的条件，不是置信区间。调整一档时自动保持低档 ≤ 中档 ≤ 高档。</p>{[['conservative', '低档采纳率'], ['optimistic', '高档采纳率']].map(([k, label]) => <Slider key={`${source}-${inputEpoch}-${k}`} label={label} value={s.adoption[k]} onInvalid={onInvalid} onChange={v => set(p => ({ ...p, adoption: setAdoption(p.adoption, k, v) }))} />)}</details>
      </section>
      <section className="card scenario-output" id="scenario-result" aria-live="polite">
        <div className="section-title"><div><p className="desk-eyebrow">同口径核账</p><h2 className="sub">新增贡献，抵得过让利吗？</h2></div><span className="small">中档假设</span></div>
        <p className="unit-note">每 100 个覆盖订单 · 归一比较单位 · 未扣额外处理费</p>
        {error ? <div className="input-error" role="alert"><h3>这组算例还不能计算</h3><p>{error}</p><p>请补全输入，旧结果不作为当前结果展示或导出。人群基线在左侧「核实人群、成本与让利」内。</p></div> : <>
          <div className="margin-total"><span>{sourceName} · 采纳 {pct(s.adoption.neutral)} · 增量毛利</span><strong className="tnum" data-negative={n.marginLift < 0}>{yuan(n.marginLift * 100)}</strong><small>{n.marginLift > 0 ? '条件下为正，尚需验证' : n.marginLift < 0 ? '新增贡献未抵消让利或采纳本身损失' : '当前收支相抵'}</small></div>
          <GoalCheck goal={goal} setGoal={setGoal} fee={applies} setFee={flag=>{
            setWorksheetFee(flag);
            if(mirroring){
              setFee(flag);
              const url=new URL(location.href);
              if(flag)url.searchParams.set('fee','1');else url.searchParams.delete('fee');
              history.replaceState(history.state,'',url);
            }
          }} result={check}/>
          <MarginBridge result={n}/><div className="ledger"><p><span><i aria-hidden="true">＋</i>新增毛利贡献</span><b>{yuan(n.addedMargin * 100)}</b></p><p><span><i aria-hidden="true">−</i>既有顾客让利损失</span><b>−{yuan(n.existingLoss * 100)}</b></p><p className="ledger-balance"><span><i aria-hidden="true">＝</i>增量毛利</span><b data-negative={n.marginLift < 0}>{yuan(n.marginLift * 100)}</b></p></div>
          <p className="small">毛利未扣除履约、库存与运营成本。</p>
          <details className="economic-details" open><summary>看清盈亏边界</summary><div className="economic-boundaries" aria-label="两项盈亏边界">
            <BreakEvenMeter current={s.adoption.neutral} threshold={be.rate} reason={be.reason} />
            <section className="economic-diagnosis" aria-label="经营取舍诊断"><h3>折扣最多让到哪里？</h3><p className="boundary-number">{discountBoundaryLabel(ledger.diagnosis.discountBoundary)}<span>固定当前采纳与成本的边界</span></p><p>{ledger.diagnosis.text}</p><p className="small">{ledger.diagnosis.limits}</p></section>
          </div></details>
          <a className="sensitivity-jump" href="#sensitivity-map">查看折扣 × 采纳矩阵 <span aria-hidden="true">↓</span></a>
          <ScenarioBars data={['conservative', 'neutral', 'optimistic'].map((k, i) => ({ name: ['低档', '中档', '高档'][i] + ' ' + pct(s.adoption[k]), value: sim.scenarios[k].marginLift * 100 }))} fmt="yuan2" height={170} />
          <p className="small">墨绿为正、红褐为负；微小正值以 4px 标记，金额以标签为准。</p>
          <div className="scenario-reading" aria-label="三档条件的增量毛利">{['conservative','neutral','optimistic'].map((k,i)=><div key={k}><span>{['低档','中档','高档'][i]}采纳 {pct(s.adoption[k])}</span><b>{yuan(sim.scenarios[k].marginLift*100)}</b><span>增量毛利 / 100覆盖单</span></div>)}</div>
          <a className="save-scenario-link" href="#strategy-bench">保留当前输入，和下一份方案比较 ↘</a>
          <details className="math-detail"><summary>核对人群与计算依据</summary><p>原价 {yuan(sim.listPrice)} → 套餐价 {yuan(sim.bundleP)}；原本已买齐 {pct(picked.hitRate)}。{picked.hitRate === 1 ? '没有未买齐者，原有平均消费不适用。' : <>未买齐者原有平均消费 {yuan(n.incompleteSpend)}。</>}</p><pre>新增毛利 − 既有顾客让利 = 增量毛利{'\n'}{yuan(n.addedMargin * 100)} − {yuan(n.existingLoss * 100)} = {yuan(n.marginLift * 100)}</pre><p className="small">采用既有 two-population 模型；不含价格弹性或因果效果。{!isCustom && <>合成订单原始统计：已买齐 {picked.hitCount} / 覆盖 {picked.matchedCount}。账本始终按100单归一。</>}</p></details>
        </>}
        <details className="assumption-export"><summary>带走当前假设与验证计划</summary><p className="small">包含本次输入、结果和待验证条件，附独立冻结的已保存计划；多方案比较卡在下方单独导出。</p><div className="scenario-actions"><button className="btn" disabled={!report || !ready} onClick={async () => { try { await navigator.clipboard.writeText(markdown); setFeedback('假设卡已复制。'); } catch { setFeedback('浏览器不允许复制，请下载 Markdown。'); } }}>复制假设卡</button><button className="btn" disabled={!report || !ready} onClick={() => downloadText(markdown, '套餐假设卡.md', 'text/markdown;charset=utf-8')}>下载 Markdown</button><button className="btn" disabled={!report || !ready} onClick={() => downloadText(JSON.stringify(report, null, 2), 'bundle-assumptions.json', 'application/json')}>导出 JSON</button></div></details>
      </section>
    </div>
    <StrategyBench bundle={picked} assumptions={s} source={scenarioSource} valid={!!sim && ready} onLoad={loadSnapshot} validationPlans={validationPlans} renderPreview={saveProps=>sim&&<SensitivityMap decision={check} key={`${source}-${picked.key}-${picked.items.join('|')}`} bundle={picked} assumptions={s} source={scenarioSource} {...saveProps} onApply={point => { set(p => ({ ...p, discount: point.discount, adoption: setAdoption(p.adoption, 'neutral', point.adoption) })); setFeedback(`已应用折扣 ${pct(point.discount)}、中档采纳 ${pct(point.adoption)}；低／高档随之保持递增。已保留方案不变。`); }}/>} />
    <ValidationPlan bundle={picked} assumptions={s} source={{kind:isCsv?'csv':isManual?'manual':'builtin',label:sourceLabel,...(isCsv?{baseline:csvDraft.baseline}:isManual&&manual.manualBaseline?{manualBaseline:manual.manualBaseline}:{})}} valid={!!sim&&ready} onPlansChange={setValidationPlans} onApplyObservation={(o,p)=>{const next=copyToManual(p.bundle,p.assumptions);if(o.treatment.adoption!=null)next.adoption=setAdoption(next.adoption,'neutral',o.treatment.adoption);if(o.treatment.redemption!=null)next.existingRedemption=o.treatment.redemption;next.provenance=`由「${p.fields.title}」观察${o.id.slice(0,12)}的已知比例复制；用户录入、非因果结论`;setManual(next);changeSource('manual');setFeedback('已由冻结计划和试验组已知比例创建新手工假设；旧计划和方案未改，请核对后另存方案。');}}/>
    {!isCustom && !error && <details className="builtin-comparison"><summary>从合成订单里比较其他组合</summary><p className="small">最多三个组合，排序按合成覆盖量 × 每单增量。各组合有重叠，不能相加。上方方案表按100单统一比较，与此表覆盖量排序不同。</p><div className="compare-picks">{bundles.map(b => <label key={b.key}><input type="checkbox" checked={s.compareKeys.includes(b.key)} disabled={!s.compareKeys.includes(b.key) && s.compareKeys.length >= 3} onChange={() => set(p => ({ ...p, compareKeys: p.compareKeys.includes(b.key) ? p.compareKeys.filter(k => k !== b.key) : [...p.compareKeys, b.key] }))} />{b.items.join(' + ')}</label>)}</div><div className="card tbl-scroll" role="region" aria-label="组合毛利比较" tabIndex={0}><table className="tbl"><thead><tr><th>组合</th><th>合成覆盖量</th><th>Δ毛利 / 100覆盖单</th><th>覆盖量 × Δ毛利 / 单</th><th>平衡采纳率</th></tr></thead><tbody>{compare.map(b => <tr key={b.key}><th>{b.items.join(' + ')}</th><td>{b.matchedCount}</td><td>{yuan(b.scenarios.neutral.marginLift * 100)}</td><td>{yuan(b.expectedValue)}</td><td>{b.breakEven.rate == null ? '不可达' : adoptionLabel(b.breakEven.rate)}</td></tr>)}</tbody></table></div><p><Link href="/playbook/">用内置假设查看建议 →</Link> · <Link href="/">订单分析与组合发现 →</Link></p></details>}
  </>;
}
