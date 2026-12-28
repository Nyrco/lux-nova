# Mesure les sons rendus : crête, niveau efficace, sonie approchée, centre spectral ; spectrogrammes en option.
import sys, os, glob, numpy as np
d = sys.argv[1]; im = set(sys.argv[2:]); SR = 44100; print('%-12s %6s %7s %7s %7s %7s %6s' % ('son', 'durée', 'crête', 'RMS dB', 'LUFS~', 'max.4s', 'centre'))
for f in sorted(glob.glob(d + '/*.raw')):
    x = np.frombuffer(open(f, 'rb').read(), '<i2').astype(float).reshape(-1, 2) / 32768; n = os.path.basename(f)[:-4]; m = x.mean(1); pk = np.abs(x).max(); act = np.where(np.abs(m) > .002)[0]; du = (act[-1] - act[0]) / SR if len(act) else 0
    fr = np.fft.rfftfreq(len(x), 1 / SR); hp = fr ** 2 / (fr ** 2 + 60 ** 2); sh = 1 + .58 * fr / np.sqrt(fr ** 2 + 1500 ** 2); k = np.fft.irfft(np.fft.rfft(x, axis=0) * (hp * sh)[:, None], n=len(x), axis=0); w = 17640; e = np.cumsum(np.r_[0, (k ** 2).sum(1)]); i = np.arange(0, max(1, len(k) - w), w // 4); bl = (e[np.minimum(i + w, len(k))] - e[i]) / w + 1e-12; lu = -.691 + 10 * np.log10(bl); g = lu[lu > -70]; g = g[g > (10 * np.log10(np.mean(10 ** (g / 10))) - 10)] if len(g) else np.array([-99.]); L = 10 * np.log10(np.mean(10 ** (g / 10)))
    r = np.sqrt((m[act[0]:act[-1] + 1] ** 2).mean()) if len(act) else 1e-6; F = np.abs(np.fft.rfft(m)); ce = (F ** 2 * fr).sum() / max(1e-9, (F ** 2).sum()); print('%-12s %6.1f %7.3f %7.1f %7.1f %7.1f %6.0f' % (n, du, pk, 20 * np.log10(r + 1e-9), L, lu.max(), ce))
    if n in im:
        from PIL import Image; N = 4096; H = 1024; W = np.hanning(N); q = np.array([np.abs(np.fft.rfft(m[j:j + N] * W)) for j in range(0, len(m) - N, H)]).T; S = 20 * np.log10(q / N + 1e-7); lim = int(4200 * N / SR); S = np.clip((S[:lim][::-1] + 105) / 62, 0, 1); Image.fromarray((S * 255).astype('uint8')).resize((1500, 520)).save(d + '/' + n + '.png')
