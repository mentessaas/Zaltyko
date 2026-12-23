# CMU motion capture used here

* `88_07.bvh` — subject 88, trial 07, "cartwheel".

Source: BVH conversion of the CMU Graphics Lab Motion Capture Database by B. Hahne (cgspeed),
downloaded from https://github.com/una-dinosauria/cmu-mocap (`data/088/88_07.bvh`). Frame 0 of
each file is a T-pose added by the conversion; the engine skips it.

Credit line requested by CMU: "The data used in this project was obtained from mocap.cs.cmu.edu.
The database was created with funding from NSF EIA-0196217."

CMU allows free use of the data, including commercial use; it may not be resold as a mocap dataset.

The performer is an acrobat, not a gymnast; `elements.cartwheel_cmu` mirrors the take (right-hand
lead → left-hand lead), turns it to travel along +Z, retargets it to the gymnast's anatomical
channels and cleans it to gymnastics technique (straight arms and free legs, pointed toes, wide
straddle and straight body line when inverted, contacts re-pinned on one line).
