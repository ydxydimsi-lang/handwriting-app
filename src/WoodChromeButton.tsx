import { useState } from 'react';

export type WoodChromeFace = 'sound-on' | 'sound-off' | 'fullscreen-enter' | 'fullscreen-exit';
export const CHROME_BUTTON_SIZE = 64;
export function woodChromeArt(face: WoodChromeFace, pressed = false): string {
  return `/game-art/work/chrome-buttons-wood-v1/display/btn-${face}${pressed ? '-pressed' : ''}@64.png`;
}

/** Current state chooses the icon; physical press chooses the supplied pressed sibling. */
export function WoodChromeButton({ face, label, pressed, className, onClick }: {
  face: WoodChromeFace;
  label: string;
  pressed: boolean;
  className: string;
  onClick: () => void;
}) {
  const [keyHeld, setKeyHeld] = useState(false);
  return (
    <button type="button" className={`wood-chrome-button ${className}`}
      aria-label={label} title={label} aria-pressed={pressed} onClick={onClick}
      data-key-held={keyHeld || undefined}
      onKeyDown={(event) => {
        if (event.key === ' ' || event.key === 'Enter') setKeyHeld(true);
      }}
      onKeyUp={() => setKeyHeld(false)} onBlur={() => setKeyHeld(false)}>
      <img className="wood-chrome-normal" src={woodChromeArt(face)} width={64} height={64} alt="" aria-hidden="true" draggable={false} />
      <img className="wood-chrome-pressed" src={woodChromeArt(face, true)} width={64} height={64} alt="" aria-hidden="true" draggable={false} />
    </button>
  );
}
