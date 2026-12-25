"""Paints the peeling bark of eucalyptus into layer 1 of bark.webp and bark_n.webp. usage: python3 euca_bark.py <assets dir>"""
import sys,numpy as np; from PIL import Image; from scipy import ndimage as ndi
O=sys.argv[1]; N=512; r=np.random.default_rng(4)
def no(sy,sx): a=ndi.gaussian_filter(r.normal(size=(N,N)).astype(np.float32),(sy,sx),mode='wrap'); return a/a.std()
# long vertical patches: old grey-brown bark in ribbons over cream, salmon and grey-green new bark
a=no(70,9)*.75+no(26,5)*.45+no(8,2)*.18; b=no(90,16); c=no(50,22); st=no(60,1.2)
col=np.array([.690,.640,.545])+.045*b[...,None]*np.array([1,.8,.55]); g=np.clip(c*.9-.2,0,1)[...,None]; col=col*(1-g*.6)+np.array([.500,.520,.430])*g*.6; p=np.clip(-c*.9-.5,0,1)[...,None]; col=col*(1-p*.5)+np.array([.660,.470,.350])*p*.5
old=np.clip((a-.55)*5,0,1)[...,None]; col=col*(1-old)+(np.array([.345,.285,.230])*(1+.16*st[...,None]))*old; col*=1+.035*st[...,None]; e=np.clip(old[...,0]-np.roll(old[...,0],2,1),-1,1); col*=(1-.35*np.maximum(-e,0)+.10*np.maximum(e,0))[...,None]
h=old[...,0]*1.0+.10*st; h=ndi.gaussian_filter(h,1,mode='wrap'); gx=(np.roll(h,-1,1)-np.roll(h,1,1))*1.6; gy=(np.roll(h,-1,0)-np.roll(h,1,0))*1.6; l=np.sqrt(gx*gx+gy*gy+1); nm=np.dstack([-gx/l*.5+.5,-gy/l*.5+.5,1/l*.5+.5])
for f,x,q in(('bark',col,80),('bark_n',nm,78)):
    im=np.asarray(Image.open(f'{O}/{f}.webp').convert('RGB')).copy(); im[N:2*N]=np.round(np.clip(x,0,1)*255); Image.fromarray(im).save(f'{O}/{f}.webp',quality=q,method=6)
