# Modelo do Triangulate em numpy (plano 02-13). O que valeu: lum='k6', lumT='k6', amostra='linear', regra='hib'.
# Uso: py tools/compare/sondas/triangulate_modelo.py '{"lum":"k6","lumT":"k6","amostra":"linear","regra":"hib"}'
# Modelo do Triangulate em numpy para ajustar contra o gabarito (960x540 = 1920x1080 reduzido por média 2x2)
import numpy as np, json, sys, itertools
from PIL import Image
import os
G=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))+'/'
src=np.asarray(Image.open(G+'clips/carta.png').convert('RGB')).astype(float)/255
H,W=1080,1920
ys,xs=np.mgrid[0:H,0:W]; PX=xs+0.5-W/2; PY=-(ys+0.5-H/2)
T=np.array([0,.017,.034,.051,.068,.10,.137,.171,.24,.34,.51,.68,.85,1.0]); F=np.array([.788,.83,.854,.869,.881,.896,.907,.92,.935,.95,.97,.979,.994,1.0])
LUM={'709':lambda c:c@[.2126,.7152,.0722],'601':lambda c:c@[.299,.587,.114],'avg':lambda c:c.mean(-1),'max':lambda c:c.max(-1),'min':lambda c:c.min(-1),'hsl':lambda c:(c.max(-1)+c.min(-1))/2,'709lin':lambda c:((c**2.2)@[.2126,.7152,.0722])**(1/2.2),'k6':lambda c:c@[2/6,3/6,1/6],'r':lambda c:c[...,0],'g':lambda c:c[...,1],'b':lambda c:c[...,2]}
def render_camadas(scale=.125,levels=4,flip=True,thresh=0.,lum='709',ordem='peq_em_cima',src=src,sombra=True,flipy=False):
    out=np.zeros((H,W,3)); alfa=np.zeros((H,W))
    L=int(np.floor(levels+1e-3)); L=max(L,1)
    if scale<=0: return src.copy()
    seq=list(range(L)) if ordem=='peq_em_cima' else list(range(L))[::-1]
    for l in seq:
        sd=scale*H*(2/3)**l; h=sd*np.sqrt(3)/2
        py=-PY if flipy else PY
        qx=PX/sd-py/(2*h); qy=py/h; cx=np.floor(qx); cy=np.floor(qy); fx=qx-cx; fy=qy-cy; up=(fx+fy)<1
        sqx=np.where(up,cx+0.25,cx+0.75); sqy=cy+0.5
        X=(sqx+sqy*0.5)*sd; Y=sqy*h
        if flipy: Y=-Y
        sx=np.clip(np.floor(X+W/2).astype(int),0,W-1); sy=np.clip(np.floor(-Y+H/2).astype(int),0,H-1)
        c=src[sy,sx]; lu=LUM[lum](c)
        d=np.where(lu>0,np.floor(1/np.maximum(lu,1e-6))-1,99); d=np.minimum(d,L-1)
        sel=(d if flip else L-1-d)==l
        if sombra:
            a=(PX-py/np.sqrt(3))/sd; b=(PX+py/np.sqrt(3))/sd
            dd=np.minimum(np.abs(a-np.round(a)),np.abs(b-np.round(b)))*sd*np.sqrt(3)/2
            t=np.clip(dd/(h/2),0,1); c=c*np.interp(t,T,F)[...,None]
        vis=sel&(lu>=thresh)
        out[vis]=c[vis]; alfa[vis]=1
        if thresh>0: out[sel&(lu<thresh)]=0; alfa[sel&(lu<thresh)]=0
    return out
def render(scale=.125,levels=4,flip=True,thresh=0.,lum='max',ordem=None,src=src,sombra=True,flipy=False,regra='le',dx=0.,dy=0.,amostra='floor',lumT=None,sa=0.25,sb=0.5):
    if scale<=0: return src.copy()
    L=max(int(np.floor(levels+1e-3)),1)
    out=np.zeros((H,W,3)); feito=np.zeros((H,W),bool)
    ordemL=range(L) if regra!='sobe' else range(L-1,-1,-1)
    for l in ordemL:
        sd=scale*H*(2/3)**l; h=sd*np.sqrt(3)/2
        py=-PY if flipy else PY
        qx=PX/sd-py/(2*h); qy=py/h; cx=np.floor(qx); cy=np.floor(qy); fx=qx-cx; fy=qy-cy; up=(fx+fy)<1
        sqx=np.where(up,cx+sa,cx+1-sa); sqy=np.where(up,cy+sb,cy+1-sb)
        X=(sqx+sqy*0.5)*sd; Y=sqy*h
        if flipy: Y=-Y
        fxp=X+W/2+dx; fyp=-Y+H/2+dy
        if amostra=='linear':
            x0=np.clip(np.floor(fxp-0.5).astype(int),0,W-2); y0=np.clip(np.floor(fyp-0.5).astype(int),0,H-2); ax=np.clip(fxp-0.5-x0,0,1)[...,None]; ay=np.clip(fyp-0.5-y0,0,1)[...,None]
            c=(src[y0,x0]*(1-ax)+src[y0,x0+1]*ax)*(1-ay)+(src[y0+1,x0]*(1-ax)+src[y0+1,x0+1]*ax)*ay
        else:
            sx=np.clip(np.floor(fxp).astype(int),0,W-1); sy=np.clip(np.floor(fyp).astype(int),0,H-1); c=src[sy,sx]
        c0=c; lu=LUM[lum](c)
        d=np.maximum(np.where(lu>1e-6,np.ceil(1/np.maximum(lu,1e-6)-1e-4)-2,99),0)
        alvo=np.minimum(d,L-1) if flip else L-1-np.minimum(d,L-1)
        if regra=='inv' and not flip:
            lu2=1-lu; d2=np.where(lu2>1e-6,np.ceil(1/np.maximum(lu2,1e-6)-1e-4)-2,99); alvo=np.minimum(d2,L-1)
        if regra=='hib':
            if l==0: Tt=np.full(alvo.shape,1e9)
            if flip: para=(alvo<=l)
            else: Tt=np.minimum(Tt,l+alvo); para=(Tt<=l)
            fim=(l==L-1)
        elif regra in ('rec','recF'):
            if l==0: Tt=np.full(alvo.shape,1e9)
            if regra=='rec' or not flip: Tt=np.minimum(Tt,l+alvo)
            else: Tt=np.minimum(Tt,np.maximum(alvo,l))
            para=(Tt<=l); fim=(l==L-1)
        elif regra=='raiz':
            if l==0: alvo0=alvo
            para=(alvo0<=l); fim=(l==L-1)
        elif regra=='cadeia':
            if l==0: pedido=np.zeros_like(alvo)
            para=(alvo<=l)|(pedido==l); pedido=np.where(para,pedido,np.maximum(alvo,l+1)); fim=(l==L-1)
        elif regra=='sobe':
            para=(alvo>=l); fim=(l==0)
        else:
            para=(alvo<=l) if regra in('le','inv') else (alvo==l); fim=(l==L-1)
        if fim: para=np.ones_like(para)
        if sombra:
            a=(PX-py/np.sqrt(3))/sd; b=(PX+py/np.sqrt(3))/sd
            dd=np.minimum(np.abs(a-np.round(a)),np.abs(b-np.round(b)))*sd*np.sqrt(3)/2
            t=np.clip(dd/(h/2),0,1); c=c*np.interp(t,T,F)[...,None]
        if thresh>0: c=np.where((LUM[lumT or lum](c0)<thresh-1e-4)[...,None],0,c)
        m=para&~feito; out[m]=c[m]; feito|=m
    return out
def reduz(a): return a.reshape(540,2,960,2,3).mean((1,3))
def nota(img,caso):
    ref=np.asarray(Image.open(G+f'saida/ref/Triangulate/{caso}.png').convert('RGB')).astype(float)
    return np.abs(reduz(img)*255-ref).mean()
CASOS={'padrao':{},'Levels_1':{'levels':1},'Levels_3.25':{'levels':3.25},'Levels_10':{'levels':10},'Flip_Direction_False':{'flip':False},
 'Scale_0.25':{'scale':.25},'Scale_0.5':{'scale':.5},'Scale_0.75':{'scale':.75},'Scale_1':{'scale':1},'Threshold_0.25':{'thresh':.25},'Threshold_0.5':{'thresh':.5},'Threshold_0.75':{'thresh':.75},'Threshold_1':{'thresh':1}}
if __name__=='__main__':
    kw=json.loads(sys.argv[1]) if len(sys.argv)>1 else {}
    so=sys.argv[2].split(',') if len(sys.argv)>2 else list(CASOS)
    tot=[]
    for k in so:
        n=nota(render(**{**CASOS[k],**kw}),k); tot.append(n); print(f'{k:22s} {n:6.2f}')
    print('média',round(np.mean(tot),2))
