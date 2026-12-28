import { MASTERED } from "@wau/core";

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

/**
 * Mastery drawn as the kite: one facet per quarter on the way to mastered, all four in teal once
 * there. The label carries the same meaning for screen readers.
 */
export function MasteryKite({ value, size = 28 }: { value: number; size?: number }) {
  const mastered = value >= MASTERED;
  const filled = mastered ? 4 : value > 0 ? Math.min(3, 1 + Math.floor((value / MASTERED) * 3)) : 0;
  const color = (n: number) =>
    n > filled ? "#d3d0e0" : mastered ? "var(--teal)" : "var(--ink-soft)";
  const label = mastered ? "Mastered" : filled ? `Learning, ${filled} of 4` : "New";
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" role="img" aria-label={label}>
      <path fill={color(3)} d="M31 3 L31 21 L10 21 Z" />
      <path fill={color(4)} d="M33 3 L54 21 L33 21 Z" />
      <path fill={color(1)} d="M10 23 L31 23 L31 61 Z" />
      <path fill={color(2)} d="M33 23 L54 23 L33 61 Z" />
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
