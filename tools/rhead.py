import sys,io,zipfile,urllib.request,zlib,struct,concurrent.futures as cf,json
url,outjson=sys.argv[1],sys.argv[2]
def rng(a,b):return urllib.request.urlopen(urllib.request.Request(url,headers={'Range':f'bytes={a}-{b}'}),timeout=60).read()
n=int(urllib.request.urlopen(urllib.request.Request(url,method='HEAD')).headers['Content-Length'])
tail=rng(n-200000,n-1)
class B(io.BytesIO):pass
# build fake file: zeros + tail is heavy; instead parse EOCD manually
i=tail.rfind(b'PK\x05\x06');cnt,size,off=struct.unpack('<HII',tail[i+10:i+20])
cd=rng(off,off+size-1);p=0;ents=[]
while p<len(cd):
    s=struct.unpack('<4s6H3I5H2I',cd[p:p+46]);fl,el,cl=s[10],s[11],s[12];name=cd[p+46:p+46+fl].decode('cp437')
    ents.append((name,s[4],s[8],s[16]));p+=46+fl+el+cl
def head(e):
    name,meth,csz,lo=e
    if not name.endswith('.obj'):return None
    d=rng(lo,lo+30+400+4096);fl,el=struct.unpack('<HH',d[26:30]);data=d[30+fl+el:]
    try:txt=zlib.decompressobj(-15).decompress(data)[:1500].decode('latin1') if meth==8 else data[:1500].decode('latin1')
    except Exception as x:txt='ERR '+str(x)
    return [name,lo,csz,txt]
with cf.ThreadPoolExecutor(16) as ex:res=[r for r in ex.map(head,ents) if r]
json.dump(res,open(outjson,'w'));print(len(res));print(res[0][3][:600])
