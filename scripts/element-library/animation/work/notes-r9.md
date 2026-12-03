# Round 9 notes

Base: origin/main b8a7221d (886 accepted). Branch anim/r9. Clean room: no FIG PDFs or drawings, catalog text only.

## Checks (run from this folder)
- `work/r9_check.py` = r8_check plus: CREV (trunk spin over the 4 frames that end a take-off against the flight's
  spin), vault landing side from the key (Tsukahara / Yurchenko / Kasamatsu / `_bwd` = backward off the table,
  Kasamatsu's own half twist discounted) instead of "always table", and `landsnap` (facing change on the frames right
  after a touchdown on the hands, which r8_check let through as a round-off pivot).
- `work/r9_sweep.py OUT` runs r9_check over every accepted spec (8 processes).
- `work/r9_anchor.py` flight `land` vs the next contact `at`, and any pinned joint that jumps > 6 px.
- `work/r9_flightstats.py` pelvis/COM rise and travel per flight. `work/r9_frames.py`, `work/r9_outline.py` dumps.
- `work/r9_landing_montage.py PREFIX [--spread] specs...` 5 frames around the last touchdown (or 7 over the whole
  element), one row per spec. Montages of every changed element are in `work/sheets-r9/landings/`.
- `work/r9_saltodir.py` salto direction vs name (only-backward / only-forward keys, the biggest flight).

## Generators (`work/gen/r9/`, run from this folder)
- `lib.py` helpers. `arabian.py` (both arabians: salto turned the wrong way on screen). `snapfix.py` /
  `snapfix_best.py` (landing after an odd half-twist count written with the new facing and mirrored limbs; tries
  arms-up / mirrored post-twist shapes / no absorption template and keeps the first variant that passes).
- `anchorfix.py` (landing anchor mismatch; keeps whichever of "move the contact" / "move the flight landing" adds no
  problem). `handspring_fwd.py`, `aerials.py`, `mpb_salto_half_turn.py`, `mpb_dauser.py`, `mpb_diamidov.py`,
  `mpb_glide_kip.py`, `mrg_lcross_press.py`, `three_quarter.py`, `timer_twists.py`, `mag_tsuk_twins.py`,
  `bb_jump_walkover.py`, `walkover_close.py`, `bb_salto_direction.py` (beam dismounts turning the wrong way;
  `--mirror`, `--takeoff-dt`, `--gainer-takeoff` steps), `bb_gainer_end.py` (gainer vs end saltos). Each file's docstring says what was wrong and what changed.
- `base_mpb_ua.json` / `base_mpb_hg.json`: the round-8 timelines the parallel-bars salto generator starts from.

## Decisions
- Aerials: COM rise 0.22 m (pelvis +0.5 m over standing, i.e. about head height when inverted), 1.4 m between the
  take-off foot and the first landing foot, legs ~140 deg apart in the air, kicking leg lands first, then the other,
  feet close at the end. Cartwheel in front view (it turns in the picture plane), walkover in side view.
- Matsunaga drawn tucked (the name gives no shape; Fokin is the stretched one). Torres catches in support just before
  the vertical and stops in handstand (a swing down from that catch would need the shoulders over-extended).
- Dauser: Makuts drawn as a 540 deg turn on one pivot; the change of supporting arm is not drawn (2D).
- One-rail handstands cannot be told from two-rail ones in a side view; the Healy that must follow them is shown.
- Three-quarter turns: 269 when the facing changes across the flight, 270 with the twist window ending at 0.8 when it
  does not (Python's round(1.5) = 2 made the facing snap on the touchdown frame).
- Beam dismounts: every salto_bwd / gainer turned forward and every salto_fwd backward (r9_saltodir.py). Gainers keep
  facing +1 and travel forward with a backward turn; plain backward saltos are mirrored (back to the landing side,
  travel backward); forward saltos keep facing +1 with a forward turn. The gainer/end pairs with 2 1/2 and 3 twists
  had become identical once their landing anchors were fixed; the mirror makes them distinct.

## Not fixed (reported)
- Chartrand (hang at the rail ends): a hang swing at the end of the rails needs ~1.8 m beyond the rails; the parallel
  bars scene ends 0.5 m past them. Every variant left the canvas. Kept its round-8 timeline (now its own frames).
- CREV on bar releases: the engine's launch-tangent fit turns the trunk back for 2 frames before release on hang and
  support releases (tested 10 key variants on the Solis base; it never goes away). List in the report.
- `landsnap` (new check) on 10 accepted elements that land on the hands after a half twist with the old facing.

## Round 9b (coordinator review of a07f591d)
- `work/r9_saltodir2.py`: salto direction vs name on beam and floor (not vaults), longest flight, facing at the last
  contact before it; a key naming both directions takes the first one (the take-off; after a half turn the screen
  sign stays). 0 mismatches after these fixes.
- Flipped with `bb_salto_direction.py`: bb_dismount_aerial_walkover_fwd_{half,full,one_half}_twist (now forward),
  bb_dismount_arabian_double_salto_fwd_tucked and bb_lobaznyuk_arabian_salto_tucked (backward take-off sign),
  bb_jump_fwd_half_twist_salto_bwd_tucked and mfx_jump_fwd_half_turn_double_salto_bwd_tucked (forward take-off sign).
  The arabian double's push-off ends 5 deg back (`--arabian-double-takeoff`; the 0 deg push turned the trunk forward
  at release, more lean broke the launch fit).
- `bb_jump_handspring.py`: bb_jump_bwd_half_twist_handspring_fwd, both flights counter-clockwise, hand support and
  landing mirrored, feet land at beam@158 (the other side of the hands).
- `bb_cartwheel_salto.py`: bb_dismount_aerial_cartwheel_into_salto_bwd_tucked (Kim) rebuilt: face-on aerial cartwheel
  along the beam, quarter turn on the second foot to the side view with the back to the end (facing -1), then the
  round-8 tucked salto mirrored (backward, clockwise) onto the mat.
