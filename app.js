// ===== 저장소 키 =====
const NOTES_STORAGE_KEY = "vibe_notepad_notes_v1";
const THEME_STORAGE_KEY = "vibe_notepad_theme_v1";

// ===== DOM 요소 =====
const sidebar = document.getElementById("sidebar");
const sidebarToggle = document.getElementById("sidebarToggle");
const themeToggle = document.getElementById("themeToggle");
const newNoteBtn = document.getElementById("newNoteBtn");
const emptyNewBtn = document.getElementById("emptyNewBtn");
const searchInput = document.getElementById("searchInput");
const tagFilterBar = document.getElementById("tagFilterBar");
const noteCount = document.getElementById("noteCount");
const noteList = document.getElementById("noteList");

const editorToolbarActions = document.getElementById("editorActions");
const editorContent = document.getElementById("editorContent");
const emptyState = document.getElementById("emptyState");
const noteTitle = document.getElementById("noteTitle");
const noteMeta = document.getElementById("noteMeta");
const noteTagList = document.getElementById("noteTagList");
const tagInput = document.getElementById("tagInput");
const noteBody = document.getElementById("noteBody");
const saveStatus = document.getElementById("saveStatus");
const charCount = document.getElementById("charCount");
const downloadBtn = document.getElementById("downloadBtn");
const pinBtn = document.getElementById("pinBtn");
const deleteBtn = document.getElementById("deleteBtn");

// ===== 상태 =====
let notes = [];
let activeNoteId = null;
let searchQuery = "";
let activeTagFilter = null;
let saveTimer = null;

// ===== 초기화 =====
function init() {
  loadTheme();
  loadNotes();

  if (notes.length === 0) {
    createWelcomeNote();
  }

  const sorted = getFilteredAndSortedNotes();
  if (sorted.length > 0) {
    activeNoteId = sorted[0].id;
  }

  render();
  bindEvents();
}

// ===== 테마(화이트 / 다크 모드) =====
function loadTheme() {
  const savedTheme = localStorage.getItem(THEME_STORAGE_KEY);
  const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
  const isDark = savedTheme ? savedTheme === "dark" : prefersDark;

  document.body.classList.toggle("dark", isDark);
  updateThemeButton(isDark);
}

function toggleTheme() {
  const isDark = document.body.classList.toggle("dark");
  localStorage.setItem(THEME_STORAGE_KEY, isDark ? "dark" : "light");
  updateThemeButton(isDark);
}

function updateThemeButton(isDark) {
  themeToggle.textContent = isDark ? "☀️" : "🌙";
  themeToggle.title = isDark ? "라이트 모드로 전환" : "다크 모드로 전환";
}

// ===== 데이터 로드 및 저장 =====
function loadNotes() {
  try {
    const raw = localStorage.getItem(NOTES_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    notes = parsed.map((n) => ({
      ...n,
      tags: Array.isArray(n.tags) ? n.tags : [],
    }));
  } catch {
    notes = [];
  }
}

function persistNotes() {
  localStorage.setItem(NOTES_STORAGE_KEY, JSON.stringify(notes));
}

function createWelcomeNote() {
  const now = Date.now();
  notes = [
    {
      id: generateId(),
      title: "웹 메모장에 오신 것을 환영합니다",
      body: [
        "이 메모장은 순수 HTML, CSS, JavaScript로 만들어졌습니다.",
        "",
        "• 오른쪽 위 🌙 버튼을 눌러 다크 모드를 켜고 끌 수 있습니다.",
        "• 아래 태그 입력창에 #업무, #아이디어 같은 태그를 추가해 보세요.",
        "• 상단 ⬇️ .txt 버튼으로 현재 메모를 텍스트 파일로 내려받을 수 있습니다.",
        "• 작성한 내용은 브라우저에 자동으로 저장됩니다.",
        "",
        "원하는 기능이 생기면 언제든 바이브 코딩으로 기능을 추가해 보세요!",
      ].join("\n"),
      tags: ["#안내", "#아이디어"],
      pinned: true,
      createdAt: now,
      updatedAt: now,
    },
  ];
  persistNotes();
}

// ===== 유틸리티 =====
function generateId() {
  return "note_" + Date.now() + "_" + Math.random().toString(36).slice(2, 7);
}

function formatDate(timestamp) {
  const date = new Date(timestamp);
  return date.toLocaleString("ko-KR", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function normalizeTag(raw) {
  const cleaned = raw.trim().replace(/^#+/, "").replace(/\s+/g, "_");
  return cleaned ? `#${cleaned}` : "";
}

function getAllTags() {
  const tagSet = new Set();
  notes.forEach((note) => {
    (note.tags || []).forEach((tag) => tagSet.add(tag));
  });
  return Array.from(tagSet).sort((a, b) => a.localeCompare(b, "ko"));
}

function getFilteredAndSortedNotes() {
  const query = searchQuery.trim().toLowerCase();

  return notes
    .filter((note) => {
      if (activeTagFilter && !(note.tags || []).includes(activeTagFilter)) {
        return false;
      }
      if (!query) return true;
      const tagsText = (note.tags || []).join(" ").toLowerCase();
      return (
        note.title.toLowerCase().includes(query) ||
        note.body.toLowerCase().includes(query) ||
        tagsText.includes(query)
      );
    })
    .sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
      return b.updatedAt - a.updatedAt;
    });
}

function getActiveNote() {
  return notes.find((n) => n.id === activeNoteId) || null;
}

// ===== 메모 CRUD =====
function createNote() {
  const now = Date.now();
  const newNote = {
    id: generateId(),
    title: "",
    body: "",
    tags: activeTagFilter ? [activeTagFilter] : [],
    pinned: false,
    createdAt: now,
    updatedAt: now,
  };

  notes.unshift(newNote);
  activeNoteId = newNote.id;
  searchQuery = "";
  searchInput.value = "";
  persistNotes();
  render();
  noteTitle.focus();
  sidebar.classList.remove("open");
}

function updateActiveNote() {
  const note = getActiveNote();
  if (!note) return;

  note.title = noteTitle.value;
  note.body = noteBody.value;
  note.updatedAt = Date.now();

  charCount.textContent = `${note.body.length}자`;
  noteMeta.textContent = `마지막 수정: ${formatDate(note.updatedAt)}`;
  saveStatus.textContent = "저장 중...";

  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    persistNotes();
    saveStatus.textContent = "자동 저장됨";
    renderNoteList();
  }, 200);
}

function togglePinActiveNote() {
  const note = getActiveNote();
  if (!note) return;

  note.pinned = !note.pinned;
  note.updatedAt = Date.now();
  persistNotes();
  render();
}

function addTagToActiveNote(rawTag) {
  const note = getActiveNote();
  if (!note) return;

  const tag = normalizeTag(rawTag);
  if (!tag) return;

  if (!note.tags) note.tags = [];
  if (!note.tags.includes(tag)) {
    note.tags.push(tag);
    note.updatedAt = Date.now();
    persistNotes();
    render();
  }
}

function removeTagFromActiveNote(tag) {
  const note = getActiveNote();
  if (!note || !note.tags) return;

  note.tags = note.tags.filter((t) => t !== tag);
  note.updatedAt = Date.now();

  if (activeTagFilter === tag && !getAllTags().includes(tag)) {
    activeTagFilter = null;
  }

  persistNotes();
  render();
}

function downloadActiveNote() {
  const note = getActiveNote();
  if (!note) return;

  const titleText = note.title.trim() || "제목 없음";
  const tagsLine =
    note.tags && note.tags.length > 0 ? `태그: ${note.tags.join(" ")}\n` : "";
  const content = `${titleText}\n${tagsLine}${"=".repeat(24)}\n\n${note.body}`;

  const safeFileName = titleText.replace(/[\\/:*?"<>|]/g, "_").slice(0, 60);
  const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);

  const link = document.createElement("a");
  link.href = url;
  link.download = `${safeFileName || "메모"}.txt`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function deleteActiveNote() {
  const note = getActiveNote();
  if (!note) return;

  const displayTitle = note.title.trim() || "제목 없음";
  if (!confirm(`"${displayTitle}" 메모를 삭제할까요?`)) return;

  notes = notes.filter((n) => n.id !== note.id);
  if (activeTagFilter && !getAllTags().includes(activeTagFilter)) {
    activeTagFilter = null;
  }
  persistNotes();

  const remaining = getFilteredAndSortedNotes();
  activeNoteId = remaining.length > 0 ? remaining[0].id : null;
  render();
}

// ===== 렌더링 =====
function render() {
  renderTagFilterBar();
  renderNoteList();
  renderEditor();
}

function renderTagFilterBar() {
  const tags = getAllTags();
  if (tags.length === 0) {
    tagFilterBar.classList.add("hidden");
    tagFilterBar.innerHTML = "";
    return;
  }

  tagFilterBar.classList.remove("hidden");
  tagFilterBar.innerHTML = "";

  const allBtn = document.createElement("button");
  allBtn.type = "button";
  allBtn.className = "tag-filter-chip" + (activeTagFilter === null ? " active" : "");
  allBtn.textContent = "전체";
  allBtn.addEventListener("click", () => {
    activeTagFilter = null;
    render();
  });
  tagFilterBar.appendChild(allBtn);

  tags.forEach((tag) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "tag-filter-chip" + (activeTagFilter === tag ? " active" : "");
    btn.textContent = tag;
    btn.addEventListener("click", () => {
      activeTagFilter = activeTagFilter === tag ? null : tag;
      render();
    });
    tagFilterBar.appendChild(btn);
  });
}

function renderNoteList() {
  const filtered = getFilteredAndSortedNotes();
  const isFiltered = Boolean(searchQuery.trim() || activeTagFilter);
  noteCount.textContent = isFiltered
    ? `필터 결과 ${filtered.length}개`
    : `총 ${notes.length}개의 메모`;

  noteList.innerHTML = "";

  filtered.forEach((note) => {
    const li = document.createElement("li");
    li.className = "note-item" + (note.id === activeNoteId ? " active" : "");
    li.dataset.id = note.id;

    const top = document.createElement("div");
    top.className = "note-item-top";

    const titleEl = document.createElement("span");
    titleEl.className = "note-item-title";
    titleEl.textContent = note.title.trim() || "제목 없음";
    top.appendChild(titleEl);

    if (note.pinned) {
      const badge = document.createElement("span");
      badge.className = "pin-badge";
      badge.textContent = "고정";
      top.appendChild(badge);
    }

    const preview = document.createElement("div");
    preview.className = "note-item-preview";
    preview.textContent = note.body.trim().replace(/\n+/g, " ") || "내용 없음";

    li.appendChild(top);
    li.appendChild(preview);

    if (note.tags && note.tags.length > 0) {
      const tagsRow = document.createElement("div");
      tagsRow.className = "note-item-tags";
      note.tags.forEach((tag) => {
        const span = document.createElement("span");
        span.className = "note-tag-mini";
        span.textContent = tag;
        tagsRow.appendChild(span);
      });
      li.appendChild(tagsRow);
    }

    const date = document.createElement("div");
    date.className = "note-item-date";
    date.textContent = formatDate(note.updatedAt);
    li.appendChild(date);

    li.addEventListener("click", () => {
      activeNoteId = note.id;
      render();
      sidebar.classList.remove("open");
    });

    noteList.appendChild(li);
  });
}

function renderEditor() {
  const note = getActiveNote();

  if (!note) {
    editorContent.classList.add("hidden");
    editorToolbarActions.classList.add("hidden");
    emptyState.classList.remove("hidden");
    saveStatus.textContent = "";
    return;
  }

  emptyState.classList.add("hidden");
  editorContent.classList.remove("hidden");
  editorToolbarActions.classList.remove("hidden");

  noteTitle.value = note.title;
  noteBody.value = note.body;
  noteMeta.textContent = `마지막 수정: ${formatDate(note.updatedAt)}`;
  charCount.textContent = `${note.body.length}자`;
  saveStatus.textContent = "자동 저장됨";

  noteTagList.innerHTML = "";
  (note.tags || []).forEach((tag) => {
    const chip = document.createElement("span");
    chip.className = "tag-chip";
    chip.textContent = tag;

    const removeBtn = document.createElement("button");
    removeBtn.type = "button";
    removeBtn.className = "tag-remove-btn";
    removeBtn.textContent = "×";
    removeBtn.title = `${tag} 삭제`;
    removeBtn.addEventListener("click", () => removeTagFromActiveNote(tag));

    chip.appendChild(removeBtn);
    noteTagList.appendChild(chip);
  });

  pinBtn.classList.toggle("pinned", note.pinned);
  pinBtn.textContent = note.pinned ? "📌 고정됨" : "📌 고정";
}

// ===== 이벤트 바인딩 =====
function bindEvents() {
  themeToggle.addEventListener("click", toggleTheme);
  newNoteBtn.addEventListener("click", createNote);
  emptyNewBtn.addEventListener("click", createNote);

  searchInput.addEventListener("input", (e) => {
    searchQuery = e.target.value;
    renderNoteList();
  });

  noteTitle.addEventListener("input", updateActiveNote);
  noteBody.addEventListener("input", updateActiveNote);

  tagInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === ",") {
      e.preventDefault();
      if (tagInput.value.trim()) {
        addTagToActiveNote(tagInput.value);
        tagInput.value = "";
      }
    }
  });

  downloadBtn.addEventListener("click", downloadActiveNote);
  pinBtn.addEventListener("click", togglePinActiveNote);
  deleteBtn.addEventListener("click", deleteActiveNote);

  sidebarToggle.addEventListener("click", () => {
    sidebar.classList.toggle("open");
  });
}

init();
