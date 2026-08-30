import { StatusPill } from "./status-pill";

export function WorkspaceVisual({ locale }: { locale: string }) {
  const fr = locale === "fr";
  const features = ["Universal Chat", "Auto Model", "PinCode", "Council", "Context Vault", "MCP", "Skills", "Usage & Budgets"];
  return (
    <div className="workspace-mockup product-mockup">
      <aside>
        <div className="mock-brand"><span>P</span> PinLLM</div>
        <nav>
          {features.map((feature, index) => (
            <div key={feature} className={index === 0 ? "is-active" : ""}>
              <i aria-hidden="true">{String(index + 1).padStart(2, "0")}</i>
              <span>{feature}</span>
              <StatusPill status={index === 0 ? "available" : index === 2 || index === 5 || index === 6 ? "beta" : "coming-soon"} locale={locale} />
            </div>
          ))}
        </nav>
      </aside>
      <div className="workspace-main">
        <header><span>{fr ? "Nouvelle conversation" : "New conversation"}</span><strong>Balanced</strong></header>
        <div className="workspace-chat">
          <div className="mock-message mock-message-user">{fr ? "Aide-moi à concevoir une API robuste." : "Help me design a resilient API."}</div>
          <div className="mock-model-label">TokRouter · manual model selection</div>
          <div className="mock-answer"><span /><span /><span /><span /></div>
        </div>
        <div className="workspace-composer"><span>{fr ? "Demandez n’importe quoi…" : "Ask anything…"}</span><button type="button" tabIndex={-1}>↑</button></div>
      </div>
    </div>
  );
}

export function CostVisual({ locale }: { locale: string }) {
  const fr = locale === "fr";
  return (
    <div className="cost-visual product-mockup">
      <div>
        <span className="routing-label">{fr ? "Sans TokRouter" : "Without TokRouter"}</span>
        <h3>{fr ? "Modèle premium pour chaque requête" : "Premium model for every request"}</h3>
        <p className="cost-total">$32.20</p>
        <div className="cost-bars cost-bars-before"><i /><i /><i /><i /><i /></div>
      </div>
      <div className="cost-optimized">
        <span className="routing-label">{fr ? "Avec TokRouter" : "With TokRouter"}</span>
        <h3>{fr ? "Premium uniquement quand nécessaire" : "Premium only when needed"}</h3>
        <p className="cost-total">$13.48</p>
        <div className="cost-bars cost-bars-after"><i /><i /><i /><i /><i /></div>
        <strong>{fr ? "Économie simulée : 58 %" : "Simulated savings: 58%"}</strong>
      </div>
      <p className="demo-note full-width">
        {fr ? "Simulation illustrative, basée sur un scénario fictif. Les économies réelles varient et ne sont pas garanties." : "Illustrative simulation based on a fictional scenario. Actual savings vary and are not guaranteed."}
      </p>
    </div>
  );
}

export function QualityVisual({ locale }: { locale: string }) {
  const fr = locale === "fr";
  const rows = [
    ["Model A", "94", "$0.084", ""],
    ["Model B", "90", "$0.041", ""],
    ["Model C", "87", "$0.037", fr ? "Recommandé" : "Recommended"],
    ["Model D", "72", "$0.006", ""],
  ];
  return (
    <div className="quality-visual product-mockup">
      <div className="quality-target">
        <span className="routing-label">{fr ? "Qualité minimale" : "Minimum quality"}</span>
        <strong>85 <small>/ 100</small></strong>
        <div><i style={{ width: "85%" }} /></div>
      </div>
      <div className="quality-table">
        <div className="quality-row quality-head"><span>{fr ? "Candidat" : "Candidate"}</span><span>Quality</span><span>Cost</span></div>
        {rows.map(([name, quality, cost, note]) => (
          <div key={name} className={`quality-row ${note ? "is-recommended" : ""}`}>
            <span><strong>{name}</strong>{note && <small>{note}</small>}</span><span>{quality}</span><span>{cost}</span>
          </div>
        ))}
      </div>
      <p className="demo-note">{fr ? "Concept à venir. Les scores dépendent des benchmarks et évaluations configurés." : "Coming-soon concept. Scores depend on configured benchmarks and evaluations."}</p>
    </div>
  );
}

export function PinCodeVisual({ locale }: { locale: string }) {
  const fr = locale === "fr";
  const steps = [
    [fr ? "Planification" : "Planning", "GPT / reasoning model", "done"],
    [fr ? "Implémentation" : "Implementation", "Claude / coding model", "active"],
    ["Tests", "Fast model", "pending"],
    [fr ? "Revue" : "Review", "Independent model", "pending"],
  ];
  return (
    <div className="pincode-visual product-mockup">
      <div className="terminal-bar"><span>PinCode</span><span>repository / web-app</span><span>Beta</span></div>
      <div className="terminal-task"><span className="routing-label">Task</span><strong>Refactor authentication system</strong></div>
      <div className="agent-steps">
        {steps.map(([step, model, state], index) => (
          <div key={step} className={`agent-step agent-${state}`}>
            <i>{state === "done" ? "✓" : index + 1}</i><span><strong>{step}</strong><small>{model}</small></span><em>{state}</em>
          </div>
        ))}
      </div>
      <p className="terminal-note">{fr ? "Le CLI existe actuellement sous le nom TokCode. PinCode est le nom produit prévu." : "The CLI currently exists as TokCode. PinCode is the planned product name."}</p>
    </div>
  );
}

export function CouncilVisual({ locale }: { locale: string }) {
  const fr = locale === "fr";
  return (
    <div className="council-visual product-mockup">
      <div className="council-models"><span>GPT</span><span>Claude</span><span>Gemini</span></div>
      <div className="council-lines" aria-hidden="true"><i /><i /><i /></div>
      <div className="consensus-engine"><span className="routing-label">Consensus Engine</span><strong>{fr ? "Synthèse multi-modèle" : "Multi-model synthesis"}</strong></div>
      <div className="council-output">
        {[fr ? "Accord" : "Agreement", fr ? "Désaccords" : "Disagreements", fr ? "Risques" : "Risks", fr ? "Recommandation finale" : "Final recommendation", "Confidence · 82%"].map((item, index) => (
          <span key={item} className={index === 3 ? "is-highlighted" : ""}>{item}</span>
        ))}
      </div>
    </div>
  );
}

export function ContextVisual({ locale }: { locale: string }) {
  const fr = locale === "fr";
  return (
    <div className="context-visual product-mockup">
      <div className="vault-tree">
        <span className="routing-label">Context Vault</span>
        {["Personal", "PinStudio", "Project A", "Documents", "Development Preferences"].map((item, index) => (
          <div key={item} style={{ marginLeft: `${Math.min(index, 2) * 12}px` }}><i aria-hidden="true">{index < 2 ? "▾" : "·"}</i>{item}</div>
        ))}
      </div>
      <div className="vault-arrow" aria-hidden="true">→</div>
      <div className="vault-models">{["GPT", "Claude", "Gemini", "Local"].map((item) => <span key={item}>{item}</span>)}</div>
      <p className="quote-line small">{fr ? "Changez de modèle. Gardez votre contexte." : "Change model. Keep your context."}</p>
    </div>
  );
}

export function PrivacyFlowVisual({ locale }: { locale: string }) {
  const fr = locale === "fr";
  const steps = [fr ? "Votre requête" : "Your request", "TokRouter infrastructure", fr ? "Fournisseur choisi" : "Selected provider"];
  return (
    <div className="privacy-flow product-mockup">
      {steps.map((step, index) => (
        <div key={step}>
          <span>{index + 1}</span><strong>{step}</strong>
          {index < steps.length - 1 && <i aria-hidden="true">→</i>}
        </div>
      ))}
      <p>{fr ? "État actuel : les clés fournisseurs sont gérées côté serveur par l’administrateur. Le BYOK utilisateur est à venir." : "Current state: provider keys are managed server-side by the administrator. User BYOK is coming soon."}</p>
    </div>
  );
}

export function LocalVisual({ locale }: { locale: string }) {
  const fr = locale === "fr";
  return (
    <div className="local-visual product-mockup">
      <div className="local-engines">{["Ollama", "LM Studio", "llama.cpp", "vLLM"].map((name) => <span key={name}>{name}</span>)}</div>
      <div className="local-routing-concept">
        <span>{fr ? "Tâche locale" : "Local task"}</span><i aria-hidden="true">→</i><span>{fr ? "Politique explicite" : "Explicit policy"}</span><i aria-hidden="true">→</i><span>{fr ? "Local ou cloud" : "Local or cloud"}</span>
      </div>
      <p className="demo-note">{fr ? "Interface conceptuelle. Le routage local est à venir et aucune économie n’est garantie." : "Conceptual interface. Local routing is coming soon and no savings are guaranteed."}</p>
    </div>
  );
}

export function McpVisual({ locale }: { locale: string }) {
  const fr = locale === "fr";
  return (
    <div className="mcp-visual product-mockup">
      <div className="integration-grid">
        {["GitHub", "Google Drive", "Notion", "PostgreSQL", "Discord", "Home Assistant"].map((name, index) => (
          <div key={name}><i>{name.slice(0, 2).toUpperCase()}</i><span>{name}</span><small>{index === 0 || index === 3 ? "CLI config" : fr ? "À venir" : "Coming later"}</small></div>
        ))}
      </div>
      <div className="permission-strip"><span>✓ {fr ? "Contrôles d’autorisation" : "Permission controls"}</span><span>✓ {fr ? "Accès par workspace" : "Workspace-scoped access"}</span></div>
    </div>
  );
}

export function SkillVisual({ locale }: { locale: string }) {
  const fr = locale === "fr";
  return (
    <div className="skill-visual product-mockup">
      <div className="skill-header"><div><span className="routing-label">Skill</span><strong>Senior Java Developer</strong></div><StatusPill status="beta" locale={locale} /></div>
      <div className="skill-config">{[fr ? "Instructions système" : "System instructions", fr ? "Outils" : "Tools", "MCP", "Context", fr ? "Mode de routage recommandé" : "Recommended routing mode"].map((item) => <span key={item}>{item}<i>configured</i></span>)}</div>
      <div className="works-with"><span>Works with</span>{["OpenAI", "Anthropic", "Google", "Local"].map((item) => <strong key={item}>{item}</strong>)}</div>
      <p className="demo-note">{fr ? "Les Skills existent dans le CLI bêta. Le futur PinStore viendra plus tard." : "Skills exist in the beta CLI. The future PinStore is coming later."}</p>
    </div>
  );
}

export function TeamVisual({ locale }: { locale: string }) {
  const fr = locale === "fr";
  return (
    <div className="team-visual product-mockup">
      <header><div><span className="routing-label">Workspace</span><strong>PinStudio</strong></div><StatusPill status="coming-soon" locale={locale} /></header>
      <div className="team-concept-list">
        {[fr ? "Rôles et permissions" : "Roles and permissions", fr ? "Budgets partagés" : "Shared budgets", fr ? "Accès aux modèles" : "Model access", fr ? "Journal d’audit" : "Audit log"].map((item) => <span key={item}>{item}</span>)}
      </div>
      <p className="demo-note">{fr ? "Interface conceptuelle. Les fonctions équipe sont à venir." : "Conceptual interface. Team features are coming soon."}</p>
    </div>
  );
}

export function ArchitectureVisual({ locale }: { locale: string }) {
  const fr = locale === "fr";
  const nodes = ["USER", "PinLLM", "Context Engine", "TokRouter", "Model selection", "OpenAI / Anthropic / Google / Local", "Tools / MCP", "PinLLM"];
  return (
    <div className="architecture-visual product-mockup">
      <div className="architecture-flow">
        {nodes.map((node, index) => <div key={`${node}-${index}`}><span className={node === "TokRouter" ? "is-router" : node === "PinLLM" ? "is-pinllm" : ""}>{node}</span>{index < nodes.length - 1 && <i aria-hidden="true">↓</i>}</div>)}
      </div>
      <dl>
        <div><dt>PinLLM</dt><dd>{fr ? "L’espace de travail." : "The workspace."}</dd></div>
        <div><dt>TokRouter</dt><dd>{fr ? "La couche d’intelligence." : "The intelligence layer."}</dd></div>
        <div><dt>Providers</dt><dd>{fr ? "Les modèles." : "The models."}</dd></div>
        <div><dt>MCP</dt><dd>{fr ? "Les outils." : "The tools."}</dd></div>
      </dl>
      {/* Le schéma dessinait « Context Engine » comme un composant existant
          alors que le Context Vault et la compression sont à venir. Les autres
          visuels portent tous une note de ce type. */}
      <p className="demo-note">{fr ? "Schéma d’ensemble. La passerelle, le catalogue et les API sont en service ; le Context Engine et la sélection automatique sont à venir." : "Overview diagram. The gateway, catalog, and APIs are live; the Context Engine and automatic selection are coming soon."}</p>
    </div>
  );
}

