import { describe, expect, it } from "vitest";

import {
  INITIAL_STORY_STATE,
  achievedCount,
  coachSessions,
  missedLists,
  overdueFees,
  overdueTotalEur,
  readyToPass,
  storyReducer,
} from "@/app/(site)/mat/story/story-state";
import type { StoryState } from "@/app/(site)/mat/story/story-state";

function deepFreeze<T>(value: T): T {
  if (value && typeof value === "object" && !Object.isFrozen(value)) {
    Object.freeze(value);
    Object.values(value).forEach(deepFreeze);
  }
  return value;
}

describe("storyReducer", () => {
  it("starts with the expected attendance, due amounts, and level progress", () => {
    expect(INITIAL_STORY_STATE.present).toHaveLength(3);
    expect(missedLists(INITIAL_STORY_STATE)).toHaveLength(1);
    expect(overdueFees(INITIAL_STORY_STATE)).toHaveLength(3);
    expect(overdueTotalEur(INITIAL_STORY_STATE)).toBe(170);
    expect(achievedCount(INITIAL_STORY_STATE)).toBe(3);
    expect(readyToPass(INITIAL_STORY_STATE)).toBe(false);
  });

  it("toggles attendance while keeping the indexes unique and sorted", () => {
    const added = storyReducer(INITIAL_STORY_STATE, {
      type: "toggle_present",
      index: 2,
    });
    expect(added.present).toEqual([0, 1, 2, 3]);
    const removed = storyReducer(added, { type: "toggle_present", index: 1 });
    expect(removed.present).toEqual([0, 2, 3]);
  });

  it("records ended lists and rejects a session that has not started", () => {
    const recorded = storyReducer(INITIAL_STORY_STATE, {
      type: "record_list",
      sessionId: "ritmica",
    });
    expect(missedLists(recorded)).toEqual([]);
    expect(
      storyReducer(INITIAL_STORY_STATE, {
        type: "record_list",
        sessionId: "gam",
      })
    ).toBe(INITIAL_STORY_STATE);
  });

  it("updates a due fee", () => {
    const next = storyReducer(INITIAL_STORY_STATE, {
      type: "toggle_fee",
      feeId: "serrano",
    });
    expect(overdueFees(next)).toHaveLength(2);
    expect(overdueTotalEur(next)).toBe(125);
  });

  it("passes a level only after all elements are achieved", () => {
    expect(
      storyReducer(INITIAL_STORY_STATE, {
        type: "pass_level",
        dateLabel: "4 de diciembre de 2026",
      })
    ).toBe(INITIAL_STORY_STATE);
    const complete = storyReducer(INITIAL_STORY_STATE, {
      type: "toggle_element",
      elementId: "flic",
    });
    expect(readyToPass(complete)).toBe(true);
    const passed = storyReducer(complete, {
      type: "pass_level",
      dateLabel: "4 de diciembre de 2026",
    });
    expect(passed.levelPassedOn).toBe("4 de diciembre de 2026");
    expect(
      storyReducer(passed, { type: "toggle_element", elementId: "flic" })
    ).toBe(passed);
  });

  it("splits the coach sessions and leaves the rest in order", () => {
    const sessions = coachSessions(INITIAL_STORY_STATE, "Marta");
    expect(sessions.own.map(({ id }) => id)).toEqual(["base3", "gam"]);
    expect(sessions.rest.map(({ id }) => id)).toEqual([
      "iniciacion",
      "ritmica",
      "adultos",
    ]);
  });

  it("does not mutate the frozen input", () => {
    const frozen = deepFreeze(
      structuredClone(INITIAL_STORY_STATE)
    ) as StoryState;
    expect(() =>
      storyReducer(frozen, { type: "toggle_present", index: 2 })
    ).not.toThrow();
    expect(frozen.present).toEqual([0, 1, 3]);
  });
});
