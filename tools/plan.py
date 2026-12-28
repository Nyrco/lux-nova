import json, sys
from PIL import Image, ImageDraw, ImageFont
d=json.load(open(sys.argv[1])); W,H=d['W'],d['H']; k=3; im=Image.new('RGB',(W*k,H*k)); px=im.load(); C={0:(222,214,186),1:(70,60,50),2:(196,150,96),3:(120,80,40),4:(236,236,240),5:(90,90,110)}
for j in range(H):
    for i in range(W):
        c=C.get(int(d['b'][j*W+i]),(255,0,0))
        for a in range(k):
            for b in range(k): px[i*k+a,j*k+b]=c
g=ImageDraw.Draw(im); f=ImageFont.load_default(13)
for x in range(-70,61,5):
    X=(x-d['X0'])/d['q']*k; g.line([(X,0),(X,H*k)],fill=(200,60,60) if x%10==0 else (228,170,150),width=1)
    if x%10==0: g.text((X+2,2),str(x),fill=(160,0,0),font=f)
for z in range(-25,53,5):
    Z=(z-d['Z0'])/d['q']*k; g.line([(0,Z),(W*k,Z)],fill=(200,60,60) if z%10==0 else (228,170,150),width=1)
    if z%10==0: g.text((2,Z+2),str(z),fill=(160,0,0),font=f)
im.save(sys.argv[2])
