"use client";

import { createContext, useContext, useState } from "react";

// Carries an AI summary from the summary panel to the note editor on the same visit page.
const AiDraftContext = createContext({ pending: null, setPending: () => {} });

export function AiDraftProvider({ children }) {
  const [pending, setPending] = useState(null);
  return <AiDraftContext.Provider value={{ pending, setPending }}>{children}</AiDraftContext.Provider>;
}

export function useAiDraft() {
  return useContext(AiDraftContext);
}
