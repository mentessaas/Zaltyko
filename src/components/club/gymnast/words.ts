import type { Leotard } from "@/lib/club-ui/design";

/** "El gimnasta" in a singlet and "La gimnasta" in a leotard: what the group wears is all that is known. */
export const theGymnast = ({ shape }: Pick<Leotard, "shape">) => (shape === "singlet" ? "El gimnasta" : "La gimnasta");
