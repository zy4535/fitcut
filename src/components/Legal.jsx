import React, { useState } from "react";
import { X } from "lucide-react";
import { C, FONT_DISPLAY, Card, Toggle } from "./ui.jsx";

// ─── Edit these before going public ─────────────────────────────────────────
// NOTE: these documents are a solid plain-language starting point written to
// match how FitCut actually works, but they are NOT legal advice. If you take
// this app truly public (especially outside the US), have a professional
// review them.
export const CONTACT_EMAIL = "jeffzongxiyang@gmail.com";   // ← change to a real address you check
const LAST_UPDATED = "July 2, 2026";
// ────────────────────────────────────────────────────────────────────────────

export default function Legal({ open, initialTab = "privacy", onClose }) {
  const [tab, setTab] = useState(initialTab);
  if (!open) return null;
  return (
    <div style={overlay}>
      <div style={{ width: "100%", maxWidth: 480, maxHeight: "100%", display: "flex", flexDirection: "column", padding: 16 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
          <span style={{ color: C.text, fontFamily: FONT_DISPLAY, fontWeight: 700, fontSize: 16 }}>About your data</span>
          <button onClick={onClose} aria-label="Close" style={{ background: "transparent", border: "none", color: C.text, cursor: "pointer", display: "flex" }}><X size={22} /></button>
        </div>
        <div style={{ marginBottom: 12 }}>
          <Toggle value={tab} onChange={setTab} options={[["privacy", "Privacy Policy"], ["terms", "Terms of Use"]]} />
        </div>
        <div style={{ overflowY: "auto", flex: 1 }}>
          <Card pad={18}>
            {tab === "privacy" ? <Privacy /> : <Terms />}
          </Card>
        </div>
      </div>
    </div>
  );
}

function Privacy() {
  return (
    <div>
      <H>Privacy Policy</H>
      <Meta>Last updated {LAST_UPDATED}</Meta>

      <H2>What FitCut collects</H2>
      <P>To do its job, FitCut stores the information you give it: your email address and password (for your account), your profile (age, sex, height, weight, activity level, goal, time zone), and the entries you log — weigh-ins, foods, and cardio sessions. That's it. There are no ads, no trackers, and no analytics scripts.</P>

      <H2>Where it lives</H2>
      <P>Your data is stored in a Supabase database (hosted on cloud infrastructure in the United States) and is only readable by your own account — every record is locked to your user ID at the database level. The app itself is served by Vercel. Your login session is kept on your device so you stay signed in.</P>

      <H2>Meal photos</H2>
      <P>If you use the photo estimate feature, your photo is sent to Google's Gemini API to produce a calorie estimate, then discarded. FitCut never stores your photos — not in the database, not on the server, not anywhere. Google processes the image under its own terms, and on Google's free API tier, submitted content may be used by Google to improve its services. If you're not comfortable with that, simply don't use the photo feature; everything else works without it.</P>

      <H2>Food search</H2>
      <P>When you search for a food or scan a barcode, your search term or the barcode number is sent to the USDA FoodData Central and Open Food Facts databases to look up nutrition facts. No account information is sent with these lookups.</P>

      <H2>What FitCut never does</H2>
      <P>Your data is never sold, shared with advertisers, or used for anything other than showing you your own tracking. There is no third-party analytics and no marketing email.</P>

      <H2>Your data, your call</H2>
      <P>From the Goal tab you can export everything FitCut has about you as a file, or permanently delete your account and all of its data. Deletion is immediate and cannot be undone.</P>

      <H2>Age</H2>
      <P>FitCut is not intended for children under 13, and calorie restriction is generally not appropriate for minors — if you're under 18, talk to a parent and a doctor before using a calorie tracker.</P>

      <H2>Questions</H2>
      <P>Email {CONTACT_EMAIL} about anything privacy-related, including data requests.</P>
    </div>
  );
}

function Terms() {
  return (
    <div>
      <H>Terms of Use</H>
      <Meta>Last updated {LAST_UPDATED}</Meta>

      <H2>What FitCut is</H2>
      <P>FitCut is a personal calorie, macro, and cardio tracker. It estimates calorie targets using standard published formulas (Mifflin–St Jeor for metabolism, ACSM equations for treadmill cardio) and nutrition data from public databases. Estimates are just that — estimates. Nutrition databases contain errors, portion sizes vary, and photo estimates are rough guesses you should adjust.</P>

      <H2>Not medical advice</H2>
      <P>FitCut is not a medical device and does not provide medical, nutrition, or health advice. Calorie targets it shows are generic calculations, not recommendations tailored to your health. Before starting a weight-loss or weight-gain plan — especially an aggressive one — talk to a doctor or registered dietitian. Stop and seek professional help if tracking food starts to feel compulsive or distressing; tools like this aren't appropriate for everyone, and they are not suitable for anyone with a history of disordered eating.</P>

      <H2>Your account</H2>
      <P>You're responsible for keeping your login credentials safe and for what happens under your account. Use FitCut only for lawful, personal purposes, and don't attempt to access other users' data or disrupt the service.</P>

      <H2>No warranty</H2>
      <P>FitCut is provided "as is," free of charge, without warranties of any kind. To the maximum extent permitted by law, its operator is not liable for any damages arising from your use of the app, including decisions you make based on its numbers.</P>

      <H2>Changes and termination</H2>
      <P>The app may change or shut down at any time. These terms may be updated; the date above reflects the latest revision. Continuing to use FitCut after a change means you accept the updated terms.</P>

      <H2>Contact</H2>
      <P>Questions about these terms: {CONTACT_EMAIL}.</P>
    </div>
  );
}

const H = ({ children }) => <div style={{ fontFamily: FONT_DISPLAY, fontWeight: 700, fontSize: 18, color: C.text, marginBottom: 2 }}>{children}</div>;
const Meta = ({ children }) => <div style={{ fontSize: 11, color: C.faint, marginBottom: 14 }}>{children}</div>;
const H2 = ({ children }) => <div style={{ fontFamily: FONT_DISPLAY, fontWeight: 600, fontSize: 13.5, color: C.teal, margin: "14px 0 4px" }}>{children}</div>;
const P = ({ children }) => <div style={{ fontSize: 13, color: C.muted, lineHeight: 1.65 }}>{children}</div>;

const overlay = { position: "fixed", inset: 0, zIndex: 60, background: "rgba(8,11,15,0.96)", display: "flex", alignItems: "center", justifyContent: "center" };
