import { getTranslation } from '../../utils/i18n';

interface HomeViewProps {
  t: ReturnType<typeof getTranslation>;
}

export function HomeView({ t }: HomeViewProps) {
  return (
    <section className="view" id="home">
      <canvas id="bg"></canvas>
      <div className="hero">
        <div className="chips">
          <span>PAG</span>
          <span>SVGA</span>
          <span>Lottie</span>
          <span>VAP</span>
          <span>YYEVA</span>
          <span>Dual Channel</span>
          <span>GIF</span>
          <span>WebP</span>
          <span>APNG</span>
          <span>MP4</span>
          <span>MOV</span>
          <span>PNG Sequence ZIP</span>
        </div>
        <h1 dir="auto">{t.heroTitle}</h1>
        <p className="sub" dir="auto">{t.heroSub}</p>
        <p style={{ fontSize: '12px', color: '#a78bfa', margin: 0, fontWeight: 600 }}>
          {t.heroFreePreviewNote}
        </p>
        <button className="drop" id="drop" aria-label="Upload a file">
          <svg
            viewBox="0 0 24 24"
            fill="none"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M7 18a4 4 0 0 1-.5-8A6 6 0 0 1 18 9a4.5 4.5 0 0 1 0 9" />
            <path d="M12 21v-8M9 15l3-3 3 3" />
          </svg>
        </button>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap', justifyContent: 'center' }}>
          <button
            className="pill"
            onClick={() => document.getElementById('file')?.click()}
          >
            {t.heroOpenBtn}
          </button>
          <button
            type="button"
            className="pill"
            data-v="genius"
            id="heroOpenGeniusBtn"
            style={{
              background: 'linear-gradient(135deg, rgba(124, 92, 255, 0.26), #141422)',
              borderColor: 'rgba(183, 156, 255, 0.55)',
              color: '#ece3ff',
            }}
          >
            ⚡ SVGA Genius
          </button>
        </div>
        <input
          type="file"
          id="file"
          hidden
          accept=".motiontools,.vap,.yyeva,.svga,.json,.lottie,.gif,.webp,.png,.apng,.jpg,.jpeg,.mp4,.mov,.webm,.pag,.svg,.zip"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f && typeof (window as any).__recordUploadActivity === 'function') {
              const ext = f.name.split('.').pop()?.toUpperCase() || 'SVGA';
              const sz = (f.size / (1024 * 1024)).toFixed(1) + ' MB';
              (window as any).__recordUploadActivity(f.name, sz, ext);
            }
          }}
        />
      </div>
    </section>
  );
}
