/**
 * UploadModal — Handles inserting new movie videos (via file upload or URL),
 * automatic video duration & thumbnail frame extraction, and saving into CatalogService.
 */
class UploadModal {
  /**
   * @param {CatalogService} catalogService
   * @param {Function} onMovieAdded
   */
  constructor(catalogService, onMovieAdded) {
    this.catalog = catalogService;
    this.onMovieAdded = onMovieAdded;

    this.modal = document.getElementById('uploadModal');
    this.closeBtn = document.getElementById('uploadCloseBtn');
    this.cancelBtn = document.getElementById('uploadCancelBtn');
    this.form = document.getElementById('uploadForm');
    this.submitBtn = document.getElementById('uploadSubmitBtn');
    this.statusEl = document.getElementById('uploadStatus');

    this.sourceTabs = Array.from(document.querySelectorAll('.source-tab'));
    this.dropzone = document.getElementById('videoDropzone');
    this.dropzoneLabel = document.getElementById('dropzoneFileName');
    this.videoFileInput = document.getElementById('videoFileInput');
    this.videoUrlGroup = document.getElementById('videoUrlGroup');
    this.videoUrlInput = document.getElementById('videoUrlInput');

    this.posterFileInput = document.getElementById('posterFileInput');
    this.choosePosterBtn = document.getElementById('choosePosterBtn');
    this.posterPreviewImg = document.getElementById('posterPreviewImg');
    this.posterPlaceholder = document.getElementById('posterPlaceholder');

    this.titleInput = document.getElementById('movieTitleInput');
    this.typeInput = document.getElementById('movieTypeInput');
    this.yearInput = document.getElementById('movieYearInput');
    this.maturityInput = document.getElementById('movieMaturityInput');
    this.genreInput = document.getElementById('movieGenreInput');
    this.castInput = document.getElementById('movieCastInput');
    this.synopsisInput = document.getElementById('movieSynopsisInput');
    this.featuredInput = document.getElementById('movieFeaturedInput');

    this.sourceMode = 'file'; // 'file' | 'url'
    this.selectedVideoFile = null;
    this.selectedPosterBlob = null;
    this.detectedDuration = 0;

    this.bindEvents();
  }

  bindEvents() {
    this.closeBtn.addEventListener('click', () => this.close());
    this.cancelBtn.addEventListener('click', () => this.close());
    this.modal.addEventListener('click', (e) => {
      if (e.target === this.modal) this.close();
    });

    this.sourceTabs.forEach((tab) => {
      tab.addEventListener('click', () => {
        this.setSourceMode(tab.dataset.sourceMode);
      });
    });

    this.dropzone.addEventListener('click', () => this.videoFileInput.click());
    this.dropzone.addEventListener('dragover', (e) => {
      e.preventDefault();
      this.dropzone.classList.add('dragover');
    });
    this.dropzone.addEventListener('dragleave', () => {
      this.dropzone.classList.remove('dragover');
    });
    this.dropzone.addEventListener('drop', (e) => {
      e.preventDefault();
      this.dropzone.classList.remove('dragover');
      const file = e.dataTransfer?.files?.[0];
      if (file) this.handleVideoSelected(file);
    });

    this.videoFileInput.addEventListener('change', (e) => {
      const file = e.target.files?.[0];
      if (file) this.handleVideoSelected(file);
    });

    this.choosePosterBtn.addEventListener('click', () => this.posterFileInput.click());
    this.posterFileInput.addEventListener('change', (e) => {
      const imgFile = e.target.files?.[0];
      if (imgFile) this.handlePosterSelected(imgFile);
    });

    this.form.addEventListener('submit', (e) => this.handleSubmit(e));
  }

  setSourceMode(mode) {
    this.sourceMode = mode;
    this.sourceTabs.forEach((t) => {
      t.classList.toggle('active', t.dataset.sourceMode === mode);
    });
    this.dropzone.classList.toggle('hidden', mode !== 'file');
    this.videoUrlGroup.classList.toggle('hidden', mode !== 'url');
  }

  open() {
    this.resetForm();
    this.modal.classList.remove('hidden');
    document.body.classList.add('modal-open');
  }

  close() {
    this.modal.classList.add('hidden');
    document.body.classList.remove('modal-open');
  }

  resetForm() {
    this.form.reset();
    this.selectedVideoFile = null;
    this.selectedPosterBlob = null;
    this.detectedDuration = 0;
    this.setSourceMode('file');
    this.dropzoneLabel.textContent = 'Tarik & lepas file video film di sini';
    this.posterPreviewImg.classList.add('hidden');
    this.posterPreviewImg.removeAttribute('src');
    this.posterPlaceholder.classList.remove('hidden');
    this.statusEl.classList.add('hidden');
    this.statusEl.classList.remove('error');
    this.submitBtn.disabled = false;
    this.submitBtn.textContent = 'Simpan & Tayangkan';
  }

  handlePosterSelected(file) {
    this.selectedPosterBlob = file;
    const url = URL.createObjectURL(file);
    this.posterPreviewImg.src = url;
    this.posterPreviewImg.classList.remove('hidden');
    this.posterPlaceholder.classList.add('hidden');
  }

  async handleVideoSelected(file) {
    this.selectedVideoFile = file;
    const sizeMb = (file.size / (1024 * 1024)).toFixed(1);
    this.dropzoneLabel.textContent = `${file.name} (${sizeMb} MB)`;

    if (!this.titleInput.value.trim()) {
      const cleaned = file.name
        .replace(/\.[^.]+$/, '')
        .replace(/[._-]+/g, ' ')
        .trim();
      this.titleInput.value = cleaned.replace(/\b\w/g, (ch) => ch.toUpperCase());
    }

    this.showStatus('Menganalisis video & membuat poster otomatis...', false);
    try {
      const meta = await this.extractVideoMetadata(file);
      this.detectedDuration = meta.duration || 0;
      if (meta.posterBlob && !this.selectedPosterBlob) {
        this.selectedPosterBlob = meta.posterBlob;
        const previewUrl = URL.createObjectURL(meta.posterBlob);
        this.posterPreviewImg.src = previewUrl;
        this.posterPreviewImg.classList.remove('hidden');
        this.posterPlaceholder.classList.add('hidden');
      }
      this.showStatus(
        `Video siap! Durasi terdeteksi: ${Movie.formatDurationLabel(this.detectedDuration)}`,
        false
      );
    } catch {
      this.showStatus('Video dipilih. Klik "Simpan & Tayangkan" untuk menambahkan ke MOVLIX.', false);
    }
  }

  /**
   * Extract duration and capture a thumbnail frame from a local video file.
   * @param {File} file
   * @returns {Promise<{duration: number, posterBlob: Blob|null}>}
   */
  extractVideoMetadata(file) {
    return new Promise((resolve) => {
      const tempVideo = document.createElement('video');
      const objUrl = URL.createObjectURL(file);
      tempVideo.preload = 'metadata';
      tempVideo.muted = true;
      tempVideo.playsInline = true;
      tempVideo.src = objUrl;

      let settled = false;
      const done = (result) => {
        if (settled) return;
        settled = true;
        URL.revokeObjectURL(objUrl);
        resolve(result);
      };

      const timeoutId = setTimeout(() => done({ duration: 0, posterBlob: null }), 5000);

      tempVideo.onloadedmetadata = () => {
        const dur = Number.isFinite(tempVideo.duration) ? tempVideo.duration : 0;
        const captureAt = dur > 3 ? Math.min(dur * 0.15, 12) : 0.2;
        tempVideo.currentTime = captureAt;
      };

      tempVideo.onseeked = () => {
        clearTimeout(timeoutId);
        try {
          const canvas = document.createElement('canvas');
          canvas.width = 640;
          canvas.height = 360;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(tempVideo, 0, 0, canvas.width, canvas.height);
          canvas.toBlob(
            (blob) => done({ duration: tempVideo.duration || 0, posterBlob: blob }),
            'image/jpeg',
            0.85
          );
        } catch {
          done({ duration: tempVideo.duration || 0, posterBlob: null });
        }
      };

      tempVideo.onerror = () => {
        clearTimeout(timeoutId);
        done({ duration: 0, posterBlob: null });
      };
    });
  }

  showStatus(message, isError = false) {
    this.statusEl.textContent = message;
    this.statusEl.classList.remove('hidden');
    this.statusEl.classList.toggle('error', isError);
  }

  async handleSubmit(e) {
    e.preventDefault();
    const title = this.titleInput.value.trim();
    if (!title) {
      this.showStatus('Judul film wajib diisi.', true);
      return;
    }

    if (this.sourceMode === 'file' && !this.selectedVideoFile) {
      this.showStatus('Silakan pilih atau tarik file video film terlebih dahulu.', true);
      return;
    }

    const videoUrl = this.videoUrlInput.value.trim();
    if (this.sourceMode === 'url' && !videoUrl) {
      this.showStatus('Silakan masukkan URL video yang valid.', true);
      return;
    }

    this.submitBtn.disabled = true;
    this.submitBtn.textContent = 'Menyimpan...';
    this.showStatus('Menyimpan film ke perpustakaan MOVLIX...', false);

    try {
      const movie = await this.catalog.addUserMovie({
        title,
        type: this.typeInput.value,
        year: Number(this.yearInput.value) || 2026,
        maturity: this.maturityInput.value,
        genres: [this.genreInput.value],
        cast: this.castInput.value.trim(),
        synopsis: this.synopsisInput.value.trim(),
        videoFile: this.sourceMode === 'file' ? this.selectedVideoFile : null,
        videoUrl: this.sourceMode === 'url' ? videoUrl : '',
        posterBlob: this.selectedPosterBlob,
        durationSeconds: this.detectedDuration,
        isFeatured: this.featuredInput.checked
      });

      this.close();
      if (typeof this.onMovieAdded === 'function') {
        this.onMovieAdded(movie);
      }
    } catch (err) {
      console.error(err);
      this.showStatus(`Gagal menyimpan video: ${err.message || 'Kesalahan penyimpanan'}`, true);
      this.submitBtn.disabled = false;
      this.submitBtn.textContent = 'Simpan & Tayangkan';
    }
  }
}
