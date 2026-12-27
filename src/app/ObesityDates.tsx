"use client";

import { useState } from "react";
import { obesityDates } from "../utils/obesityDates";

const drugs = [
  { name: "ウゴービ", weeks: 68, source: "T260619I0050.pdf#page=39" },
  { name: "ゼップバウンド", weeks: 72, source: "T260518I0020.pdf#page=46" },
] as const;

const todayInJapan = () => new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Tokyo" }).format(new Date());
const display = (date: string) =>
  date.replace(/-/g, "/") + "（" + "日月火水木金土"[new Date(date).getUTCDay()] + "）";
const button = "rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-semibold hover:bg-slate-50";

function Result({ start, name, weeks }: { start: string; name: string; weeks: 68 | 72 }) {
  const [status, setStatus] = useState("");
  const dates = obesityDates(start, weeks);
  if (!dates) return null;
  const { last, end } = dates;
  const today = todayInJapan();
  const left = (Date.parse(end) - Date.parse(today)) / 86400000;
  const note = today < start ? "開始前" : left < 0 ? "期間終了" : left === 0 ? "本日が期間末日" : `終了まであと${left}日`;
  const line = `${name}（肥満症・最大${weeks}週間、週1回連続投与の場合）初回投与日 ${display(start)}、最終注射予定日 ${display(last)}、処方期間末日 ${display(end)}`;
  async function copy() {
    try {
      await navigator.clipboard.writeText(line);
      setStatus("コピーしました");
      setTimeout(() => setStatus(""), 1800);
    } catch {
      setStatus("manual");
    }
  }

  return (
    <article className="min-w-0 rounded-lg border border-slate-200 bg-slate-50 p-4">
      <h3 className="flex flex-wrap items-center justify-between gap-1 font-bold">
        {name}<span className="text-sm font-medium text-slate-600">最大{weeks}週間</span>
      </h3>
      <p className="mt-3 text-sm text-slate-600">処方終了日（期間末日）</p>
      <p className="text-xl font-bold tabular-nums text-teal-800 sm:text-2xl">{display(end)}</p>
      <p className="mt-2 text-sm">最終注射日（第{weeks}回） <strong>{display(last)}</strong></p>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-sm">
        {note}
        <button type="button" className={button} aria-label={name + "の結果をコピー"} onClick={copy}>
          {status && status !== "manual" ? status : "結果をコピー"}
        </button>
      </div>
      {status === "manual" && <textarea className="mt-2 w-full" aria-label="手動コピー用" readOnly onFocus={e => e.target.select()} value={line} />}
    </article>
  );
}

export default function ObesityDates({ start, onChange }: { start: string; onChange: (date: string) => void }) {
  return (
    <details className="no-print rounded-lg border border-teal-200 bg-white shadow-sm">
      <summary className="cursor-pointer rounded-lg bg-teal-50 p-4 font-bold text-teal-900">
        処方終了日を計算　<span className="inline-block text-sm font-medium">ウゴービ・ゼップバウンド</span>
      </summary>
      <div className="space-y-3 p-4">
        <label htmlFor="obesity-start" className="block font-semibold">処方開始日（初回投与日）</label>
        <div className="flex flex-wrap gap-2">
          <input id="obesity-start" type="date" min="2023-01-01" max="2099-12-31" autoComplete="off"
            className="min-w-0 max-w-full rounded-md border border-slate-300 bg-white px-3 py-2"
            value={start} onChange={e => onChange(e.target.value)} />
          <button type="button" className={button} onClick={() => onChange(todayInJapan())}>今日</button>
          <button type="button" className={button} onClick={() => onChange("")}>クリア</button>
        </div>
        <p className="text-sm text-slate-600">処方日と注射日が異なる場合は、初めて注射した日を入力してください。</p>
        <div aria-live="polite" className="grid gap-3 md:grid-cols-2">
          {start && !obesityDates(start, 68) && <p role="alert">2023〜2099年の正しい日付を入力してください。</p>}
          {start && drugs.map(drug => <Result key={drug.name + start} start={start} {...drug} />)}
        </div>
        <p className="text-sm text-slate-600">肥満症の保険診療で毎週同じ曜日に投与する場合の目安です。初回を1日目とし、最終週の末日を処方終了日としています。処方箋の最終発行日は示しません。休薬・再開・薬剤切替は対象外です。</p>
        <p className="text-sm text-slate-600">厚生労働省 最適使用推進ガイドライン
          {drugs.map(d => <a key={d.name} className="ml-2 inline-block text-teal-800 underline" target="_blank" rel="noreferrer"
            href={"https://www.mhlw.go.jp/hourei/doc/tsuchi/" + d.source}>{d.name}</a>)}
        </p>
      </div>
    </details>
  );
}
