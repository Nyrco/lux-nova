# Assemble plusieurs captures en une planche : python3 tools/sheet.py sortie.png colonnes echelle img1 img2 ...
import sys
from PIL import Image
out,c,k=sys.argv[1],int(sys.argv[2]),float(sys.argv[3]); ims=[Image.open(f).convert('RGB') for f in sys.argv[4:]]
w,h=ims[0].size; w2,h2=int(w*k),int(h*k); r=(len(ims)+c-1)//c; o=Image.new('RGB',(w2*c,h2*r))
for i,m in enumerate(ims): o.paste(m.resize((w2,h2),Image.LANCZOS),((i%c)*w2,(i//c)*h2))
o.save(out)
