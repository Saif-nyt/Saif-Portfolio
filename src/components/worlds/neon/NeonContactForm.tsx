"use client";

import { useActionState, useEffect, useMemo, useRef, useState } from "react";
import { ArrowUpRight, Check, LoaderCircle, Send, ShieldCheck } from "lucide-react";
import { submitInquiry } from "@/app/contact/actions";
import type { ContactFormState } from "@/lib/contact";
import { SITE } from "@/lib/site";

const INITIAL: ContactFormState = { status: "idle", message: "" };

function fieldDescription(id: string, error?: string, required?: boolean) {
  return {
    "aria-invalid": error ? true : undefined,
    "aria-describedby": error ? `neon-${id}-error` : undefined,
    "aria-required": required || undefined,
  };
}

function FieldError({ id, error }: { id: string; error?: string }) {
  if (!error) return null;
  return (
    <p id={`neon-${id}-error`} role="alert" className="neon-field-error">
      {error}
    </p>
  );
}

function NeonContactPanel({
  autoFocus,
  onReset,
}: {
  autoFocus: boolean;
  onReset: () => void;
}) {
  const [state, formAction, pending] = useActionState(submitInquiry, INITIAL);
  const startedAtRef = useRef<HTMLInputElement>(null);
  const statusRef = useRef<HTMLDivElement>(null);
  const values = state.values ?? {};
  const errors = useMemo(() => state.fieldErrors ?? {}, [state.fieldErrors]);
  const subjectError = errors.service
    ? errors.service.includes("choose the service")
      ? "Please enter a subject for your inquiry."
      : errors.service
    : undefined;
  const showStatus = state.status === "error" || state.status === "unconfigured";
  const showSuccess = state.status === "success";
  const showFallback =
    state.status === "unconfigured" || (state.status === "error" && !state.fieldErrors);

  useEffect(() => {
    if (startedAtRef.current) {
      startedAtRef.current.value = String(Date.now());
    }
  }, []);

  useEffect(() => {
    if (autoFocus) {
      document.getElementById("neon-contact-title")?.focus();
      return;
    }
    const firstError = Object.keys(errors)[0];
    if (firstError) {
      const map: Record<string, string> = {
        name: "neon-name",
        email: "neon-email",
        service: "neon-subject",
        description: "neon-message",
      };
      document.getElementById(map[firstError] ?? `neon-${firstError}`)?.focus();
      return;
    }
    if (showStatus || showSuccess) statusRef.current?.focus();
  }, [state, autoFocus, showStatus, showSuccess, errors]);

  return (
    <div className="neon-contact-panel">
      <div className="neon-terminal-kicker">
        <span className="neon-terminal-dot" aria-hidden="true" />
        Secure uplink · transmitted to admin inbox
      </div>
      <h3 id="neon-contact-title" tabIndex={-1} className="neon-contact-heading">
        Open a channel
      </h3>
      <p className="neon-contact-lead">
        Share the signal — scope, constraints and timing. The message is stored through the
        portfolio&apos;s existing contact system and reviewed personally.
      </p>

      {showStatus ? (
        <div
          ref={statusRef}
          id="neon-contact-status"
          role={state.status === "error" ? "alert" : "status"}
          tabIndex={-1}
          className="neon-form-status"
        >
          <p>{state.message}</p>
          {showFallback ? (
            <div className="neon-form-fallbacks">
              <a href={`mailto:${SITE.email}`}>{SITE.email}</a>
              <a href={SITE.whatsappUrl} target="_blank" rel="noopener noreferrer">
                Chat on WhatsApp <ArrowUpRight aria-hidden="true" />
              </a>
            </div>
          ) : null}
        </div>
      ) : null}

      {showSuccess ? (
        <div
          ref={statusRef}
          id="neon-contact-status"
          role="status"
          tabIndex={-1}
          className="neon-form-success"
        >
          <span className="neon-form-success-icon" aria-hidden="true">
            <Check />
          </span>
          <p>{state.message}</p>
          <button type="button" className="neon-btn neon-btn--ghost" onClick={onReset}>
            Send another message
          </button>
        </div>
      ) : (
        <form action={formAction} noValidate className="neon-contact-form">
          <input type="hidden" name="company" defaultValue="" />
          <input type="hidden" name="budget" defaultValue="" />
          <input type="hidden" name="timeline" defaultValue="" />
          <input ref={startedAtRef} type="hidden" name="startedAt" defaultValue="" />
          <input type="hidden" name="sourcePath" value="/neon" />

          <div className="neon-form-grid">
            <div className="neon-field">
              <label htmlFor="neon-name">
                Name <span aria-hidden="true">*</span>
              </label>
              <input
                id="neon-name"
                name="name"
                type="text"
                autoComplete="name"
                maxLength={120}
                required
                defaultValue={values.name ?? ""}
                placeholder="Your name"
                {...fieldDescription("name", errors.name, true)}
              />
              <FieldError id="name" error={errors.name} />
            </div>

            <div className="neon-field">
              <label htmlFor="neon-email">
                Email <span aria-hidden="true">*</span>
              </label>
              <input
                id="neon-email"
                name="email"
                type="email"
                inputMode="email"
                autoComplete="email"
                maxLength={200}
                required
                defaultValue={values.email ?? ""}
                placeholder="you@example.com"
                {...fieldDescription("email", errors.email, true)}
              />
              <FieldError id="email" error={errors.email} />
            </div>
          </div>

          <div className="neon-field">
            <label htmlFor="neon-subject">
              Subject <span aria-hidden="true">*</span>
            </label>
            <input
              id="neon-subject"
              name="service"
              type="text"
              maxLength={160}
              required
              defaultValue={values.service ?? ""}
              placeholder="Project inquiry, role, collaboration…"
              {...fieldDescription("service", errors.service, true)}
            />
            <FieldError id="service" error={subjectError} />
          </div>

          <div className="neon-field">
            <label htmlFor="neon-message">
              Message <span aria-hidden="true">*</span>
            </label>
            <textarea
              id="neon-message"
              name="description"
              rows={5}
              maxLength={5000}
              required
              defaultValue={values.description ?? ""}
              placeholder="What are you building, improving or launching? Links and context help."
              {...fieldDescription("description", errors.description, true)}
            />
            <FieldError id="description" error={errors.description} />
            <p className="neon-field-hint">At least 20 characters. Stored securely in the admin inbox.</p>
          </div>

          <div className="neon-honeypot" aria-hidden="true">
            <label htmlFor="neon-company-website">Company website</label>
            <input
              id="neon-company-website"
              name="company_website"
              type="text"
              tabIndex={-1}
              autoComplete="off"
              defaultValue=""
            />
          </div>

          <div className="neon-form-footer">
            <button
              type="submit"
              className="neon-btn neon-btn--primary"
              disabled={pending}
              aria-busy={pending}
            >
              {pending ? (
                <LoaderCircle className="neon-spin" aria-hidden="true" />
              ) : (
                <Send aria-hidden="true" />
              )}
              <span>{pending ? "Transmitting…" : "Transmit message"}</span>
            </button>
            <span className="neon-form-security">
              <ShieldCheck aria-hidden="true" />
              Spam-protected · rate-limited · no public signup
            </span>
          </div>
        </form>
      )}
    </div>
  );
}

export function NeonContactForm() {
  const [generation, setGeneration] = useState(0);
  return (
    <NeonContactPanel
      key={generation}
      autoFocus={generation > 0}
      onReset={() => setGeneration((value) => value + 1)}
    />
  );
}
