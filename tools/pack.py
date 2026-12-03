import json,sys,struct,re,numpy as np
R,OUT=sys.argv[1],sys.argv[2]
ORDER=['FMA13322','FMA13395','FMA23130','FMA23464','FMA23467','FMA24435','FMA24437','FMA24439','FMA24441','FMA24443','FMA23725','FMA24446','FMA24448',
'FMA24464','FMA24466','FMA24468','FMA24470','FMA24472','FMA24450','FMA24459','FMA24451','FMA24455','FMA24460','FMA24452','FMA24456','FMA24461','FMA24453','FMA24457','FMA24462','FMA24454','FMA24458','FMA24463']
def load(f):
    V=[];F=[]
    for l in open(f):
        if l.startswith('v '):V.append(list(map(float,l.split()[1:4])))
        elif l.startswith('f '):F.append([int(x.split('/')[0])-1 for x in l.split()[1:4]])
    V=np.array(V);F=np.array(F)
    q=np.round(V,3);u,inv=np.unique(q,axis=0,return_inverse=True);F=inv.reshape(-1)[F]
    F=F[(F[:,0]!=F[:,1])&(F[:,1]!=F[:,2])&(F[:,0]!=F[:,2])];return u,F
meshes={k:load(f'{R}/v3/{k}.obj') for k in ORDER}
allv=np.concatenate([v for v,_ in meshes.values()]);C=(allv.min(0)+allv.max(0))/2
def yup(p):p=(np.asarray(p)-C)/10.0;return np.stack([p[...,0],p[...,2],-p[...,1]],-1)  # cm, Y up, Z toward viewer(anterior)
L=json.load(open(f'{R}/landmarks.json'))
GEN=re.compile(r'^(Humerus|Radius|Ulna|Scapula|Clavicle|Bones of .*|Carpal bones|Metacarpal bones|Phalanges of hand)$')
BN={'FMA23130':'humerus','FMA23464':'radius','FMA23467':'ulna','FMA13395':'scapula','FMA13322':'clavicle'}
buf=bytearray();man=[]
for k in ORDER:
    v,f=meshes[k];vy=yup(v);lo,hi=vy.min(0),vy.max(0)
    q=np.round((vy-lo)/(hi-lo)*65535).astype('<u2')
    it='<u2' if len(v)<65536 else '<u4'
    po=len(buf);buf+=q.tobytes();
    while len(buf)%4:buf+=b'\0'
    io=len(buf);buf+=f.astype(it).tobytes()
    while len(buf)%4:buf+=b'\0'
    lm=[];seen=set()
    for x in L.get(k,[]):
        n=x['n']
        if GEN.match(n) or n in seen:continue
        low=n.lower();own=BN.get(k,'')
        if any(re.search(r'\b'+b+r'\b',low) for b in BN.values() if b!=own):continue
        if k not in BN and re.search(r'phalanx|metacarpal|carpal',low) and 'tubercle' not in low and 'hook' not in low and 'styloid' not in low:continue
        seen.add(n);lm.append({'n':n,'p':[round(float(a),3) for a in yup(np.array(x['p']))]})
    # generic landmarks for long hand bones: base/body/head along principal axis
    if k in ['FMA24464','FMA24466','FMA24468','FMA24470','FMA24472'] or (k not in BN and int(k[3:])>=24450 and int(k[3:])<=24463):
        c=vy.mean(0);u,s,vt=np.linalg.svd(vy-c);ax=vt[0]
        if ax[1]>0:ax=-ax   # point distally (down)
        pr=(vy-c)@ax;dist=vy[pr.argmax()];prox=vy[pr.argmin()];mid=vy[np.abs(pr).argmin()]
        isd=k in ['FMA24459','FMA24460','FMA24461','FMA24462','FMA24463']
        lm=[{'n':'Base','p':[round(float(a),3) for a in prox]},{'n':'Body (shaft)','p':[round(float(a),3) for a in mid]},
            {'n':'Tuberosity of distal phalanx' if isd else 'Head','p':[round(float(a),3) for a in dist]}]+[x for x in lm if x['n'] not in('Base','Head')]
    man.append({'id':k,'nv':len(v),'nf':len(f),'it':2 if it=='<u2' else 4,'po':po,'io':io,'min':[round(float(a),4) for a in lo],'max':[round(float(a),4) for a in hi],'lm':lm})
open(f'{OUT}/upper_limb.bin','wb').write(bytes(buf))
json.dump(man,open(f'{OUT}/upper_limb.json','w'),separators=(',',':'))
print(len(buf)/1e6,'MB',sum(m['nf'] for m in man),'faces')
for m in man:print(m['id'],m['nv'],m['nf'],[x['n'] for x in m['lm']])
