export function ExternalLinkIcon({ title }: { title?: string }) {
  return (
    <svg
      className="external-link-icon"
      viewBox="0 0 16 16"
      width="14"
      height="14"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden={title ? undefined : true}
      role={title ? "img" : undefined}
    >
      {title && <title>{title}</title>}
      <path d="M6.25 3.25H3.8a1.55 1.55 0 0 0-1.55 1.55v7.4a1.55 1.55 0 0 0 1.55 1.55h7.4a1.55 1.55 0 0 0 1.55-1.55V9.75" />
      <path d="M9 2.25h4.75V7M13.5 2.5 7.25 8.75" />
    </svg>
  );
}
