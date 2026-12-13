"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { login, verifyMfa, ApiError } from "@/lib/api";
import { landingFor } from "@/lib/landing";
import { PasswordField } from "@/components/PasswordField";
import { SECURITY, signInAlertTitle } from "@pmp/format";
import { Icon } from "@/components/Icon";
import { AlertDialog, type Alert } from "@/components/AlertDialog";

const REASONS: Record<string, string> = {
  expired: "Your session expired. Please sign in again.",
  signed_out: "You have been signed out.",
  password_changed: "Password changed — sign in with your new password.",
  required: "Please sign in to continue.",
};

/** Staff sign-in. There is no signup: DXG accounts are created by an admin. */
export function LoginForm({ next, reason }: { next: string; reason: string | null }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [alert, setAlert] = useState<(Alert & { field: "email" | "password" | "code" }) | null>(null);
  const [step, setStep] = useState<"password" | "code">("password");
  const [code, setCode] = useState("");
  const [speakerSite, setSpeakerSite] = useState<string | null>(null);
  const form = useRef<HTMLFormElement>(null);

  // Six digits is a whole code, so it goes in without a click. A backup code is longer and
  // still waits for Verify. Keyed on the code alone: a refused code is cleared below, so
  // the same six digits cannot send themselves twice.
  useEffect(() => {
    if (step === "code" && /^\d{6}$/.test(code.replace(/\s/g, ""))) form.current?.requestSubmit();
  }, [code, step]);

  // The code field replaces the password form in place, so focus has to be put there:
  // the field it was in is gone, and the digits would otherwise be typed into nothing.
  useEffect(() => {
    if (step === "code") document.getElementById("code")?.focus();
  }, [step]);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setAlert(null);
    try {
      if (step === "password") {
        const result = await login(email, password);
        if (result.step === "mfa_required") {
          setStep("code");
          setBusy(false);
          return;
        }
        // A speaker's sign-in (D-148) opened a session on the speaker site, not this one.
        if (result.principal.account_kind === "speaker") {
          setSpeakerSite(result.speaker_site ?? null);
          setBusy(false);
          return;
        }
        router.replace(landingFor(result.principal, next));
      } else {
        const result = await verifyMfa(code);
        router.replace(landingFor(result.principal, next));
      }
      router.refresh();
    } catch (caught) {
      const field = step === "code" ? "code" : caught instanceof ApiError && caught.detail?.field === "email" ? "email" : "password";
      setAlert({
        title: signInAlertTitle(caught instanceof ApiError ? caught.code : undefined, caught instanceof ApiError ? caught.detail?.reason : undefined),
        message: caught instanceof ApiError ? caught.message : "Could not sign in. Please try again.",
        field,
      });
      if (field === "code") setCode("");
      if (field === "password") setPassword("");
      setBusy(false);
    }
  }

  return (
    <div className="login">
      <AlertDialog
        alert={alert}
        onClose={() => {
          const field = alert?.field;
          setAlert(null);
          // Back to the field that needs fixing, with an email selected so it can be retyped.
          requestAnimationFrame(() => {
            const input = field ? document.getElementById(field) : null;
            if (input instanceof HTMLInputElement) {
              input.focus();
              input.select();
            }
          });
        }}
      />
      <form ref={form} className="box" onSubmit={submit}>
        <b>DXG·PM</b>
        <div style={{ fontSize: 13, margin: "4px 0 18px" }}>
          Presentation Management Platform · Staff access
        </div>

        {reason && REASONS[reason] && (
          <div className="note" style={{ color: "var(--blue)", marginBottom: 12 }}>
            {REASONS[reason]}
          </div>
        )}
        {speakerSite && (
          <div className="note" style={{ color: "var(--blue)", marginBottom: 12 }} role="status">
            That is a speaker sign-in. Speakers manage their presentations on the speaker site:{" "}
            <a href={speakerSite}>{speakerSite}</a>
          </div>
        )}

        {step === "code" ? (
          <>
            {/* A26: one set of security words, and a way out for a lost phone. */}
            <div className="field">
              <label htmlFor="code">{SECURITY.code}</label>
              <input
                id="code"
                className="mono"
                inputMode="text"
                autoComplete="one-time-code"
                autoFocus
                required
                style={{ letterSpacing: "0.2em" }}
                value={code}
                onChange={(event) => setCode(event.target.value)}
                placeholder="000000"
              />
              <div className="note" style={{ marginTop: 6, color: "var(--dim)" }}>
                {SECURITY.lostPhone}
              </div>
            </div>
            <button
              className="btn pri"
              style={{ width: "100%", padding: 9 }}
              disabled={busy}
              type="submit"
            >
              <Icon name="check" />
              {busy ? "Checking…" : "Verify"}
            </button>
            <div style={{ textAlign: "center", fontSize: 12.5, color: "var(--dim)", marginTop: 12 }}>
              <button
                type="button"
                style={{ background: "none", border: "none", color: "var(--blue)", fontSize: 12.5 }}
                onClick={() => {
                  setStep("password");
                  setCode("");
                  setAlert(null);
                }}
              >
                Start again
              </button>
            </div>
          </>
        ) : (
          <>
        <div className="field">
          <label htmlFor="email">Work email</label>
          <input
            id="email"
            type="email"
            autoComplete="username"
            autoFocus
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
        </div>
        <PasswordField id="password" label="Password" value={password} onChange={setPassword} autoComplete="current-password" />

        <button className="btn pri" style={{ width: "100%", padding: 9 }} disabled={busy} type="submit">
          <Icon name="login" />
          {busy ? "Signing in…" : "Sign in"}
        </button>

        <div style={{ textAlign: "center", fontSize: 12.5, marginTop: 12 }}>
          <a href="/forgot-password" style={{ color: "var(--blue)" }}>
            Forgotten your password?
          </a>
        </div>
        <div style={{ textAlign: "center", fontSize: 12.5, color: "var(--dim)", marginTop: 8 }}>
          Accounts are created by DXG — there is no signup.
        </div>
          </>
        )}
      </form>
    </div>
  );
}
