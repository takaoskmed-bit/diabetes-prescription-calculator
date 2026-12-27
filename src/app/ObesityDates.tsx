"use client";

import { useState } from "react";
import { obesityDates, parseStart, reviewDates } from "../utils/obesityDates";

const indications = {
  肥満症: [
    { name: "ウゴービ", weeks: 68, source: "T260619I0050.pdf#page=39" },
    { name: "ゼップバウンド", weeks: 72, source: "T260520S0010.pdf#page=52" },
  ],
  OSAS: [{ name: "ゼップバウンド", weeks: 52, source: "T260520S0010.pdf#page=25" }],
  MASH: [{ name: "ウゴービ", weeks: null, source: "T260619I0050.pdf#page=15" }],
} as const;
type Indication = keyof typeof indications;
const descriptions = {
  肥満症: "肥満症（ウゴービ・ゼップバウンド）",
  OSAS: "ゼップバウンド｜中等症以上の閉塞性睡眠時無呼吸症候群（BMI 27以上）",
  MASH: "ウゴービ｜肝硬変を伴わない代謝機能障害関連脂肪肝炎（中等度または高度の線維化）",
};
const todayInJapan = () => new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Tokyo" }).format(new Date());
const display = (date: string) =>
  date.replace(/-/g, "/") + "（" + "日月火水木金土"[new Date(date).getUTCDay()] + "）";
const button = "rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-semibold hover:bg-slate-50";

function Result({ start, name, weeks, indication }: {
  start: string; name: string; weeks: 52 | 68 | 72 | null; indication: Indication;
}) {
  const [status, setStatus] = useState("");
  const dates = weeks ? obesityDates(start, weeks) : null;
  const review = indication === "肥満症" ? null : reviewDates(start, indication);
  const today = todayInJapan();
  const left = dates ? (Date.parse(dates.end) - Date.parse(today)) / 86400000 : 0;
  const note = !dates ? "" : today < start ? "開始前" : left < 0 ? "期間終了" : left === 0 ? "本日が期間末日" : `終了まであと${left}日`;
  const checks: string[] = [];
  if (review) {
    const range = (r: { from: string; to: string }) => display(r.from) + "〜" + display(r.to);
    checks.push((review.psg ? "減量傾向" : "改善傾向") + "の確認（3〜4か月） " + range(review.early));
    if (review.psg) checks.push("PSGによる重症度評価（6〜7か月） " + range(review.psg));
    if (review.liver) checks.push("生検または非侵襲的検査（NIT）による肝評価（12か月） " + display(review.liver));
  }
  const line = [
    name + "（" + indication + "）", "初回投与日 " + display(start),
    ...(dates ? [`週1回連続投与で最大${weeks}週間`, "最終注射予定日 " + display(dates.last), "処方期間末日 " + display(dates.end)]
      : ["一律の終了日なし。継続は評価結果に基づき判断"]),
    ...checks.map(c => "目安：" + c),
  ].join("／");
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
        {name}（{indication}）<span className="text-sm font-medium text-slate-600">{weeks ? `最大${weeks}週間` : "継続評価"}</span>
      </h3>
      {dates ? (
        <>
          <p className="mt-3 text-sm text-slate-600">処方終了日（期間末日）</p>
          <p className="text-xl font-bold tabular-nums text-teal-800 sm:text-2xl">{display(dates.end)}</p>
          <p className="mt-2 text-sm">最終注射日（第{weeks}回） <strong>{display(dates.last)}</strong></p>
        </>
      ) : <p className="mt-3 text-lg font-bold text-teal-800">一律の投与期間上限なし</p>}
      {review && <h4 className="mt-4 font-semibold">評価時期の目安</h4>}
      {checks.map(c => <p key={c} className="mt-2 text-sm tabular-nums">{c}</p>)}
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
  const [indication, setIndication] = useState<Indication>("肥満症");
  const drugs = indications[indication];
  return (
    <details className="no-print rounded-lg border border-teal-200 bg-white shadow-sm">
      <summary className="cursor-pointer rounded-lg bg-teal-50 p-4 font-bold text-teal-900">
        処方終了日・評価日を計算　<span className="inline-block text-sm font-medium">ウゴービ・ゼップバウンド</span>
      </summary>
      <div className="space-y-3 p-4">
        <fieldset className="flex flex-wrap gap-2">
          <legend className="mb-2 font-semibold">処方の適応</legend>
          {(Object.keys(indications) as Indication[]).map(id => (
            <button key={id} type="button" aria-pressed={id === indication} onClick={() => setIndication(id)}
              className={button + " aria-pressed:border-teal-800 aria-pressed:bg-teal-800 aria-pressed:text-white aria-pressed:hover:bg-teal-900"}>
              {id === "OSAS" ? "睡眠時無呼吸（OSAS）" : id}
            </button>
          ))}
        </fieldset>
        <p className="text-sm font-medium text-teal-900">{descriptions[indication]}</p>
        <label htmlFor="obesity-start" className="block font-semibold">処方開始日（初回投与日）</label>
        <div className="flex flex-wrap gap-2">
          <input id="obesity-start" type="date" min="2023-01-01" max="2099-12-31" autoComplete="off"
            className="min-w-0 max-w-full rounded-md border border-slate-300 bg-white px-3 py-2"
            value={start} onChange={e => onChange(e.target.value)} />
          <button type="button" className={button} onClick={() => onChange(todayInJapan())}>今日</button>
          <button type="button" className={button} onClick={() => onChange("")}>クリア</button>
        </div>
        <p className="text-sm text-slate-600">処方日と注射日が異なる場合は、初めて注射した日を入力してください。</p>
        <div aria-live="polite" className={drugs.length === 2 ? "grid gap-3 md:grid-cols-2" : "grid"}>
          {start && !parseStart(start) && <p role="alert">2023〜2099年の正しい日付を入力してください。</p>}
          {parseStart(start) && drugs.map(drug => <Result indication={indication} key={indication + drug.name + start} start={start} {...drug} />)}
        </div>
        {indication === "MASH" ? (
          <p className="text-sm text-slate-600">3〜4か月で改善傾向がなければ中止を検討します。12か月後の肝評価で改善がない場合や増悪時は原則中止し、継続時は以後も約12か月ごとに再評価します。</p>
        ) : (
          <p className="text-sm text-slate-600">毎週同じ曜日に投与する場合の目安です。初回を1日目とし、最終週の末日を処方終了日としています。処方箋の最終発行日は示しません。</p>
        )}
        {indication === "OSAS" && <p className="text-sm text-slate-600">毎月体重等を確認し、3〜4か月で減量傾向がない場合、または6〜7か月のPSGで改善傾向がない場合は中止します。</p>}
        <p className="text-sm text-slate-600">保険診療での目安です。適応要件の判定、休薬・再開・薬剤切替には対応していません。</p>
        <p className="text-sm text-slate-600">厚生労働省 最適使用推進ガイドライン
          {drugs.map(d => <a key={d.name} className="ml-2 inline-block text-teal-800 underline" target="_blank" rel="noreferrer"
            href={"https://www.mhlw.go.jp/hourei/doc/tsuchi/" + d.source}>{d.name}</a>)}
        </p>
      </div>
    </details>
  );
}
