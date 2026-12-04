"use client";

import { createContext, useContext, useReducer } from "react";
import type { Dispatch, ReactNode } from "react";

import { INITIAL_STORY_STATE, storyReducer } from "./story-state";
import type { StoryAction, StoryState } from "./story-state";

const StoryContext = createContext<{
  state: StoryState;
  dispatch: Dispatch<StoryAction>;
} | null>(null);

export function StoryProvider({
  children,
}: {
  children: ReactNode;
}): JSX.Element {
  const [state, dispatch] = useReducer(storyReducer, INITIAL_STORY_STATE);
  return (
    <StoryContext.Provider value={{ state, dispatch }}>
      {children}
    </StoryContext.Provider>
  );
}

export function useStory(): {
  state: StoryState;
  dispatch: Dispatch<StoryAction>;
} {
  const context = useContext(StoryContext);
  if (!context) throw new Error("useStory must be used within StoryProvider");
  return context;
}
