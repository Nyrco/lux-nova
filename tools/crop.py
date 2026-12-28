# Loupe : python3 tools/crop.py sortie.png colonnes zoom image x y l h [image x y l h ...]
import sys
from PIL import Image
o,c,z=sys.argv[1],int(sys.argv[2]),int(sys.argv[3]); a=sys.argv[4:]; L=[]
for i in range(0,len(a),5):
    x,y,w,h=map(int,a[i+1:i+5]); L.append(Image.open(a[i]).convert('RGB').crop((x,y,x+w,y+h)).resize((w*z,h*z),Image.NEAREST))
W=max(m.width for m in L); H=max(m.height for m in L); r=(len(L)+c-1)//c; O=Image.new('RGB',(W*c+6*(c-1),H*r+6*(r-1)))
for i,m in enumerate(L): O.paste(m,((i%c)*(W+6),(i//c)*(H+6)))
O.save(o)
