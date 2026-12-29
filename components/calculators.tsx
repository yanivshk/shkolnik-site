"use client";

import { useMemo, useState } from "react";
import { Hero, Panel, Row, Segmented, SliderField, Stepper, Toggle, nis, pct } from "@/components/calc-ui";
import { DISCHARGED_FULL_MONTHS, DISCHARGED_POINTS, TAX_2026, combatReservePoints, grossToNet, loan, savings } from "@/lib/calculators";

/* צבעי סדרות (נבדקו לעיוורון צבעים): נטו, מס, ב"ל ובריאות, פנסיה, השתלמות */
const C = { net: "#1d4aa8", tax: "#e8604c", ni: "#8b5cf6", pension: "#14a38f", study: "#e0a100" };

/* ======================= ברוטו → נטו ======================= */

export function SalaryCalc() {
  const [gross, setGross] = useState(15000);
  const [sex, setSex] = useState<"m" | "f">("m");
  const [extra, setExtra] = useState(0);
  const [pension, setPension] = useState(true);
  const [study, setStudy] = useState(true);
  const [sev, setSev] = useState<"6" | "8.33">("6");
  const [discharged, setDischarged] = useState(false);
  const [service, setService] = useState<"full" | "partial">("full");
  const [reserve, setReserve] = useState(false);
  const [days, setDays] = useState(60);
  const dischargedPoints = discharged ? DISCHARGED_POINTS[service] : 0;
  const reservePoints = reserve ? combatReservePoints(days) : 0;
  const armyPoints = dischargedPoints + reservePoints;
  const basePoints = (sex === "m" ? 2.25 : 2.75) + extra;
  const points = basePoints + armyPoints;
  // אותו חישוב פעמיים — עם ובלי הטבות השירות — כדי להציג כמה הן מוסיפות לנטו בפועל
  const { r, armyGain } = useMemo(() => {
    const calc = (creditPoints: number) => grossToNet({ gross, creditPoints, pensionPct: pension ? 0.06 : 0, studyFundPct: study ? 0.025 : 0, severancePct: sev === "6" ? 0.06 : 0.0833 });
    const full = calc(points);
    return { r: full, armyGain: full.net - calc(basePoints).net };
  }, [gross, points, basePoints, pension, study, sev]);
  const fullMonths = DISCHARGED_FULL_MONTHS[sex];
  const armyValue = armyPoints * TAX_2026.creditPoint;
  const num = (n: number) => n.toLocaleString("he-IL");
  const parts = [
    { key: "net", label: "נטו לחשבון", value: r.net, color: C.net },
    { key: "tax", label: "מס הכנסה", value: r.incomeTax, color: C.tax },
    { key: "ni", label: "ביטוח לאומי ובריאות", value: r.nationalInsurance + r.health, color: C.ni },
    ...(pension ? [{ key: "pension", label: "פנסיה (חלק העובד)", value: r.pension, color: C.pension }] : []),
    ...(study ? [{ key: "study", label: "קרן השתלמות (חלק העובד)", value: r.studyFund, color: C.study }] : []),
  ];

  return (
    <div className="mx-auto max-w-[560px] space-y-3">
      <Hero label="השכר נטו שלך" value={nis(r.net)} sub={`${pct(r.net / Math.max(1, gross), 0)} מהברוטו · מס שולי ${pct(r.marginal, 1)}`}>
        <SegBar parts={parts} total={gross} />
      </Hero>

      <SliderField label="שכר ברוטו לחודש" value={gross} onChange={setGross} min={3000} max={200000} step={250} unit="₪" presetsRow
        presets={[25000, 30000, 35000, 40000, 45000].map((v) => ({ label: v.toLocaleString("en-US"), value: v }))} />

      <Panel className="space-y-4">
        <Segmented label="מין" value={sex} onChange={setSex} options={[{ value: "m", label: "גבר · 2.25 נק׳" }, { value: "f", label: "אישה · 2.75 נק׳" }]} />
        <Stepper label="נקודות זיכוי נוספות" hint="ילדים, תואר אקדמי, עולה חדש, יישוב מזכה…" value={extra} onChange={setExtra} min={0} max={12} step={0.25} format={(v) => v.toLocaleString("he-IL")} />
        <div className="h-px bg-line" />
        <Toggle label="הפרשה לפנסיה 6%" hint="חובה לרוב השכירים · מזכה בזיכוי מס של 35%" checked={pension} onChange={setPension} />
        <Toggle label="קרן השתלמות 2.5%" hint="אם יש לך במקום העבודה" checked={study} onChange={setStudy} />
      </Panel>

      <Panel className="space-y-4">
        <div>
          <h2 className="text-[16px] font-black text-navy">הטבות מס לחיילים</h2>
          <p className="mt-0.5 text-[12.5px] text-muted">לא רלוונטי לך? אפשר להשאיר כבוי</p>
        </div>
        <Toggle label="חייל/ת משוחרר/ת" hint="גם אחרי שירות לאומי-אזרחי · ב-36 החודשים שאחרי חודש השחרור" checked={discharged} onChange={setDischarged} />
        {discharged && (
          <div>
            <span className="mb-1.5 block text-[13px] font-bold text-navy">כמה חודשים שירתת בשירות סדיר (בלי קבע)?</span>
            <Segmented label="משך השירות הסדיר" value={service} onChange={setService} options={[
              { value: "full", label: `${fullMonths} ומעלה · 2 נק׳` },
              { value: "partial", label: `12 עד ${fullMonths - 1} · 1 נק׳` },
            ]} />
            <p className="mt-1.5 text-[12px] leading-relaxed text-muted">שוחררת מטעמי בריאות לפני 12 חודשים? בחירה בנקודה אחת. ההטבה זהה ללוחמים ולתומכי לחימה.</p>
          </div>
        )}
        <div className="h-px bg-line" />
        <Toggle label="לוחם/ת במילואים" hint="לפי אישור צה״ל · שנות המס 2026–2027" checked={reserve} onChange={setReserve} />
        {reserve && (
          <SliderField label="ימי מילואים כלוחם/ת" value={days} onChange={(v) => setDays(Math.min(365, Math.round(v)))} min={0} max={120} step={1} unit="ימים"
            presets={[30, 50, 70, 90, 110].map((v) => ({ label: num(v), value: v }))}
            hint={`בשנה הקודמת: ימי 2025 לשנת המס 2026, ימי 2026 לשנת המס 2027. ${reservePoints ? `מזכה ב-${num(reservePoints)} נקודות זיכוי.` : "פחות מ-30 ימים לא מזכים בנקודות."}`} />
        )}
        {armyPoints > 0 && (
          <div className="rounded-2xl bg-gold-soft/70 px-4 py-3" aria-live="polite">
            <p className="text-[15px] font-black text-navy">ההטבות מוסיפות לך {nis(armyGain)} לנטו בחודש</p>
            <p className="mt-0.5 text-[12.5px] leading-relaxed text-ink">
              {num(armyPoints)} נקודות זיכוי × ₪{TAX_2026.creditPoint} = {nis(armyValue)}.
              {armyGain < armyValue - 0.01 && " בשכר הזה מס ההכנסה נמוך מהזיכוי, ולכן רק חלק ממנו מנוצל — היתרה לא משולמת במזומן."}
            </p>
            <p className="mt-1 text-[12px] leading-relaxed text-muted">כדי לקבל: לסמן בטופס 101 אצל המעסיק ולצרף {[discharged && "תעודת שחרור או סיום שירות", reservePoints > 0 && "אישור צה״ל על ימי מילואים כלוחם"].filter(Boolean).join(" וגם ")}.</p>
          </div>
        )}
      </Panel>

      <Panel>
        <h2 className="mb-1 text-[16px] font-black text-navy">פירוט התלוש</h2>
        <Row label="שכר ברוטו" value={nis(gross)} />
        {r.studyBenefit > 0 && <Row label="שווי קרן השתלמות" value={`+${nis(r.studyBenefit)}`} note={`הפקדת המעסיק על השכר שמעל ₪${TAX_2026.studyCap.toLocaleString("he-IL")} — נזקפת להכנסה לצורך מס וביטוח לאומי, לא כסף בפועל`} />}
        {r.pensionBenefit > 0 && <Row label="שווי הפרשות לפנסיה" value={`+${nis(r.pensionBenefit)}`} note="הפרשות המעסיק מעל תקרת הפטור — נזקפות להכנסה לצורך מס וביטוח לאומי, לא כסף בפועל" />}
        <Row color={C.tax} label="מס הכנסה" value={`−${nis(r.incomeTax)}`} note={`מס לפי מדרגות ${nis(r.taxBeforeCredits)} − נקודות זיכוי ${nis(r.pointsCredit)}${r.pensionCredit ? ` − זיכוי פנסיה ${nis(r.pensionCredit)}` : ""}`} />
        <Row color={C.ni} label="ביטוח לאומי" value={`−${nis(r.nationalInsurance)}`} />
        <Row color={C.ni} label="מס בריאות" value={`−${nis(r.health)}`} />
        {pension && <Row color={C.pension} label="פנסיה" value={`−${nis(r.pension)}`} note="נחסך לטובתך" />}
        {study && <Row color={C.study} label="קרן השתלמות" value={`−${nis(r.studyFund)}`} note="נחסך לטובתך" />}
        <Row strong color={C.net} label="נטו" value={nis(r.net)} />
        <p className="mt-2 text-[12px] leading-relaxed text-muted">
          מס הכנסה, ביטוח לאומי ובריאות יחד: {pct(r.effectiveTax, 1)} מהברוטו. {points.toLocaleString("he-IL")} נקודות זיכוי × ₪{TAX_2026.creditPoint}{armyPoints > 0 ? ` (מתוכן ${num(armyPoints)} על שירות)` : ""}.
        </p>
      </Panel>

      <Panel>
        <h2 className="text-[16px] font-black text-navy">הפרשות המעסיק</h2>
        <p className="mb-1 mt-0.5 text-[12.5px] text-muted">משולמות מעבר לברוטו — לא יורדות מהשכר שלך</p>
        {pension && <Row color={C.pension} label="פנסיה — תגמולי מעסיק" note="6.5% מהשכר" value={nis(r.employerPension)} />}
        {pension && <Row color={C.pension} label="פנסיה — פיצויים" note={`${sev}% מהשכר`} value={nis(r.employerSeverance)} />}
        {study && <Row color={C.study} label="קרן השתלמות — חלק המעסיק" note="7.5% מהשכר" value={nis(r.employerStudy)} />}
        <Row color={C.ni} label="ביטוח לאומי — חלק המעסיק" note="4.51% עד ₪7,703 ו-7.6% עד התקרה" value={nis(r.employerNi)} />
        <Row strong label="עלות מעסיק כוללת" value={nis(r.employerCost)} />
        {pension && (
          <div className="mt-3">
            <span className="mb-1.5 block text-[13px] font-bold text-navy">הפרשה לפיצויים</span>
            <Segmented label="הפרשה לפיצויים" value={sev} onChange={setSev} options={[{ value: "6", label: "6% · מינימום בחוק" }, { value: "8.33", label: "8.33% · פיצויים מלאים" }]} />
          </div>
        )}
      </Panel>

      <FullPicture net={r.net} taxes={r.incomeTax + r.nationalInsurance + r.health + r.employerNi} savings={r.totalSavings} cost={r.employerCost} />

      <BracketsTable gross={gross + r.studyBenefit + r.pensionBenefit} benefit={r.studyBenefit + r.pensionBenefit} />

      <Assumptions items={[
        "מדרגות מס 2026 (כולל ריווח מדרגות 20% ו-31% בחוק ההסדרים): 10% עד ₪7,010 · 14% עד ₪10,060 · 20% עד ₪19,000 · 31% עד ₪25,100 · 35% עד ₪46,690 · 47% מעליו, ומס יסף 3% מעל ₪60,130.",
        "נקודת זיכוי ₪242 לחודש. ביטוח לאומי ובריאות לשכיר: 4.27% עד ₪7,703 ו-12.17% עד התקרה ₪51,910 (לפי אתר הביטוח הלאומי).",
        "זיכוי 35% על הפקדת העובד לפנסיה, עד 7% משכר של עד ₪9,700.",
        "הפרשות מעסיק: פנסיה 6.5%, פיצויים 6% (המינימום בצו ההרחבה) או 8.33%, קרן השתלמות 7.5%. ביטוח לאומי מעסיק 4.51% עד ₪7,703 ו-7.6% עד ₪51,910.",
        "שווי: הפקדת המעסיק לקרן השתלמות על שכר מעל ₪15,712 נזקפת להכנסה (מס הכנסה וביטוח לאומי). תגמולי מעסיק לפנסיה פטורים עד 7.5% משכר של עד ₪34,423, ופיצויים עד ₪3,798 לחודש — העודף נזקף להכנסה (מס הכנסה וביטוח לאומי).",
        "חייל/ת משוחרר/ת או מסיימי שירות לאומי-אזרחי (סעיף 39א, לפי מדריך רשות המסים): 2 נקודות זיכוי בשירות של 23 חודשים ומעלה לגבר או 22 לאישה, ונקודה אחת בשירות קצר יותר (12 חודשים לפחות, או שחרור מטעמי בריאות), במשך 36 חודשים מהחודש שאחרי השחרור. אין תוספת מיוחדת ללוחמים.",
        "לוחם/ת במילואים (סעיף 39ב, הוראת שעה 2026–2027): 0.5 נקודה ל-30–39 ימים בשנה הקודמת, 0.75 ל-40–49, נקודה אחת מ-50 ימים, ועוד 0.25 לכל 5 ימים נוספים, עד 4 נקודות. מצטבר לנקודות של חייל משוחרר, ומחולק שווה על פני 12 חודשים.",
        "החישוב לשכיר במשרה אחת, בלי שווי רכב, שעות נוספות או הטבות אחרות.",
        "התוצאה הערכה בלבד — התלוש בפועל עשוי להשתנות.",
      ]} />
    </div>
  );
}

/** פס הרכב של הברוטו (עם רווח 2px בין מקטעים) */
function SegBar({ parts, total }: { parts: { key: string; label: string; value: number; color: string }[]; total: number }) {
  const t = Math.max(1, total);
  return (
    <div>
      <div className="flex h-4 gap-[2px] overflow-hidden rounded-full bg-white/15" dir="rtl" role="img" aria-label={parts.map((p) => `${p.label} ${nis(p.value)}`).join(", ")}>
        {parts.filter((p) => p.value > 0).map((p) => (
          <span key={p.key} style={{ width: `${(p.value / t) * 100}%`, background: p.key === "net" ? "#ffd23f" : p.color }} className="h-full first:rounded-r-full last:rounded-l-full" />
        ))}
      </div>
      <div className="mt-2.5 flex flex-wrap gap-x-3 gap-y-1">
        {parts.map((p) => (
          <span key={p.key} className="flex items-center gap-1.5 text-[12px] font-bold text-white/85">
            <span className="h-2.5 w-2.5 rounded-[3px]" style={{ background: p.key === "net" ? "#ffd23f" : p.color }} />{p.label}
          </span>
        ))}
      </div>
    </div>
  );
}

/* ======================= חיסכון ======================= */

export function SavingsCalc() {
  const [initial, setInitial] = useState(10000);
  const [monthly, setMonthly] = useState(1000);
  const [years, setYears] = useState(15);
  const [ret, setRet] = useState(5);
  const [fee, setFee] = useState(0.5);
  const [inc, setInc] = useState(false);
  const r = useMemo(() => savings({ initial, monthly, years, annualReturn: ret / 100, annualFee: fee / 100, yearlyIncrease: inc ? 0.03 : 0 }), [initial, monthly, years, ret, fee, inc]);
  return (
    <div className="mx-auto max-w-[560px] space-y-3">
      <Hero label={`בעוד ${years} שנים יהיו לך`} value={nis(r.final)} sub={`הפקדת ${nis(r.deposits)} · רווח ${nis(r.profit)}`} />

      <SliderField label="הפקדה חודשית" value={monthly} onChange={setMonthly} min={0} max={10000} step={50} unit="₪"
        presets={[{ label: "500", value: 500 }, { label: "1,000", value: 1000 }, { label: "2,000", value: 2000 }, { label: "5,000", value: 5000 }]} />
      <SliderField label="סכום התחלתי" value={initial} onChange={setInitial} min={0} max={3000000} step={5000} unit="₪"
        presets={[{ label: "50 אלף", value: 50000 }, { label: "250 אלף", value: 250000 }, { label: "1 מיליון", value: 1000000 }, { label: "3 מיליון", value: 3000000 }]} />
      <SliderField label="תקופת החיסכון" value={years} onChange={(v) => setYears(Math.max(1, Math.round(v)))} min={1} max={40} step={1} unit="שנים"
        presets={[{ label: "5", value: 5 }, { label: "10", value: 10 }, { label: "18", value: 18 }, { label: "25", value: 25 }, { label: "30", value: 30 }]} />
      <SliderField label="תשואה שנתית צפויה" value={ret} onChange={setRet} min={0} max={12} step={0.1} unit="%" digits={1}
        presets={[{ label: "פיקדון 3%", value: 3 }, { label: "סולידי 4%", value: 4 }, { label: "כללי 5%", value: 5 }, { label: "מנייתי 7%", value: 7 }]}
        hint="תשואה עבר אינה מבטיחה תשואה עתידית. מסלולי מניות תנודתיים יותר." />
      <Panel className="space-y-4">
        <Stepper label="דמי ניהול מהצבירה" hint="בשנה" value={fee} onChange={setFee} min={0} max={2} step={0.05} format={(v) => `${v.toLocaleString("he-IL", { maximumFractionDigits: 2 })}%`} />
        <div className="h-px bg-line" />
        <Toggle label="הגדלת ההפקדה ב-3% בכל שנה" hint="למשל בעקבות העלאות שכר" checked={inc} onChange={setInc} />
      </Panel>

      <Panel>
        <h2 className="mb-2 text-[16px] font-black text-navy">איך החיסכון גדל</h2>
        <YearBars rows={r.rows.map((x) => ({ year: x.year, a: x.deposits, b: Math.max(0, x.profit), total: x.balance }))} aLabel="הפקדות" bLabel="רווחים" totalLabel="צבירה" />
      </Panel>

      <Assumptions items={[
        "ההפקדה בתחילת כל חודש, ריבית דריבית חודשית. התשואה נטו מדמי ניהול: (1+תשואה)×(1−דמי ניהול)−1.",
        "הסכומים לפני מס רווחי הון (בדרך כלל 25% מהרווח הריאלי) ולפני אינפלציה.",
        "התוצאה הערכה בלבד ואינה ייעוץ השקעות.",
      ]} />
    </div>
  );
}

/* ======================= הלוואה ======================= */

export function LoanCalc() {
  const [amount, setAmount] = useState(100000);
  const [years, setYears] = useState(5);
  const [rate, setRate] = useState(6);
  const [method, setMethod] = useState<"spitzer" | "equal">("spitzer");
  const r = useMemo(() => loan({ amount, months: years * 12, annualRate: rate / 100, method }), [amount, years, rate, method]);
  const same = Math.abs(r.firstPayment - r.lastPayment) < 1;
  return (
    <div className="mx-auto max-w-[560px] space-y-3">
      <Hero label="החזר חודשי" value={nis(r.firstPayment)} sub={same ? `${years * 12} תשלומים קבועים · ריבית כוללת ${nis(r.totalInterest)}` : `יורד עד ${nis(r.lastPayment)} · ריבית כוללת ${nis(r.totalInterest)}`} />

      <SliderField label="סכום ההלוואה" value={amount} onChange={setAmount} min={5000} max={1000000} step={5000} unit="₪"
        presets={[{ label: "50 אלף", value: 50000 }, { label: "100 אלף", value: 100000 }, { label: "250 אלף", value: 250000 }, { label: "500 אלף", value: 500000 }]} />
      <SliderField label="תקופה" value={years} onChange={(v) => setYears(Math.max(1, Math.round(v)))} min={1} max={30} step={1} unit="שנים"
        presets={[{ label: "3", value: 3 }, { label: "5", value: 5 }, { label: "10", value: 10 }, { label: "20", value: 20 }]} />
      <SliderField label="ריבית שנתית" value={rate} onChange={setRate} min={0} max={15} step={0.05} unit="%" digits={2}
        hint="הריבית בהלוואה בנקאית היא לרוב פריים ± מרווח. כדאי לבדוק גם את העמלות." />
      <Panel>
        <Segmented label="שיטת החזר" value={method} onChange={setMethod} options={[{ value: "spitzer", label: "שפיצר · החזר קבוע" }, { value: "equal", label: "קרן שווה · יורד" }]} />
        <p className="mt-2.5 text-[12.5px] leading-relaxed text-muted">
          {method === "spitzer" ? "שפיצר: אותו החזר בכל חודש. בהתחלה רוב ההחזר הוא ריבית, ובהמשך רובו קרן." : "קרן שווה: הקרן מתחלקת שווה, ולכן ההחזר גבוה בהתחלה ויורד. בסך הכול משלמים פחות ריבית."}
        </p>
      </Panel>

      <Panel>
        <Row label="סכום ההלוואה" value={nis(amount)} />
        <Row color={C.tax} label="סך הריבית" value={nis(r.totalInterest)} />
        <Row strong label="סך הכול להחזר" value={nis(r.totalPaid)} />
      </Panel>

      <Panel>
        <h2 className="mb-2 text-[16px] font-black text-navy">קרן וריבית בכל שנה</h2>
        <YearBars rows={r.rows.map((x) => ({ year: x.year, a: x.principal, b: x.interest, total: x.balance }))} aLabel="קרן" bLabel="ריבית" totalLabel="יתרה בסוף השנה" bColor={C.tax} />
      </Panel>

      <Assumptions items={[
        "ריבית קבועה לכל התקופה, ריבית חודשית = שנתית ÷ 12. בלי הצמדה למדד ובלי עמלות.",
        "התוצאה הערכה בלבד — ההצעה בפועל נקבעת בבנק.",
      ]} />
    </div>
  );
}

/* ======================= רכיבים משותפים ======================= */

/** עמודות לפי שנה: שתי סדרות מוערמות, עם בחירה במגע/ריחוף שמציגה את הערכים */
function YearBars({ rows, aLabel, bLabel, totalLabel, aColor = C.net, bColor = C.study }: {
  rows: { year: number; a: number; b: number; total: number }[]; aLabel: string; bLabel: string; totalLabel: string; aColor?: string; bColor?: string;
}) {
  const [sel, setSel] = useState<number | null>(null);
  const max = Math.max(1, ...rows.map((r) => r.a + r.b));
  const pick = sel != null ? rows[sel] : rows[rows.length - 1];
  const W = 320, H = 150, gap = rows.length > 25 ? 1 : 2, bw = Math.max(2, (W - gap * (rows.length - 1)) / Math.max(1, rows.length));
  return (
    <div>
      <div className="mb-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[12.5px] font-bold text-ink">
        <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-[3px]" style={{ background: aColor }} />{aLabel}</span>
        <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-[3px]" style={{ background: bColor }} />{bLabel}</span>
      </div>
      {pick && (
        <div className="mb-2 rounded-2xl bg-royal/[0.05] px-3 py-2 text-[13px] text-ink" aria-live="polite">
          <b className="text-navy">שנה {pick.year}</b> · {aLabel} {nis(pick.a)} · {bLabel} {nis(pick.b)} · {totalLabel} <b className="text-navy">{nis(pick.total)}</b>
        </div>
      )}
      <svg viewBox={`0 0 ${W} ${H + 18}`} className="w-full touch-pan-y" direction="ltr" role="img" aria-label={`${aLabel} ו${bLabel} לפי שנה`} onPointerLeave={() => setSel(null)}>
        <line x1="0" x2={W} y1={H} y2={H} stroke="rgba(29,74,168,.18)" />
        {rows.map((r, i) => {
          const x = i * (bw + gap), ha = (r.a / max) * (H - 6), hb = (r.b / max) * (H - 6), on = sel === i;
          return (
            <g key={r.year} onPointerEnter={() => setSel(i)} onPointerDown={() => setSel(i)} style={{ cursor: "pointer" }}>
              <rect x={x - gap / 2} y="0" width={bw + gap} height={H} fill="transparent" />
              <rect x={x} y={H - ha} width={bw} height={Math.max(0, ha)} rx={Math.min(3, bw / 2)} fill={aColor} opacity={sel == null || on ? 1 : 0.45} />
              {hb > 0.5 && <rect x={x} y={H - ha - hb - (ha > 0 ? 2 : 0)} width={bw} height={hb} rx={Math.min(3, bw / 2)} fill={bColor} opacity={sel == null || on ? 1 : 0.45} />}
            </g>
          );
        })}
        {[0, rows.length - 1].filter((v, i, a) => a.indexOf(v) === i).map((i) => (
          <text key={i} x={i * (bw + gap) + bw / 2} y={H + 14} textAnchor={i === 0 ? "start" : "end"} fontSize="11" fill="#55637f" fontWeight="700">{`שנה ${rows[i]?.year ?? ""}`}</text>
        ))}
      </svg>
      <details className="mt-2">
        <summary className="cursor-pointer text-[13px] font-bold text-royal">טבלה לפי שנה</summary>
        <div className="mt-2 max-h-64 overflow-auto rounded-xl border border-line">
          <table className="w-full text-[12.5px]">
            <thead className="sticky top-0 bg-white text-muted"><tr><th className="p-2 text-right">שנה</th><th className="p-2 text-right">{aLabel}</th><th className="p-2 text-right">{bLabel}</th><th className="p-2 text-right">{totalLabel}</th></tr></thead>
            <tbody>{rows.map((r) => <tr key={r.year} className="border-t border-line"><td className="p-2">{r.year}</td><td className="tabular p-2">{nis(r.a)}</td><td className="tabular p-2">{nis(r.b)}</td><td className="tabular p-2 font-bold">{nis(r.total)}</td></tr>)}</tbody>
          </table>
        </div>
      </details>
    </div>
  );
}

function Assumptions({ items }: { items: string[] }) {
  return (
    <details className="rounded-[22px] border border-line bg-white/70 px-4 py-3 text-[12.5px] leading-relaxed text-muted">
      <summary className="cursor-pointer text-[13.5px] font-black text-navy">איך מחושב?</summary>
      <ul className="mt-2 list-disc space-y-1 pr-4">{items.map((t) => <li key={t}>{t}</li>)}</ul>
    </details>
  );
}

/** טבלת מדרגות מס 2026 — כמה מהשכר נופל בכל מדרגה וכמה מס עליו; המדרגה השולית מודגשת */
function BracketsTable({ gross, benefit = 0 }: { gross: number; benefit?: number }) {
  let prev = 0;
  const rows = TAX_2026.brackets.map((b) => {
    const from = prev, inB = Math.max(0, Math.min(gross, b.upTo) - from);
    prev = b.upTo;
    return { from, to: b.upTo, rate: b.rate, inB, tax: inB * b.rate, current: gross > from && gross <= b.upTo };
  });
  const sur = Math.max(0, gross - TAX_2026.surtaxFrom);
  const total = rows.reduce((s, r) => s + r.tax, 0) + sur * TAX_2026.surtaxRate;
  const range = (from: number, to: number) => (to === Infinity ? `מעל ${nis(from)}` : from === 0 ? `עד ${nis(to)}` : `${nis(from + 1)} – ${nis(to)}`);
  return (
    <Panel>
      <h2 className="text-[16px] font-black text-navy">מדרגות מס הכנסה 2026</h2>
      <p className="mb-2 mt-0.5 text-[12.5px] text-muted">לחודש · כל מדרגה ממוסה רק על החלק של השכר שנמצא בתוכה{benefit > 0 ? ` · ההכנסה החייבת כוללת שווי ${nis(benefit)}` : ""}</p>
      <div className="overflow-hidden rounded-2xl border border-line">
        <table className="w-full text-[13px]">
          <thead className="bg-royal/[0.05] text-[12px] text-muted">
            <tr><th className="p-2 text-right font-bold">הכנסה חודשית</th><th className="p-2 text-center font-bold">שיעור</th><th className="p-2 text-left font-bold">המס שלך</th></tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.rate} className={`border-t border-line ${r.current ? "bg-gold-soft/70" : r.inB ? "" : "text-muted/70"}`}>
                <td className="p-2">
                  <span className="tabular block font-bold">{range(r.from, r.to)}</span>
                  {r.current && <span className="block text-[11px] font-black text-[#9a6b00]">◀ המדרגה השולית שלך</span>}
                </td>
                <td className="p-2 text-center"><span className={`tabular inline-block min-w-[46px] rounded-full px-2 py-0.5 text-[12.5px] font-black ${r.inB ? "bg-royal text-white" : "bg-royal/[0.07] text-muted"}`}>{Math.round(r.rate * 100)}%</span></td>
                <td className="tabular p-2 text-left font-bold" dir="ltr">{r.inB ? nis(r.tax) : "—"}</td>
              </tr>
            ))}
            <tr className={`border-t border-line ${sur ? "" : "text-muted/70"}`}>
              <td className="p-2"><span className="tabular block font-bold">מס יסף · מעל {nis(TAX_2026.surtaxFrom)}</span></td>
              <td className="p-2 text-center"><span className={`tabular inline-block min-w-[46px] rounded-full px-2 py-0.5 text-[12.5px] font-black ${sur ? "bg-royal text-white" : "bg-royal/[0.07] text-muted"}`} dir="ltr">+3%</span></td>
              <td className="tabular p-2 text-left font-bold" dir="ltr">{sur ? nis(sur * TAX_2026.surtaxRate) : "—"}</td>
            </tr>
            <tr className="border-t-2 border-royal/20 bg-royal/[0.04]">
              <td className="p-2 font-black text-navy" colSpan={2}>סך המס לפני נקודות זיכוי</td>
              <td className="tabular p-2 text-left font-black text-navy" dir="ltr">{nis(total)}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </Panel>
  );
}

/** התמונה המלאה: לאן הולך כל שקל שהמעסיק מוציא — נטו לחשבון, מיסים, וחיסכון לטובתך */
function FullPicture({ net, taxes, savings, cost }: { net: number; taxes: number; savings: number; cost: number }) {
  const t = Math.max(1, cost);
  const parts = [
    { key: "net", label: "נטו לחשבון הבנק", value: net, color: C.net },
    { key: "save", label: "חיסכון לטובתך (פנסיה, פיצויים, השתלמות)", value: savings, color: C.pension },
    { key: "tax", label: "מסים (מס הכנסה, ביטוח לאומי ובריאות — עובד ומעסיק)", value: taxes, color: C.tax },
  ];
  return (
    <Panel>
      <h2 className="text-[16px] font-black text-navy">התמונה המלאה</h2>
      <p className="mb-3 mt-0.5 text-[12.5px] text-muted">מכל {nis(cost)} שהמעסיק מוציא עליך בחודש:</p>
      <div className="flex h-5 gap-[2px] overflow-hidden rounded-full" role="img" aria-label={parts.map((p) => `${p.label} ${nis(p.value)}`).join(", ")}>
        {parts.map((p) => <span key={p.key} className="h-full first:rounded-r-full last:rounded-l-full" style={{ width: `${(p.value / t) * 100}%`, background: p.color }} />)}
      </div>
      <div className="mt-2">
        {parts.map((p) => <Row key={p.key} color={p.color} label={p.label} value={`${nis(p.value)} · ${pct(p.value / t, 0)}`} />)}
      </div>
      <p className="mt-1 text-[12px] leading-relaxed text-muted">יחד עם החיסכון, השווי האמיתי של השכר שלך הוא {nis(net + savings)} בחודש.</p>
    </Panel>
  );
}
