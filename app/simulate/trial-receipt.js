"use client";
import {decision,decisionNote} from '@/lib/decision';
import {downloadText} from '@/lib/scenario';
import {observationContrast,summarizeObservationGroup} from "@/lib/validation-plans";
import {useEffect,useState,useSyncExternalStore} from 'react';
import {baseInputs,readReceipt,validPercent,centCheck} from '@/lib/public-receipt';
import {adoptionLabel,discountBoundaryLabel} from '@/lib/economic-diagnosis';

const money=n=>(n<0?'−':n>0?'+':'')+'¥'+Math.abs(n*100).toFixed(2);
const asRatio=s=>String(+(Number(s)/100).toFixed(6));
function sub(callback){
  document.addEventListener('demo-language',callback);
  return ()=>document.removeEventListener('demo-language',callback);
}
function restorePublic(){
  return readReceipt(location.search);
}
function adjustUrl(values,fee){
  const url=new URL(location.href);
  for(const key of ['sample','discount','adoption','v','fee'])url.searchParams.delete(key);
  if(values){
    url.searchParams.set('v','1');if(fee)url.searchParams.set('fee','1');
    url.searchParams.set('sample','cola-rice');
    for(const key of ['discount','adoption'])url.searchParams.set(key,asRatio(values[key]));
  }
  history.replaceState(history.state,'',url);
}
// Fixed example only. It never writes to the trial, draft or observation log.
function Counterfactual({t}){
  const [natural,setNatural]=useState(32);
  const group=completed=>summarizeObservationGroup({incomplete:80,completed});
  const diff=observationContrast({treatment:group(20),control:group(natural)});
  const gap=Number(diff.deltaPp.toFixed(1));
  return <details className="receipt-counterfactual">
    <summary>{t('20 人补齐了套餐，有多少人本来就会买？','20 completed their basket. How many would have anyway?')}</summary>
    <div className="counterfactual-body">
      <div><p><b>{t('独立模拟 · 按人数','Separate example · people')}</b></p>
        <p>{t('每组 80 人，起初都没买齐。发券组有 20 人补齐。试着改变未发券组的人数。','Each group starts with 80 partial buyers. 20 complete with a coupon. Change the count completing without one.')}</p>
        <div role="group" aria-label={t('未发券组补齐人数','Completions without a coupon')}>
          {[8,20,32].map(n=><button type="button" key={n} aria-pressed={natural===n} onClick={()=>setNatural(n)}>
            {n}{t(' 人',' people')}
          </button>)}
        </div>
      </div>
      <div aria-live="polite" data-state={diff.state}>
        <p>{t('发券组 25% − 未发券组 ','Coupon group 25% − control ')}{natural/80*100}%</p>
        <strong>{gap<0?'−':gap>0?'+':''}{Math.abs(gap)} {t('个百分点','pp')}</strong>
        <p>{gap<0?t('没发券的人反而更常买齐。先查两组是否可比。','More people finished without the offer. Check group comparability.')
          :gap===0?t('两组持平。先核对优惠是否给了本来就会买齐的人。','No observed difference. Check discounts to existing buyers.')
          :t('发券组补齐率更高。还要检查分流、让利和处理费。','The coupon group completed more. Check allocation, discounts and fees.')}</p>
        <p>{t('观察差不能直接算作新增订单。示例不写入账本。','This gap is descriptive. It adds no orders to the ledger.')}</p>
      </div>
    </div>
  </details>;
}

export default function TrialReceipt({bundle,inputs,setInputs,outcome,onAdopt,onContinue,worksheet,fee,setFee}){
  const english=useSyncExternalStore(sub,()=>document.documentElement.lang==='en',()=>false);
  const t=(a,b)=>english?b:a;

  const [problem,setProblem]=useState(false);
  useEffect(()=>{
    function restore(){const next=restorePublic();setFee(!!next.fee);setInputs(next.inputs);setProblem(next.invalid);}
    restore();window.addEventListener('popstate',restore);
    return ()=>window.removeEventListener('popstate',restore);
  },[]);

  function change(patch,active=fee){
    const next={...inputs,...patch};setProblem(false);setInputs(next);
    adjustUrl(Object.values(next).every(validPercent)?next:null,active);
  }
  if(!bundle)return <p>{t('示例组合不可用，请使用下方工作台。','Sample unavailable. Use the worksheet below.')}</p>;
  const net=outcome?.net, stress=centCheck(outcome);
  const draft=worksheet&&({
    builtin:t('内置','Built-in'),
    manual:t('自建','Custom'),
    csv:'CSV'
  })[worksheet.source];
  const draftRate=worksheet?.adoption==null?t('待补全','Incomplete'):(+(worksheet.adoption*100).toFixed(4)+'%');
  const trialRate=outcome?Number(inputs.adoption)+'%':'—';
  const percent=(key,label,steps)=><div className="receipt-field">
    <label htmlFor={'receipt-'+key}>{label}</label>
    <div className="receipt-value"><input id={'receipt-'+key} autoComplete="off" maxLength={8} type="text" inputMode="decimal"
      aria-invalid={!validPercent(inputs[key])} aria-describedby={!validPercent(inputs[key])?'error-'+key:undefined}
      value={inputs[key]} onChange={e=>change({[key]:e.target.value})}/><span>%</span></div>
    <div className="receipt-quick">{steps.map(n=><button key={n} aria-label={label+' '+n+'%'} aria-pressed={validPercent(inputs[key])&&Number(inputs[key])===n}
      onClick={()=>change({[key]:String(n)})}>{n}%</button>)}</div>
    {!validPercent(inputs[key])&&<small id={'error-'+key} role="alert">{t('填 0 到 100，最多四位小数。','Enter 0–100 with up to four decimals.')}</small>}
  </div>;
  const pair=outcome?.alternatives;
  const rates=pair?.map(v=>+(v.assumptions.discount*100).toFixed(4)+'%').join(' → ');
  const extra=outcome?.trade?.additional;
  const target=outcome&&decision(bundle,outcome.assumptions,fee,0);
  const number=n=>+(n*100).toFixed(4);
  const delta=pair?pair[1].net.marginLift-pair[0].net.marginLift:0;
  const be=outcome?.breakEven;
  const sign=net?(net.marginLift>0?'positive':net.marginLift<0?'negative':'zero'):'pending';
  function printLine(label,amount){
    const value=amount*100;
    return <div className="receipt-amount" data-side={value>=0?'plus':'minus'} key={label}>
      <dt>{label}</dt>
      <dd className="receipt-track" aria-hidden="true"><i style={{width:Math.min(Math.abs(value)/100,1)*50+'%',minWidth:value!==0?2:0}}/>{Math.abs(value)>100&&<span>{value<0?'‹':'›'}</span>}</dd>
      <dd>{money(amount)}</dd></div>;
  }
  return <section aria-labelledby="receipt-title" className="trial-receipt">
    <header><div><small>{t('合成订单 · 独立试算','Synthetic orders · standalone trial')}</small>
      <h1 id="receipt-title">{t('可乐＋鸡腿饭','Cola + chicken rice')} <span>¥{bundle.listPrice}</span></h1></div>
      <button onClick={()=>{setFee(false);change(baseInputs,false)}}>{t('恢复默认值','Reset example')} ↺</button></header>
    {problem&&<p role="status">{t('链接参数无效。已打开默认样例，已有草稿保留。','Invalid link. Showing the default example. Saved drafts are intact.')}</p>}
    <div className="receipt-desk">
    <section className="receipt-inputs" aria-label={t('试算条件','Trial inputs')}>
      {percent('discount',t('折扣','Discount'),[6,8,12])}
      {percent('adoption',t('采纳率','Adoption'),[12,25])}
      <p>{t('采纳率只看原本没买齐、看到优惠后补齐的人。','Adoption is the share of partial buyers who add the missing item.')}</p>
      <p>{t('原本买齐约 ','Already buying both ')}{(bundle.hitRate*100).toFixed(1)}% · {t('领折扣 100% · 成本率 40%','100% redeem · 40% cost')}</p>
    </section>
    <section className="receipt-ledger" data-state={sign} aria-live="polite" aria-atomic="true">
      <p>{t('每百单增量毛利','Gross margin change per 100 orders')} · {t('采纳','Adoption')} {trialRate} · {t('未扣处理费','Before handling')}</p>
      {net?<><dl>{printLine(t('新增贡献','New margin'),net.addedMargin)}
      {printLine(t('既有让利','Discounts'),-net.existingLoss)}</dl>
      <div className="receipt-net"><b>{net.marginLift>0?t('抵过让利','Net gain'):net.marginLift<0?t('未抵过让利','Net loss'):t('持平','Even')}</b>
        <strong data-receipt-net>{money(net.marginLift)}</strong></div>
      <p className="receipt-limits">{t('临界折扣','Discount limit')} <b>{discountBoundaryLabel(outcome.boundary)}</b>　{t('采纳率至少','Adoption needed')} <b>{be.rate==null?t('不可达','Unreachable'):adoptionLabel(be.rate)}</b></p>
      <div className="receipt-stress">
        <button type="button" aria-pressed={fee} onClick={()=>{setFee(!fee);change({},!fee)}}>
          {fee?t('撤去假设','Remove cost'):t('每个覆盖订单多花 1 分钱，还赚吗？','Add ¥0.01 per covered order?')}
        </button>
        {fee&&<div>
          <div className="stress-amount" data-loss={stress.after<0}>{money(stress.before)} − ¥1.00 → <b data-after-cent>{money(stress.after)}</b></div>
          <p>{stress.flips?t('微利变成亏损。','A small gain becomes a loss. '):''}{t('每百单试扣 ¥1 处理费，仅作敏感性检查。原账本和平衡点未变。','This ¥1 stress per 100 orders leaves the ledger and threshold untouched.')}</p>
          <a href="/growth-experiment-lab/#activate">{t('如果只给一部分人看优惠，该怎么分组验证？','How would you test an offer with a smaller cohort?')} ↗</a>
        </div>}
      </div>
      </>:<p>{t('补全两项百分比后重新计算。','Enter both percentages to recompute.')}</p>}
    </section></div>
    {pair&&<section className="receipt-diff">
      <div><h2>{t('保持采纳率 ','Hold adoption at ')}{Number(inputs.adoption)}%{t('，多让两个百分点？',' — discount two more points?')}</h2>
      <p>{fee&&t('扣费后 · ','After handling · ')}{rates}{t('，每百单变化 ', ', change per 100 ')}<b>{money(delta)}</b></p>
      <p className="goal-extra">{extra===null?t('多让两个点后，即使全部补齐也赶不上当前毛利。','Even full adoption cannot match the current result.'):
        t('要守住当前毛利，采纳率至少 '+number(outcome.trade.minimum)+'%，每百单约需再补齐 '+extra.toFixed(2)+' 单。','To hold margin, adoption must reach '+number(outcome.trade.minimum)+'% (about '+extra.toFixed(2)+' more completions per 100).')}</p></div>
      {pair.map(({net,assumptions})=><button key={assumptions.discount} data-loss={net.marginLift<0} aria-pressed={Number(inputs.discount)===number(assumptions.discount)} onClick={()=>change({discount:String(number(assumptions.discount))})}>
        <span>{t('折扣 ','Discount ')}{number(assumptions.discount)}%</span><strong>{money(net.marginLift-(fee ? .01 : 0))}</strong></button>)}
    </section>}
    {outcome&&!pair&&<p>{t('再加两个百分点会超过 100%，请先降低折扣。','A two-point increase exceeds 100%. Reduce the discount first.')}</p>}
    <Counterfactual t={t}/>
    <div className="receipt-post"><p>{t('两条以零为中心，箭头表示超出 ±¥100。净额用原始值计算，分项舍入可能差 ¥0.01。未扣履约、库存与运营成本。','Bars share a zero line. Arrows mark values beyond ±¥100. Net uses unrounded values, so totals may differ by ¥0.01. Fulfilment, inventory and operating costs excluded.')}</p>
    {target&&<button className="goal-save" onClick={()=>downloadText(['# 可乐＋鸡腿饭 · 合成订单试算','折扣 '+inputs.discount+'% · 采纳 '+inputs.adoption+'% · 成本率 40% · 已买齐约 '+(bundle.hitRate*100).toFixed(1)+'% · 领折扣率 100%',decisionNote(target),'下一步对照未发券组，核实自然补齐人数及实际处理费。'].join('\n\n'),'可乐鸡腿饭试算.md','text/markdown;charset=utf-8')}>{t('下载这张试算小票','Download this receipt (Chinese)')} ↓</button>}
    {worksheet&&<p className="goal-extra">{t('下方工作台使用独立草稿。小票调整不会覆盖它，请确认要使用哪套条件。','The worksheet has a separate draft. Choose which inputs to use.')}</p>}
    <div className="receipt-routes">
    {worksheet&&<button className="existing-receipt" onClick={onContinue}>
      {t('查看','View ')}{draft}{t('草稿',' draft')} · {draftRate} ↓
    </button>}
    {outcome&&<button className="transfer-receipt" onClick={()=>{
      const consent=window.confirm(t('将这张小票的组合、折扣、采纳、成本与领折扣率带入下方内置工作台并替换当前内置假设。处理费选择一同带入本次目标检验，基准账仍保留。自建、CSV 和冻结方案保留。确认带入？','Replace the built-in worksheet assumptions with this example, including the separate handling check? Custom inputs, CSV and frozen plans stay intact.'));
      if(consent)onAdopt(outcome.assumptions);
    }}>{t('带入完整工作台','Use in worksheet')} · {trialRate} ↓</button>}
    </div></div>
  </section>;
}
