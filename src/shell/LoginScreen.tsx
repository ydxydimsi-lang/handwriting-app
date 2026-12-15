// 登入選擇：兒童畫面只見「學生」「家長」。管理員捷徑不出現在此畫面，仍由 enterSession 保留。
import {
  DEFAULT_AVATAR,
  enterParentSession,
  enterSession,
  type LocalSession,
} from './localSession';
import {
  ENTRY_TITLE,
  ENTRY_WELCOME,
  LOGIN_ART,
  PARENT_CARD_DISPLAY,
  STUDENT_CARD_DISPLAY,
  entryHitStyle,
} from './entryScreen';

export function LoginScreen({
  initial,
  onEnter,
  scale = 1,
}: {
  initial: LocalSession;
  onEnter: (s: LocalSession, opts?: { openAdult?: boolean }) => void;
  scale?: number;
}) {
  const startStudent = () => {
    onEnter(
      enterSession({
        loginRole: 'student',
        nickname: initial.child.nickname,
        avatar: initial.child.avatar || DEFAULT_AVATAR,
      }),
    );
  };
  const startParent = () => {
    onEnter(
      enterParentSession({
        nickname: initial.child.nickname,
        avatar: initial.child.avatar || DEFAULT_AVATAR,
      }),
      { openAdult: true },
    );
  };

  return (
    <div className="entry-root" role="main" aria-label="登入">
      <div className="entry-stage" style={{ transform: `scale(${scale})` }}>
        <img className="entry-art" src={LOGIN_ART} width={1280} height={720} alt="" draggable={false} />
        <h1 className="visually-hidden">{ENTRY_TITLE}</h1>
        <p className="visually-hidden">{ENTRY_WELCOME}</p>
        <button
          type="button"
          className="entry-hit"
          style={entryHitStyle(STUDENT_CARD_DISPLAY)}
          aria-label="學生"
          onClick={startStudent}
        />
        <button
          type="button"
          className="entry-hit"
          style={entryHitStyle(PARENT_CARD_DISPLAY)}
          aria-label="家長"
          onClick={startParent}
        />
      </div>
    </div>
  );
}
