import { useEffect, useRef, type RefObject } from "react";

/**
 * Moves focus to the first `h2` inside the returned container whenever `stepKey` changes.
 *
 * When a step is submitted, the button that had focus leaves the page with the old screen and
 * focus would fall back to `<body>`. The first render never moves focus, so a refresh that
 * restores a saved session does not steal it.
 */
export function useStepFocus(stepKey: string): RefObject<HTMLDivElement | null> {
  const container = useRef<HTMLDivElement | null>(null);
  const previous = useRef(stepKey);
  useEffect(() => {
    if (previous.current === stepKey) return;
    previous.current = stepKey;
    const heading = container.current?.querySelector("h2");
    if (!heading) return;
    heading.tabIndex = -1; // focusable by script, not part of the Tab order
    heading.focus();
  }, [stepKey]);
  return container;
}
