/** The Wau mark (docs/brand.md): a kite in four facets, the gold facet is "where you are now". */
export function LogoMark({ size = 32, light = false }: { size?: number; light?: boolean }) {
  const ink = light ? "#FAF8F3" : "#15172E";
  const soft = light ? "#C9CBE0" : "#3A3F73";
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" role="img" aria-label="Wau">
      <path fill="#F0A63A" d="M31 3 L31 21 L10 21 Z" />
      <path fill={soft} d="M33 3 L54 21 L33 21 Z" />
      <path fill={ink} d="M10 23 L31 23 L31 61 Z" />
      <path fill={soft} d="M33 23 L54 23 L33 61 Z" />
    </svg>
  );
}

export function Wordmark() {
  return (
    <span className="row" style={{ gap: 8 }}>
      <LogoMark size={30} />
      <span
        style={{
          fontFamily: "var(--font-head)",
          fontWeight: 800,
          fontSize: 26,
          letterSpacing: "-0.04em",
        }}
      >
        wau
      </span>
    </span>
  );
}
