"use client";
import { useEffect, useMemo, useState } from "react";
import { SCENARIO_KEY, defaultScenario, decodeScenario } from "@/lib/scenario";
import { readProtectedDraft, writeProtectedDraft } from '@/lib/draft-guard';

export default function useScenario(bundles, preview) {
  const [saved, setSaved] = useState(() => defaultScenario(bundles));
  const [ready, setReady] = useState(false), [writeLocked, setWriteLocked] = useState(false),
    [notice, setNotice] = useState("仅保存当前浏览器的推演假设。");
  // A new worksheet can mirror a public receipt without turning it into a
  // browser draft. Other pages (preview undefined) still use the saved inputs.
  const [untouched, setUntouched] = useState(true);
  const temporary = untouched && preview !== undefined;
  const scenario = useMemo(() => temporary && preview
    ? {...saved, ...preview, compareKeys:saved.compareKeys}
    : saved, [saved, preview, temporary]);
  function setScenario(change) {
    const next = typeof change === 'function' ? change(scenario) : change;
    setSaved(next);
    setUntouched(false);
  }
  useEffect(() => {
    const loaded = readProtectedDraft(()=>globalThis.localStorage, SCENARIO_KEY, raw => decodeScenario(raw, bundles), () => null);
    const initial = loaded.value || defaultScenario(bundles);
    setSaved(initial);
    setUntouched(!loaded.value && !loaded.writeLocked);
    setWriteLocked(loaded.writeLocked);
    setNotice(loaded.writeLocked ? '内置草稿无法恢复，已暂停自动保存；旧值未被覆盖，当前仍可推演和导出。' : '已准备本机假设，结果按当前模型计算。');
    const key = new URLSearchParams(location.search).get("bundle");
    if (key && bundles.some((b) => b.key === key) && (initial.pickKey===key || window.confirm("切换到链接中的内置组合？这会更新当前内置草稿，保留其他参数。"))) {
      setSaved({ ...initial, pickKey: key });
      setUntouched(false);
    }
    setReady(true);
  }, [bundles]);
  useEffect(() => {
    if (!ready || temporary) return;
    const outcome = writeProtectedDraft(()=>globalThis.localStorage, SCENARIO_KEY, saved, raw => decodeScenario(raw, bundles), writeLocked);
    if (outcome.reason === 'locked') setNotice('内置草稿无法恢复，已暂停自动保存；旧值未被覆盖，当前仍可推演和导出。');
    else if (outcome.reason === 'invalid') setNotice('内置输入尚未通过校验，上一份草稿未改写；请补全输入。');
    else if (outcome.reason === 'storage') setNotice('本地保存不可用，当前计算和导出仍可使用。');
  }, [saved, ready, temporary, writeLocked, bundles]);
  return {
    scenario,
    setScenario,
    temporary,
    notice: temporary ? '试算条件暂未保存。在工作台调整后将保存内置草稿。' : notice,
    writeLocked,
    resumeSaving() { setWriteLocked(false);setNotice('已选择用当前有效内置输入替换旧草稿。'); },
    reset() {
      setScenario(defaultScenario(bundles));
      setNotice(writeLocked ? '当前已恢复默认假设，旧草稿仍保持写锁；确认替换后才重新保存。' : '已恢复默认假设。');
    },
  };
}
