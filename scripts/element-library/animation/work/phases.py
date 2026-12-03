import json,sys
for p in sys.argv[1:]:
    d=json.load(open(p)); out=[]
    for ph in d['timeline']:
        if 'contact' in ph: c=ph['contact']; out.append(f"C:{c['joint']}@{c['at']}x{len(c['keys'])}")
        else: f=ph['flight']; out.append(f"F(r{f.get('riseM',f.get('apexAbove',f.get('durationS')))},rot{f['rotation']},tw{f.get('twist',0)})->{f['land']['joint']}@{f['land']['at']}")
    print(d['elementKey'], d['scene'], ' | '.join(out))
