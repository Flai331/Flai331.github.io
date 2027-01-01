# Testfilm 1080x1920: Karten mit echter Titelschrift und Fußzeile werden nacheinander hingelegt
import sys,math,random,subprocess,numpy as np
from PIL import Image,ImageDraw,ImageFont,ImageFilter
V,H=1080,1920;tisch,out=sys.argv[1],sys.argv[2];rng=np.random.default_rng(1)
B='/root/np/node_modules/@saeris/typeface-beleren-bold/Beleren2016-Bold.ttf'
def karte(n,nr,s,f,seed,kosten=2):
    r=random.Random(seed);k=Image.new('RGB',(1260,1760),(18,16,16));d=ImageDraw.Draw(k)
    d.rounded_rectangle((52,52,1208,1630),40,fill=f);hell=tuple(min(255,c+35) for c in f)
    d.rounded_rectangle((75,82,1185,196),34,fill=hell,outline=(30,30,30),width=6);d.text((105,139),n,font=ImageFont.truetype(B,66),fill=(5,5,5),anchor='lm')
    for i in range(kosten):
        x=1140-i*68;d.ellipse((x-29,110,x+29,168),fill=(205,198,190));d.text((x,139),'1W'[i>0],font=ImageFont.truetype(B,42),fill=(10,10,10),anchor='mm')
    a=Image.new('RGB',(1090,790),tuple(r.randrange(40,220) for _ in'abc'));e=ImageDraw.Draw(a)
    for _ in range(18):
        x,y,w=r.randrange(-50,1000),r.randrange(-50,700),r.randrange(100,500);getattr(e,r.choice(['ellipse','rectangle']))((x,y,x+w,y+w*.7),fill=tuple(r.randrange(256) for _ in'abc'))
    k.paste(a.filter(ImageFilter.GaussianBlur(5)),(85,205));d.rounded_rectangle((75,1000,1185,1106),30,fill=hell,outline=(30,30,30),width=6);d.text((105,1053),'Creature',font=ImageFont.truetype(B,54),fill=(5,5,5),anchor='lm')
    d.rectangle((90,1115,1170,1590),fill=(238,232,220))
    for i in range(5):d.text((120,1150+i*70),'Flying, vigilance and some more'[:22+r.randrange(8)],font=ImageFont.load_default(50),fill=(20,20,20))
    g=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',30);d.text((70,1642),f'C {int(nr):04d}',font=g,fill=(235,235,235));d.text((70,1682),f'{s} • EN',font=g,fill=(235,235,235))
    m=Image.new('L',k.size,0);ImageDraw.Draw(m).rounded_rectangle((0,0,1259,1759),64,fill=255);k.putalpha(m);return k
KA=[karte('Savannah Lions',146,'FDN',(222,214,188),1,1),karte('Serra Angel',33,'DOM',(222,214,188),2,3),karte('Shock',203,'FDN',(200,100,75),3,1),karte('Lyra Dawnbringer',26,'DOM',(225,205,150),4,3)]
x=np.linspace(0,60,V)[None,:];y=np.linspace(0,60,H)[:,None]
b={'hell':np.full((H,V),205.),'holz':150+18*np.sin(y*3+2*np.sin(x*.3))+8*np.sin(y*11),'dunkel':np.full((H,V),38.)}[tisch];b=np.clip(np.stack([b,b*.88,b*.72],2),0,255).astype('uint8')
base=Image.fromarray(b);CX,CY,BW=540,830,int(sys.argv[3]) if len(sys.argv)>3 else 790
fps=10;f=[(None,0,0,0)]*20
for k,w in zip(KA,[1.5,-2.5,0,2]):
    q=k.resize((BW,int(BW*88/63)),Image.LANCZOS).rotate(w,expand=True,resample=Image.BICUBIC).filter(ImageFilter.GaussianBlur(1.1))
    for i in range(5):f.append((q,(1-i/5)*1100,200,0))
    for i in range(34):f.append((q,4*math.sin(i*.5),4*math.cos(i*.4),0))
    for i in range(5):f.append((q,-i/5*1100,0,0))
    f+=[(None,0,0,0)]*5
f+=[(None,0,0,0)]*120
p=subprocess.Popen(['ffmpeg','-y','-loglevel','error','-f','rawvideo','-pix_fmt','rgb24','-s',f'{V}x{H}','-r',str(fps),'-i','-','-pix_fmt','yuvj420p','-c:v','mjpeg','-q:v','4',out],stdin=subprocess.PIPE)
for q,dx,dy,_ in f:
    im=base.copy()
    if q:im.paste(q,(int(CX+dx-q.width/2),int(CY+dy-q.height/2)),q)
    a=np.asarray(im).astype('int16');a=np.clip(a+rng.integers(-7,8,(H,V,1),dtype='int16'),0,255).astype('uint8');p.stdin.write(a.tobytes())
p.stdin.close();p.wait();print(tisch,len(f)/fps,'s')
