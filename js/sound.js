/**
 * Mist Bloom — Background Music Controller (Ayama — Van Sandano)
 *
 * - Loops assets/audio/mist-bloom-bgm.mp3 continuously at a gentle volume (0.22).
 * - Begins playing softly on the visitor's first interaction (and tries immediate
 *   playback when browser policy allows), unless the visitor manually paused it.
 * - Exposes a direct 1-click play/pause toggle for the header button.
 * - Automatically fades out and pauses whenever any exhibition or visitor video
 *   plays, and smoothly resumes once all videos stop playing.
 */

const TARGET_VOLUME = 0.22;

class BackgroundMusicController {
  constructor(src) {
    this.audio = new Audio(src);
    this.audio.loop = true;
    this.audio.preload = 'auto';
    this.audio.volume = 0;

    this.userPaused = false;
    this.activeVideos = new Set();
    this.resumeAfterVideo = false;
    this.fadeRaf = 0;
    this.listeners = new Set();

    this.audio.addEventListener('play', () => this.emit());
    this.audio.addEventListener('pause', () => this.emit());
  }

  get isPlaying() {
    return !this.audio.paused && !this.audio.ended;
  }

  get isDuckedByVideo() {
    return this.activeVideos.size > 0;
  }

  onChange(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  emit() {
    const state = {
      playing: this.isPlaying,
      pausedByUser: this.userPaused,
      duckedByVideo: this.isDuckedByVideo,
    };
    this.listeners.forEach((fn) => fn(state));
  }

  fadeTo(targetVol, durationMs, onDone) {
    cancelAnimationFrame(this.fadeRaf);
    const startVol = this.audio.volume;
    const startTime = performance.now();

    const step = (now) => {
      const t = Math.min((now - startTime) / Math.max(durationMs, 1), 1);
      // Smooth ease-out curve
      const eased = 1 - Math.pow(1 - t, 2);
      this.audio.volume = Math.max(0, Math.min(1, startVol + (targetVol - startVol) * eased));
      if (t < 1) {
        this.fadeRaf = requestAnimationFrame(step);
      } else {
        this.fadeRaf = 0;
        if (onDone) onDone();
      }
    };
    this.fadeRaf = requestAnimationFrame(step);
  }

  async play({ manual = false } = {}) {
    if (!manual && (this.userPaused || this.isDuckedByVideo)) return false;
    if (manual) {
      this.userPaused = false;
      // If user explicitly hits Play Music while a video is playing, pause active videos so audio doesn't clash
      if (this.activeVideos.size > 0) {
        this.activeVideos.forEach((v) => v.pause());
        this.activeVideos.clear();
      }
    }

    try {
      this.audio.volume = Math.min(this.audio.volume, TARGET_VOLUME);
      await this.audio.play();
      this.fadeTo(TARGET_VOLUME, manual ? 700 : 1600);
      this.emit();
      return true;
    } catch {
      return false;
    }
  }

  pause({ manual = false } = {}) {
    if (manual) {
      this.userPaused = true;
      this.resumeAfterVideo = false;
    }
    if (this.audio.paused) {
      this.emit();
      return;
    }
    this.fadeTo(0, manual ? 350 : 450, () => {
      this.audio.pause();
      this.emit();
    });
  }

  toggle() {
    if (this.isPlaying) {
      this.pause({ manual: true });
    } else {
      this.play({ manual: true });
    }
  }

  bindVideos(videos) {
    videos.forEach((video) => {
      video.addEventListener('play', () => {
        // Pause any other interactive video so only one film plays at a time
        videos.forEach((other) => {
          if (other !== video && !other.paused) {
            other.pause();
          }
        });
        if (this.isPlaying) {
          this.resumeAfterVideo = true;
        }
        this.activeVideos.add(video);
        this.pause({ manual: false });
        this.emit();
      });

      const handleStop = () => {
        this.activeVideos.delete(video);
        if (this.activeVideos.size === 0 && this.resumeAfterVideo && !this.userPaused) {
          this.resumeAfterVideo = false;
          this.play({ manual: false });
        } else {
          this.emit();
        }
      };

      video.addEventListener('pause', handleStop);
      video.addEventListener('ended', handleStop);
    });
  }
}

export const mistAudio = new BackgroundMusicController('assets/audio/mist-bloom-bgm.mp3');

// Attempt gentle autoplay immediately; if blocked by browser policy, arm first user gesture.
let gestureArmed = true;
function disarmGesture() {
  gestureArmed = false;
  window.removeEventListener('pointerdown', handleFirstGesture, true);
  window.removeEventListener('keydown', handleFirstGesture, true);
}

function handleFirstGesture(e) {
  if (!gestureArmed) return;
  if (e.target && e.target.closest && e.target.closest('#sound-toggle, video')) {
    disarmGesture();
    return;
  }
  disarmGesture();
  mistAudio.play({ manual: false });
}

window.addEventListener('pointerdown', handleFirstGesture, { capture: true, passive: true });
window.addEventListener('keydown', handleFirstGesture, { capture: true, passive: true });

// Try playing on load (works in browsers where media engagement permits autoplay)
mistAudio.play({ manual: false }).then((started) => {
  if (started) disarmGesture();
});

// Quietly pause when switching away from the tab; restore on return if still enabled
let pausedByTab = false;
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    if (mistAudio.isPlaying) {
      pausedByTab = true;
      mistAudio.pause({ manual: false });
    }
  } else if (pausedByTab && !mistAudio.userPaused && !mistAudio.isDuckedByVideo) {
    pausedByTab = false;
    mistAudio.play({ manual: false });
  }
});
