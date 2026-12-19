/**
 * VideoPlayer — Custom Netflix-style cinema player supporting:
 * 1. Real HTML5 video playback (IndexedDB Blobs & direct URLs)
 * 2. Animated Canvas Demo Trailer fallback for seeded catalog items
 * 3. Netflix "M" Ta-Dum intro, keyboard shortcuts, PiP, Fullscreen, & watch progress
 */
class VideoPlayer {
  /**
   * @param {StorageService} storage
   * @param {Function} onProgressSaved
   */
  constructor(storage, onProgressSaved) {
    this.storage = storage;
    this.onProgressSaved = onProgressSaved;

    this.overlay = document.getElementById('playerOverlay');
    this.stage = document.getElementById('playerStage');
    this.video = document.getElementById('htmlVideoPlayer');
    this.canvas = document.getElementById('demoTrailerCanvas');
    this.ctx = this.canvas.getContext('2d');
    this.playerHud = document.getElementById('playerHud');
    this.youtubeWrap = document.getElementById('youtubePlayerWrap');
    this.youtubeFrame = document.getElementById('youtubePlayerFrame');
    this.ytBackBtn = document.getElementById('ytBackBtn');
    this.ytTitleEl = document.getElementById('ytPlayerTitle');
    this.ytSubtitleEl = document.getElementById('ytPlayerSubtitle');
    this.introEl = document.getElementById('movlixIntro');
    this.skipIntroBtn = document.getElementById('skipIntroBtn');
    this.demoBadgePill = document.getElementById('demoBadgePill');
    this.centerFeedback = document.getElementById('playerCenterFeedback');

    this.titleEl = document.getElementById('playerTitle');
    this.subtitleEl = document.getElementById('playerSubtitle');
    this.belowTitleEl = document.getElementById('playerBelowTitle');
    this.belowMetaEl = document.getElementById('playerBelowMeta');
    this.belowSynopsisEl = document.getElementById('playerBelowSynopsis');
    this.playerReviewsSection = document.getElementById('playerReviewsSection');
    this.playerSimilarGrid = document.getElementById('playerSimilarGrid');
    this.scrubber = document.getElementById('playerScrubber');
    this.scrubberWrap = document.getElementById('scrubberWrap');
    this.scrubberTooltip = document.getElementById('scrubberTooltip');
    this.timeDisplay = document.getElementById('playerTimeDisplay');

    this.backBtn = document.getElementById('playerBackBtn');
    this.playPauseBtn = document.getElementById('playerPlayPauseBtn');
    this.playIcon = document.getElementById('playIconSvg');
    this.pauseIcon = document.getElementById('pauseIconSvg');
    this.rewindBtn = document.getElementById('playerRewindBtn');
    this.forwardBtn = document.getElementById('playerForwardBtn');
    this.muteBtn = document.getElementById('playerMuteBtn');
    this.volOnSvg = document.getElementById('volOnSvg');
    this.volOffSvg = document.getElementById('volOffSvg');
    this.volumeSlider = document.getElementById('playerVolumeSlider');
    this.ccBtn = document.getElementById('playerCcBtn');
    this.qualitySelect = document.getElementById('playerQualitySelect');
    this.ytQualitySelect = document.getElementById('ytQualitySelect');
    this.speedBtn = document.getElementById('playerSpeedBtn');
    this.pipBtn = document.getElementById('playerPipBtn');
    this.fullscreenBtn = document.getElementById('playerFullscreenBtn');

    this.currentMovie = null;
    this.profileId = '';
    this.isOpen = false;
    this.isDemoMode = false;
    this.isYoutubeMode = false;
    this.demoDuration = 24;
    this.demoPosition = 0;
    this.demoPlaying = false;
    this.demoRafId = null;
    this.lastFrameTs = 0;
    this.speeds = [0.5, 1, 1.25, 1.5, 2];
    this.speedIndex = 1;
    this.hudTimer = null;
    this.introTimer = null;
    this.lastSavedAt = 0;

    this.bindEvents();
  }

  bindEvents() {
    this.backBtn.addEventListener('click', () => this.close());
    if (this.ytBackBtn) {
      this.ytBackBtn.addEventListener('click', () => this.close());
    }
    this.skipIntroBtn.addEventListener('click', () => this.finishIntro());

    this.playPauseBtn.addEventListener('click', () => this.togglePlay());
    this.video.addEventListener('click', () => this.togglePlay());
    this.canvas.addEventListener('click', () => this.togglePlay());

    this.rewindBtn.addEventListener('click', () => this.seekBy(-10));
    this.forwardBtn.addEventListener('click', () => this.seekBy(10));

    this.muteBtn.addEventListener('click', () => this.toggleMute());
    this.volumeSlider.addEventListener('input', (e) => {
      const val = Number(e.target.value);
      this.video.volume = val;
      this.video.muted = val === 0;
      this.updateVolumeIcons();
    });

    this.speedBtn.addEventListener('click', () => this.cycleSpeed());
    if (this.ccBtn) {
      this.ccBtn.addEventListener('click', () => this.toggleSubtitles());
    }
    if (this.qualitySelect) {
      this.qualitySelect.addEventListener('change', (e) => {
        const label = e.target.options[e.target.selectedIndex].text;
        this.showFeedback(`Resolusi: ${label}`);
      });
    }
    if (this.ytQualitySelect) {
      this.ytQualitySelect.addEventListener('change', (e) => {
        if (!this.isYoutubeMode || !this.currentMovie?.trailerYoutubeId) return;
        const vq = e.target.value;
        const id = this.currentMovie.trailerYoutubeId;
        const vqParam = vq !== 'auto' ? `&vq=${vq}` : '';
        this.youtubeFrame.src = `https://www.youtube.com/embed/${id}?autoplay=1&rel=0&modestbranding=1&iv_load_policy=3&cc_load_policy=1&cc_lang_pref=id&hl=id${vqParam}`;
      });
    }
    this.pipBtn.addEventListener('click', () => this.togglePiP());
    this.fullscreenBtn.addEventListener('click', () => this.toggleFullscreen());

    this.scrubber.addEventListener('input', (e) => {
      const pct = Number(e.target.value) / 100;
      const dur = this.getDuration();
      if (dur > 0) {
        this.seekTo(pct * dur);
      }
    });

    this.scrubberWrap.addEventListener('mousemove', (e) => {
      const dur = this.getDuration();
      if (!dur) return;
      const rect = this.scrubberWrap.getBoundingClientRect();
      const ratio = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
      this.scrubberTooltip.textContent = Movie.formatClock(ratio * dur);
      this.scrubberTooltip.style.left = `${ratio * 100}%`;
      this.scrubberTooltip.classList.remove('hidden');
    });

    this.scrubberWrap.addEventListener('mouseleave', () => {
      this.scrubberTooltip.classList.add('hidden');
    });

    // HTML5 Video events
    this.video.addEventListener('timeupdate', () => this.syncTimeline());
    this.video.addEventListener('loadedmetadata', () => this.syncTimeline());
    this.video.addEventListener('play', () => this.updatePlayPauseIcon(true));
    this.video.addEventListener('pause', () => {
      this.updatePlayPauseIcon(false);
      this.persistCurrentProgress(true);
    });
    this.video.addEventListener('ended', () => {
      this.updatePlayPauseIcon(false);
      this.persistCurrentProgress(true);
      this.showFeedback('Selesai');
    });
    this.video.addEventListener('error', () => {
      this.showFeedback('Video gagal dimuat');
    });

    // HUD activity
    const wakeHud = () => this.showHudTemporarily();
    this.stage.addEventListener('mousemove', wakeHud);
    this.stage.addEventListener('touchstart', wakeHud, { passive: true });

    // Keyboard shortcuts while player open
    document.addEventListener('keydown', (e) => {
      if (!this.isOpen) return;
      const tag = document.activeElement?.tagName;
      if (tag === 'INPUT' && document.activeElement !== this.scrubber) return;

      switch (e.key) {
        case 'Escape':
          this.close();
          break;
        case ' ':
        case 'k':
        case 'K':
          e.preventDefault();
          this.togglePlay();
          break;
        case 'ArrowLeft':
          e.preventDefault();
          this.seekBy(-10);
          break;
        case 'ArrowRight':
          e.preventDefault();
          this.seekBy(10);
          break;
        case 'ArrowUp':
          e.preventDefault();
          this.adjustVolume(0.1);
          break;
        case 'ArrowDown':
          e.preventDefault();
          this.adjustVolume(-0.1);
          break;
        case 'm':
        case 'M':
          this.toggleMute();
          break;
        case 'f':
        case 'F':
          this.toggleFullscreen();
          break;
      }
    });
  }

  /**
   * Open player for a Movie and active profile.
   * @param {Movie} movie
   * @param {string} profileId
   * @param {'auto'|'movie'|'trailer'} mode
   */
  async open(movie, profileId, mode = 'auto') {
    this.currentMovie = movie;
    this.profileId = profileId;
    this.isOpen = true;
    this.speedIndex = 1;
    this.speedBtn.textContent = '1x';
    this.video.playbackRate = 1;

    this.titleEl.textContent = movie.title;
    this.subtitleEl.textContent = `${movie.year} • ${movie.maturity} • ${movie.genres.join(', ')}`;
    if (this.belowTitleEl) {
      this.belowTitleEl.textContent = movie.title;
      this.belowMetaEl.textContent = `${movie.year} • ${movie.maturity} • ${movie.genres.join(', ')} • ${movie.country || 'Amerika Serikat'}`;
      this.belowSynopsisEl.textContent = movie.synopsis;
    }
    this.overlay.scrollTop = 0;
    if (window.movlixApp && typeof window.movlixApp.renderReviewsInto === 'function' && this.playerReviewsSection) {
      window.movlixApp.renderReviewsInto(this.playerReviewsSection, movie);
    }
    if (window.movlixApp && typeof window.movlixApp.renderSimilarInto === 'function' && this.playerSimilarGrid) {
      window.movlixApp.renderSimilarInto(this.playerSimilarGrid, movie, (selectedMovie) => {
        this.close();
        window.movlixApp.openDetailModal(selectedMovie);
      });
    }

    document.body.classList.add('modal-open');
    this.overlay.classList.remove('hidden');
    this.showHudTemporarily();

    const progressMap = this.storage.getAllProgress(profileId);
    const saved = progressMap[movie.id];
    const startSec = saved && saved.position > 2 && saved.position < (saved.duration - 5)
      ? saved.position
      : 0;

    // Resolve video URL if stored in IndexedDB
    let resolvedUrl = movie.videoUrl;
    if (movie.videoBlobKey && !resolvedUrl) {
      resolvedUrl = await this.storage.getMediaObjectUrl(movie.videoBlobKey);
      movie.videoUrl = resolvedUrl || '';
    }

    const hasFullMovie = Boolean(resolvedUrl);
    const hasTrailer = Boolean(movie.trailerYoutubeId);
    const isFileProtocol = window.location.protocol === 'file:';

    if (mode === 'trailer' && hasTrailer && !isFileProtocol) {
      this.isYoutubeMode = true;
      this.isDemoMode = false;
    } else if (mode === 'movie' && hasFullMovie) {
      this.isYoutubeMode = false;
      this.isDemoMode = false;
    } else if (hasFullMovie) {
      this.isYoutubeMode = false;
      this.isDemoMode = false;
    } else if (hasTrailer && !isFileProtocol) {
      this.isYoutubeMode = true;
      this.isDemoMode = false;
    } else {
      this.isYoutubeMode = false;
      this.isDemoMode = true;
    }

    if (this.isYoutubeMode) {
      this.video.pause();
      this.video.removeAttribute('src');
      this.video.classList.add('hidden');
      this.canvas.classList.add('hidden');
      this.demoBadgePill.classList.add('hidden');
      this.playerHud.classList.add('hidden');
      this.youtubeWrap.classList.remove('hidden');
      this.ytTitleEl.textContent = movie.title;
      const ratingText = movie.imdbRating ? `IMDb ★ ${movie.imdbRating.toFixed(1)} • ` : '';
      this.ytSubtitleEl.textContent = `${ratingText}${movie.year} • Trailer Resmi`;
      this.youtubeFrame.src = '';
    } else if (this.isDemoMode) {
      this.youtubeWrap.classList.add('hidden');
      this.youtubeFrame.src = '';
      this.playerHud.classList.remove('hidden');
      this.video.pause();
      this.video.removeAttribute('src');
      this.video.classList.add('hidden');
      this.canvas.classList.remove('hidden');
      this.demoBadgePill.textContent = (window.location.protocol === 'file:' && movie.trailerYoutubeId)
        ? 'Dibuka via file:// — Buka http://localhost:8080 (start-movlix.bat) untuk Trailer YouTube Asli'
        : 'Mode Trailer Demo — Unggah video Anda via "+ Tambah Film" untuk film penuh';
      this.demoBadgePill.classList.remove('hidden');
      this.pipBtn.classList.add('hidden');
      this.demoPosition = startSec < this.demoDuration ? startSec : 0;
      this.demoPlaying = false;
      this.resizeDemoCanvas();
      this.renderDemoFrame(this.demoPosition);
    } else {
      this.youtubeWrap.classList.add('hidden');
      this.youtubeFrame.src = '';
      this.playerHud.classList.remove('hidden');
      this.canvas.classList.add('hidden');
      this.demoBadgePill.classList.add('hidden');
      this.pipBtn.classList.remove('hidden');
      this.video.classList.remove('hidden');
      this.video.src = resolvedUrl;
      this.video.load();

      // Load Indonesian subtitle track if attached
      this.video.querySelectorAll('track').forEach((t) => t.remove());
      if (movie.subtitleUrl) {
        const track = document.createElement('track');
        track.kind = 'subtitles';
        track.label = 'Indonesia';
        track.srclang = 'id';
        track.src = movie.subtitleUrl;
        track.default = true;
        this.video.appendChild(track);
        if (this.ccBtn) {
          this.ccBtn.classList.remove('hidden');
          this.ccBtn.style.borderColor = '#e50914';
        }
      } else if (this.ccBtn) {
        this.ccBtn.classList.add('hidden');
      }
      if (startSec > 0) {
        const applyStart = () => {
          if (Number.isFinite(this.video.duration) && startSec < this.video.duration - 2) {
            this.video.currentTime = startSec;
          }
          this.video.removeEventListener('loadedmetadata', applyStart);
        };
        this.video.addEventListener('loadedmetadata', applyStart);
      }
    }

    this.playTaDumIntro();
  }

  playTaDumIntro() {
    clearTimeout(this.introTimer);
    this.introEl.classList.remove('hidden');
    // Re-trigger animation
    const mEl = this.introEl.querySelector('.movlix-intro__m');
    mEl.style.animation = 'none';
    void mEl.offsetWidth;
    mEl.style.animation = '';

    this.synthesizeTaDumSound();

    this.introTimer = setTimeout(() => {
      this.finishIntro();
    }, 1500);
  }

  finishIntro() {
    clearTimeout(this.introTimer);
    if (!this.isOpen) return;
    this.introEl.classList.add('hidden');
    this.startPlayback();
  }

  synthesizeTaDumSound() {
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const now = ctx.currentTime;

      const hit = (time, freq, dur, gainVal) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, time);
        osc.frequency.exponentialRampToValueAtTime(freq * 0.65, time + dur);
        gain.gain.setValueAtTime(gainVal, time);
        gain.gain.exponentialRampToValueAtTime(0.001, time + dur);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(time);
        osc.stop(time + dur);
      };

      // "Ta-Dum" double low hit
      hit(now + 0.04, 110, 0.18, 0.22);
      hit(now + 0.22, 78, 0.85, 0.32);
      setTimeout(() => ctx.close().catch(() => {}), 1400);
    } catch {
      // Ignore audio block if autoplay restricted
    }
  }

  startPlayback() {
    if (this.isYoutubeMode) {
      const id = this.currentMovie?.trailerYoutubeId;
      if (id) {
        this.youtubeFrame.src = `https://www.youtube.com/embed/${id}?autoplay=1&rel=0&modestbranding=1&iv_load_policy=3&cc_load_policy=1&cc_lang_pref=id&hl=id`;
      }
      return;
    }
    if (this.isDemoMode) {
      this.demoPlaying = true;
      this.lastFrameTs = performance.now();
      this.updatePlayPauseIcon(true);
      this.loopDemoCanvas();
    } else {
      this.video.play().catch(() => {
        this.updatePlayPauseIcon(false);
      });
    }
  }

  togglePlay() {
    if (this.isDemoMode) {
      this.demoPlaying = !this.demoPlaying;
      this.updatePlayPauseIcon(this.demoPlaying);
      this.showFeedback(this.demoPlaying ? '▶ Putar' : '❚❚ Jeda');
      if (this.demoPlaying) {
        this.lastFrameTs = performance.now();
        this.loopDemoCanvas();
      } else {
        cancelAnimationFrame(this.demoRafId);
        this.persistCurrentProgress(true);
      }
      return;
    }

    if (this.video.paused) {
      this.video.play().catch(() => {});
      this.showFeedback('▶ Putar');
    } else {
      this.video.pause();
      this.showFeedback('❚❚ Jeda');
    }
  }

  seekBy(deltaSec) {
    const dur = this.getDuration();
    if (!dur) return;
    const target = Math.min(dur, Math.max(0, this.getCurrentTime() + deltaSec));
    this.seekTo(target);
    this.showFeedback(deltaSec > 0 ? `+${deltaSec} dtk` : `${deltaSec} dtk`);
  }

  seekTo(seconds) {
    if (this.isDemoMode) {
      this.demoPosition = Math.min(this.demoDuration, Math.max(0, seconds));
      this.renderDemoFrame(this.demoPosition);
      this.syncTimeline();
      return;
    }
    this.video.currentTime = seconds;
    this.syncTimeline();
  }

  getCurrentTime() {
    return this.isDemoMode ? this.demoPosition : (this.video.currentTime || 0);
  }

  getDuration() {
    if (this.isDemoMode) return this.demoDuration;
    return Number.isFinite(this.video.duration) ? this.video.duration : 0;
  }

  syncTimeline() {
    const cur = this.getCurrentTime();
    const dur = this.getDuration();
    const pct = dur > 0 ? (cur / dur) * 100 : 0;
    this.scrubber.value = String(pct);
    this.scrubber.style.background = `linear-gradient(to right, #e50914 0%, #e50914 ${pct}%, rgba(255,255,255,0.3) ${pct}%, rgba(255,255,255,0.3) 100%)`;
    this.timeDisplay.textContent = `${Movie.formatClock(cur)} / ${Movie.formatClock(dur)}`;
    this.persistCurrentProgress(false);
  }

  persistCurrentProgress(force) {
    if (!this.currentMovie || !this.profileId) return;
    const now = Date.now();
    if (!force && now - this.lastSavedAt < 2500) return;
    const dur = this.getDuration();
    const pos = this.getCurrentTime();
    if (dur > 0 && pos > 0.5) {
      this.lastSavedAt = now;
      this.storage.saveProgress(this.profileId, this.currentMovie.id, pos, dur);
    }
  }

  toggleMute() {
    this.video.muted = !this.video.muted;
    this.volumeSlider.value = this.video.muted ? '0' : String(this.video.volume || 1);
    this.updateVolumeIcons();
  }

  adjustVolume(delta) {
    const next = Math.min(1, Math.max(0, (this.video.muted ? 0 : this.video.volume) + delta));
    this.video.muted = next === 0;
    this.video.volume = next;
    this.volumeSlider.value = String(next);
    this.updateVolumeIcons();
    this.showFeedback(`Volume ${Math.round(next * 100)}%`);
  }

  updateVolumeIcons() {
    const muted = this.video.muted || this.video.volume === 0;
    this.volOnSvg.classList.toggle('hidden', muted);
    this.volOffSvg.classList.toggle('hidden', !muted);
  }

  toggleSubtitles() {
    const tracks = this.video.textTracks;
    if (!tracks || tracks.length === 0) {
      this.showFeedback('Pasang file .srt/.vtt di Info Film');
      return;
    }
    const track = tracks[0];
    const nextShowing = track.mode !== 'showing';
    track.mode = nextShowing ? 'showing' : 'hidden';
    if (this.ccBtn) {
      this.ccBtn.style.borderColor = nextShowing ? '#e50914' : 'rgba(255,255,255,0.45)';
    }
    this.showFeedback(nextShowing ? 'Subtitle ID: ON' : 'Subtitle ID: OFF');
  }

  cycleSpeed() {
    this.speedIndex = (this.speedIndex + 1) % this.speeds.length;
    const rate = this.speeds[this.speedIndex];
    this.video.playbackRate = rate;
    this.speedBtn.textContent = `${rate}x`;
    this.showFeedback(`Kecepatan ${rate}x`);
  }

  async togglePiP() {
    if (this.isDemoMode) return;
    try {
      if (document.pictureInPictureElement) {
        await document.exitPictureInPicture();
      } else if (document.pictureInPictureEnabled) {
        await this.video.requestPictureInPicture();
      }
    } catch {
      this.showFeedback('PiP tidak tersedia');
    }
  }

  async toggleFullscreen() {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else {
        await this.overlay.requestFullscreen();
      }
    } catch {
      // Ignore fullscreen error
    }
  }

  updatePlayPauseIcon(playing) {
    this.playIcon.classList.toggle('hidden', playing);
    this.pauseIcon.classList.toggle('hidden', !playing);
  }

  showHudTemporarily() {
    this.overlay.classList.remove('hud-hidden');
    clearTimeout(this.hudTimer);
    this.hudTimer = setTimeout(() => {
      const isPlaying = this.isDemoMode ? this.demoPlaying : !this.video.paused;
      if (this.isOpen && isPlaying && this.introEl.classList.contains('hidden')) {
        this.overlay.classList.add('hud-hidden');
      }
    }, 2600);
  }

  showFeedback(text) {
    this.centerFeedback.textContent = text;
    this.centerFeedback.classList.remove('hidden');
    this.centerFeedback.style.animation = 'none';
    void this.centerFeedback.offsetWidth;
    this.centerFeedback.style.animation = '';
    clearTimeout(this.feedbackTimer);
    this.feedbackTimer = setTimeout(() => {
      this.centerFeedback.classList.add('hidden');
    }, 600);
  }

  resizeDemoCanvas() {
    this.canvas.width = 1280;
    this.canvas.height = 720;
  }

  loopDemoCanvas() {
    if (!this.isOpen || !this.isDemoMode || !this.demoPlaying) return;
    const now = performance.now();
    const dt = (now - this.lastFrameTs) / 1000;
    this.lastFrameTs = now;
    const rate = this.speeds[this.speedIndex];
    this.demoPosition += dt * rate;

    if (this.demoPosition >= this.demoDuration) {
      this.demoPosition = this.demoDuration;
      this.demoPlaying = false;
      this.updatePlayPauseIcon(false);
      this.renderDemoFrame(this.demoPosition);
      this.syncTimeline();
      this.persistCurrentProgress(true);
      return;
    }

    this.renderDemoFrame(this.demoPosition);
    this.syncTimeline();
    this.demoRafId = requestAnimationFrame(() => this.loopDemoCanvas());
  }

  renderDemoFrame(t) {
    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;
    const movie = this.currentMovie;
    if (!movie) return;

    // Cinematic animated gradient background
    const grad = ctx.createRadialGradient(
      w * (0.5 + 0.15 * Math.sin(t * 0.6)),
      h * (0.45 + 0.1 * Math.cos(t * 0.4)),
      40,
      w * 0.5,
      h * 0.5,
      w * 0.72
    );
    grad.addColorStop(0, '#5a0910');
    grad.addColorStop(0.5, '#190c14');
    grad.addColorStop(1, '#050507');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Subtle film light streaks
    ctx.save();
    for (let i = 0; i < 14; i++) {
      const px = ((i * 173 + t * (28 + i * 3)) % (w + 100)) - 50;
      const py = ((i * 97 + Math.sin(t + i) * 40) % h);
      const r = 2 + (i % 4);
      ctx.fillStyle = `rgba(255,255,255,${0.06 + (i % 3) * 0.04})`;
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Letterbox bars for cinema feel
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, w, 54);
    ctx.fillRect(0, h - 54, w, 54);

    // Title Card & Synopsis
    ctx.textAlign = 'center';
    ctx.fillStyle = '#E50914';
    ctx.font = '700 20px Inter, Arial, sans-serif';
    ctx.fillText(`MOVLIX  •  ${movie.genres.join(' / ').toUpperCase()}  •  ${movie.year}`, w / 2, h * 0.36);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = '900 72px Impact, Arial Black, sans-serif';
    ctx.fillText(movie.title, w / 2, h * 0.48);

    // Animated synopsis line
    ctx.fillStyle = 'rgba(235, 235, 235, 0.88)';
    ctx.font = '500 22px Inter, Arial, sans-serif';
    const words = movie.synopsis.split(' ');
    const line1 = words.slice(0, 9).join(' ');
    const line2 = words.slice(9, 18).join(' ');
    ctx.fillText(line1, w / 2, h * 0.58);
    if (line2) ctx.fillText(line2, w / 2, h * 0.63);

    ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
    ctx.font = '600 15px Inter, Arial, sans-serif';
    ctx.fillText('TRAILER PREVIEW  •  UNGGAH VIDEO MP4/WEBM ANDA UNTUK TONTON FILM PENUH', w / 2, h * 0.76);
  }

  close() {
    if (!this.isOpen) return;
    this.persistCurrentProgress(true);
    this.isOpen = false;
    clearTimeout(this.introTimer);
    clearTimeout(this.hudTimer);
    cancelAnimationFrame(this.demoRafId);
    this.demoPlaying = false;

    this.video.pause();
    this.video.removeAttribute('src');
    this.video.load();

    if (this.youtubeFrame) {
      this.youtubeFrame.src = '';
      this.youtubeWrap.classList.add('hidden');
    }
    this.playerHud.classList.remove('hidden');
    this.isYoutubeMode = false;

    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    }

    this.overlay.classList.add('hidden');
    this.overlay.classList.remove('hud-hidden');
    document.body.classList.remove('modal-open');

    if (typeof this.onProgressSaved === 'function') {
      this.onProgressSaved();
    }
  }
}
