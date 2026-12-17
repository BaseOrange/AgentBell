import { agentInitial, brandFor } from '../brands.ts';
import type { SessionStatus } from '../model.ts';

/** Bundled at build time: every logo is local, so rows never fetch an image. */
const ART_MODULES = import.meta.glob<string>('../assets/brands/*.svg', {
  eager: true,
  import: 'default',
});

const BRAND_ART: Record<string, string> = {};
for (const [path, url] of Object.entries(ART_MODULES)) {
  const name = path.slice(path.lastIndexOf('/') + 1).replace(/\.svg$/i, '');
  BRAND_ART[name] = url;
}

/**
 * A 38 px brand tile with a three-state halo:
 *  - running: a small mint arc orbits the tile (the only continuous motion);
 *  - attention: an amber outline breathes slowly, with a diamond pip;
 *  - completed: the mark settles to muted colour with a static check.
 * The motion is tiny, GPU-composited and paused while the page is hidden.
 */
export function BrandMark({ agent, status }: { agent: string; status: SessionStatus }) {
  const brand = brandFor(agent);
  const art = brand ? BRAND_ART[brand.key] : undefined;
  return (
    <span
      className={`brand-mark is-${status}`}
      data-brand={brand?.key ?? 'custom'}
      aria-hidden="true"
    >
      <span className="brand-halo" />
      {status === 'running' && (
        <svg className="brand-orbit" viewBox="0 0 50 50" focusable="false">
          <circle
            cx="25"
            cy="25"
            r="22"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
            pathLength="100"
            strokeDasharray="25 75"
          />
        </svg>
      )}
      {art ? (
        <img className="brand-art" src={art} alt="" width={22} height={22} draggable={false} />
      ) : (
        <span className="brand-glyph">{agentInitial(agent)}</span>
      )}
      {status === 'attention' && <span className="brand-pip" />}
      {status === 'completed' && (
        <span className="brand-check">
          <svg viewBox="0 0 12 12" width="9" height="9" focusable="false">
            <path
              d="M2.3 6.3 4.8 8.7 9.7 3.5"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.7"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </span>
      )}
    </span>
  );
}
