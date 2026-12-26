"use client";
import {adoptionLabel} from "@/lib/economic-diagnosis";
import { useMemo, useState, useEffect } from 'react';
import { sensitivityGrid, sensitivityPoint, createSensitivityPreview, sensitivityPreviewIsCurrent, confirmSensitivityPreview } from '@/lib/strategies';
const pct = value => `${+(value * 100).toFixed(4)}%`;
const money = value => `${value > 0 ? '+' : value < 0 ? '−' : ''}¥${Math.abs(value).toFixed(2)}`;

export default function SensitivityMap({ decision, bundle, assumptions, source, onApply, onSavePreview, snapshotCount=0, saveReady=false, nextSnapshotSlot }) {
  const [candidate, setCandidate] = useState(null), [notice, setNotice] = useState('');
  const grid = useMemo(() => sensitivityGrid(bundle, assumptions), [bundle, assumptions]);
  const preview = candidate?.point ?? null, fresh = sensitivityPreviewIsCurrent(candidate, bundle, assumptions, source);
  const cost=decision?.cost||0;
  useEffect(()=>{setCandidate(null);setNotice('');},[cost,decision?.goal]);
  const current = sensitivityPoint(bundle, assumptions, assumptions.discount, assumptions.adoption.neutral);
  return <section id="sensitivity-map" className="sensitivity-desk" aria-labelledby="sensitivity-title" tabIndex={-1}>
    <div className="section-title"><div><p className="desk-eyebrow">条件边界</p><h2 id="sensitivity-title">折扣更大，不一定赚得更多。</h2></div><span className="unit-stamp">{grid.discounts.length}列折扣 × {grid.adoptions.length}行采纳</span></div>
    <p className="small">折扣 × 采纳矩阵 · Δ毛利 / 100覆盖单。横向改折扣，纵向改未买齐者采纳。其余人群与成本假设固定；每格来自同一个收益模型。</p>
    <p className="small">{decision?'下划线标出达到目标 ¥'+decision.goal.toFixed(2)+' 的组合。'+(cost?'每格扣除 ¥1 处理费。':'每格未扣费。'):'目标未填完整，暂看未扣费基准。'} 末行平衡采纳及另存的对比方案均按未扣费基准。</p>
    <div className="sensitivity-legend"><span><i data-tone="profit"/> 正向</span><span><i data-tone="loss"/> 亏损</span><span><i data-tone="balanced"/> 持平</span><span className="map-current-key">黑框：当前输入</span><span className="map-preview-key">圆点：仅预演</span></div>
    <div className="sensitivity-scroll" role="region" aria-label="折扣与采纳率敏感性表，可横向滚动" tabIndex={0}>
      <table className="sensitivity-table"><caption>折扣率 → · 未买齐者采纳率 ↓。点击任一格先预演，按确认后才应用。</caption><thead><tr><th scope="col">采纳 / 折扣</th>{grid.discounts.map(d => <th scope="col" key={d}>{pct(d)}</th>)}</tr></thead><tbody>{grid.rows.map((row, i) => <tr key={grid.adoptions[i]}><th scope="row">{pct(grid.adoptions[i])}</th>{row.map(point => {
        const isCurrent = point.discount === assumptions.discount && point.adoption === assumptions.adoption.neutral;
        const isPreview = fresh && preview?.discount === point.discount && preview?.adoption === point.adoption;
        const value=point.marginLift-cost;
        const tone = Math.abs(value) < 1e-7 ? 'balanced' : value > 0 ? 'profit' : 'loss';
        return <td key={point.discount}><button type="button" data-met={!!decision&&value>=decision.goal-1e-8} data-tone={tone} data-current={isCurrent} aria-current={isCurrent ? 'true' : undefined} aria-pressed={isPreview} aria-label={`折扣 ${pct(point.discount)}，采纳 ${pct(point.adoption)}，增量毛利 ${money(value)}${isCurrent ? '，当前输入' : ''}${point.breakEven.rate === null ? '，未扣费基准无法达到盈亏平衡' : ''}`} onClick={() => {setCandidate(createSensitivityPreview(bundle, assumptions, point.discount, point.adoption, source));setNotice('');}}>{Math.abs(value)<.5 ? (tone==='balanced'?'0':money(value).replace('¥','')) : `${value > 0 ? '+' : '−'}${Math.abs(value).toFixed(0)}`}</button></td>;
      })}</tr>)}</tbody><tfoot><tr><th scope="row">未扣费平衡采纳</th>{grid.rows[0].map(point => <td key={point.discount} title={point.breakEven.reason || '该折扣下抵消既有让利所需的最低采纳条件'}>{point.breakEven.rate === null ? '不可达' : adoptionLabel(point.breakEven.rate)}</td>)}</tr></tfoot></table>
    </div>
    <div className="sensitivity-preview" data-active={!!preview} data-stale={!!preview&&!fresh} aria-live="polite">{preview ? <><div><span className="desk-eyebrow">{fresh?'仅预演 · 尚未改动输入':'旧预演已失效 · 未应用'}</span><h3>折扣 {pct(preview.discount)} · 中档采纳 {pct(preview.adoption)}</h3><p>{fresh?'增量毛利':'原预演毛利'} <strong data-negative={preview.marginLift < 0}>{money(preview.marginLift-cost)}</strong>{fresh&&<span>，较当前 {money(preview.marginLift - current.marginLift)}</span>}</p>{fresh?<p className="small">{preview.breakEven.rate === null ? preview.breakEven.reason : `此折扣下未扣费平衡采纳率：${adoptionLabel(preview.breakEven.rate)}。`}</p>:<p className="small">商品、价格、人群或假设已经变化。这里保留原预演，不会静默重算；请重新选择格点后再应用。</p>}</div><div className="preview-actions"><button className="btn" onClick={() => {setCandidate(null);setNotice('');}}>取消预演</button><button className="btn" data-on="true" disabled={!fresh} onClick={() => {try{const confirmed=confirmSensitivityPreview(candidate,bundle,assumptions,source);onApply(confirmed);setCandidate(null);setNotice('');}catch(e){setNotice(e.message);}}}>应用这组条件</button><button className="btn" disabled={!fresh||!saveReady||snapshotCount>=3} onClick={()=>{try{setNotice(onSavePreview(candidate));}catch(e){setNotice(e.message);}}}>{snapshotCount>=3?'对比方案已满（3/3）':`直接存为对比方案（${nextSnapshotSlot||'A'}）`}</button></div><p className="small preview-save-help">{snapshotCount>=3?'三个位置均已占用。可先在下方导出比较卡，再移除一份方案；当前预演仍保留。':'直接存保留预演的精确输入与来源，当前工作输入、未存名称和已有方案都不会改变。'}</p><p className="small preview-explainer">确认只改折扣与中档采纳；若超过原低／高档，会同步保持三档递增。已保留的方案不变。</p></> : <p>选一格看看：需要多少新增采纳，才能抵消既有顾客的让利？微利与微亏保留到分，点击核对金额。</p>}{notice&&<p role="status">{notice}</p>}</div>
    <p className="model-boundary">这是一张条件地图。改变折扣不会自动推断采纳率，零折扣下的新增采纳也需外部依据。表格不代表价格弹性、概率或未来收益；绿色也不代表已经验证。</p>
  </section>;
}
