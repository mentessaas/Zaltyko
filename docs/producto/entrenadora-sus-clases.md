# A coach and her own classes

Since 2026-12-30.

- **Inviting her:** in Club, who invites somebody that trains can already choose her groups, by their leotard. It is optional, and only the groups of
  her sites. When she accepts, she is named in every active class of those groups and in their days to come, beside whoever gives them already.
- **Why it waits:** nobody without an account can be named in a class. The groups stay, as ids, in the entry the invitation leaves in `audit_log`
  (`metadata.groupIds`), so there is no SQL. A new link keeps them.
- **Coming in goes first:** if a class has ended, is full (six people) or whoever invited her has lost the permission, that class is not given and she
  comes in all the same. They are given right after the answer (`after`), so she does not wait for them. Club shows which groups she has. It is done once: if somebody takes her out later, nothing puts her back.
- **Hoy:** she sees, counts and opens her classes, and those given to nobody, which may be hers. The ones given to somebody else are below, folded, for
  the day she stands in. This only orders the screen: any coach of the site can still take any list. The same with no signal, and in the phone app,
  where they are below without folding and the reminders are only of her classes.
- The direction sees everything, as before.

Code: `src/modules/staff/application/invited-groups.ts`, `ofOthers` in `src/modules/owner-dashboard/application/club-day.ts`.
