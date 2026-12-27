/**
 * Reel player (FR-32, FR-33): a short animated explainer built from text scenes.
 *
 * Intent: the "engaging short video" without video generation cost. Scenes animate in, advance on
 * their own like a story, and can be paused, stepped by tapping the left or right side, or
 * narrated by the device's speech engine. Each scene's time scales with its word count so nobody
 * is rushed. With reduced motion the reel does not advance by itself (NFR-03), and the text is
 * always on screen, so it works with sound off.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ReelScene } from "@wau/core";
import { Icon } from "./Icon";
import { LogoMark } from "./Logo";

const MIN_MS = 4000;
const MS_PER_WORD = 280;

function sceneMs(scene: ReelScene): number {
  const words = `${scene.headline} ${scene.line} ${scene.items.join(" ")}`.split(/\s+/).length;
  return Math.max(MIN_MS, 1500 + words * MS_PER_WORD);
}

const reducedMotion = () =>
  typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
const canSpeak = () => typeof window !== "undefined" && "speechSynthesis" in window;

export function Reel({ scenes, onFinished }: { scenes: ReelScene[]; onFinished: () => void }) {
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(() => !reducedMotion());
  const [narrate, setNarrate] = useState(false);
  const finished = useRef(false);
  const scene = scenes[index]!;
  const duration = useMemo(() => sceneMs(scene), [scene]);

  const go = useCallback(
    (next: number) => {
      if (next >= scenes.length) {
        setPlaying(false);
        if (!finished.current) {
          finished.current = true;
          onFinished();
        }
        return;
      }
      setIndex(Math.max(0, next));
    },
    [scenes.length, onFinished],
  );

  // Auto-advance while playing.
  useEffect(() => {
    if (!playing) return;
    const t = setTimeout(() => go(index + 1), duration);
    return () => clearTimeout(t);
  }, [playing, index, duration, go]);

  // Narration follows the current scene.
  useEffect(() => {
    if (!narrate || !canSpeak()) return;
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(
      new SpeechSynthesisUtterance(`${scene.headline}. ${scene.line} ${scene.items.join(". ")}`),
    );
    return () => window.speechSynthesis.cancel();
  }, [narrate, scene]);

  // Reaching the last scene by hand also counts as finishing.
  useEffect(() => {
    if (index === scenes.length - 1 && !playing && !finished.current) {
      finished.current = true;
      onFinished();
    }
  }, [index, playing, scenes.length, onFinished]);

  return (
    <div className="stack">
      <div
        className={`reel ${playing ? "" : "reel--paused"}`}
        aria-roledescription="slideshow"
        aria-label={`Scene ${index + 1} of ${scenes.length}`}
      >
        <div className="reel__progress" aria-hidden="true">
          {scenes.map((_, i) => (
            <div
              key={i}
              className={`reel__bar ${i < index ? "reel__bar--done" : ""} ${i === index ? "reel__bar--active" : ""}`}
            >
              <div
                key={`${i}-${index}`}
                className="reel__bar-fill"
                style={
                  i === index
                    ? { animationDuration: `${duration}ms`, width: playing ? undefined : "0%" }
                    : undefined
                }
              />
            </div>
          ))}
        </div>

        <div className="reel__scene" key={index} aria-live="polite">
          <SceneBody scene={scene} />
        </div>

        <button
          type="button"
          className="reel__tap reel__tap--back"
          aria-label="Previous scene"
          onClick={() => go(index - 1)}
        />
        <button
          type="button"
          className="reel__tap reel__tap--next"
          aria-label="Next scene"
          onClick={() => go(index + 1)}
        />
        <span className="reel__mark">
          <LogoMark size={22} light />
        </span>
      </div>

      <div className="reel-controls">
        <button
          type="button"
          className="icon-button"
          aria-label="Previous scene"
          onClick={() => go(index - 1)}
          disabled={index === 0}
        >
          <Icon name="prev" />
        </button>
        <button
          type="button"
          className="icon-button"
          aria-label={playing ? "Pause" : "Play"}
          onClick={() => {
            if (!playing && index === scenes.length - 1) setIndex(0); // Play again from the start.
            setPlaying(!playing);
          }}
        >
          <Icon name={playing ? "pause" : "play"} />
        </button>
        <button
          type="button"
          className="icon-button"
          aria-label="Next scene"
          onClick={() => go(index + 1)}
        >
          <Icon name="next" />
        </button>
        {canSpeak() && (
          <button
            type="button"
            className="icon-button"
            aria-label={narrate ? "Stop narration" : "Narrate"}
            aria-pressed={narrate}
            onClick={() => setNarrate((n) => !n)}
            style={narrate ? { background: "var(--gold-soft)" } : undefined}
          >
            <Icon name="speak" />
          </button>
        )}
      </div>
    </div>
  );
}

function SceneBody({ scene }: { scene: ReelScene }) {
  const items = scene.items.filter(Boolean);
  switch (scene.visual) {
    case "contrast":
      return (
        <>
          <div className="reel__headline">{scene.headline}</div>
          {items.length >= 2 && (
            <div className="reel__items reel__items--contrast">
              {items.slice(0, 2).map((item, i) => (
                <div key={item} className={`reel__item ${i === 0 ? "reel__item--gold" : ""}`}>
                  {item}
                </div>
              ))}
            </div>
          )}
          <div className="reel__line">{scene.line}</div>
        </>
      );
    case "steps":
      return (
        <>
          <div className="reel__headline">{scene.headline}</div>
          <div className="reel__items">
            {items.map((item, i) => (
              <div key={item} className="reel__item">
                {i + 1}. {item}
              </div>
            ))}
          </div>
          {items.length === 0 && <div className="reel__line">{scene.line}</div>}
        </>
      );
    case "question":
      return (
        <>
          <div className="eyebrow" style={{ color: "var(--gold)" }}>
            Think about it
          </div>
          <div className="reel__headline">{scene.headline}</div>
          <div className="reel__line">{scene.line}</div>
        </>
      );
    case "summary":
      return (
        <>
          <div className="eyebrow" style={{ color: "var(--gold)" }}>
            Remember this
          </div>
          <div className="reel__headline">{scene.line || scene.headline}</div>
        </>
      );
    default:
      return (
        <>
          <div className="reel__headline">{scene.headline}</div>
          <div className="reel__line">{scene.line}</div>
          {items.length > 0 && (
            <div className="reel__items">
              {items.map((item) => (
                <div key={item} className="reel__item">
                  {item}
                </div>
              ))}
            </div>
          )}
        </>
      );
  }
}
