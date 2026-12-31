/**
 * Balayages : depuis O, une grille d'angles ; on compte les rayons qui sortent sans toucher de face
 * visible, hors des vitrages.
 */
export async function floorQ({ nom, D, hit, vis, tout, b, f }) {
  const mid = f.mid ? f.mid.index.array : null;
  const coarse = f.coarse.index.array.subarray(0, f.coarse.drawRange.count);
  const V =
    { chapel: { O: [0, 1.8, 0.3], az: [-70, 70], el: [40, 62], pas: 1 } }[nom] ||
    JSON.parse(process.argv[4] || '{"O":[0,2,4],"az":[-50,50],"el":[0,60],"pas":2}');
  const pane = (o, d) =>
    b.panes.some((p) => {
      const q = p.f || {};
      return false;
    });
  for (const [n, I] of [['fin', vis], ['moyen', mid], ['gros', coarse]]) {
    if (!I) {
      continue;
    }

    let k = 0;
    const R = [];
    for (let el = V.el[1]; el >= V.el[0]; el -= V.pas) {
      let s = '';
      for (let az = V.az[0]; az <= V.az[1]; az += V.pas) {
        const e = (el * Math.PI) / 180;
        const a = (az * Math.PI) / 180;
        const d = [Math.cos(e) * Math.sin(a), Math.sin(e), -Math.cos(e) * Math.cos(a)];
        const [t] = hit(V.O, d, I, true);
        if (t > 1e8) {
          k++;
          s += '#';
        } else {
          s += '.';
        }
      }

      R.push(String(el).padStart(4) + ' ' + s);
    }

    console.log(n, 'faces', I.length / 3, 'rayons perdus', k);
    console.log(R.join('\n'));
  }
}
