"use client";

import { useRouter } from "next/navigation";
import { useId, useRef, useState, type FormEvent } from "react";
import {
  createRegistrationRequest,
  RegistrationApiError,
  saveStatusTokenForSession,
} from "@/lib/registrationApi";
import {
  validateRegistrationInput,
  type FieldErrors,
} from "@/lib/registrationValidation";

type FormValues = {
  fullName: string;
  email: string;
  phone: string;
  notes: string;
};

const INITIAL_VALUES: FormValues = {
  fullName: "",
  email: "",
  phone: "",
  notes: "",
};

const FIELD_ORDER: Array<keyof FormValues> = [
  "fullName",
  "email",
  "phone",
  "notes",
];

function validateSingleField(
  field: keyof FormValues,
  values: FormValues
): string | undefined {
  const result = validateRegistrationInput(values);
  if (result.ok) {
    return undefined;
  }
  return result.fieldErrors[field];
}

export function RegistrationForm() {
  const router = useRouter();
  const baseId = useId();
  const [values, setValues] = useState<FormValues>(INITIAL_VALUES);
  const [dirtyFields, setDirtyFields] = useState<
    Partial<Record<keyof FormValues, boolean>>
  >({});
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const fullNameRef = useRef<HTMLInputElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const phoneRef = useRef<HTMLInputElement>(null);
  const notesRef = useRef<HTMLTextAreaElement>(null);

  const fieldRefs = {
    fullName: fullNameRef,
    email: emailRef,
    phone: phoneRef,
    notes: notesRef,
  };

  function handleFieldChange(field: keyof FormValues, nextValue: string) {
    const nextValues = { ...values, [field]: nextValue };
    setValues(nextValues);
    setDirtyFields((prev) => ({ ...prev, [field]: true }));
    setSubmitError(null);

    if (fieldErrors[field]) {
      const nextErr = validateSingleField(field, nextValues);
      setFieldErrors((prev) => {
        const copy = { ...prev };
        if (nextErr) {
          copy[field] = nextErr;
        } else {
          delete copy[field];
        }
        return copy;
      });
    }
  }

  function handleFieldBlur(field: keyof FormValues) {
    if (!dirtyFields[field] && values[field].trim() === "") {
      return;
    }
    const err = validateSingleField(field, values);
    setFieldErrors((prev) => {
      const copy = { ...prev };
      if (err) {
        copy[field] = err;
      } else {
        delete copy[field];
      }
      return copy;
    });
  }

  function focusFirstInvalid(errors: FieldErrors) {
    for (const field of FIELD_ORDER) {
      if (errors[field]) {
        fieldRefs[field].current?.focus();
        return;
      }
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSubmitting) {
      return;
    }
    setSubmitError(null);

    const validation = validateRegistrationInput(values);
    if (!validation.ok) {
      setFieldErrors(validation.fieldErrors);
      setSubmitError(validation.error);
      focusFirstInvalid(validation.fieldErrors);
      return;
    }

    setFieldErrors({});
    setIsSubmitting(true);

    try {
      const created = await createRegistrationRequest(validation.data);
      saveStatusTokenForSession(created.registrationId, created.statusToken);
      router.push(`/status/${created.registrationId}`);
    } catch (error) {
      if (error instanceof RegistrationApiError) {
        setFieldErrors(error.fieldErrors);
        setSubmitError(error.message);
        focusFirstInvalid(error.fieldErrors);
      } else {
        setSubmitError("Unable to submit registration. Please try again.");
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  const fullNameId = `${baseId}-full-name`;
  const fullNameHintId = `${baseId}-full-name-hint`;
  const fullNameErrId = `${baseId}-full-name-error`;

  const emailId = `${baseId}-email`;
  const emailHintId = `${baseId}-email-hint`;
  const emailErrId = `${baseId}-email-error`;

  const phoneId = `${baseId}-phone`;
  const phoneHintId = `${baseId}-phone-hint`;
  const phoneErrId = `${baseId}-phone-error`;

  const notesId = `${baseId}-notes`;
  const notesHintId = `${baseId}-notes-hint`;
  const notesErrId = `${baseId}-notes-error`;

  return (
    <form
      method="POST"
      noValidate
      aria-labelledby="registration-form-heading"
      onSubmit={handleSubmit}
      className="space-y-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs sm:p-8"
    >
      <div>
        <h2
          id="registration-form-heading"
          className="text-xl font-bold text-slate-900"
        >
          Customer Details
        </h2>
        <p className="mt-1 text-sm text-slate-600">
          Fields marked with <span aria-hidden="true">*</span>
          <span className="sr-only">an asterisk</span> are required.
        </p>
      </div>

      <div aria-live="polite">
        {submitError ? (
          <div
            role="alert"
            className="rounded-lg border border-rose-300 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-900"
          >
            <span aria-hidden="true">! </span>
            {submitError}
          </div>
        ) : null}
      </div>

      <div className="flex flex-col gap-1.5">
        <label
          htmlFor={fullNameId}
          className="text-sm font-semibold text-slate-900"
        >
          Full Name <span aria-hidden="true">*</span>
        </label>
        <p id={fullNameHintId} className="text-xs text-slate-600">
          Enter your full name as it should appear on parcel records (2–100
          characters).
        </p>
        <input
          ref={fullNameRef}
          id={fullNameId}
          name="fullName"
          type="text"
          required
          minLength={2}
          maxLength={100}
          autoComplete="name"
          enterKeyHint="next"
          value={values.fullName}
          onChange={(e) => handleFieldChange("fullName", e.target.value)}
          onBlur={() => handleFieldBlur("fullName")}
          aria-invalid={fieldErrors.fullName ? "true" : "false"}
          aria-describedby={
            fieldErrors.fullName
              ? `${fullNameHintId} ${fullNameErrId}`
              : fullNameHintId
          }
          className={`min-h-12 w-full rounded-lg border px-3.5 py-2.5 text-base text-slate-900 transition-colors ${
            fieldErrors.fullName
              ? "border-rose-600 bg-rose-50"
              : "border-slate-400 bg-white"
          }`}
        />
        {fieldErrors.fullName ? (
          <p
            id={fullNameErrId}
            className="text-sm font-medium text-rose-700"
          >
            Error: {fieldErrors.fullName}
          </p>
        ) : null}
      </div>

      <div className="flex flex-col gap-1.5">
        <label
          htmlFor={emailId}
          className="text-sm font-semibold text-slate-900"
        >
          Email Address <span aria-hidden="true">*</span>
        </label>
        <p id={emailHintId} className="text-xs text-slate-600">
          Format: you@example.com
        </p>
        <input
          ref={emailRef}
          id={emailId}
          name="email"
          type="email"
          required
          maxLength={254}
          autoComplete="email"
          autoCorrect="off"
          autoCapitalize="none"
          spellCheck={false}
          enterKeyHint="next"
          value={values.email}
          onChange={(e) => handleFieldChange("email", e.target.value)}
          onBlur={() => handleFieldBlur("email")}
          aria-invalid={fieldErrors.email ? "true" : "false"}
          aria-describedby={
            fieldErrors.email ? `${emailHintId} ${emailErrId}` : emailHintId
          }
          className={`min-h-12 w-full rounded-lg border px-3.5 py-2.5 text-base text-slate-900 transition-colors ${
            fieldErrors.email
              ? "border-rose-600 bg-rose-50"
              : "border-slate-400 bg-white"
          }`}
        />
        {fieldErrors.email ? (
          <p id={emailErrId} className="text-sm font-medium text-rose-700">
            Error: {fieldErrors.email}
          </p>
        ) : null}
      </div>

      <div className="flex flex-col gap-1.5">
        <label
          htmlFor={phoneId}
          className="text-sm font-semibold text-slate-900"
        >
          Mobile / WhatsApp Number (+91) <span aria-hidden="true">*</span>
        </label>
        <p id={phoneHintId} className="text-xs text-slate-600">
          10-digit Indian mobile number (e.g., 9876543210 or +91 9876543210).
        </p>
        <input
          ref={phoneRef}
          id={phoneId}
          name="phone"
          type="tel"
          inputMode="tel"
          required
          autoComplete="tel"
          autoCorrect="off"
          autoCapitalize="none"
          spellCheck={false}
          enterKeyHint="next"
          value={values.phone}
          onChange={(e) => handleFieldChange("phone", e.target.value)}
          onBlur={() => handleFieldBlur("phone")}
          aria-invalid={fieldErrors.phone ? "true" : "false"}
          aria-describedby={
            fieldErrors.phone ? `${phoneHintId} ${phoneErrId}` : phoneHintId
          }
          className={`min-h-12 w-full rounded-lg border px-3.5 py-2.5 text-base text-slate-900 transition-colors ${
            fieldErrors.phone
              ? "border-rose-600 bg-rose-50"
              : "border-slate-400 bg-white"
          }`}
        />
        {fieldErrors.phone ? (
          <p id={phoneErrId} className="text-sm font-medium text-rose-700">
            Error: {fieldErrors.phone}
          </p>
        ) : null}
      </div>

      <div className="flex flex-col gap-1.5">
        <label
          htmlFor={notesId}
          className="text-sm font-semibold text-slate-900"
        >
          Delivery / Parcel Notes (Optional)
        </label>
        <p id={notesHintId} className="text-xs text-slate-600">
          Up to 500 characters for parcel handling preferences.
        </p>
        <textarea
          ref={notesRef}
          id={notesId}
          name="notes"
          rows={3}
          maxLength={500}
          value={values.notes}
          onChange={(e) => handleFieldChange("notes", e.target.value)}
          onBlur={() => handleFieldBlur("notes")}
          aria-invalid={fieldErrors.notes ? "true" : "false"}
          aria-describedby={
            fieldErrors.notes ? `${notesHintId} ${notesErrId}` : notesHintId
          }
          className={`min-h-24 w-full rounded-lg border px-3.5 py-2.5 text-base text-slate-900 transition-colors ${
            fieldErrors.notes
              ? "border-rose-600 bg-rose-50"
              : "border-slate-400 bg-white"
          }`}
        />
        {fieldErrors.notes ? (
          <p id={notesErrId} className="text-sm font-medium text-rose-700">
            Error: {fieldErrors.notes}
          </p>
        ) : null}
      </div>

      <button
        type="submit"
        disabled={isSubmitting}
        className="inline-flex min-h-12 w-full items-center justify-center rounded-lg bg-sky-700 px-6 py-3 text-base font-semibold text-white transition-colors hover:bg-sky-800 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {isSubmitting ? "Creating Registration..." : "Continue to Registration Status"}
      </button>
    </form>
  );
}
