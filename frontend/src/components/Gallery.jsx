import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

/**
 * Product photos. Swipe on phones (native scroll-snap: smooth and light), arrows / thumbnails on the web.
 * The first photo loads straight away; the rest load as they come into view.
 */
export default function Gallery({ images, thumbs = images, alt = '', height, ratio, rounded = false, thumbsBelow = false, dim = false, children }) {
  const track = useRef(null);
  const [at, setAt] = useState(0);
  const many = images.length > 1;

  useEffect(() => { setAt(0); track.current?.scrollTo({ left: 0 }); }, [images[0]]); // eslint-disable-line react-hooks/exhaustive-deps

  const onScroll = () => {
    const el = track.current;
    if (el) setAt(Math.round(el.scrollLeft / Math.max(1, el.clientWidth)));
  };
  const go = (i) => {
    const el = track.current;
    if (!el) return;
    const n = (i + images.length) % images.length;
    el.scrollTo({ left: n * el.clientWidth, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    setAt(n);
  };
  const onKey = (e) => {
    if (e.key === 'ArrowRight') { e.preventDefault(); go(at + 1); }
    if (e.key === 'ArrowLeft') { e.preventDefault(); go(at - 1); }
  };

  return (
    <div className="col g12">
      <div className={`gallery ${rounded ? 'rounded' : ''} ${dim ? 'dim' : ''}`} style={{ height, aspectRatio: ratio }}>
        <div className="gallery-track" ref={track} onScroll={onScroll} tabIndex={many ? 0 : -1} onKeyDown={onKey}
          role={many ? 'region' : undefined} aria-roledescription={many ? 'carousel' : undefined} aria-label={many ? `${alt} photos` : undefined}>
          {images.map((src, i) => (
            <img key={src + i} src={src} alt={i === 0 ? alt : `${alt}, photo ${i + 1}`} draggable={false}
              loading={i === 0 ? 'eager' : 'lazy'} fetchpriority={i === 0 ? 'high' : 'auto'} decoding={i === 0 ? 'auto' : 'async'}
              aria-hidden={many && i !== at ? 'true' : undefined} />
          ))}
        </div>
        {children}
        {many && (
          <>
            <button type="button" className="gallery-arrow prev" onClick={() => go(at - 1)} aria-label="Previous photo"><ChevronLeft size={20} /></button>
            <button type="button" className="gallery-arrow next" onClick={() => go(at + 1)} aria-label="Next photo"><ChevronRight size={20} /></button>
            <div className="gallery-dots" aria-hidden="true">{images.map((_, i) => <span key={i} className={i === at ? 'on' : ''} />)}</div>
            <span className="gallery-count">{at + 1}/{images.length}</span>
          </>
        )}
      </div>
      {thumbsBelow && many && (
        <div className="row g12 wrap" role="tablist" aria-label="Choose a photo">
          {thumbs.map((src, i) => (
            <button key={src + i} type="button" role="tab" aria-selected={i === at} className={`gallery-thumb ${i === at ? 'on' : ''}`} onClick={() => go(i)} aria-label={`Photo ${i + 1}`}>
              <img src={src} alt="" loading="lazy" decoding="async" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
