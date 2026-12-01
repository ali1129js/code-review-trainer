import { useEffect, useState } from "react";
import { loadScenarios, type ScenarioLoadResult } from "./loader";

/** Scenario files are served from `public/scenarios/`, next to the built app. */
export const SCENARIO_BASE = `${import.meta.env.BASE_URL}scenarios/`;

export function useScenarios(): ScenarioLoadResult | null {
  const [result, setResult] = useState<ScenarioLoadResult | null>(null);
  useEffect(() => {
    let live = true;
    void loadScenarios(SCENARIO_BASE).then((r) => {
      if (live) setResult(r);
    });
    return () => {
      live = false;
    };
  }, []);
  return result;
}
