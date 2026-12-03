"""fx_walkover_bwd_to_handstand_turn_360 ended with the front (near) foot hanging 5 px above the floor, 25 px ahead of
the standing foot (r8_check lean -13, measured from that ankle). Add a last key that brings the front foot down
beside the standing one, so the element ends standing on both feet."""
import sys, os, copy
sys.path.insert(0, os.path.dirname(__file__))
from lib import load, save
s = load('fx_walkover_bwd_to_handstand_turn_360')
c = s['timeline'][-1]['contact']
last = c['keys'][-1]['pose']
if last['leg_n'] != [-180, -180]:
    q = copy.deepcopy(last); q['leg_n'] = [-180, -180]; q['leg_f'] = [-180, -180]
    c['keys'].append({'dt': 0.3, 'pose': q})
    print(save(s))
