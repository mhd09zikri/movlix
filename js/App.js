/**
 * MovlixApp — Main application controller coordinating Profile Gate,
 * Hero Billboard, Netflix-style Carousels, Detail Modal, Search/Filter,
 * Upload Modal, and Fullscreen VideoPlayer.
 */
class MovlixApp {
  constructor() {
    this.storage = new StorageService();
    this.catalog = new CatalogService(this.storage);
    this.player = new VideoPlayer(this.storage, () => this.renderHomeRows());
    this.uploadModal = new UploadModal(this.catalog, (movie) => this.handleMovieAdded(movie));

    this.profiles = this.storage.getProfiles();
    this.activeProfile = null;
    this.manageProfilesMode = false;

    this.currentTab = 'home';
    this.currentGenre = 'all';
    this.searchQuery = '';
    this.heroIndex = 0;
    this.currentDetailMovie = null;

    this.cacheDom();
    this.bindEvents();
  }

  cacheDom() {
    this.profileGate = document.getElementById('profileGate');
    this.profileList = document.getElementById('profileList');
    this.manageProfilesBtn = document.getElementById('manageProfilesBtn');
    this.appShell = document.getElementById('appShell');

    this.topNav = document.getElementById('topNav');
    this.brandHomeBtn = document.getElementById('brandHomeBtn');
    this.navLinks = Array.from(document.querySelectorAll('.nav-link'));
    this.mobileTabs = Array.from(document.querySelectorAll('.mobile-tab[data-filter]'));
    this.mobilePills = Array.from(document.querySelectorAll('.pill-btn[data-filter]'));
    this.mobileBrowseBtn = document.getElementById('mobileBrowseBtn');
    this.mobileBrowseLabel = document.getElementById('mobileBrowseLabel');
    this.mobileBrowseMenu = document.getElementById('mobileBrowseMenu');

    this.searchBox = document.getElementById('searchBox');
    this.searchToggleBtn = document.getElementById('searchToggleBtn');
    this.searchInput = document.getElementById('searchInput');
    this.searchClearBtn = document.getElementById('searchClearBtn');

    this.openUploadBtn = document.getElementById('openUploadBtn');
    this.mobileUploadTabBtn = document.getElementById('mobileUploadTabBtn');
    this.dropdownUploadBtn = document.getElementById('dropdownUploadBtn');
    this.emptyUploadBtn = document.getElementById('emptyUploadBtn');

    this.notifBtn = document.getElementById('notifBtn');
    this.notifDropdown = document.getElementById('notifDropdown');
    this.notifList = document.getElementById('notifList');

    this.profileMenuWrapper = document.querySelector('.profile-menu-wrapper');
    this.profileMenuBtn = document.getElementById('profileMenuBtn');
    this.activeProfileAvatar = document.getElementById('activeProfileAvatar');
    this.profileDropdown = document.getElementById('profileDropdown');
    this.dropdownProfiles = document.getElementById('dropdownProfiles');
    this.switchProfileBtn = document.getElementById('switchProfileBtn');

    this.heroBillboard = document.getElementById('heroBillboard');
    this.heroSlideOutgoing = document.getElementById('heroSlideOutgoing');
    this.heroBackdropImg = document.getElementById('heroBackdropImg');
    this.heroContent = document.querySelector('.hero__content');
    this.heroPrevArrow = document.getElementById('heroPrevArrow');
    this.heroNextArrow = document.getElementById('heroNextArrow');
    this.heroTypeBadge = document.getElementById('heroTypeBadge');
    this.heroTitle = document.getElementById('heroTitle');
    this.heroMeta = document.getElementById('heroMeta');
    this.heroSynopsis = document.getElementById('heroSynopsis');
    this.heroPlayBtn = document.getElementById('heroPlayBtn');
    this.heroPlayLabel = document.getElementById('heroPlayLabel');
    this.heroTrailerBtn = document.getElementById('heroTrailerBtn');
    this.heroInfoBtn = document.getElementById('heroInfoBtn');
    this.heroMyListBtn = document.getElementById('heroMyListBtn');
    this.heroMyListIcon = document.getElementById('heroMyListIcon');

    this.rowsContainer = document.getElementById('rowsContainer');
    this.filteredView = document.getElementById('filteredView');
    this.filteredViewTitle = document.getElementById('filteredViewTitle');
    this.genreSelect = document.getElementById('genreSelect');
    this.filteredGrid = document.getElementById('filteredGrid');
    this.filteredEmpty = document.getElementById('filteredEmpty');

    this.detailModal = document.getElementById('detailModal');
    this.detailCloseBtn = document.getElementById('detailCloseBtn');
    this.detailBackdrop = document.getElementById('detailBackdrop');
    this.detailTypeBadge = document.getElementById('detailTypeBadge');
    this.detailTitle = document.getElementById('detailTitle');
    this.detailHeroGenres = document.getElementById('detailHeroGenres');
    this.detailPlayBtn = document.getElementById('detailPlayBtn');
    this.detailPlayLabel = document.getElementById('detailPlayLabel');
    this.detailTrailerBtn = document.getElementById('detailTrailerBtn');
    this.detailAttachVideoBtn = document.getElementById('detailAttachVideoBtn');
    this.attachVideoFileInput = document.getElementById('attachVideoFileInput');
    this.detailAttachSubBtn = document.getElementById('detailAttachSubBtn');
    this.attachSubFileInput = document.getElementById('attachSubFileInput');
    this.detailMyListBtn = document.getElementById('detailMyListBtn');
    this.detailLikeBtn = document.getElementById('detailLikeBtn');
    this.detailSetHeroBtn = document.getElementById('detailSetHeroBtn');
    this.detailDeleteBtn = document.getElementById('detailDeleteBtn');
    this.detailMetaLine = document.getElementById('detailMetaLine');
    this.detailSynopsis = document.getElementById('detailSynopsis');
    this.detailSourceBanner = document.getElementById('detailSourceBanner');
    this.detailCast = document.getElementById('detailCast');
    this.detailCastList = document.getElementById('detailCastList');
    this.detailGenres = document.getElementById('detailGenres');
    this.detailCountry = document.getElementById('detailCountry');
    this.detailFormat = document.getElementById('detailFormat');
    this.detailReviewsSection = document.getElementById('detailReviewsSection');
    this.detailSimilarGrid = document.getElementById('detailSimilarGrid');

    this.toastContainer = document.getElementById('toastContainer');
  }

  bindEvents() {
    window.addEventListener('scroll', () => {
      this.topNav.classList.toggle('scrolled', window.scrollY > 24);
    });

    this.manageProfilesBtn.addEventListener('click', () => {
      this.manageProfilesMode = !this.manageProfilesMode;
      this.manageProfilesBtn.textContent = this.manageProfilesMode ? 'Selesai' : 'Kelola Profil';
      this.renderProfileGate();
    });

    this.brandHomeBtn.addEventListener('click', (e) => {
      e.preventDefault();
      this.switchTab('home');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });

    // Navigation Tabs (Desktop, Mobile Pills, Mobile Bottom Tabs, Mobile Dropdown)
    const bindFilterBtn = (el) => {
      el.addEventListener('click', () => {
        const filter = el.dataset.filter;
        if (filter) {
          this.switchTab(filter);
          this.mobileBrowseMenu.classList.add('hidden');
        }
      });
    };
    this.navLinks.forEach(bindFilterBtn);
    this.mobileTabs.forEach(bindFilterBtn);
    this.mobilePills.forEach(bindFilterBtn);
    Array.from(this.mobileBrowseMenu.querySelectorAll('button')).forEach(bindFilterBtn);

    this.mobileBrowseBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.mobileBrowseMenu.classList.toggle('hidden');
    });

    // Search
    this.searchToggleBtn.addEventListener('click', () => {
      this.searchBox.classList.toggle('open');
      if (this.searchBox.classList.contains('open')) {
        this.searchInput.focus();
      } else if (!this.searchQuery) {
        this.searchBox.classList.remove('open');
      }
    });

    this.searchInput.addEventListener('input', (e) => {
      this.searchQuery = e.target.value;
      this.searchClearBtn.classList.toggle('hidden', !this.searchQuery);
      this.renderActiveView();
    });

    this.searchClearBtn.addEventListener('click', () => {
      this.searchQuery = '';
      this.searchInput.value = '';
      this.searchClearBtn.classList.add('hidden');
      this.renderActiveView();
    });

    this.genreSelect.addEventListener('change', (e) => {
      this.currentGenre = e.target.value;
      this.renderFilteredGrid();
    });

    // Upload triggers
    [this.openUploadBtn, this.mobileUploadTabBtn, this.dropdownUploadBtn, this.emptyUploadBtn].forEach((btn) => {
      if (btn) {
        btn.addEventListener('click', () => {
          this.closeAllDropdowns();
          this.uploadModal.open();
        });
      }
    });

    // Dropdowns
    this.notifBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.profileDropdown.classList.add('hidden');
      this.profileMenuWrapper.classList.remove('open');
      this.notifDropdown.classList.toggle('hidden');
    });

    this.profileMenuBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.notifDropdown.classList.add('hidden');
      this.profileDropdown.classList.toggle('hidden');
      this.profileMenuWrapper.classList.toggle('open', !this.profileDropdown.classList.contains('hidden'));
    });

    this.switchProfileBtn.addEventListener('click', () => {
      this.closeAllDropdowns();
      this.openProfileGate();
    });

    document.addEventListener('click', () => this.closeAllDropdowns());

    // Hero Controls
    this.heroNextArrow.addEventListener('click', () => this.stepHeroSlide(1));
    this.heroPrevArrow.addEventListener('click', () => this.stepHeroSlide(-1));

    let touchStartX = 0;
    this.heroBillboard.addEventListener('touchstart', (e) => {
      touchStartX = e.changedTouches[0].clientX;
    }, { passive: true });
    this.heroBillboard.addEventListener('touchend', (e) => {
      const dx = e.changedTouches[0].clientX - touchStartX;
      if (Math.abs(dx) > 45) {
        this.stepHeroSlide(dx < 0 ? 1 : -1);
      }
    }, { passive: true });

    this.heroBillboard.addEventListener('mouseenter', () => clearInterval(this.heroTimer));
    this.heroBillboard.addEventListener('mouseleave', () => this.restartHeroAutoRotate());

    // Detail Modal Events
    this.detailCloseBtn.addEventListener('click', () => this.closeDetailModal());
    this.detailModal.addEventListener('click', (e) => {
      if (e.target === this.detailModal) this.closeDetailModal();
    });

    this.detailPlayBtn.addEventListener('click', () => {
      if (!this.currentDetailMovie) return;
      const target = this.currentDetailMovie;
      this.closeDetailModal();
      this.playMovie(target, 'auto');
    });

    this.detailTrailerBtn.addEventListener('click', () => {
      if (!this.currentDetailMovie) return;
      const target = this.currentDetailMovie;
      this.closeDetailModal();
      this.playMovie(target, 'trailer');
    });

    this.detailAttachVideoBtn.addEventListener('click', () => {
      this.attachVideoFileInput.click();
    });

    this.attachVideoFileInput.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file || !this.currentDetailMovie) return;
      const target = this.currentDetailMovie;
      this.attachVideoFileInput.value = '';
      this.toast(`Menyimpan video film untuk "${target.title}"...`);
      await this.catalog.attachVideoToMovie(target.id, file);
      this.openDetailModal(target);
      this.toast(`Video film "${target.title}" siap diputar!`);
    });

    this.detailAttachSubBtn.addEventListener('click', () => {
      this.attachSubFileInput.click();
    });

    this.attachSubFileInput.addEventListener('change', async (e) => {
      const subFile = e.target.files?.[0];
      if (!subFile || !this.currentDetailMovie) return;
      const target = this.currentDetailMovie;
      this.attachSubFileInput.value = '';
      await this.catalog.attachSubtitleToMovie(target.id, subFile);
      this.openDetailModal(target);
      this.toast(`Subtitle Indonesia berhasil dipasang untuk "${target.title}"!`);
    });

    this.detailMyListBtn.addEventListener('click', () => {
      if (!this.currentDetailMovie) return;
      this.toggleMyList(this.currentDetailMovie);
      this.refreshDetailButtons();
    });

    this.detailLikeBtn.addEventListener('click', () => {
      if (!this.currentDetailMovie) return;
      const liked = this.storage.toggleLike(this.activeProfile.id, this.currentDetailMovie.id);
      this.toast(liked ? 'Anda menyukai film ini' : 'Batal menyukai film');
      this.refreshDetailButtons();
    });

    this.detailSetHeroBtn.addEventListener('click', () => {
      if (!this.currentDetailMovie) return;
      this.storage.setFeaturedHeroId(this.currentDetailMovie.id);
      this.heroIndex = 0;
      this.renderHero();
      this.toast(`"${this.currentDetailMovie.title}" dijadikan Banner Utama!`);
    });

    this.detailDeleteBtn.addEventListener('click', async () => {
      if (!this.currentDetailMovie || !this.currentDetailMovie.isUserUploaded) return;
      const target = this.currentDetailMovie;
      await this.catalog.deleteUserMovie(target.id);
      this.closeDetailModal();
      this.populateGenreSelect();
      this.renderActiveView();
      this.renderNotifications();
      this.toast(`"${target.title}" dihapus dari Film Saya.`);
    });
  }

  async start() {
    await this.catalog.init();
    this.populateGenreSelect();

    const savedId = this.storage.getActiveProfileId();
    const matched = this.profiles.find((p) => p.id === savedId);
    if (matched) {
      this.selectProfile(matched);
    } else {
      this.openProfileGate();
    }
  }

  closeAllDropdowns() {
    this.notifDropdown.classList.add('hidden');
    this.profileDropdown.classList.add('hidden');
    this.mobileBrowseMenu.classList.add('hidden');
    this.profileMenuWrapper.classList.remove('open');
  }

  /* ==================== PROFILE GATE ==================== */

  buildAvatarSvg(profile) {
    const initial = (profile.name || 'M').charAt(0).toUpperCase();
    return `<div style="width:100%;height:100%;background:${profile.bg};display:flex;flex-direction:column;align-items:center;justify-content:center;position:relative;color:#fff;">
      <div style="display:flex;gap:22%;margin-bottom:8%;">
        <span style="width:10px;height:10px;border-radius:50%;background:#fff;display:inline-block;"></span>
        <span style="width:10px;height:10px;border-radius:50%;background:#fff;display:inline-block;"></span>
      </div>
      <div style="width:42%;height:16%;border-bottom:4px solid #fff;border-radius:0 0 24px 24px;"></div>
      <span style="position:absolute;bottom:6px;right:8px;font-size:11px;font-weight:800;opacity:0.55;">${initial}</span>
    </div>`;
  }

  openProfileGate() {
    this.appShell.classList.add('hidden');
    this.profileGate.classList.remove('hidden');
    document.body.classList.add('is-profile-gate');
    this.renderProfileGate();
  }

  renderProfileGate() {
    this.profileList.innerHTML = '';
    this.profiles.forEach((prof) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'profile-card';
      btn.innerHTML = `
        <div class="profile-card__avatar">
          ${this.buildAvatarSvg(prof)}
          ${this.manageProfilesMode ? '<div class="profile-card__edit-badge">✎</div>' : ''}
        </div>
        <span class="profile-card__name">${prof.name}</span>
      `;
      btn.addEventListener('click', () => {
        if (this.manageProfilesMode) {
          const nextName = window.prompt('Ubah nama profil:', prof.name);
          if (nextName && nextName.trim()) {
            prof.name = nextName.trim().slice(0, 18);
            this.storage.saveProfiles(this.profiles);
            this.renderProfileGate();
          }
          return;
        }
        this.selectProfile(prof);
      });
      this.profileList.appendChild(btn);
    });
  }

  selectProfile(profile) {
    this.activeProfile = profile;
    this.storage.setActiveProfileId(profile.id);
    this.manageProfilesMode = false;
    this.manageProfilesBtn.textContent = 'Kelola Profil';

    this.profileGate.classList.add('hidden');
    this.appShell.classList.remove('hidden');
    document.body.classList.remove('is-profile-gate');

    this.activeProfileAvatar.innerHTML = this.buildAvatarSvg(profile);
    this.renderDropdownProfiles();
    this.renderNotifications();
    this.renderActiveView();
  }

  renderDropdownProfiles() {
    this.dropdownProfiles.innerHTML = '';
    this.profiles.forEach((prof) => {
      if (this.activeProfile && prof.id === this.activeProfile.id) return;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'dropdown-profile-row';
      btn.innerHTML = `<div class="mini-avatar">${this.buildAvatarSvg(prof)}</div><span>${prof.name}</span>`;
      btn.addEventListener('click', () => {
        this.closeAllDropdowns();
        this.selectProfile(prof);
      });
      this.dropdownProfiles.appendChild(btn);
    });
  }

  renderNotifications() {
    const items = this.catalog.getAllMovies().slice(0, 4);
    this.notifList.innerHTML = '';
    items.forEach((m) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'notif-item';
      btn.innerHTML = `
        <img src="${m.backdropUrl || m.posterUrl}" data-fb="${m.fallbackArtwork || ''}" onerror="if(this.dataset.fb && this.src!==this.dataset.fb)this.src=this.dataset.fb;" alt="${m.title}" />
        <div>
          <div class="notif-item__title">${m.isUserUploaded ? 'Film Baru Anda' : 'IMDb ★ ' + (m.imdbRating || '9.0')}: ${m.title}</div>
          <div class="notif-item__sub">${m.genres.join(', ')} • ${m.year}</div>
        </div>
      `;
      btn.addEventListener('click', () => {
        this.closeAllDropdowns();
        this.openDetailModal(m);
      });
      this.notifList.appendChild(btn);
    });
  }

  /* ==================== NAVIGATION & VIEWS ==================== */

  switchTab(tab) {
    this.currentTab = tab;
    this.currentGenre = 'all';
    if (this.genreSelect) this.genreSelect.value = 'all';

    const labelMap = {
      home: 'Beranda',
      imdb: 'IMDb Top Rated',
      series: 'Serial TV',
      film: 'Film',
      trending: 'Baru & Populer',
      mylist: 'Daftar Saya',
      uploaded: 'Film Saya'
    };
    this.mobileBrowseLabel.textContent = labelMap[tab] || 'Beranda';

    [...this.navLinks, ...this.mobileTabs, ...this.mobilePills].forEach((el) => {
      el.classList.toggle('active', el.dataset.filter === tab);
    });

    this.renderActiveView();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  populateGenreSelect() {
    const genres = this.catalog.getAllGenres();
    this.genreSelect.innerHTML = '<option value="all">Semua Genre</option><option value="imdb9">Rating IMDb 9.0+</option>';
    genres.forEach((g) => {
      const opt = document.createElement('option');
      opt.value = g;
      opt.textContent = g;
      this.genreSelect.appendChild(opt);
    });
  }

  renderActiveView() {
    const isSearching = this.searchQuery.trim().length > 0;
    const showFiltered = isSearching || this.currentTab !== 'home';

    this.heroBillboard.classList.toggle('hidden', showFiltered);
    this.rowsContainer.classList.toggle('hidden', showFiltered);
    this.filteredView.classList.toggle('hidden', !showFiltered);

    if (showFiltered) {
      this.renderFilteredGrid();
    } else {
      this.renderHero();
      this.renderHomeRows();
    }
  }

  /* ==================== HERO BILLBOARD ==================== */

  getHeroSlides() {
    return this.catalog.getFeaturedPool().slice(0, 6);
  }

  stepHeroSlide(delta) {
    const slides = this.getHeroSlides();
    if (!slides.length) return;
    this.heroIndex = (this.heroIndex + delta + slides.length) % slides.length;
    this.renderHero(delta < 0 ? 'prev' : 'next');
    this.restartHeroAutoRotate();
  }

  restartHeroAutoRotate() {
    clearInterval(this.heroTimer);
    this.heroTimer = setInterval(() => {
      if (this.currentTab !== 'home' || this.searchQuery.trim() || document.body.classList.contains('modal-open')) {
        return;
      }
      const slides = this.getHeroSlides();
      if (slides.length > 1) {
        this.heroIndex = (this.heroIndex + 1) % slides.length;
        this.renderHero('next');
      }
    }, 5500);
  }

  renderHero(direction = null) {
    const slides = this.getHeroSlides();
    if (!slides.length) return;
    const activeIdx = this.heroIndex % slides.length;
    const movie = slides[activeIdx];
    const nextImgUrl = movie.backdropUrl || movie.posterUrl;
    const prevImgUrl = this.heroBackdropImg.getAttribute('src');

    if (direction && prevImgUrl && prevImgUrl !== nextImgUrl) {
      this.heroSlideOutgoing.src = prevImgUrl;
      this.heroSlideOutgoing.className = 'hero__backdrop-img hero__backdrop-img--outgoing';
      this.heroBackdropImg.className = 'hero__backdrop-img hero__backdrop-img--active';
      void this.heroBackdropImg.offsetWidth;

      if (direction === 'prev') {
        this.heroSlideOutgoing.classList.add('anim-slide-out-prev');
        this.heroBackdropImg.classList.add('anim-slide-in-prev');
      } else {
        this.heroSlideOutgoing.classList.add('anim-slide-out-next');
        this.heroBackdropImg.classList.add('anim-slide-in-next');
      }
    }

    if (this.heroContent) {
      this.heroContent.classList.remove('anim-content-in');
      void this.heroContent.offsetWidth;
      this.heroContent.classList.add('anim-content-in');
    }

    this.heroBackdropImg.onerror = () => {
      if (movie.fallbackArtwork && this.heroBackdropImg.src !== movie.fallbackArtwork) {
        this.heroBackdropImg.src = movie.fallbackArtwork;
      }
    };
    this.heroBackdropImg.src = nextImgUrl;
    this.heroBackdropImg.alt = movie.title;
    this.heroTypeBadge.textContent = movie.getTypeBadgeText();
    this.heroTitle.textContent = movie.title;
    this.heroSynopsis.textContent = movie.synopsis;

    const imdbBadge = movie.imdbRating
      ? `<span class="imdb-pill imdb-pill--solid">IMDb ★ ${movie.imdbRating.toFixed(1)}</span>`
      : '';

    this.heroMeta.innerHTML = `
      ${imdbBadge}
      <span class="meta-match">${movie.matchScore}% Cocok</span>
      <span>${movie.year}</span>
      <span class="meta-hd">HD</span>
      <span>${movie.durationLabel}</span>
      <span>${movie.genres.join(' • ')}</span>
      <span>🌍 ${movie.country}</span>
    `;

    if (this.heroDots) {
      this.heroDots.innerHTML = '';
      slides.forEach((_, i) => {
        const dot = document.createElement('button');
        dot.type = 'button';
        dot.className = `hero-dot ${i === activeIdx ? 'active' : ''}`;
        dot.setAttribute('aria-label', `Banner ${i + 1}`);
        dot.addEventListener('click', () => {
          if (i === activeIdx) return;
          const dir = i < activeIdx ? 'prev' : 'next';
          this.heroIndex = i;
          this.renderHero(dir);
          this.restartHeroAutoRotate();
        });
        this.heroDots.appendChild(dot);
      });
    }

    const myList = this.storage.getMyList(this.activeProfile.id);
    const inList = myList.includes(movie.id);
    this.heroMyListIcon.textContent = inList ? '✓' : '+';

    const hasFullMovie = Boolean(movie.videoUrl || movie.videoBlobKey);
    const hasTrailer = Boolean(movie.trailerYoutubeId);

    this.heroPlayLabel.textContent = hasFullMovie ? 'Putar Film' : (hasTrailer ? 'Putar Trailer' : 'Putar');
    this.heroTrailerBtn.classList.toggle('hidden', !(hasFullMovie && hasTrailer));
    this.heroTrailerBtn.onclick = () => this.playMovie(movie, 'trailer');

    this.heroPlayBtn.onclick = () => this.playMovie(movie, 'auto');
    this.heroInfoBtn.onclick = () => this.openDetailModal(movie);
    this.heroMyListBtn.onclick = () => {
      this.toggleMyList(movie);
      const nowInList = this.storage.getMyList(this.activeProfile.id).includes(movie.id);
      this.heroMyListIcon.textContent = nowInList ? '✓' : '+';
    };

    if (!this.heroTimer) {
      this.restartHeroAutoRotate();
    }
  }

  /* ==================== HOME CAROUSELS ==================== */

  renderHomeRows() {
    const profileId = this.activeProfile.id;
    const kidsOnly = Boolean(this.activeProfile.kids);
    const myListIds = this.storage.getMyList(profileId);
    const progressMap = this.storage.getAllProgress(profileId);

    const all = this.catalog.filterMovies({ tab: 'home', kidsOnly });
    const userUploaded = all.filter((m) => m.isUserUploaded);
    const continueWatching = all
      .filter((m) => progressMap[m.id] && progressMap[m.id].position > 1)
      .sort((a, b) => (progressMap[b.id].updatedAt || 0) - (progressMap[a.id].updatedAt || 0));
    const myListMovies = all.filter((m) => myListIds.includes(m.id));
    const top10 = this.catalog.getTop10Movies().filter((m) => !kidsOnly || (m.maturity !== '18+' && m.maturity !== '17+'));

    const rows = [];

    if (userUploaded.length > 0) {
      rows.push({ title: 'Film Unggahan Saya', movies: userUploaded, isUserRow: true });
    }
    if (continueWatching.length > 0) {
      rows.push({ title: `Lanjutkan Menonton untuk ${this.activeProfile.name}`, movies: continueWatching });
    }
    if (myListMovies.length > 0) {
      rows.push({ title: 'Daftar Saya', movies: myListMovies });
    }

    rows.push({ title: 'Sedang Tren Sekarang', movies: all.filter((m) => m.isTrending) });
    if (top10.length > 0) {
      rows.push({ title: 'Top 10 di Indonesia Hari Ini', movies: top10, ranked: true });
    }

    const imdbTop = this.catalog.getImdbTopRatedMovies().filter((m) => !kidsOnly || (m.maturity !== '18+' && m.maturity !== '17+'));
    if (imdbTop.length > 0) {
      rows.push({ title: 'Rating Tertinggi IMDb (8.3★ – 9.5★)', movies: imdbTop });
    }

    const genreSections = [
      { title: 'Aksi & Kriminal Terbaik', genres: ['Aksi', 'Kriminal'] },
      { title: 'Sci-Fi & Fantasi Epik', genres: ['Sci-Fi', 'Fantasi'] },
      { title: 'Thriller & Ketegangan', genre: 'Thriller' },
      { title: 'Animasi Populer', genre: 'Animasi' },
      { title: 'Drama & Biografi Pemenang Penghargaan', genres: ['Drama', 'Biografi'] }
    ];

    genreSections.forEach((sec) => {
      const list = all.filter((m) =>
        sec.genres ? sec.genres.some((g) => m.genres.includes(g)) : m.genres.includes(sec.genre)
      );
      if (list.length > 0) {
        rows.push({ title: sec.title, movies: list });
      }
    });

    this.rowsContainer.innerHTML = '';
    rows.forEach((rowData) => {
      if (!rowData.movies.length) return;
      this.rowsContainer.appendChild(this.createRowElement(rowData));
    });
  }

  createRowElement({ title, movies, ranked = false }) {
    const section = document.createElement('section');
    section.className = 'movie-row';

    const header = document.createElement('div');
    header.className = 'movie-row__header';
    header.innerHTML = `
      <h2 class="movie-row__title">${title}</h2>
      <span class="movie-row__count">${movies.length} judul</span>
    `;

    const sliderWrap = document.createElement('div');
    sliderWrap.className = 'row-slider-wrap';

    const prevBtn = document.createElement('button');
    prevBtn.type = 'button';
    prevBtn.className = 'row-arrow row-arrow--prev';
    prevBtn.setAttribute('aria-label', 'Geser kiri');
    prevBtn.innerHTML = '&#8249;';

    const nextBtn = document.createElement('button');
    nextBtn.type = 'button';
    nextBtn.className = 'row-arrow row-arrow--next';
    nextBtn.setAttribute('aria-label', 'Geser kanan');
    nextBtn.innerHTML = '&#8250;';

    const track = document.createElement('div');
    track.className = 'row-track';

    movies.forEach((movie, idx) => {
      track.appendChild(this.createMovieCard(movie, ranked ? idx + 1 : null));
    });

    prevBtn.addEventListener('click', () => {
      track.scrollBy({ left: -Math.max(320, track.clientWidth * 0.78), behavior: 'smooth' });
    });
    nextBtn.addEventListener('click', () => {
      track.scrollBy({ left: Math.max(320, track.clientWidth * 0.78), behavior: 'smooth' });
    });

    sliderWrap.append(prevBtn, track, nextBtn);
    section.append(header, sliderWrap);
    return section;
  }

  createMovieCard(movie, rankNumber = null) {
    const profileId = this.activeProfile.id;
    const myList = this.storage.getMyList(profileId);
    const likes = this.storage.getLikes(profileId);
    const progress = this.storage.getAllProgress(profileId)[movie.id];

    const inList = myList.includes(movie.id);
    const isLiked = likes.includes(movie.id);
    const progressPct = progress && progress.duration > 0
      ? Math.min(100, Math.round((progress.position / progress.duration) * 100))
      : 0;

    const card = document.createElement('article');
    card.className = rankNumber ? 'movie-card movie-card--ranked' : 'movie-card';

    const rankSvg = rankNumber
      ? `<svg class="rank-number-svg" viewBox="0 0 110 150" aria-hidden="true">
          <text x="54" y="136" text-anchor="middle" fill="#141414" stroke="#666666" stroke-width="4" font-family="Impact,Bebas Neue,sans-serif" font-size="146" font-weight="900">${rankNumber}</text>
        </svg>`
      : '';

    const topRightBadge = movie.isUserUploaded
      ? '<span class="movie-card__source-pill">FILM SAYA</span>'
      : (movie.imdbRating
        ? `<span class="movie-card__imdb-badge">★ ${movie.imdbRating.toFixed(1)}</span>`
        : '');

    const cardImgUrl = rankNumber
      ? (movie.posterUrl || movie.backdropUrl)
      : (movie.backdropUrl || movie.posterUrl);

    const progressBar = progressPct > 1
      ? `<div class="movie-card__progress-track"><div class="movie-card__progress-fill" style="width:${progressPct}%"></div></div>`
      : '';

    const imdbMetaHtml = movie.imdbRating
      ? `<span class="imdb-pill">★ ${movie.imdbRating.toFixed(1)}</span>`
      : '';

    card.innerHTML = `
      ${rankSvg}
      <div class="movie-card__media">
        <img class="movie-card__img" src="${cardImgUrl}" data-fb="${movie.fallbackArtwork || ''}" onerror="if(this.dataset.fb && this.src!==this.dataset.fb)this.src=this.dataset.fb;" alt="${movie.title}" loading="lazy" />
        <span class="movlix-m-badge movie-card__badge-m">M</span>
        ${topRightBadge}
        <div class="movie-card__caption-bar">${movie.title}</div>
        ${progressBar}
      </div>
      <div class="movie-card__hover-tray">
        <div class="hover-tray__actions">
          <div class="hover-tray__left">
            <button class="tray-btn tray-btn--play" data-action="play" type="button" title="Putar">▶</button>
            <button class="tray-btn ${inList ? 'tray-btn--active' : ''}" data-action="mylist" type="button" title="Daftar Saya">${inList ? '✓' : '+'}</button>
            <button class="tray-btn ${isLiked ? 'tray-btn--active' : ''}" data-action="like" type="button" title="Suka">👍🏻</button>
          </div>
          <button class="tray-btn" data-action="info" type="button" title="Info Selengkapnya">⌄</button>
        </div>
        <div class="hover-tray__title">${movie.title}</div>
        <div class="hover-tray__meta">
          ${imdbMetaHtml}
          <span class="meta-match">${movie.matchScore}% Cocok</span>
          <span>${movie.maturity}</span>
          <span>${movie.durationLabel}</span>
        </div>
        <div class="hover-tray__genres">${movie.genres.join(' • ')} • ${movie.country}</div>
      </div>
    `;

    card.addEventListener('click', (e) => {
      const actionBtn = e.target.closest('[data-action]');
      if (!actionBtn) {
        this.openDetailModal(movie);
        return;
      }
      e.stopPropagation();
      const action = actionBtn.dataset.action;
      if (action === 'play') {
        this.playMovie(movie);
      } else if (action === 'info') {
        this.openDetailModal(movie);
      } else if (action === 'mylist') {
        this.toggleMyList(movie);
        this.renderActiveView();
      } else if (action === 'like') {
        const liked = this.storage.toggleLike(this.activeProfile.id, movie.id);
        this.toast(liked ? `Menyukai "${movie.title}"` : `Batal menyukai "${movie.title}"`);
        this.renderActiveView();
      }
    });

    return card;
  }

  /* ==================== FILTERED / SEARCH GRID ==================== */

  renderFilteredGrid() {
    const titleMap = {
      home: 'Hasil Pencarian',
      imdb: 'Film & Serial Rating Tertinggi IMDb',
      series: 'Serial TV',
      film: 'Film Pilihan',
      trending: 'Baru & Populer',
      mylist: 'Daftar Saya',
      uploaded: 'Film Unggahan Saya'
    };

    const isSearching = this.searchQuery.trim().length > 0;
    this.filteredViewTitle.textContent = isSearching
      ? `Hasil untuk "${this.searchQuery.trim()}"`
      : (titleMap[this.currentTab] || 'Katalog MOVLIX');

    const myListIds = this.storage.getMyList(this.activeProfile.id);
    const list = this.catalog.filterMovies({
      tab: isSearching ? 'home' : this.currentTab,
      genre: this.currentGenre,
      query: this.searchQuery,
      myListIds,
      kidsOnly: Boolean(this.activeProfile.kids)
    });

    this.filteredGrid.innerHTML = '';
    this.filteredEmpty.classList.toggle('hidden', list.length > 0);
    list.forEach((movie) => {
      this.filteredGrid.appendChild(this.createMovieCard(movie));
    });
  }

  /* ==================== DETAIL MODAL ==================== */

  openDetailModal(movie) {
    this.currentDetailMovie = movie;
    this.detailBackdrop.onerror = () => {
      if (movie.fallbackArtwork && this.detailBackdrop.src !== movie.fallbackArtwork) {
        this.detailBackdrop.src = movie.fallbackArtwork;
      }
    };
    this.detailBackdrop.src = movie.backdropUrl || movie.posterUrl;
    this.detailBackdrop.alt = movie.title;
    this.detailTypeBadge.textContent = movie.getTypeBadgeText();
    this.detailTitle.textContent = movie.title;
    if (this.detailHeroGenres) {
      this.detailHeroGenres.innerHTML = movie.genres
        .map((g) => `<span class="detail-genre-tag">${g}</span>`)
        .join('');
    }

    const imdbDetail = movie.imdbRating
      ? `<span class="imdb-pill imdb-pill--solid">IMDb ★ ${movie.imdbRating.toFixed(1)}</span>`
      : '';

    this.detailMetaLine.innerHTML = `
      ${imdbDetail}
      <span class="meta-match">${movie.matchScore}% Cocok</span>
      <span>${movie.year}</span>
      <span class="maturity-pill">${movie.maturity}</span>
      <span>${movie.durationLabel}</span>
      <span class="meta-hd">HD</span>
    `;

    this.detailSynopsis.textContent = movie.synopsis;
    this.detailCast.textContent = movie.cast;
    this.renderCastList(movie.cast);
    this.detailGenres.textContent = movie.genres.join(', ');
    if (this.detailCountry) this.detailCountry.textContent = movie.country;
    this.detailFormat.textContent = movie.getFormatLabel();

    const hasFullMovie = Boolean(movie.videoUrl || movie.videoBlobKey);
    const hasTrailer = Boolean(movie.trailerYoutubeId);

    this.detailPlayLabel.textContent = hasFullMovie ? 'Putar Film' : (hasTrailer ? 'Putar Trailer' : 'Putar');
    this.detailTrailerBtn.classList.toggle('hidden', !(hasFullMovie && hasTrailer));
    this.detailAttachVideoBtn.classList.toggle('hidden', hasFullMovie);
    this.detailAttachSubBtn.classList.toggle('hidden', !hasFullMovie);

    if (hasFullMovie && hasTrailer) {
      this.detailSourceBanner.textContent = 'Film ini memiliki Video Film Penuh dan Trailer Resmi. Gunakan tombol "Putar Film" atau "Putar Trailer" di atas.';
      this.detailSourceBanner.classList.remove('hidden');
    } else if (movie.sourceType === 'youtube') {
      this.detailSourceBanner.textContent = 'Saat ini tersedia Trailer Resmi. Klik "+ Pasang Video Film" di atas untuk menambahkan file video film penuh (.mp4/.webm).';
      this.detailSourceBanner.classList.remove('hidden');
    } else if (movie.sourceType === 'demo') {
      this.detailSourceBanner.textContent = 'Film ini adalah pratinjau katalog demo. Klik "+ Tambah Film" di atas untuk mengunggah file video MP4/WebM Anda sendiri.';
      this.detailSourceBanner.classList.remove('hidden');
    } else {
      this.detailSourceBanner.classList.add('hidden');
    }

    this.detailDeleteBtn.classList.toggle('hidden', !movie.isUserUploaded);
    this.refreshDetailButtons();

    if (this.detailReviewsSection) {
      this.renderReviewsInto(this.detailReviewsSection, movie);
    }

    // Similar movies
    this.renderSimilarInto(this.detailSimilarGrid, movie, (sim) => this.openDetailModal(sim));

    this.detailModal.classList.remove('hidden');
    this.detailModal.scrollTop = 0;
    document.body.classList.add('modal-open');
  }

  refreshDetailButtons() {
    if (!this.currentDetailMovie) return;
    const inList = this.storage.getMyList(this.activeProfile.id).includes(this.currentDetailMovie.id);
    const liked = this.storage.getLikes(this.activeProfile.id).includes(this.currentDetailMovie.id);

    this.detailMyListBtn.textContent = inList ? '✓ Tersimpan' : '+ Simpan';
    this.detailMyListBtn.classList.toggle('is-active', inList);
    this.detailLikeBtn.classList.toggle('is-active', liked);
  }

  renderSimilarInto(containerEl, movie, onSelect) {
    if (!containerEl || !movie) return;
    const similar = this.catalog.getSimilarMovies(movie, 6);
    containerEl.innerHTML = '';
    similar.forEach((sim) => {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'similar-card';
      card.innerHTML = `
        <div class="similar-card__thumb">
          <img src="${sim.backdropUrl || sim.posterUrl}" data-fb="${sim.fallbackArtwork || ''}" onerror="if(this.dataset.fb && this.src!==this.dataset.fb)this.src=this.dataset.fb;" alt="${sim.title}" />
          <span class="similar-card__dur">${sim.imdbRating ? '★ ' + sim.imdbRating.toFixed(1) + ' • ' : ''}${sim.durationLabel}</span>
        </div>
        <div class="similar-card__body">
          <div class="similar-card__meta">
            <span class="meta-match">${sim.matchScore}%</span>
            <span>${sim.maturity}</span>
            <span>${sim.year}</span>
          </div>
          <div class="similar-card__title">${sim.title}</div>
          <p class="similar-card__desc">${sim.synopsis}</p>
        </div>
      `;
      card.addEventListener('click', () => onSelect(sim));
      containerEl.appendChild(card);
    });
  }

  renderCastList(castInput) {
    if (!this.detailCastList) return;
    const rawList = Array.isArray(castInput)
      ? castInput
      : String(castInput || '')
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);

    if (!rawList.length) {
      this.detailCastList.innerHTML = '<p class="cast-empty">Informasi pemeran belum tersedia.</p>';
      return;
    }

    this.detailCastList.innerHTML = rawList
      .map((item) => {
        const name = typeof item === 'string' ? item : item.name || 'Pemeran';
        const role = typeof item === 'object' && item.role ? item.role : 'Pemeran';
        const photoUrl = typeof item === 'object' ? item.photoUrl : '';
        const initial = name.charAt(0).toUpperCase();

        const avatarHtml = photoUrl
          ? `<img src="${photoUrl}" alt="${name}" onerror="this.remove();" />`
          : `<span>${initial}</span>`;

        return `
          <div class="cast-card" title="${name}">
            <div class="cast-card__avatar" data-actor-name="${name}">${avatarHtml}</div>
            <div class="cast-card__name">${name}</div>
            <div class="cast-card__role">${role}</div>
          </div>
        `;
      })
      .join('');

    this.detailCastList.querySelectorAll('.cast-card__avatar[data-actor-name]').forEach((el) => {
      if (!el.querySelector('img')) {
        this.loadActorPhoto(el.dataset.actorName, el);
      }
    });

    if (!this.detailCastList.dataset.wheelBound) {
      this.detailCastList.dataset.wheelBound = '1';
      this.detailCastList.addEventListener(
        'wheel',
        (e) => {
          if (Math.abs(e.deltaY) > Math.abs(e.deltaX) && this.detailCastList.scrollWidth > this.detailCastList.clientWidth) {
            e.preventDefault();
            this.detailCastList.scrollLeft += e.deltaY;
          }
        },
        { passive: false }
      );
    }
  }

  async loadActorPhoto(name, containerEl) {
    if (!name || !containerEl) return;
    if (!this._actorPhotoCache) this._actorPhotoCache = new Map();

    if (this._actorPhotoCache.has(name)) {
      const cachedUrl = this._actorPhotoCache.get(name);
      if (cachedUrl) {
        containerEl.innerHTML = `<img src="${cachedUrl}" alt="${name}" onerror="this.parentElement.textContent='${name.charAt(0).toUpperCase()}'" />`;
      }
      return;
    }

    try {
      const slug = encodeURIComponent(name.trim().replace(/\s+/g, '_'));
      const res = await fetch(`https://en.wikipedia.org/api/rest_v1/page/summary/${slug}`);
      if (!res.ok) {
        this._actorPhotoCache.set(name, null);
        return;
      }
      const data = await res.json();
      const thumb = data?.thumbnail?.source || null;
      this._actorPhotoCache.set(name, thumb);
      if (thumb && containerEl.isConnected) {
        containerEl.innerHTML = `<img src="${thumb}" alt="${name}" onerror="this.parentElement.textContent='${name.charAt(0).toUpperCase()}'" />`;
      }
    } catch {
      this._actorPhotoCache.set(name, null);
    }
  }

  closeDetailModal() {
    this.detailModal.classList.add('hidden');
    document.body.classList.remove('modal-open');
    this.currentDetailMovie = null;
  }

  /* ==================== ACTIONS & FEEDBACK ==================== */

  playMovie(movie, mode = 'auto') {
    this.player.open(movie, this.activeProfile.id, mode);
  }

  toggleMyList(movie) {
    const added = this.storage.toggleMyList(this.activeProfile.id, movie.id);
    this.toast(added ? `"${movie.title}" ditambahkan ke Daftar Saya` : `"${movie.title}" dihapus dari Daftar Saya`);
  }

  handleMovieAdded(movie) {
    this.populateGenreSelect();
    this.renderNotifications();
    this.heroIndex = 0;
    this.switchTab('home');
    this.toast(`"${movie.title}" berhasil ditambahkan ke MOVLIX!`);
    setTimeout(() => {
      this.openDetailModal(movie);
    }, 350);
  }

  toast(message) {
    const el = document.createElement('div');
    el.className = 'toast';
    el.textContent = message;
    this.toastContainer.appendChild(el);
    setTimeout(() => {
      el.remove();
    }, 3000);
  }

  renderReviewsInto(container, movie) {
    const reviews = this.storage.getReviews(movie.id);
    let selectedRating = 5;

    container.innerHTML = `
      <h3 class="reviews-section__title">💬 Ulasan Penonton (${reviews.length})</h3>
      <form class="review-form">
        <div class="review-form__top">
          <span style="font-size:13px;color:#ccc;font-weight:600;">Beri Rating &amp; Ulasan (${this.activeProfile?.name || 'Penonton'})</span>
          <div class="review-stars" role="radiogroup" aria-label="Rating Bintang">
            ${[1, 2, 3, 4, 5].map((n) => `<button type="button" class="review-star-btn ${n <= selectedRating ? 'active' : ''}" data-star="${n}">★</button>`).join('')}
          </div>
        </div>
        <textarea class="review-textarea" required placeholder="Tulis ulasan Anda tentang film ${movie.title}..."></textarea>
        <div style="display:flex;justify-content:flex-end;">
          <button type="submit" class="btn btn-red btn-sm">Kirim Ulasan</button>
        </div>
      </form>
      <div class="review-list">
        ${reviews.length === 0
          ? '<p class="review-empty">Belum ada ulasan. Jadilah yang pertama mengulas film ini!</p>'
          : reviews.map((r) => `
              <div class="review-card">
                <div class="review-card__head">
                  <span class="review-card__author">${r.author}</span>
                  <span class="review-card__stars">${'★'.repeat(r.rating)}${'☆'.repeat(5 - r.rating)}</span>
                </div>
                <p class="review-card__text">${r.text.replace(/</g, '&lt;').replace(/>/g, '&gt;')}</p>
              </div>
            `).join('')
        }
      </div>
    `;

    const starBtns = Array.from(container.querySelectorAll('.review-star-btn'));
    starBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        selectedRating = Number(btn.dataset.star);
        starBtns.forEach((b) => {
          b.classList.toggle('active', Number(b.dataset.star) <= selectedRating);
        });
      });
    });

    const form = container.querySelector('.review-form');
    const textarea = container.querySelector('.review-textarea');
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const text = textarea.value.trim();
      if (!text) return;
      this.storage.addReview(movie.id, {
        author: this.activeProfile?.name || 'Penonton',
        rating: selectedRating,
        text
      });
      this.toast('Ulasan Anda berhasil ditambahkan!');
      this.renderReviewsInto(container, movie);
      if (this.detailReviewsSection && container !== this.detailReviewsSection && this.currentDetailMovie?.id === movie.id) {
        this.renderReviewsInto(this.detailReviewsSection, movie);
      }
    });
  }
}

document.addEventListener('DOMContentLoaded', () => {
  const app = new MovlixApp();
  window.movlixApp = app;
  app.start();
});
