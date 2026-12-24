"use client";

import { useRef, useState } from "react";

import { errorText } from "@/lib/club-ui/request";
import type { AssistantTool } from "@/modules/assistant/domain/assistant";

import { askAssistant, type Place } from "./request";

/** One question to the assistant: waiting, what it proposes or why not. The latest one wins. */
export function useProposal<T>(tool: AssistantTool, place: Place) {
  const [proposal, setProposal] = useState<T | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const turn = useRef(0);

  async function ask(input: object, nothing: string, from: AssistantTool = tool) {
    const mine = ++turn.current;
    setBusy(true);
    setError("");
    try {
      const said = await askAssistant<T>(from, place, input);
      if (mine !== turn.current) return;
      setProposal(said);
      if (!said) setError(nothing);
    } catch (cause) {
      if (mine === turn.current) setError(errorText(cause));
    } finally {
      if (mine === turn.current) setBusy(false);
    }
  }
  return { proposal, setProposal, busy, error, setError, ask };
}
