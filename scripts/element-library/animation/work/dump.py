import json,sys
for p in sys.argv[1:]:
    d=json.load(open(p)); print('##',d['elementKey'],d['scene'],{k:v for k,v in d.items() if k not in('timeline','elementKey','scene')})
    for ph in d['timeline']:
      if 'contact' in ph:
        c=ph['contact']; print('C',c['joint'],c['at'],{k:v for k,v in c.items() if k not in('keys','joint','at')})
        for k in c['keys']: print('   dt',k['dt'],json.dumps(k['pose']))
      else:
        f=ph['flight']; print('F',json.dumps({k:v for k,v in f.items() if k!='shapes'}))
        for s in f['shapes']: print('   u',s['u'],json.dumps(s['pose']))
