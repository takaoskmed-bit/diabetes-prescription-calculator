"use client";

import ObesityDates from "@/app/ObesityDates";
import Link from "next/link";
import { useMemo, useState } from "react";
import { CGM_MASTERS, SUPPLY_MASTERS } from "@/lib/master";
import type { CgmId, QuantityResult, SupplyMaster } from "@/lib/types";
import { V2_DRUG_MASTERS, type V2DrugMaster } from "@/lib/v2Master";
import {
  getV2NeedleCountPerInterval,
  shouldUseSmallNeedlePackage,
  validateV2NonNegative,
} from "@/utils/calculateV2";
import {
  calculateV3DrugRows,
  type V3PrescriptionRowResult,
  type V3PrescriptionRowInput,
} from "@/utils/calculateV3";
import {
  roundUp,
} from "@/utils/calculate";
import { calculateDaysUntilDate, formatDateInputValue } from "@/utils/date";
import {
  calculatePackagedQuantityWithRemaining,
  calculateUnitQuantityWithRemaining,
  type QuantityResultWithRequired,
} from "@/utils/calculateRemaining";

type V3RowState = {
  id: string;
  drugId: string;
  doses: [string, string, string];
  remainingItems: string;
};

type SupplyRemainingState = {
  measurementNeedles: string;
  measurementSensors: string;
  injectionNeedles: string;
  libre: string;
  dexcomG7: string;
};

const emptyRow = (id = crypto.randomUUID()): V3RowState => ({
  id,
  drugId: "",
  doses: ["", "", ""],
  remainingItems: "",
});

const initialSupplyRemaining: SupplyRemainingState = {
  measurementNeedles: "",
  measurementSensors: "",
  injectionNeedles: "",
  libre: "",
  dexcomG7: "",
};

const MEASUREMENT_NEEDLE_PACKAGE_SIZE = 30;
const smallNeedleSupplyMaster: SupplyMaster = {
  ...SUPPLY_MASTERS.needles,
  packageSize: 14,
  packageUnitLabel: "袋",
};

const normalizeNumericText = (value: string) =>
  value
    .replace(/[０-９]/g, (char) =>
      String.fromCharCode(char.charCodeAt(0) - 0xfee0),
    )
    .replace(/．/g, ".")
    .replace(/－/g, "-");

const sanitizeNumericText = (value: string) => {
  const normalizedValue = normalizeNumericText(value);
  let nextValue = "";
  let hasDecimal = false;

  for (const char of normalizedValue) {
    if (/[0-9]/.test(char)) {
      nextValue += char;
      continue;
    }

    if (char === "-" && nextValue === "") {
      nextValue += char;
      continue;
    }

    if (char === "." && !hasDecimal) {
      nextValue += char;
      hasDecimal = true;
    }
  }

  return nextValue;
};

const toNumber = (value: string) => {
  const normalizedValue = sanitizeNumericText(value);

  if (
    normalizedValue === "" ||
    normalizedValue === "-" ||
    normalizedValue === "." ||
    normalizedValue === "-."
  ) {
    return 0;
  }

  return Number(normalizedValue);
};

const rowToInput = (row: V3RowState): V3PrescriptionRowInput => ({
  id: row.id,
  drugId: row.drugId,
  doses: row.doses.map(toNumber) as [number, number, number],
  remainingItems: toNumber(row.remainingItems),
});

const groupedMasters = V2_DRUG_MASTERS.reduce(
  (groups, drug) => {
    const key = `${drug.kind === "insulin" ? "インスリン" : "GLP-1RA"} / ${drug.category}`;
    groups[key] = [...(groups[key] ?? []), drug];
    return groups;
  },
  {} as Record<string, V2DrugMaster[]>,
);

let lastFocusedNumberInput: HTMLInputElement | null = null;

const hasV3RequiredQuantity = (
  result: QuantityResult,
): result is V3PrescriptionRowResult | QuantityResultWithRequired =>
  "requiredQuantity" in result && typeof result.requiredQuantity === "number";

export default function V4Page() {
  const [prescriptionDays, setPrescriptionDays] = useState("");
  const todayDateInputValue = useMemo(() => formatDateInputValue(new Date()), []);
  const [visitDate, setVisitDate] = useState(todayDateInputValue);
  const [nextVisitDate, setNextVisitDate] = useState("");
  const [measurementsPerDay, setMeasurementsPerDay] = useState("");
  const [supplyRemaining, setSupplyRemaining] = useState(initialSupplyRemaining);
  const [cgmId, setCgmId] = useState<CgmId>("none");
  const [rows, setRows] = useState<V3RowState[]>([emptyRow("initial-row")]);
  const [copied, setCopied] = useState(false);
  const prescriptionDaysNumber = toNumber(prescriptionDays);
  const measurementsPerDayNumber = toNumber(measurementsPerDay);
  const prescriptionWeeks = Math.ceil(prescriptionDaysNumber / 7);
  const selectedCgm =
    CGM_MASTERS.find((cgm) => cgm.id === cgmId) ?? CGM_MASTERS[0];

  const inputRows = useMemo(() => rows.map(rowToInput), [rows]);
  const injectionNeedleSupplyMaster = shouldUseSmallNeedlePackage(inputRows)
    ? smallNeedleSupplyMaster
    : SUPPLY_MASTERS.needles;
  const validationErrors = useMemo(
    () =>
      validateV2NonNegative(inputRows, prescriptionDaysNumber, {
        measurementsPerDay: measurementsPerDayNumber,
        "supplyRemaining.measurementNeedles": toNumber(
          supplyRemaining.measurementNeedles,
        ),
        "supplyRemaining.measurementSensors": toNumber(
          supplyRemaining.measurementSensors,
        ),
        "supplyRemaining.injectionNeedles": toNumber(
          supplyRemaining.injectionNeedles,
        ),
        "supplyRemaining.libre": toNumber(supplyRemaining.libre),
        "supplyRemaining.dexcomG7": toNumber(supplyRemaining.dexcomG7),
      }),
    [
      inputRows,
      prescriptionDaysNumber,
      measurementsPerDayNumber,
      supplyRemaining,
    ],
  );
  const dailyInjectionCount = inputRows.reduce((count, row) => {
    const drug = V2_DRUG_MASTERS.find((master) => master.id === row.drugId);

    if (!drug || drug.dosingInterval !== "daily") {
      return count;
    }

    return count + getV2NeedleCountPerInterval(drug, row);
  }, 0);
  const weeklyInjectionCount = inputRows.reduce((count, row) => {
    const drug = V2_DRUG_MASTERS.find((master) => master.id === row.drugId);

    if (!drug || drug.dosingInterval !== "weekly") {
      return count;
    }

    return count + getV2NeedleCountPerInterval(drug, row);
  }, 0);
  const results = useMemo<QuantityResult[]>(() => {
    if (validationErrors.length > 0) {
      return [];
    }

    const measurementTotal = measurementsPerDayNumber * prescriptionDaysNumber;
    const injectionNeedleTotal =
      dailyInjectionCount * prescriptionDaysNumber +
      weeklyInjectionCount * prescriptionWeeks;
    const remainingMeasurementNeedleBoxes = toNumber(
      supplyRemaining.measurementNeedles,
    );
    const remainingMeasurementSensorBoxes = toNumber(
      supplyRemaining.measurementSensors,
    );
    const remainingInjectionNeedlePackages = toNumber(
      supplyRemaining.injectionNeedles,
    );
    const cgmRequiredQuantity =
      selectedCgm.daysPerSensor === null || prescriptionDaysNumber <= 0
        ? 0
        : roundUp(prescriptionDaysNumber / selectedCgm.daysPerSensor);
    const cgmRemainingItems =
      selectedCgm.id === "libre"
        ? toNumber(supplyRemaining.libre)
        : selectedCgm.id === "dexcomG7"
          ? toNumber(supplyRemaining.dexcomG7)
          : 0;
    const cgmResult =
      selectedCgm.daysPerSensor === null
        ? null
        : calculateUnitQuantityWithRemaining({
            id: selectedCgm.id,
            label: selectedCgm.name,
            requiredItems: cgmRequiredQuantity,
            remainingItems: cgmRemainingItems,
            itemUnitLabel: "個",
            baseDetail: `${prescriptionDaysNumber}日 / ${selectedCgm.daysPerSensor}日ごと`,
          });

    return [
      ...calculateV3DrugRows(
      V2_DRUG_MASTERS,
      inputRows,
      prescriptionDaysNumber,
      ),
      calculatePackagedQuantityWithRemaining({
        id: "measurementNeedles",
        label: "測定針",
        totalItems: measurementTotal,
        remainingItems:
          remainingMeasurementNeedleBoxes * MEASUREMENT_NEEDLE_PACKAGE_SIZE,
        packageSize: MEASUREMENT_NEEDLE_PACKAGE_SIZE,
        itemUnitLabel: "本",
        packageUnitLabel: "箱",
        remainingDetail: `${remainingMeasurementNeedleBoxes}箱（${remainingMeasurementNeedleBoxes * MEASUREMENT_NEEDLE_PACKAGE_SIZE}本）`,
        baseDetail: `${measurementsPerDayNumber}回/日 x ${prescriptionDaysNumber}日 = ${measurementTotal}本`,
      }),
      calculatePackagedQuantityWithRemaining({
        id: "measurementSensors",
        label: "測定センサー",
        totalItems: measurementTotal,
        remainingItems:
          remainingMeasurementSensorBoxes *
          SUPPLY_MASTERS.glucoseStrips.packageSize,
        packageSize: SUPPLY_MASTERS.glucoseStrips.packageSize,
        itemUnitLabel: SUPPLY_MASTERS.glucoseStrips.itemUnitLabel,
        packageUnitLabel: SUPPLY_MASTERS.glucoseStrips.packageUnitLabel,
        remainingDetail: `${remainingMeasurementSensorBoxes}箱（${remainingMeasurementSensorBoxes * SUPPLY_MASTERS.glucoseStrips.packageSize}${SUPPLY_MASTERS.glucoseStrips.itemUnitLabel}）`,
        baseDetail: `${measurementsPerDayNumber}回/日 x ${prescriptionDaysNumber}日 = ${measurementTotal}${SUPPLY_MASTERS.glucoseStrips.itemUnitLabel}`,
      }),
      calculatePackagedQuantityWithRemaining({
        id: "needles",
        label: injectionNeedleSupplyMaster.name,
        totalItems: injectionNeedleTotal,
        remainingItems:
          remainingInjectionNeedlePackages *
          injectionNeedleSupplyMaster.packageSize,
        packageSize: injectionNeedleSupplyMaster.packageSize,
        itemUnitLabel: injectionNeedleSupplyMaster.itemUnitLabel,
        packageUnitLabel: injectionNeedleSupplyMaster.packageUnitLabel,
        remainingDetail: `${remainingInjectionNeedlePackages}${injectionNeedleSupplyMaster.packageUnitLabel}（${remainingInjectionNeedlePackages * injectionNeedleSupplyMaster.packageSize}${injectionNeedleSupplyMaster.itemUnitLabel}）`,
        baseDetail: `${dailyInjectionCount}回/日 x ${prescriptionDaysNumber}日 + ${weeklyInjectionCount}回/週 x ${prescriptionWeeks}週 = ${injectionNeedleTotal}${injectionNeedleSupplyMaster.itemUnitLabel}`,
      }),
      ...(cgmResult ? [cgmResult] : []),
    ].filter(
      (result) =>
        result.quantity > 0 ||
        (hasV3RequiredQuantity(result) && result.requiredQuantity > 0),
    );
  }, [
    dailyInjectionCount,
    injectionNeedleSupplyMaster,
    inputRows,
    measurementsPerDayNumber,
    prescriptionDaysNumber,
    prescriptionWeeks,
    selectedCgm,
    supplyRemaining,
    validationErrors.length,
    weeklyInjectionCount,
  ]);

  const selectedDrugCount = rows.filter((row) => row.drugId).length;

  const updateRow = (rowId: string, nextRow: Partial<V3RowState>) => {
    setRows((currentRows) => {
      const nextRows = currentRows.map((row) =>
        row.id === rowId ? { ...row, ...nextRow } : row,
      );
      const lastRow = nextRows[nextRows.length - 1];

      if (lastRow?.drugId) {
        return [...nextRows, emptyRow()];
      }

      return nextRows;
    });
  };

  const [obesityStart, setObesityStart] = useState("");
  const reset = () => {
    setObesityStart("");
    setPrescriptionDays("");
    setVisitDate(todayDateInputValue);
    setNextVisitDate("");
    setMeasurementsPerDay("");
    setSupplyRemaining(initialSupplyRemaining);
    setCgmId("none");
    setRows([emptyRow()]);
    setCopied(false);
  };

  const copyText = [
    "処方量計算結果 ver.4",
    `開始日（受診日）: ${visitDate}`,
    `次回受診希望日: ${nextVisitDate || "未選択"}`,
    `処方日数: ${prescriptionDaysNumber}日`,
    ...results.map(
      (result) =>
        `${result.label}: ${result.quantity}${result.unit}（${result.detail}）`,
    ),
  ].join("\n");

  const copyResults = async () => {
    await navigator.clipboard.writeText(copyText);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  };

  const updateVisitDate = (dateValue: string) => {
    setVisitDate(dateValue);

    if (nextVisitDate) {
      setPrescriptionDays(calculateDaysUntilDate(dateValue, nextVisitDate));
    }
  };

  const updateNextVisitDate = (dateValue: string) => {
    setNextVisitDate(dateValue);
    setPrescriptionDays(calculateDaysUntilDate(visitDate, dateValue));
  };

  const updateSupplyRemaining = (
    key: keyof SupplyRemainingState,
    value: string,
  ) => {
    setSupplyRemaining((current) => ({
      ...current,
      [key]: value,
    }));
  };

  return (
    <main className="min-h-screen px-4 py-6 text-slate-900 sm:px-6 lg:px-8">
      <div className="mx-auto flex max-w-7xl flex-col gap-6">
        <header className="flex flex-col gap-3 border-b border-slate-200 pb-5 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="text-sm font-semibold text-teal-700">患者さん向け ver.4</p>
            <h1 className="mt-1 text-2xl font-bold tracking-normal text-slate-950 sm:text-3xl">
              次回受診までのお薬・注射用品の確認
            </h1>
          </div>
          <div className="no-print flex flex-wrap gap-2">
            <Link
              href="/v2"
              className="rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 shadow-sm hover:bg-slate-50"
            >
              ver.2へ
            </Link>
            <Link
              href="/v3"
              className="rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 shadow-sm hover:bg-slate-50"
            >
              ver.3へ
            </Link>
            <button
              type="button"
              onClick={reset}
              className="rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 shadow-sm hover:bg-slate-50"
            >
              リセット
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 shadow-sm hover:bg-slate-50"
            >
              印刷
            </button>
          </div>
        </header>

        <ObesityDates start={obesityStart} onChange={setObesityStart} />

        <section className="grid gap-6 lg:grid-cols-[minmax(0,1.2fr)_minmax(340px,0.8fr)]">
          <div className="flex flex-col gap-5">
            <section className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm print-card">
              <h2 className="text-lg font-bold text-slate-950">基本条件</h2>
              <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <DateField
                  label="開始日（受診日）"
                  value={visitDate}
                  min=""
                  onChange={updateVisitDate}
                />
                <DateField
                  label="次回受診希望日"
                  value={nextVisitDate}
                  min={visitDate}
                  onChange={updateNextVisitDate}
                />
                <InfoBox
                  label="計算日数"
                  value={`${prescriptionDaysNumber}日`}
                />
                <NumberField
                  label="血糖測定回数"
                  value={measurementsPerDay}
                  unit="回/日"
                  onChange={setMeasurementsPerDay}
                />
                <InfoBox label="選択薬剤" value={`${selectedDrugCount}件`} />
                <InfoBox
                  label="注射回数"
                  value={`${dailyInjectionCount}回/日 + ${weeklyInjectionCount}回/週`}
                />
              </div>
            </section>

            <section className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm print-card">
              <h2 className="text-lg font-bold text-slate-950">残数</h2>
              <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <NumberField
                  label="測定針"
                  value={supplyRemaining.measurementNeedles}
                  unit="箱"
                  onChange={(value) =>
                    updateSupplyRemaining("measurementNeedles", value)
                  }
                />
                <NumberField
                  label="測定センサー"
                  value={supplyRemaining.measurementSensors}
                  unit="箱"
                  onChange={(value) =>
                    updateSupplyRemaining("measurementSensors", value)
                  }
                />
                <NumberField
                  label="注射針"
                  value={supplyRemaining.injectionNeedles}
                  unit={injectionNeedleSupplyMaster.packageUnitLabel}
                  onChange={(value) =>
                    updateSupplyRemaining("injectionNeedles", value)
                  }
                />
                <NumberField
                  label="リブレ"
                  value={supplyRemaining.libre}
                  unit="個"
                  onChange={(value) => updateSupplyRemaining("libre", value)}
                />
                <NumberField
                  label="Dexcom G7"
                  value={supplyRemaining.dexcomG7}
                  unit="個"
                  onChange={(value) =>
                    updateSupplyRemaining("dexcomG7", value)
                  }
                />
              </div>
            </section>

            <section className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm print-card">
              <h2 className="text-lg font-bold text-slate-950">CGM</h2>
              <div className="mt-4 grid gap-3 sm:grid-cols-3">
                {CGM_MASTERS.map((cgm) => (
                  <label
                    key={cgm.id}
                    className={`flex cursor-pointer items-center justify-between rounded-md border px-4 py-3 ${
                      cgmId === cgm.id
                        ? "border-teal-600 bg-teal-50"
                        : "border-slate-200 bg-white"
                    }`}
                  >
                    <span>
                      <span className="block font-semibold">{cgm.name}</span>
                      <span className="text-sm text-slate-500">
                        {cgm.daysPerSensor ? `${cgm.daysPerSensor}日ごと` : "使用なし"}
                      </span>
                    </span>
                    <input
                      type="radio"
                      name="v3-cgm"
                      value={cgm.id}
                      checked={cgmId === cgm.id}
                      onChange={() => setCgmId(cgm.id)}
                      className="h-4 w-4 accent-teal-700"
                    />
                  </label>
                ))}
              </div>
            </section>

            <section className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm print-card">
              <h2 className="text-lg font-bold text-slate-950">薬剤選択</h2>
              <div className="mt-4 grid gap-3">
                {rows.map((row, index) => {
                  const selectedDrug = V2_DRUG_MASTERS.find(
                    (drug) => drug.id === row.drugId,
                  );

                  return (
                    <DrugSelectionRow
                      key={row.id}
                      row={row}
                      index={index}
                      selectedDrug={selectedDrug}
                      onDrugChange={(drugId) =>
                        updateRow(row.id, {
                          drugId,
                          doses: ["", "", ""],
                        })
                      }
                      onRemainingItemsChange={(remainingItems) =>
                        updateRow(row.id, { remainingItems })
                      }
                      onDoseChange={(doseIndex, value) => {
                        const nextDoses = [...row.doses] as [
                          string,
                          string,
                          string,
                        ];
                        nextDoses[doseIndex] = value;
                        updateRow(row.id, { doses: nextDoses });
                      }}
                    />
                  );
                })}
              </div>
            </section>
          </div>

          <aside className="flex flex-col gap-5">
            {validationErrors.length > 0 && (
              <section className="rounded-lg border border-red-200 bg-red-50 p-4 text-red-800 print-card">
                <h2 className="font-bold">入力エラー</h2>
                <ul className="mt-2 list-inside list-disc text-sm">
                  {validationErrors.map((error) => (
                    <li key={error.field}>{error.message}</li>
                  ))}
                </ul>
              </section>
            )}

            <section className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm print-card">
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-lg font-bold text-slate-950">計算結果</h2>
                <button
                  type="button"
                  onClick={copyResults}
                  disabled={results.length === 0}
                  className="no-print rounded-md bg-teal-700 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-teal-800 disabled:cursor-not-allowed disabled:bg-slate-300"
                >
                  {copied ? "コピー済み" : "結果をコピー"}
                </button>
              </div>

              <div className="mt-4 grid gap-3">
                {results.length === 0 ? (
                  <div className="rounded-md border border-dashed border-slate-300 p-5 text-sm text-slate-500">
                    開始日、次回受診希望日、薬剤、必要な測定条件を入力すると結果が表示されます。
                  </div>
                ) : (
                  results.map((result) => (
                    <article
                      key={result.id}
                      className="rounded-md border border-slate-200 bg-slate-50 p-4"
                    >
                      <div className="flex items-start justify-between gap-4">
                        <div>
                          <h3 className="font-bold text-slate-950">
                            {result.label}
                          </h3>
                          <p className="mt-1 text-sm text-slate-600">
                            {result.detail}
                          </p>
                        </div>
                        <p className="whitespace-nowrap text-2xl font-bold text-teal-800">
                          {result.quantity}
                          <span className="ml-1 text-base text-slate-700">
                            {result.unit}
                          </span>
                        </p>
                      </div>
                    </article>
                  ))
                )}
              </div>
            </section>
          </aside>
        </section>

        <footer className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm leading-6 text-amber-950 print-card">
          本アプリは処方量の確認を補助するツールです。実際の処方、製剤規格、施設基準については、最新の添付文書・院内運用を確認してください。
        </footer>
      </div>
    </main>
  );
}

function InfoBox({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-md border border-slate-200 bg-slate-50 px-3 py-2">
      <p className="text-sm font-semibold text-slate-700">{label}</p>
      <p className="mt-1 text-sm text-slate-600">{value}</p>
    </div>
  );
}

function DateField({
  label,
  value,
  min,
  onChange,
}: {
  label: string;
  value: string;
  min: string;
  onChange: (value: string) => void;
}) {
  return (
    <label className="block">
      <span className="text-sm font-semibold text-slate-700">{label}</span>
      <input
        type="date"
        value={value}
        min={min}
        onChange={(event) => onChange(event.target.value)}
        className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 font-mono outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-100"
      />
    </label>
  );
}

function DrugSelectionRow({
  row,
  index,
  selectedDrug,
  onDrugChange,
  onRemainingItemsChange,
  onDoseChange,
}: {
  row: V3RowState;
  index: number;
  selectedDrug?: V2DrugMaster;
  onDrugChange: (drugId: string) => void;
  onRemainingItemsChange: (value: string) => void;
  onDoseChange: (doseIndex: number, value: string) => void;
}) {
  const doseLabels =
    selectedDrug?.dosingInterval === "daily"
      ? ["投与量1", "投与量2", "投与量3"]
      : ["投与量1", "投与量2", "投与量3"];
  const unit = selectedDrug
    ? `${selectedDrug.doseUnit}/${selectedDrug.dosingInterval === "weekly" ? "週" : "日"}`
    : "";
  const needsDoseInput = selectedDrug?.doseInputMode !== "none";

  return (
    <div className="grid gap-3 rounded-md border border-slate-200 p-3">
      <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_240px] sm:items-center">
        <div>
          <label className="block">
            <span className="text-sm font-semibold text-slate-700">
              薬剤 {index + 1}
            </span>
            <select
              value={row.drugId}
              onChange={(event) => onDrugChange(event.target.value)}
              className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-100"
            >
              <option value="">選択してください</option>
              {Object.entries(groupedMasters).map(([groupLabel, drugs]) => (
                <optgroup key={groupLabel} label={groupLabel}>
                  {drugs.map((drug) => (
                    <option key={drug.id} value={drug.id}>
                      {drug.name}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </label>
          <div className="mt-2 text-sm text-slate-600">
          {selectedDrug ? (
            <>
              <span className="block font-semibold text-slate-800">
                {selectedDrug.category}
              </span>
              <span>
                1{selectedDrug.itemUnitLabel}あたり{" "}
                {selectedDrug.doseInputMode === "none"
                  ? "1回分"
                  : `${selectedDrug.amountPerItem}${selectedDrug.amountUnitLabel}`}
              </span>
            </>
          ) : (
            "薬剤を選ぶと投与量を入力できます。"
          )}
          </div>
        </div>
        <NumberField
          label="残薬"
          value={row.remainingItems}
          unit="本"
          disabled={!selectedDrug}
          onChange={onRemainingItemsChange}
        />
      </div>
      {needsDoseInput ? (
        <div className="grid gap-3 sm:grid-cols-3">
          {row.doses.map((dose, doseIndex) => (
            <NumberField
              key={`${row.id}-${doseIndex}`}
              label={doseLabels[doseIndex]}
              value={dose}
              unit={unit}
              disabled={!selectedDrug}
              onChange={(value) => onDoseChange(doseIndex, value)}
            />
          ))}
        </div>
      ) : (
        <div className="rounded-md border border-teal-100 bg-teal-50 px-3 py-2 text-sm text-teal-900">
          投与量入力は不要です。処方日数を7で割り、切り上げた回数で本数を計算します。
        </div>
      )}
    </div>
  );
}

function NumberField({
  label,
  value,
  unit,
  disabled = false,
  onChange,
}: {
  label: string;
  value: string;
  unit: string;
  disabled?: boolean;
  onChange: (value: string) => void;
}) {
  return (
    <label className="block">
      <span className="text-sm font-semibold text-slate-700">{label}</span>
      <span className="mt-1 flex items-center overflow-hidden rounded-md border border-slate-300 bg-white focus-within:border-teal-600 focus-within:ring-2 focus-within:ring-teal-100">
        <input
          type="text"
          data-numeric-input="true"
          inputMode="decimal"
          value={value}
          disabled={disabled}
          onFocus={(event) => {
            lastFocusedNumberInput = event.currentTarget;
            event.currentTarget.select();
          }}
          onKeyDown={(event) => {
            if (event.key !== "Enter") {
              return;
            }

            event.preventDefault();
            const inputs = Array.from(
              document.querySelectorAll<HTMLInputElement>(
                'input[data-numeric-input="true"]:not([disabled])',
              ),
            );
            const currentIndex = inputs.indexOf(
              lastFocusedNumberInput ?? event.currentTarget,
            );
            const nextInput = inputs[currentIndex + 1];
            window.requestAnimationFrame(() => {
              nextInput?.focus();
              nextInput?.select();
            });
          }}
          onChange={(event) => onChange(sanitizeNumericText(event.target.value))}
          className="min-w-0 flex-1 px-3 py-2 font-mono outline-none disabled:bg-slate-100 disabled:text-slate-400"
        />
        <span className="min-w-[64px] border-l border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-600">
          {unit}
        </span>
      </span>
    </label>
  );
}
