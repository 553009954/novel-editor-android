/* 小说编辑器主逻辑 */
(function () {
  'use strict';
  const DB = window.DB;

  /* 当前界面状态 */
  const state = {
    view: 'books',          // books | detail | editor
    currentBookId: null,
    currentChapterId: null, // 为空则编辑书目正文（无章节模式）
    editingType: 'book',    // book | chapter
    menuTarget: null,       // 操作面板针对的对象 {type, id}
    saveTimer: null,
    selectedImg: null,
  };

  /* DOM 快捷引用 */
  const $ = (id) => document.getElementById(id);
  const views = {
    books: $('view-books'),
    detail: $('view-detail'),
    editor: $('view-editor'),
  };

  function showView(name) {
    state.view = name;
    Object.keys(views).forEach((k) => views[k].classList.toggle('hidden', k !== name));
    window.scrollTo(0, 0);
  }

  /* ---------------- 一级目录：书目 ---------------- */
  async function renderBooks() {
    const keyword = $('search-books').value.trim().toLowerCase();
    let books = await DB.getAll('books');
    books.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
    const list = $('book-list');
    list.innerHTML = '';
    const filtered = keyword
      ? books.filter((b) => b.title.toLowerCase().includes(keyword))
      : books;

    $('book-empty').classList.toggle('hidden', filtered.length > 0);

    for (const b of filtered) {
      const li = document.createElement('li');
      li.className = 'list-item';
      const sub = b.hasChapters ? '分章节管理' : '单篇正文';
      li.innerHTML = `
        <div class="item-main">
          <div class="item-title"></div>
          <div class="item-sub">${sub}</div>
        </div>
        <button class="item-menu" title="操作">⋮</button>
        <span class="item-chevron">›</span>`;
      li.querySelector('.item-title').textContent = b.title;

      // 点击主体：进入书目（有章节→章节列表；无章节→直接编辑）
      li.querySelector('.item-main').addEventListener('click', () => openBook(b.id));
      li.querySelector('.item-chevron').addEventListener('click', () => openBook(b.id));
      // 点击 ⋮：操作面板
      li.querySelector('.item-menu').addEventListener('click', (e) => {
        e.stopPropagation();
        openActionSheet('book', b.id);
      });
      list.appendChild(li);
    }
  }

  async function openBook(bookId) {
    const book = await DB.getOne('books', bookId);
    if (!book) return;
    state.currentBookId = bookId;
    if (book.hasChapters) {
      $('detail-title').textContent = book.title;
      await renderChapters(bookId);
      showView('detail');
    } else {
      // 无二级目录：直接进入编辑页面
      state.currentChapterId = null;
      state.editingType = 'book';
      await loadEditor(book.title, book.content || '');
      showView('editor');
    }
  }

  /* ---------------- 二级目录：章节 ---------------- */
  async function renderChapters(bookId) {
    const chapters = await DB.getChaptersByBook(bookId);
    $('chapter-count').textContent = chapters.length + ' 章';
    const list = $('chapter-list');
    list.innerHTML = '';
    $('chapter-empty').classList.toggle('hidden', chapters.length > 0);

    chapters.forEach((c, i) => {
      const li = document.createElement('li');
      li.className = 'list-item';
      const wordCount = (c.content || '').replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').trim().length;
      li.innerHTML = `
        <div class="item-main">
          <div class="item-title"></div>
          <div class="item-sub">第 ${i + 1} 章 · ${wordCount} 字</div>
        </div>
        <button class="item-menu" title="操作">⋮</button>
        <span class="item-chevron">›</span>`;
      li.querySelector('.item-title').textContent = c.title;
      li.querySelector('.item-main').addEventListener('click', () => openChapter(c.id));
      li.querySelector('.item-chevron').addEventListener('click', () => openChapter(c.id));
      li.querySelector('.item-menu').addEventListener('click', (e) => {
        e.stopPropagation();
        openActionSheet('chapter', c.id);
      });
      list.appendChild(li);
    });
  }

  async function openChapter(chapterId) {
    const ch = await DB.getOne('chapters', chapterId);
    if (!ch) return;
    state.currentChapterId = chapterId;
    state.editingType = 'chapter';
    await loadEditor(ch.title, ch.content || '');
    showView('editor');
  }

  /* ---------------- 编辑页面 ---------------- */
  const editor = $('editor');

  async function loadEditor(title, content) {
    $('editor-title').value = title;
    editor.innerHTML = content || '';
    setSaveStatus('');
    state.selectedImg = null;
    $('btn-del-img').classList.add('hidden');
    // 聚焦并将光标置于末尾
    setTimeout(() => {
      editor.focus();
      const range = document.createRange();
      range.selectNodeContents(editor);
      range.collapse(false);
      const sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(range);
    }, 50);
  }

  function setSaveStatus(text) { $('save-status').textContent = text; }

  function scheduleSave() {
    setSaveStatus('编辑中…');
    clearTimeout(state.saveTimer);
    state.saveTimer = setTimeout(saveCurrent, 700);
  }

  async function saveCurrent() {
    const html = editor.innerHTML;
    const title = $('editor-title').value.trim() || '未命名';
    if (state.editingType === 'chapter') {
      const ch = await DB.getOne('chapters', state.currentChapterId);
      if (!ch) return;
      ch.title = title;
      ch.content = html;
      ch.updatedAt = Date.now();
      await DB.updateChapter(ch);
    } else {
      const b = await DB.getOne('books', state.currentBookId);
      if (!b) return;
      b.title = title;
      b.content = html;
      b.updatedAt = Date.now();
      await DB.updateBook(b);
    }
    setSaveStatus('已保存');
  }

  // 标题变化即保存
  $('editor-title').addEventListener('input', scheduleSave);
  editor.addEventListener('input', scheduleSave);

  // 工具栏：加粗 / 斜体 / 下划线
  document.querySelectorAll('.tool-btn[data-cmd]').forEach((btn) => {
    btn.addEventListener('mousedown', (e) => e.preventDefault()); // 保持选区
    btn.addEventListener('click', () => {
      editor.focus();
      document.execCommand(btn.dataset.cmd, false, null);
      scheduleSave();
    });
  });

  // 插入图片
  $('btn-insert-img').addEventListener('click', () => $('file-input').click());
  $('file-input').addEventListener('change', async (e) => {
    const file = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!file) return;
    try {
      const dataUrl = await compressImage(file, 1280, 0.85);
      insertImageAtCursor(dataUrl);
    } catch (err) {
      alert('图片插入失败：' + err.message);
    }
  });

  function compressImage(file, maxW, quality) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = reject;
      reader.onload = () => {
        const img = new Image();
        img.onerror = reject;
        img.onload = () => {
          let { width, height } = img;
          if (width > maxW) { height = Math.round((height * maxW) / width); width = maxW; }
          const canvas = document.createElement('canvas');
          canvas.width = width; canvas.height = height;
          canvas.getContext('2d').drawImage(img, 0, 0, width, height);
          try { resolve(canvas.toDataURL('image/jpeg', quality)); }
          catch (e) { reject(e); }
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  function insertImageAtCursor(dataUrl) {
    editor.focus();
    const sel = window.getSelection();
    if (!sel.rangeCount || !editor.contains(sel.anchorNode)) {
      const range = document.createRange();
      range.selectNodeContents(editor);
      range.collapse(false);
      sel.removeAllRanges();
      sel.addRange(range);
    }
    const img = document.createElement('img');
    img.src = dataUrl;
    img.className = 'inline-img';
    const range = sel.getRangeAt(0);
    range.deleteContents();
    range.insertNode(img);
    img.after(document.createTextNode(' '));
    scheduleSave();
  }

  // 选中 / 取消选中图片
  editor.addEventListener('click', (e) => {
    if (e.target && e.target.tagName === 'IMG') {
      clearImgSelection();
      e.target.classList.add('selected');
      state.selectedImg = e.target;
      $('btn-del-img').classList.remove('hidden');
    } else {
      clearImgSelection();
    }
  });
  function clearImgSelection() {
    document.querySelectorAll('.inline-img.selected').forEach((i) => i.classList.remove('selected'));
    state.selectedImg = null;
    $('btn-del-img').classList.add('hidden');
  }
  $('btn-del-img').addEventListener('click', () => {
    if (state.selectedImg) {
      state.selectedImg.remove();
      clearImgSelection();
      scheduleSave();
    }
  });

  // 返回时保存
  $('btn-back-editor').addEventListener('click', async () => {
    await saveCurrent();
    if (state.editingType === 'chapter') {
      await renderChapters(state.currentBookId);
      showView('detail');
    } else {
      await renderBooks();
      showView('books');
    }
  });

  /* ---------------- 书目弹窗 ---------------- */
  let bookModalMode = 'add'; // add | rename
  let bookRenameId = null;

  $('btn-add-book').addEventListener('click', () => {
    bookModalMode = 'add';
    $('book-modal-title').textContent = '新建小说';
    $('book-name-input').value = '';
    $('book-chapters-toggle').checked = true;
    $('book-modal').classList.remove('hidden');
    setTimeout(() => $('book-name-input').focus(), 50);
  });

  $('book-modal-ok').addEventListener('click', async () => {
    const title = $('book-name-input').value.trim();
    if (!title) { $('book-name-input').focus(); return; }
    if (bookModalMode === 'add') {
      const book = await DB.createBook(title, $('book-chapters-toggle').checked);
      $('book-modal').classList.add('hidden');
      // 新建后直接打开：分章节→章节列表，否则→编辑页
      openBook(book.id);
    } else {
      const b = await DB.getOne('books', bookRenameId);
      if (b) {
        b.title = title;
        await DB.updateBook(b);
      }
      $('book-modal').classList.add('hidden');
      await renderBooks();
    }
  });
  $('book-modal-cancel').addEventListener('click', () => $('book-modal').classList.add('hidden'));

  /* ---------------- 章节弹窗 ---------------- */
  let chapterModalMode = 'add';
  let chapterRenameId = null;

  $('btn-add-chapter').addEventListener('click', () => {
    chapterModalMode = 'add';
    $('chapter-modal-title').textContent = '新建章节';
    $('chapter-name-input').value = '';
    $('chapter-modal').classList.remove('hidden');
    setTimeout(() => $('chapter-name-input').focus(), 50);
  });

  $('chapter-modal-ok').addEventListener('click', async () => {
    const title = $('chapter-name-input').value.trim();
    if (!title) { $('chapter-name-input').focus(); return; }
    if (chapterModalMode === 'add') {
      await DB.createChapter(state.currentBookId, title);
      $('chapter-modal').classList.add('hidden');
      await renderChapters(state.currentBookId);
    } else {
      const c = await DB.getOne('chapters', chapterRenameId);
      if (c) { c.title = title; await DB.updateChapter(c); }
      $('chapter-modal').classList.add('hidden');
      await renderChapters(state.currentBookId);
    }
  });
  $('chapter-modal-cancel').addEventListener('click', () => $('chapter-modal').classList.add('hidden'));

  /* ---------------- 操作面板 / 删除确认 ---------------- */
  function openActionSheet(type, id) {
    state.menuTarget = { type, id };
    $('action-sheet').classList.remove('hidden');
  }
  function closeActionSheet() {
    $('action-sheet').classList.add('hidden');
    state.menuTarget = null;
  }
  $('action-cancel').addEventListener('click', closeActionSheet);
  $('action-sheet').addEventListener('click', (e) => { if (e.target === $('action-sheet')) closeActionSheet(); });

  $('action-rename').addEventListener('click', async () => {
    const { type, id } = state.menuTarget;
    closeActionSheet();
    if (type === 'book') {
      const b = await DB.getOne('books', id);
      if (!b) return;
      bookModalMode = 'rename';
      bookRenameId = id;
      $('book-modal-title').textContent = '重命名小说';
      $('book-name-input').value = b.title;
      $('book-chapters-toggle').checked = b.hasChapters;
      $('book-modal').classList.remove('hidden');
      setTimeout(() => $('book-name-input').focus(), 50);
    } else {
      const c = await DB.getOne('chapters', id);
      if (!c) return;
      chapterModalMode = 'rename';
      chapterRenameId = id;
      $('chapter-modal-title').textContent = '重命名章节';
      $('chapter-name-input').value = c.title;
      $('chapter-modal').classList.remove('hidden');
      setTimeout(() => $('chapter-name-input').focus(), 50);
    }
  });

  $('action-delete').addEventListener('click', async () => {
    const { type, id } = state.menuTarget;
    closeActionSheet();
    $('confirm-msg').textContent = type === 'book' ? '删除该书目及其全部内容？' : '删除该章节？';
    $('confirm-modal').classList.remove('hidden');
    $('confirm-ok').onclick = async () => {
      $('confirm-modal').classList.add('hidden');
      if (type === 'book') {
        await DB.deleteBook(id);
        await renderBooks();
      } else {
        await DB.delOne('chapters', id);
        await DB.touchBook(state.currentBookId);
        await renderChapters(state.currentBookId);
      }
    };
  });
  $('confirm-cancel').addEventListener('click', () => $('confirm-modal').classList.add('hidden'));

  /* 书目菜单（详情页顶部 ⋮）：重命名 / 删除 */
  $('btn-book-menu').addEventListener('click', () => openActionSheet('book', state.currentBookId));
  $('btn-back-books').addEventListener('click', async () => {
    await renderBooks();
    showView('books');
  });

  /* 搜索 */
  $('search-books').addEventListener('input', renderBooks);

  /* ---------------- 启动 ---------------- */
  async function init() {
    await DB.openDB();
    await renderBooks();
    showView('books');
    // 在原生壳（Capacitor）内无需 Service Worker，资产已打包；浏览器 PWA 才注册
    if ('serviceWorker' in navigator && !window.Capacitor) {
      navigator.serviceWorker.register('service-worker.js').catch(() => {});
    }
  }
  init();
})();
