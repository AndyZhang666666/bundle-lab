"use client";
import {percentage, cash} from '@/lib/decision';
import './goal.css';
export default function GoalCheck({goal,setGoal,fee,setFee,result:x}){
  return <section className="goal-lab" aria-labelledby="goal-heading">
    <h3 id="goal-heading">每百单想多赚多少？</h3>
    <div className="goal-filters">
      <label>目标增量 / 元<input aria-label="每百单目标增量" inputMode="decimal" value={goal} maxLength={10}
        onChange={e=>setGoal(e.target.value)} aria-invalid={!x}/></label>
      <label><input type="checkbox" checked={fee} onChange={e=>setFee(e.target.checked)}/>每个覆盖订单多花一分钱</label>
    </div>
    {x?<><div className="goal-amount" data-met={x.attained}>
      <div>{x.attained?'达到目标':'未达目标'} · {fee?'扣费后':'未扣费'}<strong>{cash(x.after)}</strong></div>
      <div>{fee?'基准 '+cash(x.base)+' − ¥1.00':'按 100 个覆盖订单比较'}<br/>
      {Math.abs(x.after-x.goal)<.005?'与目标相差不足一分钱':(x.attained?'高出':'距目标还差')+' ¥'+Math.abs(x.after-x.goal).toFixed(2)}</div>
    </div>
    <dl><div><dt>保持折扣 · 最低采纳</dt><dd>{x.emptyAudience?'无可转化者':percentage(x.minimum)}</dd></div>
    <div><dt>保持采纳 · 最高折扣</dt><dd>{percentage(x.maximum)}</dd></div></dl>
    <p>{x.emptyAudience?'所有人原本都买齐了，继续让利不会带来新增购买。':x.gainPerConversion<=0?'当前每份补齐的贡献不为正。先检查成本或减少折扣。':x.minimum===null?'所有未买齐者都补齐也无法达标。试着减少折扣。':'两个边界各改一个条件，步长 0.01 个百分点。请分开试。'} {x.maximum===null?'按当前采纳率，即使取消折扣也达不到目标。':''}</p>
    <a href="#sensitivity-map">在矩阵上看哪些组合能达标 ↓</a></>:<p role="alert">填 0 至 9,999,999.99 元，最多两位小数。补全后即可导出。</p>}
    <p>目标和处理费仅用于本次试算与假设卡。下方基础账和冻结方案始终展示未扣费金额。</p>
  </section>;
}
