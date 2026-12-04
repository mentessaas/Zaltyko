export type SessionWhen = "ended" | "now" | "later";
export type StorySession = {
  id: string;
  time: string;
  group: string;
  place: string;
  when: SessionWhen;
  recorded: boolean;
  count: number;
  capacity: number;
  coach: string;
  usesRoster?: true;
};
export type StoryFee = {
  id: string;
  family: string;
  gymnasts: string;
  amountEur: number;
  paid: boolean;
};
export type StoryElement = { id: string; name: string; achieved: boolean };
export type FamilyTab = "horario" | "avisos" | "niveles" | "cuotas";
export type StoryRole = "direction" | "coach";
export type ImportRow = {
  name: string;
  birthDate: string;
  group: string;
  duplicate: boolean;
};
export type StoryState = {
  roster: readonly string[];
  present: readonly number[];
  sessions: readonly StorySession[];
  fees: readonly StoryFee[];
  elements: readonly StoryElement[];
  levelPassedOn: string | null;
  familyTab: FamilyTab;
  role: StoryRole;
  imported: boolean;
};
export type StoryAction =
  | { type: "toggle_present"; index: number }
  | { type: "record_list"; sessionId: string }
  | { type: "toggle_fee"; feeId: string }
  | { type: "toggle_element"; elementId: string }
  | { type: "pass_level"; dateLabel: string }
  | { type: "set_family_tab"; tab: FamilyTab }
  | { type: "set_role"; role: StoryRole }
  | { type: "toggle_import" };

export const STORY_COACH = "Marta";
export const GYMNASTS_BEFORE_IMPORT = 61;
export const GYMNASTS_AFTER_IMPORT = 64;

export const IMPORT_ROWS: readonly ImportRow[] = [
  {
    name: "Lucía Marín",
    birthDate: "12/03/2015",
    group: "Base 3 GAF",
    duplicate: true,
  },
  {
    name: "Daniela Ruiz",
    birthDate: "04/09/2016",
    group: "Iniciación GAF",
    duplicate: false,
  },
  {
    name: "Paula Vega",
    birthDate: "21/01/2014",
    group: "Competición GAF",
    duplicate: false,
  },
  {
    name: "Inés Soto",
    birthDate: "30/06/2016",
    group: "Rítmica Pre-benjamín",
    duplicate: false,
  },
];

export const INITIAL_STORY_STATE: StoryState = {
  roster: [
    "Lucía M.",
    "Martina O.",
    "Vera S.",
    "Noa P.",
    "Irene G.",
    "Carla M.",
    "Alba R.",
  ],
  present: [0, 1, 3],
  sessions: [
    {
      id: "iniciacion",
      time: "16:30",
      group: "Iniciación GAF",
      place: "Pista 2 · Suelo y barra",
      when: "ended",
      recorded: true,
      count: 11,
      capacity: 14,
      coach: "Lola",
    },
    {
      id: "ritmica",
      time: "17:00",
      group: "Rítmica Pre-benjamín",
      place: "Tapiz de rítmica",
      when: "ended",
      recorded: false,
      count: 9,
      capacity: 12,
      coach: "Sara",
    },
    {
      id: "base3",
      time: "17:30",
      group: "Base 3 GAF",
      place: "Pista 1 · Suelo",
      when: "now",
      recorded: false,
      count: 0,
      capacity: 7,
      coach: STORY_COACH,
      usesRoster: true,
    },
    {
      id: "gam",
      time: "18:30",
      group: "Competición GAM",
      place: "Anillas y paralelas",
      when: "later",
      recorded: false,
      count: 6,
      capacity: 8,
      coach: STORY_COACH,
    },
    {
      id: "adultos",
      time: "19:00",
      group: "Adultos",
      place: "Pista 2 · Suelo",
      when: "later",
      recorded: false,
      count: 11,
      capacity: 14,
      coach: "Lola",
    },
  ],
  fees: [
    {
      id: "ortega",
      family: "Familia Ortega",
      gymnasts: "Martina O.",
      amountEur: 45,
      paid: true,
    },
    {
      id: "marin",
      family: "Familia Marín",
      gymnasts: "Lucía M. y Carla M.",
      amountEur: 80,
      paid: false,
    },
    {
      id: "serrano",
      family: "Familia Serrano",
      gymnasts: "Vera S.",
      amountEur: 45,
      paid: false,
    },
    {
      id: "prieto",
      family: "Familia Prieto",
      gymnasts: "Noa P.",
      amountEur: 45,
      paid: true,
    },
    {
      id: "gil",
      family: "Familia Gil",
      gymnasts: "Irene G.",
      amountEur: 45,
      paid: false,
    },
  ],
  elements: [
    { id: "rueda", name: "Rueda lateral en barra baja", achieved: true },
    { id: "vertical", name: "Vertical con voltereta", achieved: true },
    {
      id: "equilibrio",
      name: "Equilibrio en barra, 3 segundos",
      achieved: true,
    },
    { id: "flic", name: "Flic-flac con ayuda", achieved: false },
  ],
  levelPassedOn: null,
  familyTab: "horario",
  role: "direction",
  imported: false,
};

export function sessionCount(state: StoryState, session: StorySession): number {
  return session.usesRoster ? state.present.length : session.count;
}

export function missedLists(state: StoryState): StorySession[] {
  return state.sessions.filter(
    (session) => session.when === "ended" && !session.recorded
  );
}

export function overdueFees(state: StoryState): StoryFee[] {
  return state.fees.filter((fee) => !fee.paid);
}

export function overdueTotalEur(state: StoryState): number {
  return overdueFees(state).reduce((total, fee) => total + fee.amountEur, 0);
}

export function achievedCount(state: StoryState): number {
  return state.elements.filter((element) => element.achieved).length;
}

export function readyToPass(state: StoryState): boolean {
  return (
    state.elements.every((element) => element.achieved) &&
    state.levelPassedOn === null
  );
}

export function coachSessions(
  state: StoryState,
  coach: string
): { own: StorySession[]; rest: StorySession[] } {
  return {
    own: state.sessions.filter((session) => session.coach === coach),
    rest: state.sessions.filter((session) => session.coach !== coach),
  };
}

export function storyReducer(
  state: StoryState,
  action: StoryAction
): StoryState {
  switch (action.type) {
    case "toggle_present": {
      if (
        !Number.isInteger(action.index) ||
        action.index < 0 ||
        action.index >= state.roster.length
      )
        return state;
      const present = state.present.includes(action.index)
        ? state.present.filter((index) => index !== action.index)
        : [...state.present, action.index].sort((a, b) => a - b);
      return { ...state, present };
    }
    case "record_list": {
      const target = state.sessions.find(
        (session) => session.id === action.sessionId
      );
      if (!target || target.when === "later" || target.recorded) return state;
      return {
        ...state,
        sessions: state.sessions.map((session) =>
          session.id === action.sessionId
            ? { ...session, recorded: true }
            : session
        ),
      };
    }
    case "toggle_fee": {
      if (!state.fees.some((fee) => fee.id === action.feeId)) return state;
      return {
        ...state,
        fees: state.fees.map((fee) =>
          fee.id === action.feeId ? { ...fee, paid: !fee.paid } : fee
        ),
      };
    }
    case "toggle_element": {
      if (
        state.levelPassedOn !== null ||
        !state.elements.some((element) => element.id === action.elementId)
      )
        return state;
      return {
        ...state,
        elements: state.elements.map((element) =>
          element.id === action.elementId
            ? { ...element, achieved: !element.achieved }
            : element
        ),
      };
    }
    case "pass_level":
      return readyToPass(state)
        ? { ...state, levelPassedOn: action.dateLabel }
        : state;
    case "set_family_tab":
      return state.familyTab === action.tab
        ? state
        : { ...state, familyTab: action.tab };
    case "set_role":
      return state.role === action.role
        ? state
        : { ...state, role: action.role };
    case "toggle_import":
      return { ...state, imported: !state.imported };
    default:
      return state;
  }
}
