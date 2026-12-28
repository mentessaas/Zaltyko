/** The contract gives a club this long to take its data away and to change its mind. The database checks it too. */
export const CLUB_CLOSURE_DAYS = 30;

/** Shared JSON contract, without server imports. */
export interface ClubClosureState {
  clubName: string;
  /** Null when the club is not closing. */
  closure: { requestedAt: string; eraseOn: string } | null;
  /** It pays and would be charged again: asking to close stops that. */
  renews: boolean;
}

const plain = (name: string) => name.normalize("NFC").trim().replace(/\s+/gu, " ").toLocaleLowerCase("es");

/** Writing the name is a pause, not an exam: capitals and spaces do not matter. */
export function isClubName(written: string, clubName: string): boolean {
  return plain(written) === plain(clubName);
}
