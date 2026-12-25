"""Grades and encodes the baked skies. usage: python3 encode_sky.py <dir with S0..S2.rgbf> <assets dir>"""
import sys,os,json,numpy as np; from PIL import Image
D,O=sys.argv[1:3]; J=f'{O}/sky.json'; out=json.load(open(J)) if os.path.exists(J) else [{}]*3 # keeps the skies that are not baked again
SUN=[[-0.781269,0.130526,-0.610394],[-0.589249,0.694658,0.412596],[-0.832477,0.275637,-0.480631]]; DIR=[[13.78,7.90,3.06],[20.16,17.99,14.95],[6.6,5.3,3.9]] # the storm sun is dimmed by cloud; NAME=['golden','day','storm']
rng=np.random.default_rng(1)
for p in range(3):
    if not os.path.exists(f'{D}/S{p}.rgbf'): continue
    a=np.fromfile(f'{D}/S{p}.rgbf','<f4'); a=a.reshape(-1,int(round((a.size*4/3)**.5)),3); H,W,_=a.shape; w=1-(np.arange(H)+.5)/H; el=w**1.5*np.pi/2; az=((np.arange(W)+.5)/W-.5)*2*np.pi
    l=(a@np.array([.25,.65,.1]))[...,None]; low=np.exp(-(el/.16)**2)[:,None,None]
    if p==0: a=a*np.array([1.06,.93,.98]); a=a*(1-low*np.array([0,.12,-.10])); a=l+(a-l)*1.04
    if p==1: a=a*np.array([.99,.985,1.03])
    if p==2: # grey-blue rain clouds with a dull horizon and only a trace of the evening light
        g=l*np.array([.84,.96,1.12]); k=.86-.30*low; a=a*np.array([1.0,.93,.97])*(1-k)+g*k; a=a*np.clip(l/np.median(l),.3,1.8)**.7*(.62-.27*low)
    a=np.maximum(a,0).astype(np.float32); k=1/1.9 if p!=2 else 1/1.0; x=a*k; y=x*1.004/(1+x); e=np.clip(y,0,.9985)**(1/2.2); e=e*255+rng.uniform(-.5,.5,e.shape); Image.fromarray(np.clip(np.round(e),0,255).astype(np.uint8)).save(f'{O}/sky_{NAME[p]}.webp',quality=95,method=5)
    dw=np.cos(el)*np.gradient(el)*-1; s=np.array(SUN[p]); mean=(a.mean(1)*np.sin(el)[:,None]*np.abs(dw)[:,None]).sum(0)*2
    out[p]=dict(name=NAME[p],sun=s.round(5).tolist(),direct=DIR[p],gain=round(1/k,4),amb=mean.round(4).tolist(),horizon=a[-60:].mean((0,1)).round(4).tolist()); print(out[p])
json.dump(out,open(f'{O}/sky.json','w'))
