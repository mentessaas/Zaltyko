# Round 8 notes (held elements of partly accepted batches)

Held set at origin/main 0fe9c746: 40 specs in batches that already had accepted keys
(fig-mag-2: 1, fig-mag-8: 1, fig-wag-10: 11, fig-wag-11: 27). Batches fig-mag-13 and fig-wag-3/4/6/7 have specs
but no accepted key at all (never reviewed); they are not part of this round.

Checks: `work/r8_check.py` (validators, momentum, per-flight spin with REVERSES on any scene, facing parity with
round-off hand pivots allowed, final lean, landing side), `work/check_*.py` from round 7, `work/r8_dups.py`
(identical exported frames), contact sheets `work/r8_sheet.py --zoom` (looked at for every accepted key).

Generators (re-run from this folder): `work/gen/fx_wag11.py` (arabians, whips, forward saltos with half twist,
round-off), `fx_double_bwd_tucked.py`, `fx_wag10.py` (ring leaps, sissone, tuck-to-split), `fx_stretched_double.py`,
`fx_straddle_front_support.py`, `fx_fouette_arabesque.py`, `fx_butterfly.py`, `mvt_compound.py`, `ub_swing_bwd.py`,
`ub_clear_underswing.py`; Codex workers: `codexA/r8_wag_floor.py` (handsprings, flic-flacs, Morandi; it also
writes the two aerials, which stay held), `codexB/fx_wag11_floor.py` (rolls, handstand turns, turn on the back);
contact `twist: {total}` display was added by hand to the five on-floor turn phases so the turn count shows.

Held after round 8: fx_aerial_walkover_fwd and fx_aerial_cartwheel_or_aerial_roundoff (pass the checks but the
flight is a salto-height flight, 1.05 m and 4.6 m long, and the cartwheel shows the legs together, not split).
