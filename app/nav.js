"use client";

import { usePathname } from "next/navigation";
import Link from "next/link";

const LINKS = [
  ["/", "订单画像"],
  ["/bundles", "组合发现"],
  ["/simulate", "收益推演"],
  ["/playbook", "建议输出"],
  ["/validation", "校验"],
  ["/method", "方法与假设"],
];

export default function Nav() {
  const path = usePathname().replace(/\/+$/, "") || "/";
  return (
    <details className="business-index"><summary>工具导航</summary><nav className="nav" aria-label="套餐实验室导航">
      {LINKS.map(([href, label]) => (
        <Link
          key={href}
          onClick={e=>e.currentTarget.closest("details")?.removeAttribute("open")}
          href={href}
          data-active={path === href}
          aria-current={path === href ? "page" : undefined}
        >
          {label}
        </Link>
      ))}
    </nav></details>
  );
}
