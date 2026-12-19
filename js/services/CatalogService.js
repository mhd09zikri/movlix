/**
 * CatalogService — Manages IMDb Top-Rated MOVLIX catalog, user-uploaded movies,
 * filtering, searching, recommendations, and offline SVG fallback artwork.
 */
class CatalogService {
  /**
   * @param {StorageService} storage
   */
  constructor(storage) {
    this.storage = storage;
    this.userMovies = [];
    this.seededMovies = this.createSeededCatalog();
  }

  /**
   * Load user movies from localStorage and resolve their IndexedDB Blob URLs.
   */
  async init() {
    const rawUserMovies = this.storage.getUserMovies();
    this.userMovies = [];
    for (const item of rawUserMovies) {
      const movie = new Movie(item);
      if (movie.videoBlobKey) {
        const videoObjUrl = await this.storage.getMediaObjectUrl(movie.videoBlobKey);
        if (videoObjUrl) {
          movie.videoUrl = videoObjUrl;
        }
      }
      if (movie.posterBlobKey) {
        const posterObjUrl = await this.storage.getMediaObjectUrl(movie.posterBlobKey);
        if (posterObjUrl) {
          movie.posterUrl = posterObjUrl;
          movie.backdropUrl = posterObjUrl;
        }
      }
      const fallback = CatalogService.buildPosterSvgDataUri(movie);
      movie.fallbackArtwork = fallback;
      if (!movie.posterUrl) {
        movie.posterUrl = fallback;
        movie.backdropUrl = fallback;
      }
      this.userMovies.push(movie);
    }

    // Hydrate any full movie videos attached to seeded IMDb titles
    const attachedMap = this.storage.readJSON('movlix_attached_videos_v1', {});
    for (const movie of this.seededMovies) {
      const entry = attachedMap[movie.id];
      if (entry && entry.videoBlobKey) {
        const objUrl = await this.storage.getMediaObjectUrl(entry.videoBlobKey);
        if (objUrl) {
          movie.videoBlobKey = entry.videoBlobKey;
          movie.videoUrl = objUrl;
        }
      }
      if (entry && entry.subtitleBlobKey) {
        const subUrl = await this.storage.getMediaObjectUrl(entry.subtitleBlobKey);
        if (subUrl) {
          movie.subtitleBlobKey = entry.subtitleBlobKey;
          movie.subtitleUrl = subUrl;
        }
      }
    }
    for (const movie of this.userMovies) {
      if (movie.subtitleBlobKey) {
        const subUrl = await this.storage.getMediaObjectUrl(movie.subtitleBlobKey);
        if (subUrl) movie.subtitleUrl = subUrl;
      }
    }
  }

  /**
   * Attach a local full movie video file to any existing movie (e.g., IMDb catalog item).
   * @param {string} movieId
   * @param {File} videoFile
   * @returns {Promise<Movie|null>}
   */
  async attachVideoToMovie(movieId, videoFile) {
    const movie = this.getById(movieId);
    if (!movie || !videoFile) return null;
    const blobKey = `att_${movie.id}`;
    await this.storage.saveMediaBlob(blobKey, videoFile);
    const objUrl = await this.storage.getMediaObjectUrl(blobKey);
    movie.videoBlobKey = blobKey;
    movie.videoUrl = objUrl;

    if (movie.isUserUploaded) {
      this.storage.saveUserMovies(this.userMovies);
    } else {
      const attachedMap = this.storage.readJSON('movlix_attached_videos_v1', {});
      attachedMap[movie.id] = { videoBlobKey: blobKey, updatedAt: Date.now() };
      this.storage.writeJSON('movlix_attached_videos_v1', attachedMap);
    }
    return movie;
  }

  /**
   * Return all movies (user-uploaded first so they appear prominently).
   * @returns {Movie[]}
   */
  getAllMovies() {
    return [...this.userMovies, ...this.seededMovies];
  }

  getUserUploadedMovies() {
    return [...this.userMovies];
  }

  getById(id) {
    return this.getAllMovies().find((m) => m.id === id) || null;
  }

  /**
   * Add a new user movie (from file or URL) and persist it.
   * @param {Object} payload
   * @returns {Promise<Movie>}
   */
  async addUserMovie(payload) {
    const id = `usr_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    let videoBlobKey = '';
    let posterBlobKey = '';
    let videoUrl = payload.videoUrl || '';
    let posterUrl = payload.posterUrl || '';

    if (payload.videoFile) {
      videoBlobKey = `vid_${id}`;
      await this.storage.saveMediaBlob(videoBlobKey, payload.videoFile);
      videoUrl = await this.storage.getMediaObjectUrl(videoBlobKey);
    }

    if (payload.posterBlob) {
      posterBlobKey = `pos_${id}`;
      await this.storage.saveMediaBlob(posterBlobKey, payload.posterBlob);
      posterUrl = await this.storage.getMediaObjectUrl(posterBlobKey);
    }

    const youtubeId = payload.videoFile ? '' : Movie.extractYoutubeId(videoUrl);
    const sourceType = payload.videoFile
      ? 'indexeddb'
      : (youtubeId ? 'youtube' : 'url');

    const movie = new Movie({
      id,
      title: payload.title,
      type: payload.type,
      year: payload.year,
      maturity: payload.maturity,
      matchScore: 99,
      imdbRating: payload.imdbRating || null,
      durationSeconds: payload.durationSeconds || 0,
      genres: payload.genres,
      cast: payload.cast || 'Koleksi Pribadi Anda',
      synopsis: payload.synopsis || 'Video film yang Anda unggah sendiri ke perpustakaan MOVLIX.',
      posterUrl,
      backdropUrl: posterUrl,
      sourceType,
      videoUrl,
      trailerYoutubeId: youtubeId,
      videoBlobKey,
      posterBlobKey,
      isUserUploaded: true,
      isTrending: true,
      isFeatured: Boolean(payload.isFeatured),
      accentColor: '#E50914',
      createdAt: Date.now()
    });

    const fallback = CatalogService.buildPosterSvgDataUri(movie);
    movie.fallbackArtwork = fallback;
    if (!movie.posterUrl) {
      movie.posterUrl = fallback;
      movie.backdropUrl = fallback;
    }

    this.userMovies.unshift(movie);
    this.storage.saveUserMovies(this.userMovies);

    if (movie.isFeatured) {
      this.storage.setFeaturedHeroId(movie.id);
    }
    return movie;
  }

  /**
   * Attach an Indonesian subtitle file (.srt or .vtt) to any movie.
   * Automatically converts .srt to WebVTT so HTML5 <track> renders it natively.
   * @param {string} movieId
   * @param {File} subFile
   * @returns {Promise<Movie|null>}
   */
  async attachSubtitleToMovie(movieId, subFile) {
    const movie = this.getById(movieId);
    if (!movie || !subFile) return null;

    let text = await subFile.text();
    if (subFile.name.toLowerCase().endsWith('.srt') || !text.trim().startsWith('WEBVTT')) {
      text = 'WEBVTT\n\n' + text
        .replace(/\r+/g, '')
        .replace(/(\d{2}:\d{2}:\d{2}),(\d{3})/g, '$1.$2');
    }
    const vttBlob = new Blob([text], { type: 'text/vtt' });
    const subKey = `sub_${movie.id}`;
    await this.storage.saveMediaBlob(subKey, vttBlob);
    const subUrl = await this.storage.getMediaObjectUrl(subKey);
    movie.subtitleBlobKey = subKey;
    movie.subtitleUrl = subUrl;

    if (movie.isUserUploaded) {
      this.storage.saveUserMovies(this.userMovies);
    } else {
      const attachedMap = this.storage.readJSON('movlix_attached_videos_v1', {});
      attachedMap[movie.id] = { ...(attachedMap[movie.id] || {}), subtitleBlobKey: subKey, updatedAt: Date.now() };
      this.storage.writeJSON('movlix_attached_videos_v1', attachedMap);
    }
    return movie;
  }

  /**
   * Delete a user-uploaded movie and clean up its Blobs.
   * @param {string} id
   */
  async deleteUserMovie(id) {
    const target = this.userMovies.find((m) => m.id === id);
    if (!target) return false;
    if (target.videoBlobKey) await this.storage.deleteMediaBlob(target.videoBlobKey);
    if (target.posterBlobKey) await this.storage.deleteMediaBlob(target.posterBlobKey);
    this.userMovies = this.userMovies.filter((m) => m.id !== id);
    this.storage.saveUserMovies(this.userMovies);
    return true;
  }

  getFeaturedPool() {
    const all = this.getAllMovies();
    const explicitId = this.storage.getFeaturedHeroId();
    const pool = all.filter((m) => m.isFeatured || m.isUserUploaded || (m.rank && m.rank <= 5));
    if (explicitId) {
      const idx = pool.findIndex((m) => m.id === explicitId);
      if (idx > 0) {
        const [picked] = pool.splice(idx, 1);
        pool.unshift(picked);
      }
    }
    return pool.length > 0 ? pool : all;
  }

  getTop10Movies() {
    return this.getAllMovies()
      .filter((m) => m.rank !== null)
      .sort((a, b) => a.rank - b.rank)
      .slice(0, 10);
  }

  getImdbTopRatedMovies() {
    return this.getAllMovies()
      .filter((m) => m.imdbRating !== null)
      .sort((a, b) => b.imdbRating - a.imdbRating);
  }

  getSimilarMovies(movie, limit = 6) {
    const primaryGenre = movie.genres[0];
    return this.getAllMovies()
      .filter((m) => m.id !== movie.id)
      .sort((a, b) => {
        const aMatch = a.genres.includes(primaryGenre) ? 1 : 0;
        const bMatch = b.genres.includes(primaryGenre) ? 1 : 0;
        if (bMatch !== aMatch) return bMatch - aMatch;
        return (b.imdbRating || 0) - (a.imdbRating || 0);
      })
      .slice(0, limit);
  }

  getAllGenres() {
    const set = new Set();
    this.getAllMovies().forEach((m) => m.genres.forEach((g) => set.add(g)));
    return Array.from(set).sort();
  }

  /**
   * Filter movies by nav tab, genre, query, and profile kids mode.
   */
  filterMovies({ tab = 'home', genre = 'all', query = '', myListIds = [], kidsOnly = false }) {
    const q = query.trim().toLowerCase();
    return this.getAllMovies().filter((movie) => {
      if (kidsOnly && (movie.maturity === '18+' || movie.maturity === '17+')) {
        return false;
      }
      if (tab === 'series' && movie.type !== 'series') return false;
      if (tab === 'film' && movie.type !== 'film') return false;
      if (tab === 'trending' && !movie.isTrending && !movie.rank) return false;
      if (tab === 'imdb' && (!movie.imdbRating || movie.imdbRating < 8.3)) return false;
      if (tab === 'mylist' && !myListIds.includes(movie.id)) return false;
      if (tab === 'uploaded' && !movie.isUserUploaded) return false;

      if (genre === 'imdb9') {
        if (!movie.imdbRating || movie.imdbRating < 9.0) return false;
      } else if (genre !== 'all' && !movie.genres.includes(genre)) {
        return false;
      }

      if (q) {
        const haystack = [
          movie.title,
          movie.synopsis,
          movie.cast,
          movie.genres.join(' '),
          movie.country,
          String(movie.year),
          movie.imdbRating ? `imdb ${movie.imdbRating}` : ''
        ].join(' ').toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }

  /**
   * Text-free atmospheric SVG fallback artwork (prevents overlapping or cropped text).
   * @param {Movie|Object} movie
   * @param {string} motif
   * @returns {string}
   */
  static buildPosterSvgDataUri(movie, motif = 'city') {
    const palettes = {
      Aksi: ['#1a0508', '#8e0b16', '#ff4d2e'],
      'Sci-Fi': ['#03111f', '#0a3d62', '#00d2ff'],
      Thriller: ['#120810', '#4a0d24', '#e84393'],
      Drama: ['#14101f', '#4a235a', '#f39c12'],
      Animasi: ['#1a0b2e', '#6c1d5f', '#ff6ec7'],
      Kriminal: ['#180b07', '#5c2210', '#f5c518'],
      Biografi: ['#1a1308', '#6b4710', '#f9a825'],
      Fantasi: ['#08171c', '#0e4b5a', '#2ecc71']
    };

    const primaryGenre = (movie.genres && movie.genres[0]) || 'Aksi';
    const [c1, c2, c3] = palettes[primaryGenre] || palettes.Aksi;

    const motifShapes = motif === 'orbit'
      ? `<circle cx="820" cy="300" r="220" fill="none" stroke="${c3}" stroke-opacity="0.32" stroke-width="3"/>
         <circle cx="820" cy="300" r="140" fill="${c3}" fill-opacity="0.16"/>
         <ellipse cx="820" cy="300" rx="340" ry="82" transform="rotate(-18 820 300)" fill="none" stroke="#fff" stroke-opacity="0.2" stroke-width="2"/>`
      : motif === 'slash'
        ? `<polygon points="620,0 1280,0 980,720 420,720" fill="${c3}" fill-opacity="0.18"/>
         <polygon points="820,0 1280,0 1160,720 720,720" fill="${c2}" fill-opacity="0.48"/>`
        : `<rect x="640" y="260" width="70" height="460" fill="#09090c" opacity="0.65"/>
         <rect x="730" y="180" width="96" height="540" fill="#0b0b10" opacity="0.78"/>
         <rect x="845" y="230" width="80" height="490" fill="#08080c" opacity="0.7"/>
         <rect x="945" y="130" width="120" height="590" fill="#0d0d14" opacity="0.82"/>
         <circle cx="920" cy="220" r="190" fill="${c3}" fill-opacity="0.22"/>`;

    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1280 720">
      <defs>
        <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="${c1}"/>
          <stop offset="55%" stop-color="${c2}"/>
          <stop offset="100%" stop-color="#09090b"/>
        </linearGradient>
        <radialGradient id="glow" cx="68%" cy="38%" r="58%">
          <stop offset="0%" stop-color="${c3}" stop-opacity="0.52"/>
          <stop offset="100%" stop-color="${c1}" stop-opacity="0"/>
        </radialGradient>
      </defs>
      <rect width="1280" height="720" fill="url(#bg)"/>
      <rect width="1280" height="720" fill="url(#glow)"/>
      ${motifShapes}
    </svg>`;

    return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
  }

  /**
   * Create IMDb Top-Rated catalog with verified TMDB poster (2:3) & backdrop (16:9) thumbnails.
   * @returns {Movie[]}
   */
  createSeededCatalog() {
    const tmdbPoster = (path) => `https://image.tmdb.org/t/p/w500${path}`;
    const tmdbBackdrop = (path) => `https://image.tmdb.org/t/p/w1280${path}`;

    const raw = [
      {
        id: 'imdb_dark_knight',
        title: 'THE DARK KNIGHT',
        type: 'film',
        year: 2008,
        maturity: '13+',
        matchScore: 99,
        imdbRating: 9.0,
        durationSeconds: 9120,
        genres: ['Aksi', 'Kriminal', 'Drama'],
        cast: 'Christian Bale, Heath Ledger, Aaron Eckhart, Gary Oldman',
        synopsis: 'Saat ancaman kriminal jenius bernama Joker meneror Gotham City, Batman harus menghadapi ujian psikologis dan moral terberat sepanjang hidupnya.',
        posterPath: '/qJ2tW6WMUDux911r6m7haRef0WH.jpg',
        backdropPath: '/nMKdUUepR0i5zn0y1T4CsSB5chy.jpg',
        trailerYoutubeId: 'EXeTwQWrcwY',
        isTrending: true,
        isFeatured: true,
        rank: 1,
        motif: 'city'
      },
      {
        id: 'imdb_breaking_bad',
        title: 'BREAKING BAD',
        type: 'series',
        year: 2008,
        maturity: '18+',
        matchScore: 99,
        imdbRating: 9.5,
        durationSeconds: 2940,
        genres: ['Kriminal', 'Drama', 'Thriller'],
        cast: 'Bryan Cranston, Aaron Paul, Anna Gunn, Bob Odenkirk',
        synopsis: 'Seorang guru kimia SMA yang didiagnosis kanker stadium akhir bersekutu dengan mantan muridnya untuk memproduksi dan menjual metamfetamin paling murni demi masa depan keluarganya.',
        posterPath: '/ggFHVNu6YYI5L9pCfOacjizRGt.jpg',
        backdropPath: '/bsNm9z2TJfe0WO3RedPGWQ8mG1X.jpg',
        trailerYoutubeId: 'HhesaQXLuRY',
        isTrending: true,
        isFeatured: true,
        rank: 2,
        motif: 'slash'
      },
      {
        id: 'imdb_interstellar',
        title: 'INTERSTELLAR',
        type: 'film',
        year: 2014,
        maturity: '13+',
        matchScore: 98,
        imdbRating: 8.7,
        durationSeconds: 10140,
        genres: ['Sci-Fi', 'Drama'],
        cast: 'Matthew McConaughey, Anne Hathaway, Jessica Chastain',
        synopsis: 'Di masa depan ketika Bumi tak lagi layak huni, tim penjelajah menembus lubang cacing antar-galaksi untuk mencari planet baru bagi kelangsungan umat manusia.',
        posterPath: '/gEU2QniE6E77NI6lCU6MxlNBvIx.jpg',
        backdropPath: '/rAiYTfKGqDCRIIqo664sY9XZIvQ.jpg',
        trailerYoutubeId: 'zSWdZVtXT7E',
        isTrending: true,
        isFeatured: true,
        rank: 3,
        motif: 'orbit'
      },
      {
        id: 'imdb_shawshank',
        title: 'THE SHAWSHANK REDEMPTION',
        type: 'film',
        year: 1994,
        maturity: '17+',
        matchScore: 98,
        imdbRating: 9.3,
        durationSeconds: 8520,
        genres: ['Drama', 'Kriminal'],
        cast: 'Tim Robbins, Morgan Freeman, Bob Gunton',
        synopsis: 'Dihukum seumur hidup atas pembunuhan yang tak dilakukannya, seorang bankir membangun persahabatan abadi dan harapan di balik tembok penjara Shawshank.',
        posterPath: '/9cqNxx0GxF0bflZmeSMuL5tnGzr.jpg',
        backdropPath: '/kXfqcdQKsToO0OUXHcrrNCHDBzO.jpg',
        trailerYoutubeId: 'PLl99DlL6b4',
        isTrending: true,
        isFeatured: true,
        rank: 4,
        motif: 'slash'
      },
      {
        id: 'imdb_inception',
        title: 'INCEPTION',
        type: 'film',
        year: 2010,
        maturity: '13+',
        matchScore: 98,
        imdbRating: 8.8,
        durationSeconds: 8880,
        genres: ['Sci-Fi', 'Aksi', 'Thriller'],
        cast: 'Leonardo DiCaprio, Joseph Gordon-Levitt, Elliot Page, Tom Hardy',
        synopsis: 'Seorang pencuri ulung yang mencuri rahasia dari alam bawah sadar mendapat misi mustahil: menanamkan sebuah ide ke dalam pikiran target melalui mimpi berlapis.',
        posterPath: '/oYuLEt3zVCKq57qu2F8dT7NIa6f.jpg',
        backdropPath: '/8ZTVqvKDQ8emSGUEMjsS4yHAwrp.jpg',
        trailerYoutubeId: 'YoHD9XEInc0',
        isTrending: true,
        isFeatured: true,
        rank: 5,
        motif: 'city'
      },
      {
        id: 'imdb_dune2',
        title: 'DUNE: PART TWO',
        type: 'film',
        year: 2024,
        maturity: '13+',
        matchScore: 97,
        imdbRating: 8.5,
        durationSeconds: 9960,
        genres: ['Sci-Fi', 'Aksi'],
        cast: 'Timothée Chalamet, Zendaya, Rebecca Ferguson, Javier Bardem',
        synopsis: 'Paul Atreides bersatu dengan suku Fremen dalam perjalanan balas dendam terhadap para konspirator yang menghancurkan keluarganya di gurun Arrakis.',
        posterPath: '/1pdfLvkbY9ohJlCjQH2CZjjYVvJ.jpg',
        backdropPath: '/uhUO7vQQKvCTfQWubOt5MAKokbL.jpg',
        trailerYoutubeId: 'Way9Dexny3w',
        isTrending: true,
        isFeatured: true,
        rank: 6,
        motif: 'orbit'
      },
      {
        id: 'imdb_godfather',
        title: 'THE GODFATHER',
        type: 'film',
        year: 1972,
        maturity: '18+',
        matchScore: 97,
        imdbRating: 9.2,
        durationSeconds: 10500,
        genres: ['Kriminal', 'Drama'],
        cast: 'Marlon Brando, Al Pacino, James Caan, Robert Duvall',
        synopsis: 'Kisah epik dinasti mafia Corleone di New York saat sang putra bungsu yang enggan terlibat perlahan mengambil alih takhta kekuasaan keluarga.',
        posterPath: '/3bhkrj58Vtu7enYsRolD1fZdja1.jpg',
        backdropPath: '/tmU7GeKVybMWFButWEGl2M4GeiP.jpg',
        trailerYoutubeId: 'sY1S34973zA',
        isTrending: false,
        rank: 7,
        motif: 'slash'
      },
      {
        id: 'imdb_parasite',
        title: 'PARASITE',
        type: 'film',
        year: 2019,
        maturity: '17+',
        matchScore: 96,
        imdbRating: 8.5,
        durationSeconds: 7920,
        genres: ['Thriller', 'Drama'],
        country: 'Korea Selatan',
        cast: 'Song Kang-ho, Lee Sun-kyun, Cho Yeo-jeong, Choi Woo-shik',
        synopsis: 'Keluarga miskin Ki-taek menyusup satu per satu bekerja di rumah keluarga kaya Park, hingga sebuah rahasia di ruang bawah tanah mengacaukan segalanya.',
        posterPath: '/7IiTTgloJzvGI1TAYymCfbfl3vT.jpg',
        backdropPath: '/TU9NIjwzjoKPwQHoHshkFcQUCG.jpg',
        trailerYoutubeId: 'isOGD_7hNIY',
        isTrending: true,
        rank: 8,
        motif: 'city'
      },
      {
        id: 'imdb_spiderverse',
        title: 'SPIDER-MAN: ACROSS THE SPIDER-VERSE',
        type: 'film',
        year: 2023,
        maturity: 'SU',
        matchScore: 97,
        imdbRating: 8.5,
        durationSeconds: 8400,
        genres: ['Animasi', 'Aksi', 'Sci-Fi'],
        cast: 'Shameik Moore, Hailee Steinfeld, Oscar Isaac',
        synopsis: 'Miles Morales melintasi multisemesta dan bertemu pasukan Spider-People penjaga realitas, namun konflik besar memaksanya menentukan makna pahlawan sejati.',
        posterPath: '/8Vt6mWEReuy4Of61Lnj5Xj704m8.jpg',
        backdropPath: '/9xfDWXAUbFXQK585JvByT5pEAhe.jpg',
        trailerYoutubeId: 'cqGjhVJWtEg',
        isTrending: true,
        rank: 9,
        motif: 'slash'
      },
      {
        id: 'imdb_lotr_rotk',
        title: 'THE LORD OF THE RINGS: RETURN OF THE KING',
        type: 'film',
        year: 2003,
        maturity: '13+',
        matchScore: 97,
        imdbRating: 9.0,
        durationSeconds: 12060,
        genres: ['Fantasi', 'Aksi', 'Drama'],
        cast: 'Elijah Wood, Viggo Mortensen, Ian McKellen, Orlando Bloom',
        synopsis: 'Pertempuran terakhir menentukan nasib Middle-earth dimulai sementara Frodo dan Sam mendekati Gunung Doom untuk menghancurkan Cincin Utama.',
        posterPath: '/rCzpDGLbOoPwLjy3OAm5NUPOTrC.jpg',
        backdropPath: '/2u7zbn8EudG6kLlBzUYqP8RyFU4.jpg',
        trailerYoutubeId: 'y2rYRu8UW8M',
        isTrending: false,
        rank: 10,
        motif: 'orbit'
      },
      {
        id: 'imdb_pulp_fiction',
        title: 'PULP FICTION',
        type: 'film',
        year: 1994,
        maturity: '18+',
        matchScore: 95,
        imdbRating: 8.9,
        durationSeconds: 9240,
        genres: ['Kriminal', 'Thriller'],
        cast: 'John Travolta, Uma Thurman, Samuel L. Jackson, Bruce Willis',
        synopsis: 'Kisah dua pembunuh bayaran, istri bos mafia, seorang petinju, dan pasangan perampok saling bersilangan dalam rangkaian insiden tak terduga di Los Angeles.',
        posterPath: '/d5iIlFn5s0ImszYzBPb8JPIfbXD.jpg',
        backdropPath: '/suaEOtk1N1sgg2MTM7oZd2cfVp3.jpg',
        trailerYoutubeId: 's7EdQ4FqbhY',
        isTrending: false,
        motif: 'slash'
      },
      {
        id: 'imdb_fight_club',
        title: 'FIGHT CLUB',
        type: 'film',
        year: 1999,
        maturity: '18+',
        matchScore: 95,
        imdbRating: 8.8,
        durationSeconds: 8340,
        genres: ['Drama', 'Thriller'],
        cast: 'Brad Pitt, Edward Norton, Helena Bonham Carter',
        synopsis: 'Pekerja kantoran penderita insomnia dan seorang penjual sabun karismatik membentuk klub pertarungan bawah tanah yang berkembang di luar kendali.',
        posterPath: '/pB8BM7pdSp6B6Ih7QZ4DrQ3PmJK.jpg',
        backdropPath: '/hZkgoQYus5vegHoetLkCJzb17zJ.jpg',
        trailerYoutubeId: 'SUXWAEX2jlg',
        isTrending: false,
        motif: 'city'
      },
      {
        id: 'imdb_matrix',
        title: 'THE MATRIX',
        type: 'film',
        year: 1999,
        maturity: '17+',
        matchScore: 96,
        imdbRating: 8.7,
        durationSeconds: 8160,
        genres: ['Sci-Fi', 'Aksi'],
        cast: 'Keanu Reeves, Laurence Fishburne, Carrie-Anne Moss',
        synopsis: 'Seorang peretas komputer mengetahui kebenaran mengejutkan bahwa dunia nyata hanyalah simulasi digital yang dikendalikan mesin cerdas.',
        posterPath: '/f89U3ADr1oiB1s9GkdPOEpXUk5H.jpg',
        backdropPath: '/l4QHerTSbMI7qgvasqxP36pqjN6.jpg',
        trailerYoutubeId: 'vKQi3bBA1y8',
        isTrending: true,
        motif: 'orbit'
      },
      {
        id: 'imdb_stranger_things',
        title: 'STRANGER THINGS',
        type: 'series',
        year: 2016,
        maturity: '13+',
        matchScore: 96,
        imdbRating: 8.7,
        durationSeconds: 3120,
        genres: ['Sci-Fi', 'Thriller', 'Drama'],
        cast: 'Millie Bobby Brown, Finn Wolfhard, Winona Ryder, David Harbour',
        synopsis: 'Hilangnya seorang anak laki-laki di kota kecil Hawkins membuka tabir eksperimen rahasia pemerintah, kekuatan supernatural, dan dimensi Upside Down.',
        posterPath: '/49WJfeN0moxb9IPfGn8AIqMGskD.jpg',
        backdropPath: '/56v2KjBlU4XaOv9rVYEQypROD7P.jpg',
        trailerYoutubeId: 'b9EkMc79ZSU',
        isTrending: true,
        motif: 'city'
      },
      {
        id: 'imdb_spirited_away',
        title: 'SPIRITED AWAY',
        type: 'film',
        year: 2001,
        maturity: 'SU',
        matchScore: 96,
        imdbRating: 8.6,
        durationSeconds: 7500,
        genres: ['Animasi', 'Fantasi'],
        country: 'Jepang',
        cast: 'Rumi Hiiragi, Miyu Irino, Mari Natsuki',
        synopsis: 'Saat tersesat ke dunia roh yang dikuasai penyihir Yubaba, gadis kecil Chihiro harus bekerja di pemandian arwah demi menyelamatkan kedua orang tuanya.',
        posterPath: '/39wmItIWsg5sZMyRUHLkWBcuVCM.jpg',
        backdropPath: '/6oaL4DP75yABrd5EbC4H2zq5ghc.jpg',
        trailerYoutubeId: 'ByXuk9QqQkk',
        isTrending: false,
        motif: 'orbit'
      },
      {
        id: 'imdb_endgame',
        title: 'AVENGERS: ENDGAME',
        type: 'film',
        year: 2019,
        maturity: '13+',
        matchScore: 95,
        imdbRating: 8.4,
        durationSeconds: 10860,
        genres: ['Aksi', 'Sci-Fi'],
        cast: 'Robert Downey Jr., Chris Evans, Scarlett Johansson, Mark Ruffalo',
        synopsis: 'Para Avengers yang tersisa menyusun rencana perjalanan waktu paling berisiko untuk membalikkan kehancuran Thanos dan menyelamatkan seluruh semesta.',
        posterPath: '/or06FN3Dka5tukK1e9sl16pB3iy.jpg',
        backdropPath: '/7RyHsO4yDXtBv1zUU3mTpHeQ0d5.jpg',
        trailerYoutubeId: 'hA6hldpSTF8',
        isTrending: true,
        motif: 'slash'
      },
      {
        id: 'imdb_oppenheimer',
        title: 'OPPENHEIMER',
        type: 'film',
        year: 2023,
        maturity: '17+',
        matchScore: 94,
        imdbRating: 8.3,
        durationSeconds: 10800,
        genres: ['Biografi', 'Drama', 'Thriller'],
        cast: 'Cillian Murphy, Emily Blunt, Matt Damon, Robert Downey Jr.',
        synopsis: 'Kisah ilmuwan J. Robert Oppenheimer dan perannya memimpin Proyek Manhattan yang menciptakan senjata paling menentukan dalam sejarah dunia.',
        posterPath: '/8Gxv8gSFCU0XGDykEGv7zR1n2ua.jpg',
        backdropPath: '/nb3xI8XI3w4pMVZ38VijbsyBqP4.jpg',
        trailerYoutubeId: 'uYPbbksJxIg',
        isTrending: true,
        motif: 'orbit'
      },
      {
        id: 'imdb_got',
        title: 'GAME OF THRONES',
        type: 'series',
        year: 2011,
        maturity: '18+',
        matchScore: 98,
        imdbRating: 9.2,
        durationSeconds: 3420,
        genres: ['Fantasi', 'Drama', 'Aksi'],
        cast: 'Emilia Clarke, Kit Harington, Peter Dinklage, Lena Headey',
        synopsis: 'Tujuh keluarga bangsawan bertarung memperebutkan Takhta Besi di benua Westeros sementara ancaman kuno bangkit di balik Tembok Utara.',
        posterPath: '/gwPSoYUHAKmdyVywgLpKKA4BjRr.jpg',
        backdropPath: '/suopoADq0k8YZr4dQXcU6pToj6s.jpg',
        trailerYoutubeId: 'KPLWWIOCOOQ',
        isTrending: true,
        motif: 'slash'
      },
      {
        id: 'imdb_aot',
        title: 'ATTACK ON TITAN',
        type: 'series',
        year: 2013,
        maturity: '17+',
        matchScore: 98,
        imdbRating: 9.1,
        durationSeconds: 1440,
        genres: ['Animasi', 'Aksi', 'Fantasi'],
        country: 'Jepang',
        cast: 'Yuki Kaji, Yui Ishikawa, Marina Inoue, Hiroshi Kamiya',
        synopsis: 'Setelah tembok kota dihancurkan Titan raksasa, Eren Yeager bersumpah memusnahkan seluruh Titan demi kebebasan umat manusia.',
        posterPath: '/hTP1DtLGFamjfu8WqjnuQdP1n4i.jpg',
        backdropPath: '/rqbCbjB19amtOtFQbb3K2lgm2zv.jpg',
        trailerYoutubeId: 'MGRm4IzK1SQ',
        isTrending: true,
        motif: 'slash'
      },
      {
        id: 'imdb_forrest_gump',
        title: 'FORREST GUMP',
        type: 'film',
        year: 1994,
        maturity: '13+',
        matchScore: 97,
        imdbRating: 8.8,
        durationSeconds: 8520,
        genres: ['Drama'],
        cast: 'Tom Hanks, Robin Wright, Gary Sinise, Sally Field',
        synopsis: 'Pria berhati tulus dari Alabama secara tak terduga hadir di berbagai momen bersejarah Amerika Serikat sembari mengejar cinta sejatinya, Jenny.',
        posterPath: '/qdIMHd4sEfJSckfVJfKQvisL02a.jpg',
        backdropPath: '/qdIMHd4sEfJSckfVJfKQvisL02a.jpg',
        trailerYoutubeId: 'bLvqoHBptjg',
        isTrending: false,
        motif: 'city'
      },
      {
        id: 'imdb_gladiator',
        title: 'GLADIATOR',
        type: 'film',
        year: 2000,
        maturity: '17+',
        matchScore: 96,
        imdbRating: 8.5,
        durationSeconds: 9300,
        genres: ['Aksi', 'Drama'],
        cast: 'Russell Crowe, Joaquin Phoenix, Connie Nielsen',
        synopsis: 'Seorang jenderal Romawi yang dikhianati dan dijadikan budak bangkit sebagai gladiator di Colosseum untuk menuntut balas atas kematian keluarganya.',
        posterPath: '/hND7xAaxxBgaIspp9iMsaEXOSTz.jpg',
        backdropPath: '/hND7xAaxxBgaIspp9iMsaEXOSTz.jpg',
        trailerYoutubeId: 'owK1qxDselE',
        isTrending: false,
        motif: 'slash'
      },
      {
        id: 'imdb_joker',
        title: 'JOKER',
        type: 'film',
        year: 2019,
        maturity: '18+',
        matchScore: 95,
        imdbRating: 8.4,
        durationSeconds: 7320,
        genres: ['Kriminal', 'Drama', 'Thriller'],
        cast: 'Joaquin Phoenix, Robert De Niro, Zazie Beetz',
        synopsis: 'Di kota Gotham yang kelam, komedian gagal Arthur Fleck perlahan terseret ke dalam kegilaan dan terlahir kembali sebagai ikon kekacauan bernama Joker.',
        posterPath: '/n6bUvigpRFqSwmPp1m2YADdbRBc.jpg',
        backdropPath: '/n6bUvigpRFqSwmPp1m2YADdbRBc.jpg',
        trailerYoutubeId: 't433PEQGErc',
        isTrending: true,
        motif: 'city'
      },
      {
        id: 'imdb_john_wick_4',
        title: 'JOHN WICK: CHAPTER 4',
        type: 'film',
        year: 2023,
        maturity: '18+',
        matchScore: 96,
        imdbRating: 7.7,
        durationSeconds: 10140,
        genres: ['Aksi', 'Kriminal', 'Thriller'],
        cast: 'Keanu Reeves, Donnie Yen, Bill Skarsgård, Laurence Fishburne',
        synopsis: 'John Wick menemukan jalan untuk mengalahkan High Table, namun harus menghadapi musuh baru yang memiliki aliansi mematikan di seluruh dunia.',
        posterPath: '/vZloFAK7NmvMGKE7VkF5UHaz0I.jpg',
        backdropPath: '/h8gHn0OzBoaefsYseUByqsmEDMY.jpg',
        trailerYoutubeId: 'qEVUtrk8_B4',
        isTrending: true,
        motif: 'slash'
      },
      {
        id: 'pop_avatar_2',
        title: 'AVATAR: THE WAY OF WATER',
        type: 'film',
        year: 2022,
        maturity: '13+',
        matchScore: 96,
        imdbRating: 7.5,
        durationSeconds: 11520,
        genres: ['Sci-Fi', 'Aksi', 'Fantasi'],
        cast: 'Sam Worthington, Zoe Saldaña, Sigourney Weaver',
        synopsis: 'Jake Sully dan keluarganya meninggalkan hutan Pandora untuk mencari perlindungan di wilayah klan lautan Metkayina saat ancaman manusia kembali datang.',
        posterPath: '/ovM06PdF3M8wvKb06i4sjW3xoww.jpg',
        backdropPath: '/ovM06PdF3M8wvKb06i4sjW3xoww.jpg',
        trailerYoutubeId: 'd9MyW72ELq0',
        isTrending: true,
        motif: 'orbit'
      },
      {
        id: 'pop_spiderman_nwh',
        title: 'SPIDER-MAN: NO WAY HOME',
        type: 'film',
        year: 2021,
        maturity: '13+',
        matchScore: 97,
        imdbRating: 8.2,
        durationSeconds: 8880,
        genres: ['Aksi', 'Sci-Fi', 'Fantasi'],
        cast: 'Tom Holland, Zendaya, Benedict Cumberbatch, Willem Dafoe',
        synopsis: 'Saat identitas Peter Parker terbongkar, mantra Doctor Strange yang kacau membuka gerbang multisemesta dan mendatangkan musuh dari dunia lain.',
        posterPath: '/14QbnygCuTO0vl7CAFmPf1fgZfV.jpg',
        backdropPath: '/14QbnygCuTO0vl7CAFmPf1fgZfV.jpg',
        trailerYoutubeId: 'JfVOs4VSpmA',
        isTrending: true,
        motif: 'slash'
      },
      {
        id: 'pop_top_gun_maverick',
        title: 'TOP GUN: MAVERICK',
        type: 'film',
        year: 2022,
        maturity: '13+',
        matchScore: 97,
        imdbRating: 8.2,
        durationSeconds: 7860,
        genres: ['Aksi', 'Drama'],
        cast: 'Tom Cruise, Miles Teller, Jennifer Connelly, Glen Powell',
        synopsis: 'Setelah lebih dari 30 tahun mengabdi sebagai pilot tempur terbaik Angkatan Laut, Pete "Maverick" Mitchell melatih lulusan Top Gun untuk misi mustahil.',
        posterPath: '/odJ4hx6g6vBt4lBWKFD1tI8WS4x.jpg',
        backdropPath: '/odJ4hx6g6vBt4lBWKFD1tI8WS4x.jpg',
        trailerYoutubeId: 'giXco2jaZ_4',
        isTrending: true,
        motif: 'slash'
      },
      {
        id: 'pop_deadpool_wolverine',
        title: 'DEADPOOL & WOLVERINE',
        type: 'film',
        year: 2024,
        maturity: '18+',
        matchScore: 95,
        imdbRating: 7.7,
        durationSeconds: 7680,
        genres: ['Aksi', 'Sci-Fi'],
        cast: 'Ryan Reynolds, Hugh Jackman, Emma Corrin, Matthew Macfadyen',
        synopsis: 'Wade Wilson bekerja sama dengan Wolverine dari semesta lain dalam misi gila untuk menyelamatkan dunia yang dicintainya dari kehancuran TVA.',
        posterPath: '/yDHYTfA3R0jFYba16jBB1ef8oIt.jpg',
        backdropPath: '/yDHYTfA3R0jFYba16jBB1ef8oIt.jpg',
        trailerYoutubeId: '73_1biulkYk',
        isTrending: true,
        motif: 'slash'
      },
      {
        id: 'pop_inside_out_2',
        title: 'INSIDE OUT 2',
        type: 'film',
        year: 2024,
        maturity: 'SU',
        matchScore: 96,
        imdbRating: 7.6,
        durationSeconds: 5760,
        genres: ['Animasi', 'Drama'],
        cast: 'Amy Poehler, Maya Hawke, Kensington Tallman',
        synopsis: 'Memasuki masa remaja, markas emosi Riley mendadak kedatangan emosi baru seperti Anxiety, Envy, Ennui, dan Embarrassment.',
        posterPath: '/stKGOm8UyhuLPR9sZLjs5AkmncA.jpg',
        backdropPath: '/stKGOm8UyhuLPR9sZLjs5AkmncA.jpg',
        trailerYoutubeId: 'LEjhY15eCx0',
        isTrending: true,
        motif: 'orbit'
      },
      {
        id: 'pop_money_heist',
        title: 'MONEY HEIST (LA CASA DE PAPEL)',
        type: 'series',
        year: 2017,
        maturity: '18+',
        matchScore: 96,
        imdbRating: 8.2,
        durationSeconds: 3000,
        genres: ['Kriminal', 'Thriller', 'Aksi'],
        country: 'Spanyol',
        cast: 'Álvaro Morte, Úrsula Corberó, Itziar Ituño, Pedro Alonso',
        synopsis: 'Dalang kriminal jenius bernama "The Professor" merekrut delapan perampok untuk membobol Percetakan Uang Kerajaan Spanyol dengan rencana paling rumit.',
        posterPath: '/gFZriCkpJYsApPZEF3jhxL4yLzG.jpg',
        backdropPath: '/gFZriCkpJYsApPZEF3jhxL4yLzG.jpg',
        trailerYoutubeId: '_InqQJRqGW4',
        isTrending: true,
        motif: 'city'
      },
      {
        id: 'id_the_raid',
        title: 'THE RAID',
        type: 'film',
        year: 2011,
        maturity: '18+',
        matchScore: 97,
        imdbRating: 7.6,
        durationSeconds: 6060,
        genres: ['Aksi', 'Kriminal', 'Thriller'],
        country: 'Indonesia',
        cast: 'Iko Uwais, Joe Taslim, Yayan Ruhian, Ray Sahetapy',
        synopsis: 'Pasukan khusus polisi terjebak di dalam gedung apartemen kumuh 15 lantai di Jakarta yang dikuasai gembong narkotika kejam bersama ratusan anak buahnya.',
        posterPath: '/Abnm1Ws3JH0ReCfEhLMPwPcMcGO.jpg',
        backdropPath: '/Abnm1Ws3JH0ReCfEhLMPwPcMcGO.jpg',
        trailerYoutubeId: 'm6Q7Gfqhdu4',
        isTrending: true,
        motif: 'slash'
      },
      {
        id: 'exp_batman_2022',
        title: 'THE BATMAN',
        type: 'film',
        year: 2022,
        maturity: '13+',
        matchScore: 95,
        imdbRating: 7.8,
        durationSeconds: 10560,
        genres: ['Aksi', 'Kriminal', 'Drama'],
        country: 'Amerika Serikat',
        cast: 'Robert Pattinson, Zoë Kravitz, Paul Dano, Colin Farrell',
        synopsis: 'Di tahun keduanya memerangi kejahatan, Batman menyelidiki pembunuhan berantai oleh Riddler yang menyeretnya ke jaringan korupsi Gotham City.',
        posterPath: '/qJ2tW6WMUDux911r6m7haRef0WH.jpg',
        backdropPath: '/nMKdUUepR0i5zn0y1T4CsSB5chy.jpg',
        trailerYoutubeId: 'mqqft2x_Aa4',
        isTrending: true,
        motif: 'city'
      },
      {
        id: 'exp_infinity_war',
        title: 'AVENGERS: INFINITY WAR',
        type: 'film',
        year: 2018,
        maturity: '13+',
        matchScore: 97,
        imdbRating: 8.4,
        durationSeconds: 8940,
        genres: ['Aksi', 'Sci-Fi', 'Fantasi'],
        country: 'Amerika Serikat',
        cast: 'Robert Downey Jr., Chris Hemsworth, Josh Brolin, Chris Evans',
        synopsis: 'Para Avengers dan sekutunya harus rela berkorban demi menghentikan Thanos sebelum ia mengumpulkan keenam Infinity Stones.',
        posterPath: '/or06FN3Dka5tukK1e9sl16pB3iy.jpg',
        backdropPath: '/7RyHsO4yDXtBv1zUU3mTpHeQ0d5.jpg',
        trailerYoutubeId: '6ZfuNTqbHE8',
        isTrending: true,
        motif: 'slash'
      },
      {
        id: 'exp_the_raid_2',
        title: 'THE RAID 2: BERANDAL',
        type: 'film',
        year: 2014,
        maturity: '18+',
        matchScore: 96,
        imdbRating: 7.9,
        durationSeconds: 9000,
        genres: ['Aksi', 'Kriminal', 'Thriller'],
        country: 'Indonesia',
        cast: 'Iko Uwais, Arifin Putra, Oka Antara, Julie Estelle',
        synopsis: 'Demi melindungi keluarganya, Rama menyamar masuk ke dalam sindikat mafia terkuat di Jakarta yang dipimpin keluarga Bangun.',
        posterPath: '/Abnm1Ws3JH0ReCfEhLMPwPcMcGO.jpg',
        backdropPath: '/Abnm1Ws3JH0ReCfEhLMPwPcMcGO.jpg',
        trailerYoutubeId: 'MG9uFX3uYq4',
        isTrending: true,
        motif: 'slash'
      },
      {
        id: 'exp_squid_game',
        title: 'SQUID GAME',
        type: 'series',
        year: 2021,
        maturity: '18+',
        matchScore: 97,
        imdbRating: 8.0,
        durationSeconds: 3300,
        genres: ['Thriller', 'Drama', 'Aksi'],
        country: 'Korea Selatan',
        cast: 'Lee Jung-jae, Park Hae-soo, Wi Ha-joon, HoYeon Jung',
        synopsis: 'Ratusan orang yang terlilit utang menerima undangan misterius untuk bermain permainan anak-anak berhadiah miliaran won dengan taruhan nyawa.',
        posterPath: '/7IiTTgloJzvGI1TAYymCfbfl3vT.jpg',
        backdropPath: '/TU9NIjwzjoKPwQHoHshkFcQUCG.jpg',
        trailerYoutubeId: 'oqxAJKy0ii4',
        isTrending: true,
        motif: 'city'
      },
      {
        id: 'exp_your_name',
        title: 'YOUR NAME (KIMI NO NA WA)',
        type: 'film',
        year: 2016,
        maturity: 'SU',
        matchScore: 98,
        imdbRating: 8.4,
        durationSeconds: 6360,
        genres: ['Animasi', 'Drama', 'Fantasi'],
        country: 'Jepang',
        cast: 'Ryunosuke Kamiki, Mone Kamishiraishi',
        synopsis: 'Dua remaja yang tak saling mengenal di Tokyo dan desa pegunungan tiba-tiba bertukar tubuh secara misterius melalui mimpi.',
        posterPath: '/39wmItIWsg5sZMyRUHLkWBcuVCM.jpg',
        backdropPath: '/6oaL4DP75yABrd5EbC4H2zq5ghc.jpg',
        trailerYoutubeId: 'xU47nhruN-Q',
        isTrending: true,
        motif: 'orbit'
      },
      {
        id: 'exp_dune_1',
        title: 'DUNE (PART ONE)',
        type: 'film',
        year: 2021,
        maturity: '13+',
        matchScore: 95,
        imdbRating: 8.0,
        durationSeconds: 9300,
        genres: ['Sci-Fi', 'Drama', 'Aksi'],
        country: 'Amerika Serikat',
        cast: 'Timothée Chalamet, Rebecca Ferguson, Oscar Isaac, Zendaya',
        synopsis: 'Paul Atreides, bangsawan muda berbakat, harus pergi ke planet gurun paling berbahaya di alam semesta demi menjamin masa depan keluarganya.',
        posterPath: '/1pdfLvkbY9ohJlCjQH2CZjjYVvJ.jpg',
        backdropPath: '/uhUO7vQQKvCTfQWubOt5MAKokbL.jpg',
        trailerYoutubeId: 'n9xhJrPXop4',
        isTrending: false,
        motif: 'orbit'
      },
      {
        id: 'exp_better_call_saul',
        title: 'BETTER CALL SAUL',
        type: 'series',
        year: 2015,
        maturity: '18+',
        matchScore: 97,
        imdbRating: 9.0,
        durationSeconds: 3000,
        genres: ['Kriminal', 'Drama'],
        country: 'Amerika Serikat',
        cast: 'Bob Odenkirk, Rhea Seehorn, Jonathan Banks, Giancarlo Esposito',
        synopsis: 'Kisah transformasi pengacara kecil Jimmy McGill menjadi Saul Goodman, pengacara kriminal paling licin di Albuquerque sebelum era Breaking Bad.',
        posterPath: '/ggFHVNu6YYI5L9pCfOacjizRGt.jpg',
        backdropPath: '/bsNm9z2TJfe0WO3RedPGWQ8mG1X.jpg',
        trailerYoutubeId: 'HN4oydykJFc',
        isTrending: false,
        motif: 'slash'
      },
      {
        id: 'exp_hobbit_1',
        title: 'THE HOBBIT: AN UNEXPECTED JOURNEY',
        type: 'film',
        year: 2012,
        maturity: '13+',
        matchScore: 93,
        imdbRating: 7.8,
        durationSeconds: 10140,
        genres: ['Fantasi', 'Aksi'],
        country: 'Selandia Baru',
        cast: 'Martin Freeman, Ian McKellen, Richard Armitage',
        synopsis: 'Bilbo Baggins diajak penyihir Gandalf dan tiga belas kurcaci dalam petualangan merebut kembali Kerajaan Erebor dari naga Smaug.',
        posterPath: '/rCzpDGLbOoPwLjy3OAm5NUPOTrC.jpg',
        backdropPath: '/2u7zbn8EudG6kLlBzUYqP8RyFU4.jpg',
        trailerYoutubeId: 'SDnYMbYB-nU',
        isTrending: false,
        motif: 'orbit'
      },
      {
        id: 'exp_dark_knight_rises',
        title: 'THE DARK KNIGHT RISES',
        type: 'film',
        year: 2012,
        maturity: '13+',
        matchScore: 95,
        imdbRating: 8.4,
        durationSeconds: 9840,
        genres: ['Aksi', 'Thriller'],
        country: 'Amerika Serikat',
        cast: 'Christian Bale, Tom Hardy, Anne Hathaway, Gary Oldman',
        synopsis: 'Delapan tahun setelah kepergiannya, Bruce Wayne terpaksa kembali mengenakan jubah Batman untuk menghadapi teroris kejam bernama Bane.',
        posterPath: '/qJ2tW6WMUDux911r6m7haRef0WH.jpg',
        backdropPath: '/nMKdUUepR0i5zn0y1T4CsSB5chy.jpg',
        trailerYoutubeId: 'g8evyE9TuYk',
        isTrending: false,
        motif: 'city'
      },
      {
        id: 'exp_conjuring',
        title: 'THE CONJURING',
        type: 'film',
        year: 2013,
        maturity: '17+',
        matchScore: 92,
        imdbRating: 7.5,
        durationSeconds: 6720,
        genres: ['Thriller', 'Drama'],
        country: 'Amerika Serikat',
        cast: 'Patrick Wilson, Vera Farmiga, Lili Taylor, Ron Livingston',
        synopsis: 'Penyelidik paranormal Ed dan Lorraine Warren membantu sebuah keluarga yang diteror kehadiran roh jahat di rumah pertanian terpencil.',
        posterPath: '/49WJfeN0moxb9IPfGn8AIqMGskD.jpg',
        backdropPath: '/56v2KjBlU4XaOv9rVYEQypROD7P.jpg',
        trailerYoutubeId: 'k10ETZ41q5o',
        isTrending: false,
        motif: 'city'
      }
    ];

    return raw.map((item) => {
      const m = new Movie(item);
      const fallback = CatalogService.buildPosterSvgDataUri(m, item.motif);
      m.fallbackArtwork = fallback;
      m.posterUrl = tmdbPoster(item.posterPath);
      m.backdropUrl = tmdbBackdrop(item.backdropPath);
      return m;
    });
  }
}
