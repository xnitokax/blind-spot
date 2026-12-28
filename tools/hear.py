# tools/hear.mjs で録った音を測る：声と曲の差・声の頭に残る効果音・大きさのばらつき・割れ・長い無音。使い方：python3 tools/hear.py 章-幕 …（例 1-0 3-2）
import os
import json,sys,tempfile,numpy as np
from scipy.signal import lfilter
S=tempfile.gettempdir()+'/koe-hear/'
def kw(x,sr): # だいたい耳の感じ方に合わせる（K 特性）
    from math import pi,tan,sqrt
    f0,G,Q=1681.97,3.99984,.70718; K=tan(pi*f0/sr); Vh=10**(G/20); Vb=Vh**.4996667; a0=1+K/Q+K*K
    x=lfilter([(Vh+Vb*K/Q+K*K)/a0,2*(K*K-Vh)/a0,(Vh-Vb*K/Q+K*K)/a0],[1,2*(K*K-1)/a0,(1-K/Q+K*K)/a0],x)
    f0,Q=38.1355,.50033; K=tan(pi*f0/sr); a0=1+K/Q+K*K
    return lfilter([1,-2,1],[1,2*(K*K-1)/a0,(1-K/Q+K*K)/a0],x)
db=lambda v: 20*np.log10(max(v,1e-6))
rows={}
def env(v,sr,w=.05): n=max(1,int(w*sr)); c=np.concatenate([[0],np.cumsum(v**2)]); return lambda a,b: (lambda i: np.sqrt((c[i+n]-c[i])/n))(np.arange(max(0,a),min(len(v)-n,max(a+1,b-n)),max(1,n//4)))
for k in sys.argv[1:]:
    if not os.path.exists(S+f'A_{k}.json'): continue  # 録っていない幕は飛ばす
    J=json.load(open(S+f'A_{k}.json')); sr=J['sr']/2; raw=np.fromfile(S+f'A_{k}.pcm','<i2').reshape(-1,8192,5)/32767*2
    n=min(len(raw),len(J['at'])); a0=J['at'][0]; X=np.zeros((int((J['at'][n-1]-a0)*sr)+9000,5)); miss=0
    for i in range(n): p=int(round((J['at'][i]-a0)*sr)); X[p:p+8192]=raw[i]
    lost=len(X)-9000+8192-n*8192
    W=[kw(X[:,c],sr) for c in range(5)]; E=[env(w,sr) for w in W]
    L=J['log']; t=[l for l in L if l[1]=='文字' and l[2] in('shisho','me')]; on=[]
    d=[]
    for l in t:
        a=int((l[9]-a0)*sr); seg=np.abs(X[max(0,a-int(.2*sr)):a+int(1.0*sr),4]); z=np.nonzero(seg>.004)[0]
        if len(z) and z[0]>10: d.append(z[0]/sr-.2)
    off=np.median(d); at=lambda x:int((x-a0+off)*sr)
    M=X[:,0]; mdb=lambda a:db(a.max()) if len(a) else -120
    print(f'=== {k} {len(M)/sr:.0f}秒 落ちた{lost/sr:.1f}秒 ずれ{off*1000:.0f}ms(ばらつき{np.std(d)*1000:.0f}) ピーク{db(np.abs(M).max()):.1f} -5超{np.mean(np.abs(M)>.562)*100:.3f}%')
    V=[]
    for l in L:
        a=at(l[9])
        if l[1]=='声':
            s=next((s for s in J['st'] if abs(s[0]-l[0])<30),None)
            if not s: continue
            b=a+int(s[1]*sr); e=E[2](a,b); e=e[e>10**(-45/20)]
            if not len(e): print('  鳴っていない声?',l[2]); continue
            v=db(np.sqrt(np.mean(e**2))); mu=db(np.sqrt(np.mean(E[1](a,b)**2))); fx=mdb(E[3](a,b)); tx=mdb(E[4](a,b)); V.append((v,mu,fx,tx,l[2]))
            
            if fx>v-9:
                q=E[3](a,b); h=max(1,int(.05*sr)//4)/sr; last=next((z for z in reversed(L[:L.index(l)]) if z[1]=='音'),None)
                pr=lambda x,y: round(mdb(q[int(x/h):int(y/h)]) if int(y/h)<=len(q) else -120)
                print(f'  声{v:.0f} 0-.2秒{pr(0,.2)} .2-.4秒{pr(.2,.4)} .4-.8秒{pr(.4,.8)} 終わり頃{round(mdb(q[-20:]))} 音={last[2]} {l[9]-last[9]:.1f}秒前',l[2][:16])
        elif l[1]=='音': 
            q=E[3](a,a+int(3.2*sr)); rows.setdefault('音 '+l[2],[]).append((mdb(q),q.argmax()*max(1,int(.05*sr)//4)/sr if len(q) else 0,db(np.sqrt(np.mean(E[1](a,a+int(2*sr))**2)))))
        elif l in t:
            q=E[4](a-200,a+int(.5*sr)); rows.setdefault('吹き出し '+l[2]+('…だけ' if not l[3].strip('…。,. ') else ''),[]).append((mdb(q),q.argmax()*max(1,int(.05*sr)//4)/sr if len(q) else 0,db(np.sqrt(np.mean(E[1](a,a+int(.4*sr))**2)))))
            vv=mdb(E[2](a,a+int(.25*sr)))
            if vv>-32: print('  声の途中で吹き出しの音',l[3][:20],round(vv,1))
    if V:
        A=np.array([v[:4] for v in V]); print(f'  声{len(V)}本 中ほど{np.median(A[:,0]):.1f} 幅{A[:,0].min():.1f}〜{A[:,0].max():.1f} 曲との差 中ほど{np.median(A[:,0]-A[:,1]):.1f} 最小{(A[:,0]-A[:,1]).min():.1f}'); lo=min(V); print('  いちばん小さい声',round(lo[0],1),lo[4])
    q=np.maximum.reduce([E[c](0,len(M)) for c in range(1,5)]); st=max(1,int(.05*sr)//4)/sr; r=0
    for i,s in enumerate(q<10**(-58/20)):
        r=r+1 if s else 0
        if r*st>2.5 and abs(r*st-2.5)<st: tt=i*st+a0-off; print('  2.5秒より長い無音',round(i*st),'秒 前の台詞',next((l[3][:18] for l in reversed(L) if l[1]=='文字' and l[9]<tt),''))
for k,v in sorted(rows.items()): a=np.array(v); print(f'{k}: {len(v)}回 山{np.median(a[:,0]):.1f}（{a[:,0].min():.1f}〜{a[:,0].max():.1f}）山まで{np.median(a[:,1]):.2f}秒 曲{np.median(a[:,2]):.1f}')
