/* 数据层：基于 IndexedDB 存储小说 / 随笔 / 灵感 与图文内容 */
const DB_NAME = 'NovelEditorDB';
const DB_VERSION = 1;

let _db = null;

function openDB() {
  return new Promise((resolve, reject) => {
    if (_db) return resolve(_db);
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = (e) => {
      const d = e.target.result;
      if (!d.objectStoreNames.contains('books')) {
        d.createObjectStore('books', { keyPath: 'id' });
      }
      if (!d.objectStoreNames.contains('chapters')) {
        const cs = d.createObjectStore('chapters', { keyPath: 'id' });
        cs.createIndex('bookId', 'bookId', { unique: false });
      }
    };
    req.onsuccess = () => { _db = req.result; resolve(_db); };
    req.onerror = () => reject(req.error);
  });
}

function _store(name, mode) {
  return _db.transaction(name, mode).objectStore(name);
}

function getAll(store) {
  return new Promise((resolve, reject) => {
    const req = _store(store, 'readonly').getAll();
    req.onsuccess = () => resolve(req.result || []);
    req.onerror = () => reject(req.error);
  });
}

function getOne(store, id) {
  return new Promise((resolve, reject) => {
    const req = _store(store, 'readonly').get(id);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function putOne(store, val) {
  return new Promise((resolve, reject) => {
    const req = _store(store, 'readwrite').put(val);
    req.onsuccess = () => resolve(val);
    req.onerror = () => reject(req.error);
  });
}

function delOne(store, id) {
  return new Promise((resolve, reject) => {
    const req = _store(store, 'readwrite').delete(id);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

function getChaptersByBook(bookId) {
  return new Promise((resolve, reject) => {
    const idx = _store('chapters', 'readonly').index('bookId');
    const req = idx.getAll(bookId);
    req.onsuccess = () => {
      const list = req.result || [];
      list.sort((a, b) => (a.order || 0) - (b.order || 0));
      resolve(list);
    };
    req.onerror = () => reject(req.error);
  });
}

async function deleteChaptersByBook(bookId) {
  const list = await getChaptersByBook(bookId);
  await Promise.all(list.map((c) => delOne('chapters', c.id)));
}

function uid() {
  return (crypto.randomUUID && crypto.randomUUID()) ||
    (Date.now().toString(36) + Math.random().toString(36).slice(2, 8));
}

/* 顶层条目（小说 / 随笔 / 灵感 通用）
   section: 'novel' | 'essay' | 'idea'
   novel 可带章节(hasChapters=true)；essay/idea 恒为单篇(hasChapters=false) */
async function createBook(title, hasChapters, section) {
  const now = Date.now();
  const book = {
    id: uid(),
    title: title.trim(),
    hasChapters: !!hasChapters,
    section: section || 'novel',
    content: '',
    order: now,
    createdAt: now,
    updatedAt: now,
  };
  return putOne('books', book);
}

async function updateBook(book) {
  book.updatedAt = Date.now();
  return putOne('books', book);
}

async function deleteBook(id) {
  await deleteChaptersByBook(id);
  return delOne('books', id);
}

async function getBooksBySection(section) {
  const all = await getAll('books');
  return all.filter((b) => b.section === section);
}

/* 章节（仅 novel 使用） */
async function createChapter(bookId, title) {
  const list = await getChaptersByBook(bookId);
  const now = Date.now();
  const chapter = {
    id: uid(),
    bookId,
    title: title.trim(),
    content: '',
    order: list.length,
    createdAt: now,
    updatedAt: now,
  };
  return putOne('chapters', chapter);
}

async function updateChapter(chapter) {
  chapter.updatedAt = Date.now();
  return putOne('chapters', chapter);
}

async function touchBook(id) {
  const b = await getOne('books', id);
  if (b) { b.updatedAt = Date.now(); await putOne('books', b); }
}

window.DB = {
  openDB, getAll, getOne, putOne, delOne,
  getChaptersByBook, deleteChaptersByBook,
  createBook, updateBook, deleteBook, getBooksBySection,
  createChapter, updateChapter, touchBook,
  uid,
};
