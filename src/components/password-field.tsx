"use client";

import { useState } from "react";

export function PasswordField({
  id,
  name,
  label,
  value,
  onChange,
  autoComplete,
  showLabel,
  hideLabel,
  error,
  help,
}: {
  id: string;
  name?: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  autoComplete: "current-password" | "new-password";
  showLabel: string;
  hideLabel: string;
  error?: string;
  help?: string;
}) {
  const [visible, setVisible] = useState(false);
  const describedBy = [help ? `${id}-help` : null, error ? `${id}-error` : null].filter(Boolean).join(" ") || undefined;

  return (
    <div>
      <label htmlFor={id} className="auth-label">{label}</label>
      <div className="password-control">
        <input
          id={id}
          name={name}
          type={visible ? "text" : "password"}
          required
          minLength={autoComplete === "new-password" ? 8 : undefined}
          autoComplete={autoComplete}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          aria-invalid={Boolean(error)}
          aria-describedby={describedBy}
          className={`nb-input w-full ${error ? "field-error" : ""}`}
        />
        {/* Le libellé complet (« Afficher le mot de passe ») était affiché dans
            le champ : il occupait la moitié de la largeur et se lisait comme
            une valeur saisie. Il reste le nom accessible du bouton, l'icône
            porte l'état visuel. */}
        <button
          type="button"
          className="password-toggle"
          onClick={() => setVisible((current) => !current)}
          aria-label={visible ? hideLabel : showLabel}
          aria-pressed={visible}
          title={visible ? hideLabel : showLabel}
        >
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12Z" />
            <circle cx="12" cy="12" r="2.75" />
            {visible && <path d="m4 20 16-16" />}
          </svg>
        </button>
      </div>
      {help && <p id={`${id}-help`} className="field-help">{help}</p>}
      {error && <p id={`${id}-error`} role="alert" className="field-error-message">{error}</p>}
    </div>
  );
}
