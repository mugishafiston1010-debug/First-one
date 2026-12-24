# Makes the night sky from the midday one, and its entry in sky.json
import numpy as np,json
from PIL import Image
import os;A=os.path.dirname(os.path.abspath(__file__))+'/../assets/'
im=np.asarray(Image.open(A+'sky_day.webp').convert('RGB')).astype(np.float32)/255;H,W=im.shape[:2]
y=im**2.2;L=y/(1.004-y)*1.9;v=(np.arange(H)+.5)/H;el=np.power(1-v,1.5)*90
sat=(L.max(2)-L.min(2))/np.maximum(L.max(2),1e-3);cl=np.clip((.42-sat)/.32,0,1);cl=cl*cl*(3-2*cl);lum=np.clip(L.mean(2)/3.5,0,1.3)
u=(np.arange(W)+.5)/W*2*np.pi;az=.78+.22*np.cos(u-4.4)+.08*np.cos(2*u+1);e=lambda k:np.exp(-el/k)[:,None]
glow=(e(5)*az)[...,None]*np.array([.040,.024,.020])+(e(20)*az)[...,None]*np.array([.0075,.0085,.018])
zen=np.array([.0026,.0052,.0150])*(1+.8*e(35)[...,None])
n=zen*(1-.30*cl[...,None])+glow*(1+.5*(cl*lum)[...,None])+(cl*lum)[...,None]*np.array([.0052,.0056,.0095])*e(45)[...,None]
gain=.12;q=n/gain;q=1.004*q/(1+q);out=np.power(q,1/2.2)*255;out=np.clip(out+np.random.default_rng(1).random(out.shape)-.5,0,255).astype(np.uint8)
Image.fromarray(out).resize((2048,512),Image.LANCZOS).save(A+'sky_night.webp',quality=92,method=6)
r=np.radians(el);dE=np.abs(np.gradient(r));amb=(n.mean(1)*(np.cos(r)*np.sin(r)*dE)[:,None]).sum(0)*2
s=[k for k in json.load(open(A+'sky.json')) if k['name']!='night'];a=np.array([.46,.66,-.59]);a/=np.linalg.norm(a)
s.append(dict(name='night',sun=[round(float(t),5) for t in a],direct=[.085,.120,.200],gain=gain,amb=[round(float(t),4) for t in amb],horizon=[round(float(t),4) for t in n[-8:].mean((0,1))]));json.dump(s,open(A+'sky.json','w'));print(amb,s[-1])
