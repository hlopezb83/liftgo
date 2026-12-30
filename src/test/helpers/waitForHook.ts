import { waitFor } from "@testing-library/react";

// renderHook actualiza result.current sin mutar el DOM. Acortamos el intervalo
// de consulta y conservamos el timeout y los diagnósticos de Testing Library.
export function waitForHook(assertion: () => void) {
  return waitFor(assertion, { interval: 5 });
}
