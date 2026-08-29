const routes = ["Fast", "Cheap", "Best", "Code", "Research"];
const providers = ["OpenAI", "Anthropic", "Google", "Local"];

export function RoutingVisual({ compact = false }: { compact?: boolean }) {
  return (
    <div className={`routing-visual ${compact ? "routing-visual-compact" : ""}`}>
      <div className="routing-window-bar">
        <div className="routing-dots" aria-hidden="true"><i /><i /><i /></div>
        <span>Live routing trace</span>
        <span className="routing-live">Concept</span>
      </div>
      <div className="routing-stage">
        <div className="routing-prompt">
          <span className="routing-label">User prompt</span>
          <strong>Refactor this API and explain the trade-offs.</strong>
        </div>
        <div className="routing-connector" aria-hidden="true">↓</div>
        <div className="router-core">
          <div>
            <span className="routing-label">Intelligence layer</span>
            <strong>TokRouter</strong>
          </div>
          <span className="router-decision">Code</span>
        </div>
        <div className="routing-modes" aria-label="Routing profiles">
          {routes.map((route) => (
            <span key={route} className={route === "Code" ? "is-selected" : ""}>{route}</span>
          ))}
        </div>
        <div className="routing-connector" aria-hidden="true">↓</div>
        <div className="provider-row">
          {providers.map((provider, index) => (
            <div key={provider} className={index === 1 ? "is-selected" : ""}>
              <span className="provider-node" aria-hidden="true" />
              <strong>{provider}</strong>
            </div>
          ))}
        </div>
        <div className="routing-response">
          <span className="routing-label">Response</span>
          <span className="response-line response-line-long" />
          <span className="response-line" />
        </div>
      </div>
    </div>
  );
}

