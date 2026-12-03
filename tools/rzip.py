import sys,io,zipfile,urllib.request
url,out,pat=sys.argv[1],sys.argv[2],sys.argv[3:]
class R(io.RawIOBase):
    def __init__(s):
        s.p=0;s.n=int(urllib.request.urlopen(urllib.request.Request(url,method='HEAD')).headers['Content-Length'])
    def seekable(s):return True
    def readable(s):return True
    def tell(s):return s.p
    def seek(s,o,w=0):
        s.p={0:o,1:s.p+o,2:s.n+o}[w];return s.p
    def readinto(s,b):
        if s.p>=s.n:return 0
        e=min(s.p+len(b),s.n)-1
        d=urllib.request.urlopen(urllib.request.Request(url,headers={'Range':f'bytes={s.p}-{e}'})).read()
        b[:len(d)]=d;s.p+=len(d);return len(d)
z=zipfile.ZipFile(io.BufferedReader(R(),buffer_size=1<<20))
names=z.namelist();print(len(names),names[:3])
import os;os.makedirs(out,exist_ok=True)
hits=[n for n in names if any(n.endswith(p) for p in pat)]
for n in hits:
    open(os.path.join(out,os.path.basename(n)),'wb').write(z.read(n))
print('got',len(hits))
