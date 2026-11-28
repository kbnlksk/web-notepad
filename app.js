// ===== 저장소 & Supabase 설정 =====
const NOTES_STORAGE_KEY = "vibe_notepad_notes_v1";
const THEME_STORAGE_KEY = "vibe_notepad_theme_v1";
const SUPABASE_URL = "https://qcumykizssmpkeaokuub.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_sOqDEdLSArkBZIXJxsKZBw_orrQP1CJ";

const supabaseClient =
  window.supabase && typeof window.supabase.createClient === "function"
    ? window.supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY)
    : null;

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

const authStatusText = document.getElementById("authStatusText");
const authOpenBtn = document.getElementById("authOpenBtn");
const logoutBtn = document.getElementById("logoutBtn");
const authModal = document.getElementById("authModal");
const authModalTitle = document.getElementById("authModalTitle");
const authCloseBtn = document.getElementById("authCloseBtn");
const authForm = document.getElementById("authForm");
const authEmail = document.getElementById("authEmail");
const authPassword = document.getElementById("authPassword");
const authError = document.getElementById("authError");
const authSubmitBtn = document.getElementById("authSubmitBtn");
const authToggleModeBtn = document.getElementById("authToggleModeBtn");

// ===== 상태 =====
let notes = [];
let activeNoteId = null;
let searchQuery = "";
let activeTagFilter = null;
let saveTimer = null;
let currentUser = null;
let isSignUpMode = false;

// ===== 초기화 =====
async function init() {
  loadTheme();
  bindEvents();

  if (supabaseClient) {
    const { data } = await supabaseClient.auth.getSession();
    currentUser = data?.session?.user || null;

    supabaseClient.auth.onAuthStateChange((_event, session) => {
      const nextUser = session?.user || null;
      const changed = (nextUser?.id || null) !== (currentUser?.id || null);
      currentUser = nextUser;
      updateAuthUI();
      if (changed) {
        loadActiveSourceNotes();
      }
    });
  }

  updateAuthUI();
  await loadActiveSourceNotes();
}

async function loadActiveSourceNotes() {
  clearTimeout(saveTimer);
  if (currentUser && supabaseClient) {
    await loadRemoteNotes();
  } else {
    loadNotes();
    if (notes.length === 0) {
      createWelcomeNote();
    }
  }

  const sorted = getFilteredAndSortedNotes();
  activeNoteId = sorted.length > 0 ? sorted[0].id : null;
  render();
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

function mapRemoteNote(row) {
  return {
    id: row.id,
    title: row.title || "",
    body: row.body || "",
    tags: Array.isArray(row.tags) ? row.tags : [],
    pinned: Boolean(row.pinned),
    createdAt: Date.parse(row.created_at) || Date.now(),
    updatedAt: Date.parse(row.updated_at) || Date.now(),
  };
}

async function loadRemoteNotes() {
  saveStatus.textContent = "불러오는 중...";
  const { data, error } = await supabaseClient
    .from("notes")
    .select("id, title, body, tags, pinned, created_at, updated_at")
    .order("updated_at", { ascending: false });

  if (error) {
    notes = [];
    saveStatus.textContent = "불러오기 실패";
    return;
  }

  notes = (data || []).map(mapRemoteNote);
  saveStatus.textContent = "클라우드 동기화됨";
}

async function saveNoteChanges(note) {
  if (currentUser && supabaseClient) {
    const { error } = await supabaseClient
      .from("notes")
      .update({
        title: note.title,
        body: note.body,
        tags: note.tags || [],
        pinned: Boolean(note.pinned),
        updated_at: new Date(note.updatedAt).toISOString(),
      })
      .eq("id", note.id);

    saveStatus.textContent = error ? "저장 실패" : "클라우드 저장됨";
    return !error;
  }

  persistNotes();
  saveStatus.textContent = currentUser ? "클라우드 저장됨" : "자동 저장됨";
  return true;
}

function updateAuthUI() {
  if (currentUser) {
    authStatusText.textContent = `☁️ ${currentUser.email || "로그인됨"}`;
    authOpenBtn.classList.add("hidden");
    logoutBtn.classList.remove("hidden");
  } else {
    authStatusText.textContent = "로컬 저장 모드";
    authOpenBtn.classList.remove("hidden");
    logoutBtn.classList.add("hidden");
  }
}

function openAuthModal() {
  authError.classList.add("hidden");
  authError.textContent = "";
  authModal.classList.remove("hidden");
  authEmail.focus();
}

function closeAuthModal() {
  authModal.classList.add("hidden");
}

function setAuthMode(signUp) {
  isSignUpMode = signUp;
  authModalTitle.textContent = signUp ? "Supabase 회원가입" : "Supabase 로그인";
  authSubmitBtn.textContent = signUp ? "회원가입" : "로그인";
  authToggleModeBtn.textContent = signUp ? "로그인으로 전환" : "회원가입으로 전환";
  authError.classList.add("hidden");
}

async function handleAuthSubmit(e) {
  e.preventDefault();
  if (!supabaseClient) return;

  const email = authEmail.value.trim();
  const password = authPassword.value;
  authError.classList.add("hidden");
  authSubmitBtn.disabled = true;

  const { error } = isSignUpMode
    ? await supabaseClient.auth.signUp({ email, password })
    : await supabaseClient.auth.signInWithPassword({ email, password });

  authSubmitBtn.disabled = false;

  if (error) {
    authError.textContent = error.message;
    authError.classList.remove("hidden");
    return;
  }

  closeAuthModal();
  authPassword.value = "";
}

async function handleLogout() {
  if (!supabaseClient) return;
  await supabaseClient.auth.signOut();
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

function stripHtml(raw) {
  return String(raw || "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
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
async function createNote() {
  const now = Date.now();
  const initialTags = activeTagFilter ? [activeTagFilter] : [];
  let newNote;

  if (currentUser && supabaseClient) {
    const { data, error } = await supabaseClient
      .from("notes")
      .insert({
        user_id: currentUser.id,
        title: "",
        body: "",
        tags: initialTags,
        pinned: false,
      })
      .select("id, title, body, tags, pinned, created_at, updated_at")
      .single();

    if (error || !data) {
      saveStatus.textContent = "메모 생성 실패";
      return;
    }
    newNote = mapRemoteNote(data);
  } else {
    newNote = {
      id: generateId(),
      title: "",
      body: "",
      tags: initialTags,
      pinned: false,
      createdAt: now,
      updatedAt: now,
    };
  }

  notes.unshift(newNote);
  activeNoteId = newNote.id;
  searchQuery = "";
  searchInput.value = "";
  if (!currentUser) persistNotes();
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
  saveTimer = setTimeout(async () => {
    await saveNoteChanges(note);
    renderNoteList();
  }, 300);
}

async function togglePinActiveNote() {
  const note = getActiveNote();
  if (!note) return;

  note.pinned = !note.pinned;
  note.updatedAt = Date.now();
  render();
  await saveNoteChanges(note);
}

async function addTagToActiveNote(rawTag) {
  const note = getActiveNote();
  if (!note) return;

  const tag = normalizeTag(rawTag);
  if (!tag) return;

  if (!note.tags) note.tags = [];
  if (!note.tags.includes(tag)) {
    note.tags.push(tag);
    note.updatedAt = Date.now();
    render();
    await saveNoteChanges(note);
  }
}

async function removeTagFromActiveNote(tag) {
  const note = getActiveNote();
  if (!note || !note.tags) return;

  note.tags = note.tags.filter((t) => t !== tag);
  note.updatedAt = Date.now();

  if (activeTagFilter === tag && !getAllTags().includes(tag)) {
    activeTagFilter = null;
  }

  render();
  await saveNoteChanges(note);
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

async function deleteActiveNote() {
  const note = getActiveNote();
  if (!note) return;

  const displayTitle = note.title.trim() || "제목 없음";
  if (!confirm(`"${displayTitle}" 메모를 삭제할까요?`)) return;

  if (currentUser && supabaseClient) {
    const { error } = await supabaseClient.from("notes").delete().eq("id", note.id);
    if (error) {
      saveStatus.textContent = "삭제 실패";
      return;
    }
  }

  notes = notes.filter((n) => n.id !== note.id);
  if (activeTagFilter && !getAllTags().includes(activeTagFilter)) {
    activeTagFilter = null;
  }
  if (!currentUser) persistNotes();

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
    preview.textContent = stripHtml(note.body) || "내용 없음";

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
  saveStatus.textContent = currentUser ? "클라우드 저장됨" : "자동 저장됨";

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

  authOpenBtn.addEventListener("click", openAuthModal);
  authCloseBtn.addEventListener("click", closeAuthModal);
  authModal.addEventListener("click", (e) => {
    if (e.target === authModal) closeAuthModal();
  });
  authToggleModeBtn.addEventListener("click", () => setAuthMode(!isSignUpMode));
  authForm.addEventListener("submit", handleAuthSubmit);
  logoutBtn.addEventListener("click", handleLogout);
}

init();
