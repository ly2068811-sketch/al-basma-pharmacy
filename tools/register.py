import json,sys,re,numpy as np
from scipy.spatial import cKDTree
R=sys.argv[1]
MAP={'Clavicler':'FMA13322','Scapular':'FMA13395','Humerusr':'FMA23130','Radiusr':'FMA23464','Ulnar':'FMA23467',
'Scaphoid_boner':'FMA24435','Lunate_boner':'FMA24437','Triquetrum_boner':'FMA24439','Pisiform_boner':'FMA24441','Trapezium_boner':'FMA24443','Trapezoid_boner':'FMA23725','Capitate_boner':'FMA24446','Hamate_boner':'FMA24448',
'First_metacarpal_boner':'FMA24464','Second_metacarpal_boner':'FMA24466','Third_metacarpal_boner':'FMA24468','Fourth_metacarpal_boner':'FMA24470','Fifth_metacarpal_boner':'FMA24472',
'Proximal_phalanx_of_first_finger_of_handr':'FMA24450','Distal_phalanx_of_first_finger_of_handr':'FMA24459',
'Proximal_phalanx_of_second_finger_of_handr':'FMA24451','Middle_phalanx_of_second_finger_of_handr':'FMA24455','Distal_phalanx_of_second_finger_of_handr':'FMA24460',
'Proximal_phalanx_of_third_finger_of_handr':'FMA24452','Middle_phalanx_of_third_finger_of_handr':'FMA24456','Distal_phalanx_of_third_finger_of_handr':'FMA24461',
'Proximal_phalanx_of_fourth_finger_of_handr':'FMA24453','Middle_phalanx_of_fourth_finger_of_handr':'FMA24457','Distal_phalanx_of_fourth_finger_of_handr':'FMA24462',
'Proximal_phalanx_of_fifth_finger_of_handr':'FMA24454','Middle_phalanx_of_fifth_finger_of_handr':'FMA24458','Distal_phalanx_of_fifth_finger_of_handr':'FMA24463'}
def obj(f):return np.array([list(map(float,l.split()[1:4])) for l in open(f) if l.startswith('v ')])
z=json.load(open(R+'/z.json'))
B={k:obj(f'{R}/v3/{v}.obj') for k,v in MAP.items()}
Z={k:np.array(z['bones'][k]) for k in MAP}
def to_bp(p):return np.stack([p[:,0],-p[:,2],p[:,1]],1)  # axis guess
Zb={k:to_bp(v) for k,v in Z.items()}
def umeyama(a,b,scale=True,s0=1.0):
    ma,mb=a.mean(0),b.mean(0);A,Bc=a-ma,b-mb;U,S,Vt=np.linalg.svd(Bc.T@A/len(a));D=np.eye(3);D[2,2]=np.sign(np.linalg.det(U@Vt))
    Rm=U@D@Vt;s=(S*np.diag(D)).sum()/((A**2).sum()/len(a)) if scale else s0;t=mb-s*Rm@ma;return s,Rm,t
def icp(src,dst,s,Rm,t,iters=40,scale=True):
    tr=cKDTree(dst)
    for _ in range(iters):
        p=s*src@Rm.T+t;d,i=tr.query(p);keep=d<np.percentile(d,90)
        s2,R2,t2=umeyama(src[keep],dst[i[keep]],scale,s);s,Rm,t=s2,R2,t2
    d,_=tr.query(s*src@Rm.T+t);return s,Rm,t,float(np.median(d))
# global init on big bones
big=['Humerusr','Radiusr','Ulnar','Scapular','Clavicler']
A=np.concatenate([Zb[k] for k in big]);Bc=np.concatenate([B[k] for k in big])
s0=np.sqrt(((Bc-Bc.mean(0))**2).sum(1).mean()/((A-A.mean(0))**2).sum(1).mean());t0=Bc.mean(0)-s0*A.mean(0)
s,Rm,t,err=icp(A,Bc,s0,np.eye(3),t0,60)
print('global scale %.3f err %.2fmm'%(s,err))
T={}
import itertools
def pca(P):
    c=P.mean(0);u,sv,vt=np.linalg.svd(P-c,full_matrices=False);return c,vt
for k in MAP:
    src,dst=Zb[k],B[k]
    cs,Vs=pca(src);cd,Vd=pca(dst)
    s_init=np.sqrt(((dst-cd)**2).sum(1).mean()/((src-cs)**2).sum(1).mean())
    best=None
    cands=[np.eye(3)]
    for sg in itertools.product([1,-1],repeat=3):
        Rc=Vd.T@np.diag(sg)@Vs
        if np.linalg.det(Rc)>0:cands.append(Rc)
    for Rc in cands:
        t0=cd-s_init*Rc@cs
        r=icp(src,dst,s_init,Rc,t0,50,scale=True)
        # symmetric check: dst->src distance too (avoid collapsing)
        p=r[0]*src@r[1].T+r[2];back=float(np.median(cKDTree(p).query(dst)[0]))
        sc=r[3]+back
        if best is None or sc<best[0]:best=(sc,r)
    sk,Rk,tk,e=best[1];T[k]=(sk,Rk,tk);print(k,'err %.2fmm scale %.2f'%(best[0]/2,sk))
# landmarks
zt={k:cKDTree(v) for k,v in Z.items()}
L={v:[] for v in MAP.values()}
for name,pts in z['marks']:
    if len(pts)<2:continue
    P=np.array(pts);c=P.mean(0);u,sv,vt=np.linalg.svd(P-c);ax=vt[0];pr=(P-c)@ax;ends=[P[pr.argmin()],P[pr.argmax()]]
    best=None
    for k,tr in zt.items():
        for e in ends:
            d,_=tr.query(e)
            if best is None or d<best[0]:best=(d,k,e)
    d,k,e=best
    if d>0.6:continue
    sk,Rk,tk=T[k];q=sk*to_bp(e[None])@Rk.T+tk
    bi=cKDTree(B[k]).query(q)[1][0];nm=re.sub(r'[ij]$','',name)
    L[MAP[k]].append({'n':nm.replace('_',' '),'p':[round(float(x),2) for x in B[k][bi]],'d':round(float(d),2)})
json.dump(L,open(R+'/landmarks.json','w'),indent=0)
for k,v in L.items():print(k,len(v),[x['n'] for x in v][:30])
