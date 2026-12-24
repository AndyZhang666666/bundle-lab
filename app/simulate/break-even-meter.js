// Display only: the threshold comes from the existing two-population model.
import {adoptionLabel, rateLabel, gapLabel} from '@/lib/economic-diagnosis';
const percent = value => (value * 100) + '%';
export default function BreakEvenMeter({current, threshold, reason}) {
  const reachable = threshold != null;
  const delta = reachable && threshold-current>1e-12 ? (threshold - current) * 100 : 0;
  return <section className="break-even-meter" aria-label="当前采纳率与平衡点">
    <div className="threshold-title"><h3>采纳率到哪里才回本？</h3><strong>{reachable ? adoptionLabel(threshold) : '当前不可达'}</strong></div>
    <div className="threshold-legend"><span><i className="current-key"/>当前中档 {rateLabel(current)}</span><span><i className="balance-key"/>模型临界值 {reachable ? rateLabel(threshold) : '无可行值'}</span></div>
    <div className="threshold-track" role="img" aria-label={`当前中档采纳率 ${rateLabel(current)}，${reachable ? '按 0.1 个百分点输入至少 '+adoptionLabel(threshold) : '当前假设下不存在可达平衡采纳率'}`}>
      {reachable && <span className="threshold-feasible" style={{left:percent(threshold),width:percent(1-threshold)}}/>}
      {reachable && <i className="threshold-balance" style={{left:percent(threshold)}}/>}
      <i className="threshold-current" style={{left:percent(current)}}/>
    </div>
    <div className="threshold-axis"><span>0%</span><span>100%</span></div>
    <p>{reason || <>按 0.1 个百分点调整，至少 {adoptionLabel(threshold)}。{delta > 0 ? `离临界值还差${gapLabel(delta)} 个百分点。` : '当前中档已达到模型内平衡点，仍需验证真实采纳与成本。'}</>}</p>
  </section>;
}
