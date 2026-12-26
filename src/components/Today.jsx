import React from "react";
import { TrendingUp, TrendingDown, Check } from "lucide-react";
import { C, FONT_NUM, FONT_MONO, Card, Bar, Empty, alpha, useCountUp } from "./ui.jsx";
import { round } from "../lib/calc.js";
import { t } from "../lib/i18n.js";
import { wOut, wUnit, paceOut, paceUnit } from "../lib/units.js";
import { daysBetween } from "../lib/sessions.js";
import { WaterCard, WeekCard } from "./DayViews.jsx";
import { TodayWorkout } from "./Workouts.jsx";

export default function Today({ profile, targets, eaten, burned, proteinEaten, carbsEaten, fatEaten, fiberEaten, setTab, session = null, today, week = null, streak = 0, maxStreak, openDay, extras, setWater, routines, openWorkout }) {
  if (!profile || !targets) {
    return <Empty title={t("today.empty.title")} body={t("today.empty.body")}
      cta={t("today.empty.cta")} onClick={() => setTab("setup")} />;
  }
  const bulk = targets.mode === "bulk";
  const allowance = targets.budget + Math.round(burned);
  const remaining = allowance - Math.round(eaten);

  let color, subtitle;
  if (bulk) {
    if (eaten >= allowance * 0.95 && eaten <= allowance * 1.1) color = C.good;
    else if (eaten > allowance * 1.1) color = C.warn;
    else color = C.teal;
    subtitle = remaining > 0 ? t("today.sub.bulkToHit", { n: allowance }) : t("today.sub.bulkOver", { n: allowance });
  } else {
    const used = eaten / allowance;
    color = remaining < 0 ? C.over : used > 0.85 ? C.warn : C.good;
    subtitle = remaining >= 0 ? t("today.sub.cutLeft", { n: allowance }) : t("today.sub.cutOver", { n: allowance });
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      <Dial frac={Math.min(1, eaten / allowance)} remaining={remaining} subtitle={subtitle} color={color}
        sum={[[targets.budget, t(bulk ? "today.eq.target" : "today.eq.budget")], ["+", round(burned), t("today.eq.burned")], ["−", round(eaten), t("today.eq.eaten")]]} />
      <Fuel protein={round(proteinEaten)} proteinTarget={targets.proteinTarget} carbs={round(carbsEaten)} fat={round(fatEaten)} fiber={round(fiberEaten)} />
      {routines && <TodayWorkout {...{ routines, today, open: openWorkout }} />}
      {extras?.available && <WaterCard ml={extras.waterMl} setMl={setWater} />}
      {week && week.loggedDays > 0 && <WeekCard {...{ week, streak, maxStreak, budget: targets.budget, bulk, today, openDay }} />}
      <Journey {...{ profile, targets, session, today, bulk }} />
    </div>
  );
}

/* The dial: a half-circle of ticks, like the face of a scale, that light up as the
   day's calories are used. The number in the middle is what's left (or still to eat
   on a bulk); the line underneath shows the sum it comes from. */
const TICKS = 61, CX = 150, CY = 150;
const polar = (f, r) => { const a = Math.PI * (1 - f); return [CX + r * Math.cos(a), CY - r * Math.sin(a)]; };

function Dial({ frac, remaining, subtitle, color, sum }) {
  const shown = useCountUp(remaining);
  const lit = frac <= 0 ? 0 : Math.max(1, Math.round(frac * (TICKS - 1)) + 1);
  const [hx, hy] = polar(frac, 127);
  return (
    <Card pad={0} glow={color}>
      <div style={{ position: "relative", padding: "18px 14px 0" }}>
        <svg viewBox="0 0 300 160" style={{ width: "100%", display: "block" }} role="img" aria-label={`${remaining} ${subtitle}`}>
          {Array.from({ length: TICKS }, (_, i) => {
            const f = i / (TICKS - 1), major = i % 15 === 0, on = i < lit;
            const [x1, y1] = polar(f, major ? 104 : 110), [x2, y2] = polar(f, 122);
            return <line key={i} className={on ? "fc-tick fc-tick-on" : "fc-tick"} style={{ "--i": i }}
              x1={x1} y1={y1} x2={x2} y2={y2} strokeWidth={major ? 3 : 2.2} strokeLinecap="round"
              stroke={on ? color : "rgba(255,255,255,0.11)"} opacity={on ? 0.5 + 0.5 * (i / Math.max(1, lit - 1)) : 1} />;
          })}
          {frac > 0 && (
            <g className="fc-head">
              <circle className="fc-halo" cx={hx} cy={hy} r="5" fill={color} />
              <circle cx={hx} cy={hy} r="4.5" fill="#fff" stroke={color} strokeWidth="2.5" />
            </g>
          )}
        </svg>
        <div style={{ position: "absolute", left: 0, right: 0, bottom: 2, textAlign: "center", pointerEvents: "none" }}>
          <div style={{ fontFamily: FONT_NUM, fontWeight: 700, fontSize: 76, lineHeight: 0.95, letterSpacing: "-0.01em", color,
            textShadow: `0 0 34px ${alpha(color, 0.45)}`, fontVariantNumeric: "tabular-nums" }}>{shown}</div>
          <div style={{ fontSize: 13, color: C.muted, marginTop: 4 }}>{subtitle}</div>
        </div>
      </div>
      <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "center", gap: 12, padding: "16px 12px 16px", marginTop: 14,
        borderTop: `1px solid ${C.border}` }}>
        {sum.map((part, i) => {
          const [op, value, label] = part.length === 3 ? part : [null, part[0], part[1]];
          return (
            <React.Fragment key={i}>
              {op && <span style={{ fontFamily: FONT_NUM, fontSize: 22, fontWeight: 500, color: C.faint, lineHeight: 1.1 }}>{op}</span>}
              <span style={{ textAlign: "center", minWidth: 62 }}>
                <span style={{ display: "block", fontFamily: FONT_NUM, fontSize: 24, fontWeight: 600, lineHeight: 1.05, color: C.text }}>{value}</span>
                <span style={{ display: "block", fontSize: 11.5, color: C.muted, marginTop: 2 }}>{label}</span>
              </span>
            </React.Fragment>
          );
        })}
      </div>
    </Card>
  );
}

/* Protein against its target, then where the day's calories came from. */
function Fuel({ protein, proteinTarget, carbs, fat, fiber }) {
  const g = t("u.g");
  const hit = proteinTarget > 0 && protein >= proteinTarget;
  const parts = [[t("macro.protein"), protein, protein * 4, C.protein], [t("macro.carbs"), carbs, carbs * 4, C.warn], [t("macro.fat"), fat, fat * 9, C.teal]];
  const total = parts.reduce((s, p) => s + p[2], 0);
  return (
    <Card>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 8 }}>
        <span style={{ fontSize: 13.5, color: C.text, fontWeight: 600 }}>{t("macro.protein")}</span>
        <span style={{ fontFamily: FONT_NUM, fontSize: 22, fontWeight: 600, color: C.text }}>
          {protein}<span style={{ color: C.faint, fontWeight: 500 }}> / {proteinTarget} {g}</span>
        </span>
      </div>
      <Bar pct={protein / (proteinTarget || 1)} color={hit ? C.good : C.protein} />
      {hit && (
        <div className="fc-pop" style={{ display: "flex", alignItems: "center", gap: 5, fontSize: 12, color: C.good, marginTop: 7 }}>
          <Check size={13} /> {t("today.proteinHit")}
        </div>
      )}

      <div style={{ fontSize: 12, color: C.muted, margin: "16px 0 8px" }}>{t("today.split")}</div>
      {total > 0 ? (
        <>
          <div style={{ display: "flex", gap: 3, height: 12 }}>
            {parts.filter((p) => p[2] > 0).map(([label, , kcal, c]) => (
              <div key={label} className="fc-bar-fill" title={label} style={{ flex: kcal, minWidth: 6, borderRadius: 6, background: c }} />
            ))}
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "6px 14px", marginTop: 10 }}>
            {parts.map(([label, grams, , c]) => (
              <span key={label} style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12.5, color: C.muted }}>
                <span style={{ width: 8, height: 8, borderRadius: 3, background: c }} />{label}
                <b style={{ fontFamily: FONT_MONO, fontWeight: 600, color: C.text }}>{grams} {g}</b>
              </span>
            ))}
            <span style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12.5, color: C.muted }}>
              <span style={{ width: 8, height: 8, borderRadius: 3, border: `1.5px solid ${C.good}` }} />{t("macro.fiber")}
              <b style={{ fontFamily: FONT_MONO, fontWeight: 600, color: C.text }}>{fiber} {g}</b>
            </span>
          </div>
        </>
      ) : (
        <>
          <div style={{ height: 12, borderRadius: 6, background: "rgba(255,255,255,0.07)" }} />
          <div style={{ fontSize: 12, color: C.faint, marginTop: 8, lineHeight: 1.5 }}>{t("today.splitEmpty")}</div>
        </>
      )}
    </Card>
  );
}

/* The road from the session's start weight to the goal, with today's weight on it,
   plus how fast the plan is moving. */
function Journey({ profile, targets, session, today, bulk }) {
  const wu = wUnit(), pu = paceUnit();
  const paceP = { pace: paceOut(targets.paceLbWk), delta: wOut(targets.lbsDelta), days: targets.days, wu, pu };
  const capP = { req: paceOut(targets.requestedPaceLbWk), cap: paceOut(targets.cappedPaceLbWk), wu, pu };
  const start = session?.startWeight ?? profile.startWeight ?? profile.currentWeight;
  const goal = profile.goalWeight, now = targets.liveWeight;
  const span = goal - start;
  const prog = span === 0 ? 1 : Math.max(0, Math.min(1, (now - start) / span));
  const tone = bulk ? C.warn : C.good;
  const dayN = session && today ? daysBetween(session.startDate, today) + 1 : null;
  const dayTotal = session && profile.goalDate >= session.startDate ? daysBetween(session.startDate, profile.goalDate) + 1 : null;

  return (
    <Card>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 36 }}>
        <span style={{ display: "inline-flex", alignItems: "center", gap: 7, fontSize: 13.5, fontWeight: 600, color: C.text }}>
          {bulk ? <TrendingUp size={16} color={tone} /> : <TrendingDown size={16} color={tone} />}
          {dayN && dayTotal && dayN <= dayTotal ? t("today.day", { n: dayN, total: dayTotal }) : t("today.daysLeft", { n: targets.days })}
        </span>
        {dayN && dayTotal && dayN <= dayTotal && <span style={{ fontSize: 12, color: C.muted }}>{t("today.daysLeft", { n: targets.days })}</span>}
      </div>

      <div style={{ position: "relative", height: 10, borderRadius: 10, background: "rgba(255,255,255,0.07)" }}>
        <div className="fc-bar-fill" style={{ width: `${prog * 100}%`, height: "100%", borderRadius: 10,
          background: `linear-gradient(90deg, ${alpha(tone, 0.5)}, ${tone})`, boxShadow: `0 0 14px ${alpha(tone, 0.5)}` }} />
        <div style={{ position: "absolute", top: "50%", left: `${prog * 100}%`, transform: "translate(-50%, -50%)" }}>
          <div style={{ width: 16, height: 16, borderRadius: "50%", background: "#fff", border: `3px solid ${tone}`, boxShadow: `0 0 0 4px ${alpha(tone, 0.2)}` }} />
          <div style={{ position: "absolute", bottom: 22, left: "50%", transform: `translateX(${prog < 0.14 ? "-22%" : prog > 0.86 ? "-78%" : "-50%"})`, whiteSpace: "nowrap",
            fontFamily: FONT_NUM, fontSize: 17, fontWeight: 600, color: C.text }}>
            {wOut(now)} <span style={{ fontFamily: FONT_MONO, fontSize: 11.5, fontWeight: 500, color: C.muted }}>{wu} · {t("today.now")}</span>
          </div>
        </div>
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", marginTop: 8, fontSize: 12, color: C.muted }}>
        <span>{t("stat.start")} <b style={{ fontFamily: FONT_MONO, fontWeight: 600, color: C.text }}>{wOut(start)}</b></span>
        <span>{t("stat.goal")} <b style={{ fontFamily: FONT_MONO, fontWeight: 600, color: tone }}>{wOut(goal)}</b></span>
      </div>

      <div style={{ fontFamily: FONT_MONO, fontSize: 14, fontWeight: 500, color: C.text, marginTop: 16 }}>
        {t(bulk ? "today.paceBulk" : "today.paceCut", paceP)}
      </div>
      <div style={{ fontSize: 12.5, color: C.muted, lineHeight: 1.5, marginTop: 4 }}>
        {t(bulk ? "today.maintSurplus" : "today.maintDeficit", { tdee: targets.tdee, adj: targets.adjust })}{targets.measured ? " " + t("today.measured") : ""}
      </div>
      {targets.adapted && (
        <div style={{ fontSize: 11.5, color: C.faint, marginTop: 4, lineHeight: 1.5 }}>
          {t("today.adapted", { w: wOut(targets.liveWeight), wu })}
        </div>
      )}
      {targets.aggressive && (
        <div style={{ marginTop: 12, padding: "9px 11px", borderRadius: 12, background: "rgba(240,181,69,0.11)",
          border: "1px solid rgba(240,181,69,0.28)", fontSize: 12.5, color: "#F3D288", lineHeight: 1.5 }}>
          {targets.override
            ? t(bulk ? "today.ackBulk" : "today.ackCut")
            : t(bulk ? "today.capBulk" : "today.capCut", capP)}
        </div>
      )}
    </Card>
  );
}
