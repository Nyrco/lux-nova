import { titleOf } from './data.js';
import { conseil, maxTeams } from './conseil.js';
/** Exécute une action de conseil sur la simulation. Renvoie { ok, txt } ; les actions purement visuelles renvoient null. */
export function agir(S, a) {
  const s = S.s; if (!a) return null;
  switch (a.k) {
    case 'ouvrir': return S.open(a.id);
    case 'decintrer': { const r = S.strike(a.id, a.adresse ?? .6); return { ok: !!r, r }; }
    case 'embaucher': S.hire(a.m, a.n); return { ok: true };
    case 'equipe': { const e = S.equipeSage(); for (const k in e) S.hire(k, e[k]); return { ok: true }; }
    case 'batir': return S.build(a.id);
    case 'apprendre': return S.study(a.id);
    case 'quete': return S.quete();
    case 'emprunt': return S.emprunt();
    case 'peindre': return S.peindre();
    case 'commander': s.cde[a.m] = Math.min(3, s.cde[a.m] + 1); return { ok: true };
    case 'attelages': s.teams = Math.max(1, Math.min(maxTeams(S), a.n)); return { ok: true };
  }
  return null;
}
export { conseil, maxTeams, titleOf };
