"use client";

import { useState } from "react";

const scenarios = {
  en: [
    { task: "Coding task", detail: "Refactor an authentication flow", route: "Code", model: "Coding-oriented model" },
    { task: "Quick summary", detail: "Summarize a short meeting note", route: "Fast", model: "Fast inexpensive model" },
    { task: "Deep reasoning", detail: "Evaluate a complex technical decision", route: "Best", model: "Advanced reasoning model" },
    { task: "Research", detail: "Compare current primary sources", route: "Research", model: "Web-capable model" },
    { task: "Local / private", detail: "Classify a local project note", route: "Cheap", model: "Local model" },
  ],
  fr: [
    { task: "Tâche de code", detail: "Refactoriser un flux d’authentification", route: "Code", model: "Modèle orienté code" },
    { task: "Résumé rapide", detail: "Résumer une courte note de réunion", route: "Fast", model: "Modèle rapide et économique" },
    { task: "Raisonnement profond", detail: "Évaluer une décision technique complexe", route: "Best", model: "Modèle de raisonnement avancé" },
    { task: "Recherche", detail: "Comparer des sources primaires actuelles", route: "Research", model: "Modèle avec accès web" },
    { task: "Local / privé", detail: "Classer une note de projet locale", route: "Cheap", model: "Modèle local" },
  ],
} as const;

const profiles = ["Auto", "Fast", "Balanced", "Best", "Cheap", "Code", "Research"];

export function AutoModelDemo({ locale }: { locale: string }) {
  const language = locale === "fr" ? "fr" : "en";
  const [selected, setSelected] = useState(0);
  const current = scenarios[language][selected];

  return (
    <div className="auto-demo">
      <div className="auto-demo-tabs" role="tablist" aria-label={language === "fr" ? "Exemples de routage" : "Routing examples"}>
        {scenarios[language].map((scenario, index) => (
          <button
            key={scenario.task}
            type="button"
            role="tab"
            aria-selected={selected === index}
            onClick={() => setSelected(index)}
          >
            {scenario.task}
          </button>
        ))}
      </div>
      <div className="auto-demo-panel" role="tabpanel">
        <div className="auto-prompt-card">
          <span className="routing-label">Prompt</span>
          <strong>{current.detail}</strong>
        </div>
        <span className="auto-arrow" aria-hidden="true">→</span>
        <div className="auto-decision-card">
          <span className="routing-label">TokRouter profile</span>
          <strong>{current.route}</strong>
          <small>{current.model}</small>
        </div>
      </div>
      <div className="profile-row" aria-label={language === "fr" ? "Profils prévus" : "Planned profiles"}>
        {profiles.map((profile) => <span key={profile} className={profile === current.route ? "is-selected" : ""}>{profile}</span>)}
      </div>
      <p className="demo-note">
        {language === "fr"
          ? "Démonstration d’interface. Auto Model et ces profils sont à venir."
          : "Interface demonstration. Auto Model and these profiles are coming soon."}
      </p>
    </div>
  );
}

