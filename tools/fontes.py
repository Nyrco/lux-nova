# Rassemble les polices libres (OFL) en un seul fichier JSON base64, chargé par js/ui/dom.js.
import base64, json, os
B='.cache/fontes'; L=[('Metamorphous','metamorphous','latin-400-normal',400,'normal'),('Alegreya Sans','alegreya-sans','latin-400-normal',400,'normal'),('Alegreya Sans','alegreya-sans','latin-500-normal',500,'normal'),('Alegreya Sans','alegreya-sans','latin-700-normal',700,'normal'),('Alegreya Sans','alegreya-sans','latin-400-italic',400,'italic'),('Alegreya','alegreya','latin-400-normal',400,'normal'),('Alegreya','alegreya','latin-400-italic',400,'italic'),('Alegreya','alegreya','latin-700-normal',700,'normal')]
o=[]
for fam,p,f,w,s in L:
    d=open(f'{B}/{p}/files/{p}-{f}.woff2','rb').read(); o.append({'f':fam,'w':w,'s':s,'d':base64.b64encode(d).decode()}); print(fam,w,s,len(d))
json.dump(o,open('assets/fontes.json','w')); print(os.path.getsize('assets/fontes.json'))
