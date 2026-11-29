import { useEffect, type RefObject } from 'react';

// Plays a silent video while it is on screen and pauses it when it leaves.
// Visitors who ask for reduced motion keep the poster and nothing plays.
export function usePlayInView(ref: RefObject<HTMLVideoElement | null>) {
  useEffect(() => {
    const video = ref.current;
    if (!video || !('IntersectionObserver' in window)) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    video.muted = true; // React leaves the attribute off, and autoplay needs it.
    const io = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) video.play().catch(() => {});
      else video.pause();
    }, { rootMargin: '200px 0px' });
    io.observe(video);
    return () => io.disconnect();
  }, [ref]);
}
