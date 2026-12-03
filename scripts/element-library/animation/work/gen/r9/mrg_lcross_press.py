"""Rings: mrg_l_cross_press_bent_body_to_inverted_cross shared its timeline with the straight-body press from the
cross. Its own facts: it starts in an L-cross (legs held forward at 90 deg) that must be shown as a stop, and the
press to the inverted cross is done with the body bent: shoulders lean forward, hips rise with the legs still piked,
then the legs open to the inverted cross, held 2 s. Side view with spread arms, as in the round-8 rings specs."""
import sys, os, copy
sys.path.insert(0, os.path.dirname(__file__))
from lib import load, save


def P(t, arms, legs):
    return {'torso': t, 'arm_n': [arms, arms], 'arm_f': [arms, arms], 'leg_n': [legs, legs], 'leg_f': [legs, legs],
            'head': 0, 'facing': 1, 'front': 0, 'spread': 1.0}


L = P(0, 0, 90)
keys1 = [{'dt': 0, 'pose': L}, {'dt': 1.0, 'pose': L}]                         # L-cross, a clear stop
keys2 = [{'dt': 0, 'pose': L},
         {'dt': 0.5, 'pose': P(45, 25, 125)},                                    # shoulders forward, hips start up
         {'dt': 0.5, 'pose': P(100, 60, 170)},                                   # hips over the rings, still piked
         {'dt': 0.45, 'pose': P(160, 120, 250)},                                 # inverted, legs below the hips
         {'dt': 0.45, 'pose': P(180, 160, 330)},                                 # legs open upward
         {'dt': 0.3, 'pose': P(180, 180, 360)}]
keys3 = [{'dt': 0, 'pose': P(180, 180, 360)}, {'dt': 2.0, 'pose': P(180, 180, 360)}]
s = load('mrg_l_cross_press_bent_body_to_inverted_cross')
s['timeline'] = [{'contact': {'joint': 'haf', 'at': 'rings', 'view': 'side', 'keys': keys1}},
                 {'contact': {'joint': 'haf', 'at': 'rings', 'view': 'side', 'keys': keys2}},
                 {'contact': {'joint': 'haf', 'at': 'rings', 'view': 'side', 'keys': keys3}}]
s['poster'] = {'main': 70, 'ghosts': [0, 48]}
print(save(s))
