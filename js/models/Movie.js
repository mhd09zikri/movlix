/**
 * Movie — Domain model representing a film or series in MOVLIX.
 */
class Movie {
  /**
   * @param {Object} data
   */
  constructor(data = {}) {
    this.id = data.id || `mov_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    this.title = (data.title || 'Tanpa Judul').trim();
    this.type = data.type === 'series' ? 'series' : 'film';
    this.year = Number(data.year) || new Date().getFullYear();
    this.maturity = data.maturity || '18+';
    this.matchScore = Number(data.matchScore) || 96;
    this.imdbRating = data.imdbRating ? Number(data.imdbRating) : null;
    this.durationSeconds = Number(data.durationSeconds) || 0;
    this.durationLabel = data.durationLabel || Movie.formatDurationLabel(this.durationSeconds);
    this.genres = Array.isArray(data.genres) && data.genres.length > 0
      ? data.genres
      : ['Drama'];
    this.country = data.country || 'Amerika Serikat';
    this.cast = data.cast || 'Pemeran Pilihan Movlix';
    this.synopsis = data.synopsis || 'Film pilihan eksklusif di MOVLIX.';
    this.posterUrl = data.posterUrl || '';
    this.backdropUrl = data.backdropUrl || this.posterUrl;
    this.fallbackArtwork = data.fallbackArtwork || '';
    this.sourceType = data.sourceType || (data.trailerYoutubeId ? 'youtube' : 'demo'); // 'indexeddb' | 'url' | 'youtube' | 'demo'
    this.videoUrl = data.videoUrl || '';
    this.trailerYoutubeId = data.trailerYoutubeId || '';
    this.videoBlobKey = data.videoBlobKey || '';
    this.subtitleBlobKey = data.subtitleBlobKey || '';
    this.subtitleUrl = data.subtitleUrl || '';
    this.posterBlobKey = data.posterBlobKey || '';
    this.isUserUploaded = Boolean(data.isUserUploaded);
    this.isTrending = Boolean(data.isTrending);
    this.isFeatured = Boolean(data.isFeatured);
    this.rank = data.rank ? Number(data.rank) : null;
    this.accentColor = data.accentColor || '#E50914';
    this.createdAt = data.createdAt || Date.now();
  }

  /**
   * Format seconds into readable label like "1j 42m" or "04:15".
   * @param {number} totalSeconds
   * @returns {string}
   */
  static formatDurationLabel(totalSeconds) {
    if (!totalSeconds || !Number.isFinite(totalSeconds) || totalSeconds <= 0) {
      return 'HD';
    }
    const secs = Math.floor(totalSeconds);
    const h = Math.floor(secs / 3600);
    const m = Math.floor((secs % 3600) / 60);
    const s = secs % 60;
    if (h > 0) {
      return `${h}j ${m}m`;
    }
    if (m > 0) {
      return `${m}m ${s.toString().padStart(2, '0')}d`;
    }
    return `${s}d`;
  }

  /**
   * Format seconds into player clock format (MM:SS or HH:MM:SS).
   * @param {number} seconds
   * @returns {string}
   */
  static formatClock(seconds) {
    if (!Number.isFinite(seconds) || seconds < 0) return '00:00';
    const total = Math.floor(seconds);
    const h = Math.floor(total / 3600);
    const m = Math.floor((total % 3600) / 60);
    const s = total % 60;
    const pad = (n) => String(n).padStart(2, '0');
    return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
  }

  static extractYoutubeId(url) {
    if (!url) return '';
    const match = url.match(/(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/);
    return match ? match[1] : '';
  }

  getTypeBadgeText() {
    return this.type === 'series' ? 'S E R I A L   M O V L I X' : 'F I L M   O R I G I N A L';
  }

  getFormatLabel() {
    if (this.sourceType === 'indexeddb') return 'Video Lokal (Tersimpan di Perangkat)';
    if (this.sourceType === 'youtube') return 'Trailer Resmi (YouTube HD)';
    if (this.sourceType === 'url') return 'Stream URL Langsung (HD)';
    return 'Trailer Interaktif Demo';
  }

  toJSON() {
    return {
      id: this.id,
      title: this.title,
      type: this.type,
      year: this.year,
      maturity: this.maturity,
      matchScore: this.matchScore,
      imdbRating: this.imdbRating,
      durationSeconds: this.durationSeconds,
      durationLabel: this.durationLabel,
      genres: this.genres,
      country: this.country,
      cast: this.cast,
      synopsis: this.synopsis,
      posterUrl: this.posterUrl,
      backdropUrl: this.backdropUrl,
      sourceType: this.sourceType,
      videoUrl: this.videoUrl,
      trailerYoutubeId: this.trailerYoutubeId,
      videoBlobKey: this.videoBlobKey,
      subtitleBlobKey: this.subtitleBlobKey,
      posterBlobKey: this.posterBlobKey,
      isUserUploaded: this.isUserUploaded,
      isTrending: this.isTrending,
      isFeatured: this.isFeatured,
      rank: this.rank,
      accentColor: this.accentColor,
      createdAt: this.createdAt
    };
  }
}
