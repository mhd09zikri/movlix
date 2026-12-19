/**
 * StorageService — Persists large video/poster Blobs in IndexedDB
 * and user metadata/preferences in localStorage.
 */
class StorageService {
  constructor() {
    this.dbName = 'MovlixMediaDB';
    this.dbVersion = 1;
    this.storeName = 'mediaFiles';
    this.dbPromise = null;
    this.objectUrlCache = new Map();

    this.KEYS = {
      USER_MOVIES: 'movlix_user_movies_v1',
      PROFILES: 'movlix_profiles_v1',
      ACTIVE_PROFILE: 'movlix_active_profile_v1',
      MY_LIST: 'movlix_mylist_v1',
      LIKES: 'movlix_likes_v1',
      PROGRESS: 'movlix_progress_v1',
      HERO_ID: 'movlix_hero_id_v1',
      REVIEWS: 'movlix_reviews_v1'
    };
  }

  /**
   * Open or reuse IndexedDB connection.
   * @returns {Promise<IDBDatabase>}
   */
  openDB() {
    if (this.dbPromise) return this.dbPromise;
    this.dbPromise = new Promise((resolve, reject) => {
      if (!window.indexedDB) {
        reject(new Error('IndexedDB tidak didukung di browser ini.'));
        return;
      }
      const req = window.indexedDB.open(this.dbName, this.dbVersion);
      req.onupgradeneeded = (e) => {
        const db = e.target.result;
        if (!db.objectStoreNames.contains(this.storeName)) {
          db.createObjectStore(this.storeName);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error || new Error('Gagal membuka IndexedDB'));
    });
    return this.dbPromise;
  }

  /**
   * Save a Blob/File into IndexedDB.
   * @param {string} key
   * @param {Blob} blob
   * @returns {Promise<void>}
   */
  async saveMediaBlob(key, blob) {
    const db = await this.openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(this.storeName, 'readwrite');
      const store = tx.objectStore(this.storeName);
      store.put(blob, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error('Gagal menyimpan media'));
    });
  }

  /**
   * Retrieve a Blob from IndexedDB.
   * @param {string} key
   * @returns {Promise<Blob|null>}
   */
  async getMediaBlob(key) {
    if (!key) return null;
    const db = await this.openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(this.storeName, 'readonly');
      const store = tx.objectStore(this.storeName);
      const req = store.get(key);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
  }

  /**
   * Get or create a cached Object URL for a stored Blob key.
   * @param {string} key
   * @returns {Promise<string|null>}
   */
  async getMediaObjectUrl(key) {
    if (!key) return null;
    if (this.objectUrlCache.has(key)) {
      return this.objectUrlCache.get(key);
    }
    const blob = await this.getMediaBlob(key);
    if (!blob) return null;
    const url = URL.createObjectURL(blob);
    this.objectUrlCache.set(key, url);
    return url;
  }

  /**
   * Delete a Blob from IndexedDB and revoke cached URL.
   * @param {string} key
   * @returns {Promise<void>}
   */
  async deleteMediaBlob(key) {
    if (!key) return;
    if (this.objectUrlCache.has(key)) {
      URL.revokeObjectURL(this.objectUrlCache.get(key));
      this.objectUrlCache.delete(key);
    }
    const db = await this.openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(this.storeName, 'readwrite');
      tx.objectStore(this.storeName).delete(key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  readJSON(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  }

  writeJSON(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch (err) {
      console.warn('Gagal menyimpan ke localStorage:', err);
    }
  }

  getUserMovies() {
    return this.readJSON(this.KEYS.USER_MOVIES, []);
  }

  saveUserMovies(movies) {
    this.writeJSON(this.KEYS.USER_MOVIES, movies.map((m) => (m.toJSON ? m.toJSON() : m)));
  }

  getProfiles() {
    const saved = this.readJSON(this.KEYS.PROFILES, null);
    if (Array.isArray(saved) && saved.length > 0) return saved;
    const defaults = [
      { id: 'prof_main', name: 'Utama', color: '#E50914', bg: 'linear-gradient(135deg, #e50914, #831010)', kids: false },
      { id: 'prof_cinema', name: 'Bioskop', color: '#0071EB', bg: 'linear-gradient(135deg, #0071eb, #003975)', kids: false },
      { id: 'prof_family', name: 'Keluarga', color: '#46D369', bg: 'linear-gradient(135deg, #2fb850, #135c24)', kids: false },
      { id: 'prof_kids', name: 'Anak', color: '#FFA00A', bg: 'linear-gradient(135deg, #ffb300, #e65100)', kids: true }
    ];
    this.writeJSON(this.KEYS.PROFILES, defaults);
    return defaults;
  }

  saveProfiles(profiles) {
    this.writeJSON(this.KEYS.PROFILES, profiles);
  }

  getActiveProfileId() {
    return localStorage.getItem(this.KEYS.ACTIVE_PROFILE) || '';
  }

  setActiveProfileId(id) {
    localStorage.setItem(this.KEYS.ACTIVE_PROFILE, id);
  }

  getMyList(profileId) {
    const map = this.readJSON(this.KEYS.MY_LIST, {});
    return Array.isArray(map[profileId]) ? map[profileId] : [];
  }

  toggleMyList(profileId, movieId) {
    const map = this.readJSON(this.KEYS.MY_LIST, {});
    const list = new Set(Array.isArray(map[profileId]) ? map[profileId] : []);
    let added = false;
    if (list.has(movieId)) {
      list.delete(movieId);
    } else {
      list.add(movieId);
      added = true;
    }
    map[profileId] = Array.from(list);
    this.writeJSON(this.KEYS.MY_LIST, map);
    return added;
  }

  getLikes(profileId) {
    const map = this.readJSON(this.KEYS.LIKES, {});
    return Array.isArray(map[profileId]) ? map[profileId] : [];
  }

  toggleLike(profileId, movieId) {
    const map = this.readJSON(this.KEYS.LIKES, {});
    const list = new Set(Array.isArray(map[profileId]) ? map[profileId] : []);
    let liked = false;
    if (list.has(movieId)) {
      list.delete(movieId);
    } else {
      list.add(movieId);
      liked = true;
    }
    map[profileId] = Array.from(list);
    this.writeJSON(this.KEYS.LIKES, map);
    return liked;
  }

  getAllProgress(profileId) {
    const map = this.readJSON(this.KEYS.PROGRESS, {});
    return map[profileId] || {};
  }

  saveProgress(profileId, movieId, position, duration) {
    if (!profileId || !movieId || !duration || duration <= 0) return;
    const map = this.readJSON(this.KEYS.PROGRESS, {});
    if (!map[profileId]) map[profileId] = {};
    map[profileId][movieId] = {
      position: Math.max(0, position),
      duration,
      updatedAt: Date.now()
    };
    this.writeJSON(this.KEYS.PROGRESS, map);
  }

  getFeaturedHeroId() {
    return localStorage.getItem(this.KEYS.HERO_ID) || '';
  }

  setFeaturedHeroId(id) {
    if (id) localStorage.setItem(this.KEYS.HERO_ID, id);
  }

  getReviews(movieId) {
    const map = this.readJSON(this.KEYS.REVIEWS, {});
    return Array.isArray(map[movieId]) ? map[movieId] : [];
  }

  addReview(movieId, review) {
    if (!movieId || !review) return [];
    const map = this.readJSON(this.KEYS.REVIEWS, {});
    const list = Array.isArray(map[movieId]) ? map[movieId] : [];
    list.unshift({
      id: `rev_${Date.now()}`,
      author: review.author || 'Penonton',
      rating: Number(review.rating) || 5,
      text: (review.text || '').trim(),
      createdAt: Date.now()
    });
    map[movieId] = list;
    this.writeJSON(this.KEYS.REVIEWS, map);
    return list;
  }
}
