import { useEffect, useState } from "react";
import { formatClock } from "./levels";

interface Props {
  deadline: string;
  onExpire: () => void;
}

/**
 * Interview timer. Plain text that changes once a second: no animation, so it follows the
 * static-by-default motion rule. Screen readers get the time on demand (role="timer" is not
 * announced every second).
 */
export function Timer({ deadline, onExpire }: Props) {
  const end = new Date(deadline).getTime();
  const [now, setNow] = useState(() => Date.now());

  // One timeout for the deadline itself, so expiry never depends on the display ticks.
  useEffect(() => {
    const id = window.setTimeout(onExpire, Math.max(0, end - Date.now()));
    return () => window.clearTimeout(id);
  }, [end, onExpire]);

  // A separate once-a-second tick that only updates the text.
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  return (
    <p className="timer" role="timer" aria-label="Time left">
      Time left <strong>{formatClock((end - now) / 1000)}</strong>
    </p>
  );
}
