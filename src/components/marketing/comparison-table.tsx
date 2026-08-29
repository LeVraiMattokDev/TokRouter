type Value = "yes" | "no" | "varies" | "planned";

const rows: Array<[string, Value, Value, Value]> = [
  ["Multiple providers", "no", "yes", "yes"],
  ["BYOK", "varies", "yes", "planned"],
  ["Automatic routing", "no", "varies", "planned"],
  ["Cost optimization", "no", "varies", "planned"],
  ["Persistent cross-model context", "no", "varies", "planned"],
  ["Multi-model Council", "no", "varies", "planned"],
  ["Provider-agnostic coding agent", "no", "no", "varies"],
  ["Local / cloud routing", "no", "varies", "planned"],
  ["Budget controls", "no", "varies", "planned"],
  ["Context debugger", "no", "no", "planned"],
  ["MCP", "varies", "varies", "varies"],
  ["Skills", "varies", "varies", "varies"],
];

const labels = {
  en: { yes: "Yes", no: "No", varies: "Varies", planned: "Planned" },
  fr: { yes: "Oui", no: "Non", varies: "Variable", planned: "Prévu" },
};

export function ComparisonTable({ locale }: { locale: string }) {
  const language = locale === "fr" ? "fr" : "en";
  return (
    <div className="comparison-wrap">
      <table className="ecosystem-comparison">
        <thead>
          <tr><th>{language === "fr" ? "Capacité" : "Capability"}</th><th>Traditional AI Chat</th><th>Multi-model UI</th><th>PinLLM + TokRouter</th></tr>
        </thead>
        <tbody>
          {rows.map(([feature, traditional, multi, pin]) => (
            <tr key={feature}>
              <th>{feature}</th>
              {[traditional, multi, pin].map((value, index) => <td key={`${feature}-${index}`}><span className={`comparison-value value-${value}`}>{labels[language][value]}</span></td>)}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="demo-note">{language === "fr" ? "Comparaison de catégories générales, pas de produits spécifiques. Les fonctions varient selon chaque solution. « Prévu » n’indique pas une disponibilité actuelle." : "Category-level comparison, not a comparison of specific products. Features vary by solution. “Planned” does not mean currently available."}</p>
    </div>
  );
}

