"use server";

import {
  checkRateLimit,
  collectValues,
  getClientIp,
  isCompletedTooFast,
  isHoneypotFilled,
  readField,
  recordRateLimit,
  sanitizeLine,
  validateInquiry,
} from "@/lib/contact";
import type { ContactFormState, ContactValues } from "@/lib/contact";
import { isEmailConfigured, sendContactEmail } from "@/lib/email";
import { SITE, SITE_URL } from "@/lib/site";
import { storeContactInquiry } from "@/server/inquiries";
import { isMongoConfigured } from "@/server/mongodb";

const MESSAGES = {
  honeypot: "Thanks — your message has been received.",
  tooFast:
    "That went through a little quickly. Please take a moment to review the details and send the message again.",
  validation: "Please review the highlighted fields and send the message again.",
  unconfigured: `This form is not connected to its message database yet, so nothing was saved. Please email ${SITE.email} directly or use WhatsApp instead.`,
  saveFailure: `Your message could not be saved just now. Please email ${SITE.email} directly and I will get back to you as soon as possible.`,
  savedWithoutEmail:
    "Thank you — your message has been received and saved. I will review it and get back to you as soon as possible.",
  savedEmailFailure:
    "Your message has been received and saved, but the email notification could not be sent. I will review it and get back to you as soon as possible.",
  success:
    "Thank you — your message has been received. I will review it and get back to you as soon as possible.",
};

function rateLimitMessage(retryAfterSeconds: number): string {
  const minutes = Math.max(1, Math.ceil(retryAfterSeconds / 60));
  const unit = minutes === 1 ? "minute" : "minutes";
  return `A few messages have already been sent from this device. Please wait about ${minutes} ${unit} before trying again, or email ${SITE.email} directly.`;
}

function buildEmail(
  values: ContactValues,
  meta: { id: string; sourcePage: string },
): { subject: string; text: string } {
  const preview =
    values.description.length > 420
      ? `${values.description.slice(0, 420).trimEnd()}…`
      : values.description;
  const subject = `New inquiry — ${values.service} — ${values.name}`;
  const text = [
    "NEW PORTFOLIO SUBMISSION",
    "",
    `Sender: ${values.name}`,
    `Email: ${values.email}`,
    `Inquiry: ${values.service}`,
    `Company or website: ${values.company || "Not provided"}`,
    `Budget: ${values.budget || "Not provided"}`,
    `Timeline: ${values.timeline || "Not provided"}`,
    `Source page: ${meta.sourcePage}`,
    `Received: ${new Date().toISOString()}`,
    "",
    "Message preview:",
    preview,
    "",
    `Open securely in the admin dashboard: ${SITE_URL}/admin/inbox?open=${encodeURIComponent(meta.id)}`,
    "",
    "Reply directly to this email to answer the sender.",
  ].join("\n");
  return { subject, text };
}

export async function submitInquiry(
  prevState: ContactFormState,
  formData: FormData,
): Promise<ContactFormState> {
  if (isHoneypotFilled(formData)) {
    return { status: "success", message: MESSAGES.honeypot };
  }

  const startedAt = readField(formData, "startedAt");

  if (isCompletedTooFast(startedAt)) {
    const values = collectValues(formData);
    return { status: "error", message: MESSAGES.tooFast, values: { ...values } };
  }

  const validation = validateInquiry(formData);

  if (!validation.ok) {
    return {
      status: "error",
      message: MESSAGES.validation,
      fieldErrors: { ...validation.fieldErrors },
      values: { ...validation.values },
    };
  }

  const values = validation.values;
  if (!isMongoConfigured()) {
    return { status: "unconfigured", message: MESSAGES.unconfigured, values: { ...values } };
  }

  const ip = await getClientIp();
  const keys = [`ip:${ip}`, `email:${values.email.toLowerCase()}`];
  const verdict = checkRateLimit(keys);

  if (!verdict.allowed) {
    return {
      status: "error",
      message: rateLimitMessage(verdict.retryAfterSeconds),
      values: { ...values },
    };
  }

  recordRateLimit(keys);

  const rawSource = sanitizeLine(readField(formData, "sourcePath"), 160);
  const sourcePage = /^\/[A-Za-z0-9\-._~/?=&%]*$/.test(rawSource) ? rawSource : "/contact";

  let stored: { id: string; duplicate: boolean };
  try {
    stored = await storeContactInquiry(values, { sourcePage });
  } catch (error) {
    console.error("contact form submission could not be saved", {
      errorName: error instanceof Error ? error.name : "UnknownError",
    });
    return { status: "error", message: MESSAGES.saveFailure, values: { ...values } };
  }

  // Idempotent duplicate (same email + message within 5 minutes): the first
  // copy is already stored and notified, so acknowledge without duplicating.
  if (stored.duplicate) {
    return { status: "success", message: MESSAGES.success };
  }

  if (!isEmailConfigured()) {
    return { status: "success", message: MESSAGES.savedWithoutEmail };
  }

  const email = buildEmail(values, { id: stored.id, sourcePage });
  const result = await sendContactEmail({
    subject: email.subject,
    text: email.text,
    replyTo: values.email,
  });

  if (!result.configured) {
    return { status: "success", message: MESSAGES.savedWithoutEmail };
  }

  if (!result.ok) {
    return { status: "success", message: MESSAGES.savedEmailFailure };
  }

  return { status: "success", message: MESSAGES.success };
}
