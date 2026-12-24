"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { Eye, EyeOff, LogIn, ShieldCheck } from "lucide-react";
import { loginAction } from "@/app/admin/actions";

type LoginState = { status: "idle" | "error"; message?: string };
const INITIAL: LoginState = { status: "idle" };

export function LoginForm({ next, configured }: { next: string; configured: boolean }) {
  const [state, formAction, pending] = useActionState(loginAction, INITIAL);
  const [email, setEmail] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const errorRef = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    if (state.status === "error") errorRef.current?.focus();
  }, [state]);

  return (
    <form action={formAction} className="ad-auth-form" noValidate>
      <input type="hidden" name="next" value={next} />

      {state.status === "error" && state.message ? (
        <p ref={errorRef} id="admin-login-error" role="alert" tabIndex={-1} className="ad-alert">
          <ShieldCheck aria-hidden="true" />
          <span>{state.message}</span>
        </p>
      ) : null}

      <div className="ad-field">
        <label htmlFor="admin-email" className="ad-label">
          Email address
        </label>
        <input
          id="admin-email"
          name="email"
          type="email"
          inputMode="email"
          autoComplete="username"
          autoFocus
          required
          maxLength={254}
          spellCheck={false}
          placeholder="you@example.com"
          className="ad-input"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          aria-invalid={state.status === "error" ? true : undefined}
          aria-describedby={state.status === "error" ? "admin-login-error" : undefined}
        />
      </div>

      <div className="ad-field">
        <label htmlFor="admin-password" className="ad-label">
          Password
        </label>
        <div className="ad-password-wrap">
          <input
            id="admin-password"
            name="password"
            type={showPassword ? "text" : "password"}
            autoComplete="current-password"
            required
            maxLength={200}
            placeholder="Enter your password"
            className="ad-input"
            aria-invalid={state.status === "error" ? true : undefined}
            aria-describedby={state.status === "error" ? "admin-login-error" : undefined}
          />
          <button
            type="button"
            className="ad-password-toggle"
            aria-label={showPassword ? "Hide password" : "Show password"}
            aria-pressed={showPassword}
            onClick={() => setShowPassword((value) => !value)}
          >
            {showPassword ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
          </button>
        </div>
      </div>

      <button type="submit" className="ad-btn ad-btn--primary" disabled={pending} aria-busy={pending}>
        <LogIn aria-hidden="true" />
        <span>{pending ? "Signing in…" : "Sign in"}</span>
      </button>

      {!configured ? (
        <p className="ad-setup-note">
          Admin sign-in is not configured on this server yet. Set{" "}
          <code>MONGODB_URI</code> and <code>ADMIN_PASSWORD_HASH</code>, or run{" "}
          <code>npm run admin:provision</code> once to create the admin account.
        </p>
      ) : null}
    </form>
  );
}
