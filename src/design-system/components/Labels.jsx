/** 상태 알약: idle · queued · running · done · error · stopped · resv */
export const Pill = ({ state, children }) => <span className={`pill ${state}`}>{children}</span>;

/** 결재 도장: draft · pending · approved · rejected */
export const Stamp = ({ review, ...rest }) => <span className={`stamp ${review}`} {...rest} />;

/** 목록이 비었을 때의 안내 */
export const Empty = ({ children }) => <p className="listempty">{children}</p>;

/** 창 아래 작은 안내 */
export const Disclaimer = ({ children }) => <p className="disclaimer">{children}</p>;

/** 버튼 안의 개수. 0이면 비운다. */
export const Count = ({ id, n, className }) => (
  <span id={id} className={className}>
    {n || ""}
  </span>
);
