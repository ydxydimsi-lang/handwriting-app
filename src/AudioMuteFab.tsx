import { useCallback, useEffect, useState } from 'react';
import { WoodChromeButton } from './WoodChromeButton';
import { isAudioMuted, resumeBgmIfAny, setAudioMuted, setBgm, toggleAudioMuted } from './audio';

/** 右下角靜音掣：小朋友大掣；書面繁中 aria */
export function AudioMuteFab({ bgm }: { bgm?: 'menu' | 'battle' | null }) {
  const [muted, setMuted] = useState(isAudioMuted);

  useEffect(() => {
    if (bgm === undefined) return;
    setBgm(bgm);
  }, [bgm]);

  useEffect(() => {
    // 首次點畫面後嘗試恢復 BGM（自動播放政策）
    const unlock = () => {
      if (!isAudioMuted()) resumeBgmIfAny();
    };
    window.addEventListener('pointerdown', unlock, { once: true });
    return () => window.removeEventListener('pointerdown', unlock);
  }, []);

  const onToggle = useCallback(() => {
    const next = toggleAudioMuted();
    setMuted(next);
    if (!next) resumeBgmIfAny();
  }, []);

  return (
    <WoodChromeButton
      face={muted ? 'sound-off' : 'sound-on'}
      className={`audio-mute-fab ${muted ? 'is-muted' : ''}`}
      onClick={onToggle}
      pressed={muted}
      label={muted ? '開啟聲音' : '關閉聲音'}
    />
  );
}

/** 測試／設定用 */
export function forceMuteForTest(muted: boolean): void {
  setAudioMuted(muted);
}
