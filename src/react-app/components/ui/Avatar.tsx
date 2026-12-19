import { cx } from './cx';

export type AvatarTone = 'lime' | 'sand' | 'slate' | 'ink' | 'neutral';

const TONE_CLASSES: Record<AvatarTone, string> = {
  lime: 'bg-avatar-lime-bg text-avatar-lime-fg',
  sand: 'bg-avatar-sand-bg text-avatar-sand-fg',
  slate: 'bg-avatar-slate-bg text-avatar-slate-fg',
  ink: 'bg-avatar-ink-bg text-avatar-ink-fg',
  neutral: 'bg-surface-container text-on-surface',
};

const HASHED_TONES: AvatarTone[] = ['lime', 'sand', 'slate', 'ink'];

/** Up to 2 initials: first letter of the first and last word. */
function initialsOf(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return '';
  const first = Array.from(words[0])[0] ?? '';
  const last = words.length > 1 ? Array.from(words[words.length - 1])[0] ?? '' : '';
  return (first + last).toUpperCase();
}

/** Stable name hash -> one of Lime / Sand / Slate / Ink, so a person looks the same everywhere. */
function toneOf(name: string): AvatarTone {
  let hash = 0;
  for (const char of name) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return HASHED_TONES[hash % HASHED_TONES.length];
}

function initialsStyle(size: number): string {
  if (size >= 72) return 'type-headline-medium';
  if (size >= 56) return 'type-title-large';
  if (size >= 40) return 'type-title-small font-semibold';
  return 'type-label-medium font-semibold';
}

export interface AvatarProps {
  name: string;
  /** px: 40 default, 56 large, 72 hero. */
  size?: number;
  /** Omit for the name-derived tone; 'neutral' for long lists where color would be noise. */
  tone?: AvatarTone;
  /** Lime presence dot, bottom-end, ringed in the background color. */
  presence?: boolean;
  className?: string;
}

export default function Avatar({ name, size = 40, tone, presence = false, className }: AvatarProps) {
  const resolvedTone = tone ?? toneOf(name);
  return (
    <span
      role="img"
      aria-label={name}
      className={cx('relative inline-flex shrink-0', className)}
      style={{ width: size, height: size }}
    >
      <span
        className={cx(
          'flex w-full h-full items-center justify-center rounded-full select-none',
          TONE_CLASSES[resolvedTone],
          initialsStyle(size),
        )}
        aria-hidden="true"
      >
        {initialsOf(name)}
      </span>
      {presence && (
        <span
          aria-hidden="true"
          className="absolute bottom-0 end-0 rounded-full bg-brand ring-2 ring-surface-container-lowest"
          style={{ width: size * 0.3, height: size * 0.3 }}
        />
      )}
    </span>
  );
}
