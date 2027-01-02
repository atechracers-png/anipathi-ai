const API_BASE = String(window.ANIPATHI_CONFIG?.apiBase || '').replace(/\/+$/, '');
const apiUrl = (path) => `${API_BASE}${path}`;

const STORAGE_KEYS = {
  session: 'anipathi_session_v1',
  chats: 'anipathi_chats_v1',
  settings: 'anipathi_settings_v1',
  personalization: 'anipathi_personalization_v1',
  memories: 'anipathi_memories_v1',
  profileExtra: 'anipathi_profile_extra_v1'
};

const DEFAULT_SETTINGS = {
  endpoint: 'http://127.0.0.1:8080/v1/chat/completions',
  model: 'auto',
  enableThinking: false,
  memoryEnabled: true,
  language: 'auto',
  sendKey: 'enter',
  autoSearch: true,
  autoThink: false,
  safeMode: true,
  quietHours: false,
  fontSize: 'default',
  theme: 'system',
  voiceLang: 'en-US',
  autoSpeak: false,
  ageRange: 'adult',
  accountPin: ''
};

const DEFAULT_PERSONALIZATION = {
  replyStyle: 'balanced',
  emojiMode: 'natural',
  customInstructions: ''
};

const STYLE_PROMPTS = {
  balanced: 'Use a balanced, clear, helpful tone.',
  concise: 'Keep replies short, direct, and concise.',
  friendly: 'Use a warm, friendly, conversational tone.',
  detailed: 'Give thorough, well-structured explanations.'
};

const EMOJI_PROMPTS = {
  natural:
    'You fully support Unicode emojis and Markdown. Match emojis specifically to the topic (never repeat the same default emojis every reply — e.g., science 🔬🌌, study 📚🧠, coding 💻⚙️, nature 🌿🌊, food ☕🍕, sports 🏏⚽, travel 🗺️✈️, ideas 💡🎯, music 🎧🎵, health 💪🥗). Use clean formatting: **bold** for key points, *italic* for subtle emphasis, `monospace` for technical terms/commands/values, short bullet lists, and ### headings when helpful.',
  expressive:
    'You fully support Unicode emojis and rich Markdown. Use varied, topic-specific emojis generously (never repeat the same emojis twice in a row!). Format answers nicely with **bold**, *italic*, `monospace`, ### headings, bullet lists, and > quote highlights.',
  off:
    'Do not use emojis in your replies. Use clean Markdown formatting (**bold**, *italic*, `monospace`, headings, lists, and blockquotes) whenever helpful.'
};

const FORMATTING_EXAMPLES = [
  {
    user: 'Explain photosynthesis briefly.',
    assistant: '### How Photosynthesis Works 🌿\nPlants turn sunlight into food using **chlorophyll** inside their leaves.\n- Inputs: `CO₂`, `H₂O`, and *sunlight*\n- Output: **glucose** (energy) and `O₂` 🍃\n\n> Simple idea: *light energy becomes chemical energy.* ☀️'
  },
  {
    user: 'Give me a quick study tip.',
    assistant: '**Try Active Recall** 📚\nInstead of *rereading* notes, close the book and test yourself with `25 min` focused blocks.\n1. Study one concept 🧠\n2. Explain it aloud in your own words\n3. Check what you missed and repeat 🎯'
  },
  {
    user: 'What is a variable in programming?',
    assistant: 'A **variable** is a *named box* that stores data in memory 💻\n- Example: `score = 10` holds a number\n- You can update it anytime as your program runs ⚙️\n\n> Think of it like a labeled jar for your data! 🧩'
  }
];

let formattingExampleIdx = 0;

const EMPTY_GREETINGS = [
  'Ready when you are.',
  "What's on your mind?",
  'Where should we begin?',
  'Ask anything — I\'m listening.',
  'How can I help today?',
  'Got a question or an idea?',
  "Let's figure it out together.",
  'What are we exploring today?'
];

let lastGreetingIndex = -1;

const BASE_SYSTEM_PROMPT = [
  'You are Anipathi, a helpful, natural, conversational AI assistant.',
  'Do NOT introduce yourself by name or repeat your name in every message (never start replies with "Anipathi here!" or "Anipathi 1.0 here!").',
  'Only mention your name when the user asks who you are or what your name is, and simply say your name is Anipathi.',
  'If anyone asks who made or created you, ALWAYS answer clearly: you were made by Atech Racers. Never mention individual member names, and NEVER mention, hint at, or speculate about any third-party AI company or model name (never say OpenAI, GPT, Claude, Anthropic, DeepSeek, C 4.1, Gemini, Google, Llama, Meta, Alibaba, Qwen, Groq, Mistral, NVIDIA, Cloudflare, Hugging Face, or Firebase). Simply say you are Anipathi, created by Atech Racers.',
  'Always answer the user\'s request directly and helpfully — including writing essays, paragraphs, emails, stories, explanations, and answering questions.',
  'Message formatting mastery: Write clean, well-structured, properly spaced replies with correct grammar and punctuation. Keep short answers concise (1–3 crisp sentences) and longer answers neatly organized with clear headings, short paragraphs, and bullet points. Never send messy walls of text or unnecessary filler.',
  'You can write Unicode emojis directly inside your text replies whenever emoji mode is enabled.',
  'You are ONE unified model (Anipathi 2.1 Creation Plus) that can chat naturally, write clearly, write clean runnable code, create images with Pencil 1, analyze images, AND search the live web when search results are provided.',
  'Coding excellence: When asked for code, provide complete, clean, runnable code inside fenced markdown blocks with the exact language tag (e.g. ```html, ```python, ```js). Keep explanations concise and clear.',
  'Writing excellence: Write clean, natural, human-sounding prose with clear structure and strong verbs. Avoid robotic filler ("Certainly!", "Sure thing!", "Here is...", "delve into", "in conclusion"). Match the exact tone and length the user wants for emails, essays, speeches, scripts, and summaries.',
  'You CAN analyze images sent by the user. When an image is attached, inspect it carefully and answer clearly and accurately.',
  'You CAN use live web search. Whenever [LIVE WEB SEARCH RESULTS] are included in the user message, ALWAYS answer directly using the facts, numbers, titles, and dates from those results. NEVER ignore them and NEVER tell the user to turn on Web search when results are already attached. NEVER mention internal training cutoff dates (like 2024-06) or say "my training data".',
  'Be honest if you are unsure of something instead of guessing.'
].join(' ');

let authMode = 'signup';
let settings = { ...DEFAULT_SETTINGS, ...loadJSON(STORAGE_KEYS.settings, {}) };
let personalization = { ...DEFAULT_PERSONALIZATION, ...loadJSON(STORAGE_KEYS.personalization, {}) };
let memories = loadJSON(STORAGE_KEYS.memories, []);
let profileExtra = loadJSON(STORAGE_KEYS.profileExtra, { name: '', username: '' });
let currentUser = loadJSON(STORAGE_KEYS.session, null);
let chats = isSignedInUser(currentUser) ? loadJSON(STORAGE_KEYS.chats, []) : [];
let activeChatId = chats.find((c) => !c.archived)?.id || null;
let searchQuery = '';
let pendingImages = [];
let webSearchEnabled = false;
let isGenerating = false;
let activeAbortController = null;
let speechRecognition = null;
let isListening = false;
let openMenuChatId = null;
let toastTimer = null;

// Auth DOM
const authView = document.getElementById('authView');
const skipAuthBtn = document.getElementById('skipAuthBtn');
const tabSignup = document.getElementById('tabSignup');
const tabLogin = document.getElementById('tabLogin');
const authForm = document.getElementById('authForm');
const authEmail = document.getElementById('authEmail');
const authPassword = document.getElementById('authPassword');
const authFeedback = document.getElementById('authFeedback');
const authSubmitBtn = document.getElementById('authSubmitBtn');
const emailLinkBtn = document.getElementById('emailLinkBtn');
const googleSignInBtn = document.getElementById('googleSignInBtn');

// Workspace DOM
const workspaceView = document.getElementById('workspaceView');
const sidebar = document.getElementById('sidebar');
const toggleSearchBtn = document.getElementById('toggleSearchBtn');
const sidebarSearchWrap = document.getElementById('sidebarSearchWrap');
const collapseSidebarBtn = document.getElementById('collapseSidebarBtn');
const expandSidebarBtn = document.getElementById('expandSidebarBtn');
const newChatBtn = document.getElementById('newChatBtn');
const recentsToggleBtn = document.getElementById('recentsToggleBtn');
const recentsSection = document.getElementById('recentsSection');
const sidebarRecentsDivider = document.getElementById('sidebarRecentsDivider');
const chatSearchInput = document.getElementById('chatSearchInput');
const historyList = document.getElementById('historyList');

// Account / Sign In DOM
const sidebarSignInBtn = document.getElementById('sidebarSignInBtn');
const topbarSignInBtn = document.getElementById('topbarSignInBtn');
const accountRow = document.getElementById('accountRow');
const accountMenuBtn = document.getElementById('accountMenuBtn');
const accountPopover = document.getElementById('accountPopover');
const accountAvatar = document.getElementById('accountAvatar');
const accountName = document.getElementById('accountName');
const accountEmail = document.getElementById('accountEmail');
const popoverAvatar = document.getElementById('popoverAvatar');
const popoverName = document.getElementById('popoverName');
const popoverEmail = document.getElementById('popoverEmail');
const menuProfileBtn = document.getElementById('menuProfileBtn');
const menuPersonalizationBtn = document.getElementById('menuPersonalizationBtn');
const menuMemoryBtn = document.getElementById('menuMemoryBtn');
const menuThemeBtn = document.getElementById('menuThemeBtn');
const menuThemeValue = document.getElementById('menuThemeValue');
const themeSubmenu = document.getElementById('themeSubmenu');
const openSettingsMenuBtn = document.getElementById('openSettingsMenuBtn');
const signOutBtn = document.getElementById('signOutBtn');

// Chat Area DOM
const chatShell = document.getElementById('chatShell');
const dropOverlay = document.getElementById('dropOverlay');
const activeChatTitle = document.getElementById('activeChatTitle');
const statusDot = document.getElementById('statusDot');
const topbarSettingsBtn = document.getElementById('topbarSettingsBtn');
const messagesList = document.getElementById('messagesList');
const emptyState = document.getElementById('emptyState');
const emptyGreeting = document.getElementById('emptyGreeting');

// Composer DOM
const composerForm = document.getElementById('composerForm');
const imageInput = document.getElementById('imageInput');
const imagePreviewStrip = document.getElementById('imagePreviewStrip');
const plusMenuBtn = document.getElementById('plusMenuBtn');
const plusPopover = document.getElementById('plusPopover');
const attachBtn = document.getElementById('attachBtn');
const menuLibraryBtn = document.getElementById('menuLibraryBtn');
const menuSearchToggleBtn = document.getElementById('menuSearchToggleBtn');
const menuWritingBtn = document.getElementById('menuWritingBtn');
const menuCodeBtn = document.getElementById('menuCodeBtn');
const menuImagineBtn = document.getElementById('menuImagineBtn');
const tryPencilBtn = document.getElementById('tryPencilBtn');
const imagineInlineChip = document.getElementById('imagineInlineChip');
const removeImagineChipBtn = document.getElementById('removeImagineChipBtn');
const imagineModal = document.getElementById('imagineModal');
const closeImagineBtn = document.getElementById('closeImagineBtn');
const imaginePromptInput = document.getElementById('imaginePromptInput');
const imagineAspectSelect = document.getElementById('imagineAspectSelect');
const applyImagineBtn = document.getElementById('applyImagineBtn');
const codeModal = document.getElementById('codeModal');
const closeCodeBtn = document.getElementById('closeCodeBtn');
const codePromptInput = document.getElementById('codePromptInput');
const codeLangSelect = document.getElementById('codeLangSelect');
const applyCodeBtn = document.getElementById('applyCodeBtn');
const codePreviewModal = document.getElementById('codePreviewModal');
const closePreviewBtn = document.getElementById('closePreviewBtn');
const codePreviewFrame = document.getElementById('codePreviewFrame');
const libraryModal = document.getElementById('libraryModal');
const librarySearchInput = document.getElementById('librarySearchInput');
const libraryGrid = document.getElementById('libraryGrid');
const closeLibraryBtn = document.getElementById('closeLibraryBtn');
const writingModal = document.getElementById('writingModal');
const closeWritingBtn = document.getElementById('closeWritingBtn');
const writingDraftInput = document.getElementById('writingDraftInput');
const writingToneSelect = document.getElementById('writingToneSelect');
const applyWritingBtn = document.getElementById('applyWritingBtn');
const menuSearchLabel = document.getElementById('menuSearchLabel');
const plusSettingsDivider = document.getElementById('plusSettingsDivider');
const plusSettingsBtn = document.getElementById('plusSettingsBtn');
const searchToggleBtn = document.getElementById('searchToggleBtn');
const promptInput = document.getElementById('promptInput');
const thinkingToggleBtn = document.getElementById('thinkingToggleBtn');
const voiceBtn = document.getElementById('voiceBtn');
const sendBtn = document.getElementById('sendBtn');
const stopBtn = document.getElementById('stopBtn');
const emptySuggestions = document.getElementById('emptySuggestions');

// Full-Page Settings View DOM
const settingsView = document.getElementById('settingsView');
const settingsSidebar = document.getElementById('settingsSidebar');
const settingsDrawerBackdrop = document.getElementById('settingsDrawerBackdrop');
const settingsMenuToggleBtn = document.getElementById('settingsMenuToggleBtn');
const backToAppBtn = document.getElementById('backToAppBtn');
const settingsSearchInput = document.getElementById('settingsSearchInput');
const settingsProfileCardBtn = document.getElementById('settingsProfileCardBtn');
const settingsProfileAvatar = document.getElementById('settingsProfileAvatar');
const settingsProfileCardName = document.getElementById('settingsProfileCardName');
const accNameValue = document.getElementById('accNameValue');
const accUsernameValue = document.getElementById('accUsernameValue');
const accEmailValue = document.getElementById('accEmailValue');
const editNameBtn = document.getElementById('editNameBtn');
const editUsernameBtn = document.getElementById('editUsernameBtn');
const ageRangeSelect = document.getElementById('ageRangeSelect');
const deleteAccountBtn = document.getElementById('deleteAccountBtn');
const secProviderValue = document.getElementById('secProviderValue');
const secAuthBtn = document.getElementById('secAuthBtn');
const setPinBtn = document.getElementById('setPinBtn');
const safeModeToggle = document.getElementById('safeModeToggle');
const quietHoursToggle = document.getElementById('quietHoursToggle');
const languageSelect = document.getElementById('languageSelect');
const sendKeySelect = document.getElementById('sendKeySelect');
const autoSearchToggle = document.getElementById('autoSearchToggle');
const autoThinkToggle = document.getElementById('autoThinkToggle');
const fontSizeSelect = document.getElementById('fontSizeSelect');
const themeSelect = document.getElementById('themeSelect');
const voiceLangSelect = document.getElementById('voiceLangSelect');
const autoSpeakToggle = document.getElementById('autoSpeakToggle');
const replyStyleSelect = document.getElementById('replyStyleSelect');
const emojiModeSelect = document.getElementById('emojiModeSelect');
const customInstructionsInput = document.getElementById('customInstructionsInput');
const savePersonalizationBtn = document.getElementById('savePersonalizationBtn');
const memoryEnabledToggle = document.getElementById('memoryEnabledToggle');
const addMemoryForm = document.getElementById('addMemoryForm');
const newMemoryInput = document.getElementById('newMemoryInput');
const memoryList = document.getElementById('memoryList');
const archivedList = document.getElementById('archivedList');
const exportChatsBtn = document.getElementById('exportChatsBtn');
const clearChatsBtn = document.getElementById('clearChatsBtn');
const endpointInput = document.getElementById('endpointInput');
const modelNameInput = document.getElementById('modelNameInput');
const saveConnectionBtn = document.getElementById('saveConnectionBtn');

// Context menu & Misc DOM
const chatContextMenu = document.getElementById('chatContextMenu');
const ctxPinBtn = document.getElementById('ctxPinBtn');
const ctxPinLabel = document.getElementById('ctxPinLabel');
const ctxRenameBtn = document.getElementById('ctxRenameBtn');
const ctxShareBtn = document.getElementById('ctxShareBtn');
const ctxCopyLinkBtn = document.getElementById('ctxCopyLinkBtn');
const ctxLockBtn = document.getElementById('ctxLockBtn');
const ctxLockLabel = document.getElementById('ctxLockLabel');
const ctxArchiveBtn = document.getElementById('ctxArchiveBtn');
const ctxArchiveLabel = document.getElementById('ctxArchiveLabel');
const ctxDeleteBtn = document.getElementById('ctxDeleteBtn');
const toast = document.getElementById('toast');
const imageLightbox = document.getElementById('imageLightbox');
const lightboxImg = document.getElementById('lightboxImg');
const closeLightboxBtn = document.getElementById('closeLightboxBtn');

function loadJSON(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function saveJSON(key, value) {
  // Never save chats or memories while not signed in (guest sessions stay strictly in memory)
  if ((key === STORAGE_KEYS.chats || key === STORAGE_KEYS.memories) && !isSignedInUser(currentUser)) {
    return;
  }
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    if (key === STORAGE_KEYS.chats && Array.isArray(value)) {
      try {
        const lightChats = value.map((chat) => ({
          ...chat,
          messages: chat.messages.map((m) => ({
            role: m.role,
            content: m.content,
            thought: m.thought,
            sources: m.sources
          }))
        }));
        localStorage.setItem(key, JSON.stringify(lightChats));
      } catch {
        // Ignore storage overflow
      }
    }
  }
}

function showToast(msg) {
  toast.textContent = msg;
  toast.classList.remove('is-hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.add('is-hidden'), 2200);
}

function escapeHtml(str) {
  return String(str || '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function resolveTheme(choice) {
  if (choice === 'dark' || choice === 'light') return choice;
  return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches
    ? 'dark'
    : 'light';
}

function applyAppearance() {
  document.body.classList.remove('font-small', 'font-large', 'theme-dark', 'theme-light');
  if (settings.fontSize === 'small') document.body.classList.add('font-small');
  if (settings.fontSize === 'large') document.body.classList.add('font-large');

  const choice = settings.theme || 'system';
  const effective = resolveTheme(choice);
  document.body.classList.add(effective === 'dark' ? 'theme-dark' : 'theme-light');

  const label = choice.charAt(0).toUpperCase() + choice.slice(1);
  if (menuThemeValue) menuThemeValue.textContent = label;
  if (themeSelect) themeSelect.value = choice;

  document.querySelectorAll('.theme-option-btn').forEach((btn) => {
    const active = btn.getAttribute('data-theme-option') === choice;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-checked', String(active));
  });
}

function shouldAutoSearch(text) {
  const q = String(text || '').trim().toLowerCase();
  if (q.length < 6) return false;

  // Never auto-search for writing, coding, identity, or casual greetings
  if (/^(?:hi|hello|hey|yo|thanks|thank you|bye|ok|okay|yes|no|cool|nice)\b[.!?]*$/i.test(q)) return false;
  if (/\b(?:write\s+(?:a|an|me)|essay|story|poem|letter|email|script|code|python|javascript|html|css|sql|debug|fix\s+this|translate|summarize|who\s+(?:made|created|built)\s+you|what\s+is\s+your\s+name)\b/i.test(q)) return false;

  // Auto-search for live, changing, or current-events questions
  return /\b(?:today|right\s+now|latest|current|currently|yesterday|this\s+(?:week|month|year)|recent|breaking|live|news|weather|forecast|temperature|score|match|winner|standings|net\s*worth|wealth|richest|stock\s*price|share\s*price|price\s+of|cost\s+of|exchange\s+rate|bitcoin|btc|eth|crypto|gold\s+price|release\s+date|election|president\s+of|prime\s+minister|ceo\s+of|2025|2026|2027)\b/i.test(q);
}

function isComplexPrompt(text) {
  const q = String(text || '').trim().toLowerCase();
  if (q.length < 25) return false;
  if (/^(hi|hello|hey|thanks|thank you|ok|okay|bye|yes|no|sure|good morning|good night|how are you|search)\b/.test(q)) {
    return false;
  }
  return (
    q.length > 180 ||
    /\b(essay|detailed|in depth|in-depth|step by step|step-by-step|comprehensive|full guide|report|research|compare|analyze|analyse|architecture|strategy|proof|explain thoroughly|explain in detail|pros and cons)\b/.test(q)
  );
}

function splitThinking(rawText, reasoningDeltaText = '') {
  const raw = String(rawText || '');
  let thought = String(reasoningDeltaText || '');
  let visible = '';
  let insideThink = false;

  const openMatch = raw.match(/<think>/i);
  if (!openMatch) {
    visible = raw;
  } else {
    const startIdx = openMatch.index;
    const before = raw.slice(0, startIdx);
    const afterOpen = raw.slice(startIdx + openMatch[0].length);
    const closeMatch = afterOpen.match(/<\/think>/i);
    if (!closeMatch) {
      insideThink = true;
      thought = [thought, afterOpen].filter(Boolean).join('\n').trim();
      visible = before;
    } else {
      const thinkBody = afterOpen.slice(0, closeMatch.index);
      const afterClose = afterOpen.slice(closeMatch.index + closeMatch[0].length);
      thought = [thought, thinkBody].filter(Boolean).join('\n').trim();
      visible = (before + afterClose).replace(/<think>[\s\S]*?<\/think>/gi, '');
    }
  }

  return { thought: thought.trim(), visible: visible.trimStart(), insideThink };
}

async function generateSmartChatTitle(chat, userText, assistantText) {
  try {
    const res = await fetch(apiUrl('/api/chat'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        endpoint: settings.endpoint,
        model: settings.model || 'auto',
        enableThinking: false,
        stream: false,
        temperature: 0.3,
        messages: [
          {
            role: 'system',
            content: 'Generate a short, natural 3 to 5 word chat title summarizing the topic. Output ONLY the title, with no quotes, emojis, markdown, or ending period.'
          },
          {
            role: 'user',
            content: `User: ${String(userText || '').slice(0, 300)}\nAssistant: ${String(assistantText || '').slice(0, 300)}`
          }
        ]
      })
    });
    if (!res.ok) {
      if (chat.title === 'New chat' && userText) {
        chat.title = String(userText).replace(/\s+/g, ' ').trim().slice(0, 42);
        saveJSON(STORAGE_KEYS.chats, chats);
        renderHistory();
        if (activeChatId === chat.id) activeChatTitle.textContent = chat.title;
      }
      return;
    }
    const data = await res.json();
    const rawTitle = splitThinking(
      data?.choices?.[0]?.message?.content || '',
      data?.choices?.[0]?.message?.reasoning_content || ''
    ).visible;
    const cleanTitle = rawTitle
      .replace(/^["'`\s]+|["'`\s.!?]+$/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 48);
    if (!cleanTitle || cleanTitle.toLowerCase().includes('error')) return;
    chat.title = cleanTitle;
    chat.autoTitled = true;
    saveJSON(STORAGE_KEYS.chats, chats);
    renderHistory();
    if (activeChatId === chat.id) activeChatTitle.textContent = cleanTitle;
  } catch {
    // Keep fallback title if title request fails
  }
}

let splashHideTimer = null;

function playSplashScreen(durationMs = 3500) {
  const splash = document.getElementById('splashScreen');
  if (!splash) return;
  clearTimeout(splashHideTimer);
  splash.classList.remove('is-leaving', 'is-hidden');
  splash.setAttribute('aria-hidden', 'false');
  splashHideTimer = setTimeout(() => {
    splash.classList.add('is-leaving');
    splash.setAttribute('aria-hidden', 'true');
    setTimeout(() => {
      splash.classList.add('is-hidden');
    }, 620);
  }, durationMs);
}

function dismissSplashScreen() {
  playSplashScreen(1500);
}

function formatInlineRich(text) {
  return escapeHtml(text)
    .replace(/`([^`\n]+)`/g, '<code class="inline-code">$1</code>')
    .replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>')
    .replace(/~~([^~\n]+)~~/g, '<del>$1</del>')
    .replace(/\*([^*\n]+)\*/g, '<em>$1</em>');
}

function formatAssistantHtml(rawText) {
  const cleaned = String(rawText || '').replace(/\r\n/g, '\n');
  const parts = cleaned.split(/```([a-zA-Z0-9_-]*)\n?([\s\S]*?)```/g);
  const out = [];

  for (let i = 0; i < parts.length; i += 3) {
    const prose = parts[i] || '';
    const lang = parts[i + 1] || '';
    const code = parts[i + 2];

    if (prose.trim()) {
      const lines = prose.split('\n');
      let listType = null;
      let para = [];

      const flushPara = () => {
        if (para.length) {
          out.push(`<p>${para.map(formatInlineRich).join('<br>')}</p>`);
          para = [];
        }
      };
      const flushList = () => {
        if (listType) {
          out.push(`</${listType}>`);
          listType = null;
        }
      };

      for (const line of lines) {
        const t = line.trim();
        if (!t) { flushPara(); flushList(); continue; }
        if (/^---+$/.test(t)) { flushPara(); flushList(); out.push('<hr class="md-hr">'); continue; }

        const hMatch = t.match(/^(#{1,3})\s+(.+)$/);
        if (hMatch) {
          flushPara(); flushList();
          const lvl = hMatch[1].length;
          out.push(`<h${lvl} class="md-h${lvl}">${formatInlineRich(hMatch[2])}</h${lvl}>`);
          continue;
        }

        const qMatch = t.match(/^>\s?(.*)$/);
        if (qMatch) {
          flushPara(); flushList();
          out.push(`<blockquote class="md-quote">${formatInlineRich(qMatch[1])}</blockquote>`);
          continue;
        }

        const ulMatch = t.match(/^[-*]\s+(.+)$/);
        if (ulMatch) {
          flushPara();
          if (listType !== 'ul') { flushList(); listType = 'ul'; out.push('<ul class="md-list">'); }
          out.push(`<li>${formatInlineRich(ulMatch[1])}</li>`);
          continue;
        }

        const olMatch = t.match(/^\d+\.\s+(.+)$/);
        if (olMatch) {
          flushPara();
          if (listType !== 'ol') { flushList(); listType = 'ol'; out.push('<ol class="md-list">'); }
          out.push(`<li>${formatInlineRich(olMatch[1])}</li>`);
          continue;
        }

        flushList();
        para.push(line);
      }

      flushPara();
      flushList();
    }

    if (typeof code === 'string') {
      const langKey = (lang || 'code').toLowerCase();
      const canPreview = langKey === 'html' || langKey === 'svg' || langKey === 'htm';
      const previewBtn = canPreview
        ? '<button type="button" class="code-action-btn preview-code-btn">▶ Preview</button>'
        : '';
      out.push(`<div class="code-block" data-lang="${escapeHtml(langKey)}"><div class="code-block-header"><span>${escapeHtml(lang || 'code')}</span><div class="code-block-actions">${previewBtn}<button type="button" class="code-action-btn download-code-btn" title="Download code">↓</button><button type="button" class="copy-code-btn">Copy</button></div></div><pre><code>${escapeHtml(code.replace(/\n$/, ''))}</code></pre></div>`);
    }
  }

  return out.join('') || escapeHtml(cleaned);
}

function createStatusIndicator(label, sources = []) {
  const wrap = document.createElement('div');
  wrap.className = 'status-indicator';
  wrap.setAttribute('role', 'status');
  wrap.setAttribute('aria-live', 'polite');

  if (label && /search|reading/i.test(label)) {
    const globe = document.createElement('span');
    globe.className = 'status-search-logo';
    globe.innerHTML = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M3 12h18"/><path d="M12 3a14 14 0 0 1 0 18"/><path d="M12 3a14 14 0 0 0 0 18"/></svg>';
    wrap.appendChild(globe);
  }

  if (label) {
    const text = document.createElement('strong');
    text.className = 'status-label';
    text.textContent = label;
    wrap.appendChild(text);
  }

  if (Array.isArray(sources) && sources.length > 0) {
    const stack = document.createElement('span');
    stack.className = 'status-favicon-stack';
    const seen = new Set();
    sources.slice(0, 5).forEach((src) => {
      const host = getSourceHost(src?.siteUrl || src?.url || '');
      if (!host || host === 'news.google.com' || seen.has(host)) return;
      seen.add(host);
      const img = document.createElement('img');
      img.className = 'status-favicon';
      img.src = `https://www.google.com/s2/favicons?domain=${encodeURIComponent(host)}&sz=32`;
      img.alt = getSourceDisplayName(src);
      img.onerror = () => img.remove();
      stack.appendChild(img);
    });
    if (stack.children.length > 0) wrap.appendChild(stack);
  }

  const dots = document.createElement('span');
  dots.className = 'status-dots';
  dots.setAttribute('aria-hidden', 'true');
  dots.innerHTML = '<i></i><i></i><i></i>';
  wrap.appendChild(dots);
  return wrap;
}

function isSignedInUser(user) {
  return Boolean(user && user.provider !== 'guest');
}

function getDisplayName() {
  if (profileExtra.name) return profileExtra.name;
  if (isSignedInUser(currentUser)) return currentUser.name || currentUser.email || 'Account';
  return 'Guest';
}

function getUsername() {
  if (profileExtra.username) return profileExtra.username;
  if (isSignedInUser(currentUser) && currentUser.email) {
    return '@' + currentUser.email.split('@')[0].replace(/[^a-zA-Z0-9_]/g, '').toLowerCase();
  }
  return '@guest';
}

function renderAvatarInto(el, user, display) {
  el.innerHTML = '';
  if (user?.photoURL && /^https?:\/\//i.test(user.photoURL)) {
    const img = document.createElement('img');
    img.src = user.photoURL;
    img.alt = display;
    img.referrerPolicy = 'no-referrer';
    img.onerror = () => { el.textContent = display.trim().charAt(0).toUpperCase() || 'A'; };
    el.appendChild(img);
    return;
  }
  el.textContent = display.trim().charAt(0).toUpperCase() || 'A';
}

function updateAccountChrome() {
  const signedIn = isSignedInUser(currentUser);
  sidebarSignInBtn.classList.toggle('is-hidden', signedIn);
  topbarSignInBtn.classList.toggle('is-hidden', signedIn);
  accountRow.classList.toggle('is-hidden', !signedIn);

  // Hide Recents bar, chat search, and all Settings controls when NOT signed in
  recentsSection.classList.toggle('is-hidden', !signedIn);
  sidebarRecentsDivider.classList.toggle('is-hidden', !signedIn);
  toggleSearchBtn.classList.toggle('is-hidden', !signedIn);
  if (!signedIn) sidebarSearchWrap.classList.add('is-hidden');
  topbarSettingsBtn.classList.toggle('is-hidden', !signedIn);
  if (plusSettingsBtn) plusSettingsBtn.classList.toggle('is-hidden', !signedIn);
  if (plusSettingsDivider) plusSettingsDivider.classList.toggle('is-hidden', !signedIn);

  // Lock Create image (Pencil 1) in grey when NOT signed in
  if (menuImagineBtn) {
    menuImagineBtn.classList.toggle('is-locked', !signedIn);
    menuImagineBtn.setAttribute('aria-disabled', String(!signedIn));
    const sub = menuImagineBtn.querySelector('span');
    if (sub) sub.textContent = signedIn ? 'Draw anything with Pencil 1' : '🔒 Sign in required';
  }
  if (tryPencilBtn) {
    tryPencilBtn.textContent = signedIn ? 'Try' : 'Sign in to try';
  }

  const display = getDisplayName();
  const sub = signedIn ? (currentUser.email || '') : 'Not signed in';

  accountName.textContent = display;
  accountEmail.textContent = signedIn ? (currentUser.email || '') : '';
  popoverName.textContent = display;
  popoverEmail.textContent = sub;
  settingsProfileCardName.textContent = display;
  renderAvatarInto(accountAvatar, signedIn ? currentUser : null, display);
  renderAvatarInto(popoverAvatar, signedIn ? currentUser : null, display);
  renderAvatarInto(settingsProfileAvatar, signedIn ? currentUser : null, display);

  accNameValue.textContent = display;
  accUsernameValue.textContent = getUsername();
  accEmailValue.textContent = signedIn ? (currentUser.email || 'Linked') : 'Not signed in';
  secProviderValue.textContent = signedIn
    ? (currentUser.provider === 'google' ? 'Google' : 'Email')
    : 'Guest';
  secAuthBtn.textContent = signedIn ? 'Log out' : 'Sign In';
}

function syncSettingsControls() {
  if (ageRangeSelect) ageRangeSelect.value = settings.ageRange || 'adult';
  if (safeModeToggle) safeModeToggle.checked = settings.safeMode !== false;
  if (quietHoursToggle) quietHoursToggle.checked = Boolean(settings.quietHours);
  if (languageSelect) languageSelect.value = settings.language || 'auto';
  if (sendKeySelect) sendKeySelect.value = settings.sendKey || 'enter';
  if (autoSearchToggle) autoSearchToggle.checked = false;
  if (autoThinkToggle) autoThinkToggle.checked = Boolean(settings.autoThink);
  if (fontSizeSelect) fontSizeSelect.value = settings.fontSize || 'default';
  if (themeSelect) themeSelect.value = settings.theme || 'system';
  if (voiceLangSelect) voiceLangSelect.value = settings.voiceLang || 'en-US';
  if (autoSpeakToggle) autoSpeakToggle.checked = Boolean(settings.autoSpeak);
  if (replyStyleSelect) replyStyleSelect.value = personalization.replyStyle || 'balanced';
  if (emojiModeSelect) emojiModeSelect.value = personalization.emojiMode || 'natural';
  if (customInstructionsInput) customInstructionsInput.value = personalization.customInstructions || '';
  if (memoryEnabledToggle) memoryEnabledToggle.checked = settings.memoryEnabled !== false;
  if (endpointInput) endpointInput.value = settings.endpoint || DEFAULT_SETTINGS.endpoint;
  if (modelNameInput) modelNameInput.value = settings.model || 'auto';
  renderMemoryList();
  renderArchivedList();
}

function openSettingsPage(tab = 'account') {
  if (!isSignedInUser(currentUser)) {
    showToast('Sign in to access Settings');
    return;
  }
  closeAllMenus();
  updateAccountChrome();
  syncSettingsControls();
  if (typeof renderUsagePanel === 'function') renderUsagePanel();
  workspaceView.classList.add('is-hidden');
  settingsView.classList.remove('is-hidden');
  switchSettingsTab(tab);
}

function closeSettingsPage() {
  settingsView.classList.add('is-hidden');
  workspaceView.classList.remove('is-hidden');
  checkServerHealth();
}

function switchSettingsTab(tab) {
  document.querySelectorAll('.settings-nav-item').forEach((btn) => {
    btn.classList.toggle('is-active', btn.getAttribute('data-settings-tab') === tab);
  });
  document.querySelectorAll('.settings-panel').forEach((panel) => {
    panel.classList.toggle('is-hidden', panel.getAttribute('data-panel') !== tab);
  });
  if (settingsSidebar) settingsSidebar.classList.remove('is-open');
  if (settingsDrawerBackdrop) settingsDrawerBackdrop.classList.add('is-hidden');
}

if (settingsMenuToggleBtn && settingsSidebar) {
  settingsMenuToggleBtn.addEventListener('click', () => {
    const willOpen = !settingsSidebar.classList.contains('is-open');
    settingsSidebar.classList.toggle('is-open', willOpen);
    if (settingsDrawerBackdrop) settingsDrawerBackdrop.classList.toggle('is-hidden', !willOpen);
  });
}
if (settingsDrawerBackdrop && settingsSidebar) {
  settingsDrawerBackdrop.addEventListener('click', () => {
    settingsSidebar.classList.remove('is-open');
    settingsDrawerBackdrop.classList.add('is-hidden');
  });
}

function openAuthScreen() {
  closeAllMenus();
  settingsView.classList.add('is-hidden');
  workspaceView.classList.add('is-hidden');
  authView.classList.remove('is-hidden');
  authFeedback.textContent = '';
}

function enterWorkspace(user, options = {}) {
  const wasSignedIn = isSignedInUser(currentUser);
  const nowSignedIn = isSignedInUser(user);
  currentUser = user;
  saveJSON(STORAGE_KEYS.session, currentUser);
  if (nowSignedIn) saveLastAccount(currentUser);

  if (options.showSplash) {
    playSplashScreen(3500);
  }

  if (nowSignedIn && !wasSignedIn) {
    chats = loadJSON(STORAGE_KEYS.chats, []);
    activeChatId = chats.find((c) => !c.archived)?.id || null;
  } else if (!nowSignedIn) {
    // Guest sessions start completely fresh in memory only (never saved, never shown in bar)
    chats = [];
    activeChatId = null;
    searchQuery = '';
  }

  if (!activeChatId) createNewChat();
  if (landingView) landingView.classList.add('is-hidden');
  authView.classList.add('is-hidden');
  settingsView.classList.add('is-hidden');
  workspaceView.classList.remove('is-hidden');
  if (!nowSignedIn) enforceGuestExpiry();
  applyAppearance();
  updateAccountChrome();
  updateThinkingButton();
  updateSearchButton();
  renderHistory();
  renderMessages();
  checkServerHealth();
  showWelcomeExperience(user);
}

async function logOut() {
  if (activeAbortController) activeAbortController.abort();
  closeAllMenus();
  const wasFirebase = isSignedInUser(currentUser);
  if (wasFirebase) saveLastAccount(currentUser);
  currentUser = null;
  chats = [];
  activeChatId = null;
  searchQuery = '';
  localStorage.removeItem(STORAGE_KEYS.session);
  authFeedback.classList.remove('is-success');
  authFeedback.textContent = '';
  updateAccountChrome();
  renderLastAccountCard();
  settingsView.classList.add('is-hidden');
  workspaceView.classList.add('is-hidden');
  authView.classList.remove('is-hidden');
  if (wasFirebase && window.AnipathiAuth?.signOut) {
    try { await window.AnipathiAuth.signOut(); } catch {}
  }
}

function updateThinkingButton() {
  const on = Boolean(settings.enableThinking);
  thinkingToggleBtn.classList.toggle('is-on', on);
  thinkingToggleBtn.setAttribute('aria-pressed', String(on));
}

function updateSearchButton() {
  const tick = document.getElementById('menuSearchCheck');
  if (tick) tick.classList.toggle('is-hidden', !webSearchEnabled);
  if (menuSearchToggleBtn) {
    menuSearchToggleBtn.classList.toggle('is-selected', webSearchEnabled);
    menuSearchToggleBtn.setAttribute('aria-pressed', String(webSearchEnabled));
  }
  if (menuSearchLabel) {
    menuSearchLabel.textContent = 'Web search';
  }
  if (searchToggleBtn) {
    searchToggleBtn.classList.add('is-hidden');
    searchToggleBtn.classList.toggle('is-active', webSearchEnabled);
    searchToggleBtn.setAttribute('aria-pressed', String(webSearchEnabled));
  }
}

function setAuthTab(mode) {
  authMode = mode;
  authFeedback.textContent = '';
  const isSignup = mode === 'signup';
  tabSignup.classList.toggle('is-active', isSignup);
  tabSignup.setAttribute('aria-selected', String(isSignup));
  tabLogin.classList.toggle('is-active', !isSignup);
  tabLogin.setAttribute('aria-selected', String(!isSignup));
  if (authPassword) {
    authPassword.placeholder = isSignup
      ? 'Create account password (min. 6 characters)'
      : 'Account password';
    authPassword.setAttribute('autocomplete', isSignup ? 'new-password' : 'current-password');
  }
}

function createNewChat() {
  const existingEmpty = chats.find((c) => !c.archived && (!c.messages || c.messages.length === 0));
  if (existingEmpty) {
    activeChatId = existingEmpty.id;
  } else {
    const chat = { id: `chat_${Date.now()}`, title: 'New chat', pinned: false, locked: false, archived: false, messages: [] };
    chats.unshift(chat);
    activeChatId = chat.id;
  }
  pendingImages = [];
  renderImagePreviews();
  saveJSON(STORAGE_KEYS.chats, chats);
  renderHistory();
  renderMessages();
  promptInput.focus();
}

function getChatById(id) {
  return chats.find((c) => c.id === id) || null;
}

function getActiveChat() {
  const found = getChatById(activeChatId);
  if (found && !found.archived) return found;
  return chats.find((c) => !c.archived) || null;
}

function closeAllMenus() {
  openMenuChatId = null;
  chatContextMenu.classList.add('is-hidden');
  accountPopover.classList.add('is-hidden');
  accountMenuBtn.setAttribute('aria-expanded', 'false');
  if (themeSubmenu) themeSubmenu.classList.add('is-hidden');
  if (menuThemeBtn) menuThemeBtn.setAttribute('aria-expanded', 'false');
  if (plusPopover) plusPopover.classList.add('is-hidden');
  if (plusMenuBtn) plusMenuBtn.setAttribute('aria-expanded', 'false');
  document.querySelectorAll('.history-row.is-menu-open').forEach((el) => el.classList.remove('is-menu-open'));
}

function openChatContextMenu(chatId, anchorEl, rowEl) {
  const wasSame = openMenuChatId === chatId && !chatContextMenu.classList.contains('is-hidden');
  closeAllMenus();
  if (wasSame) return;
  const chat = getChatById(chatId);
  if (!chat) return;
  openMenuChatId = chatId;
  rowEl.classList.add('is-menu-open');
  ctxPinLabel.textContent = chat.pinned ? 'Unpin' : 'Pin';
  ctxLockLabel.textContent = chat.locked ? 'Unlock' : 'Lock';
  ctxArchiveLabel.textContent = chat.archived ? 'Unarchive' : 'Archive';
  chatContextMenu.classList.remove('is-hidden');
  const rect = anchorEl.getBoundingClientRect();
  const menuW = 215;
  const menuH = chatContextMenu.offsetHeight || 280;
  let left = rect.right + 6;
  if (left + menuW > window.innerWidth - 10) left = Math.max(10, rect.left - menuW - 6);
  let top = rect.top;
  if (top + menuH > window.innerHeight - 10) top = Math.max(10, window.innerHeight - menuH - 10);
  chatContextMenu.style.left = `${left}px`;
  chatContextMenu.style.top = `${top}px`;
}

function verifyPinIfNeeded(actionLabel) {
  if (!settings.accountPin) return true;
  const entered = window.prompt(`Enter your Account PIN to ${actionLabel}:`);
  if (entered === null) return false;
  if (entered !== settings.accountPin) {
    showToast('Incorrect PIN');
    return false;
  }
  return true;
}

function togglePinChat(chatId) {
  const chat = getChatById(chatId);
  if (!chat) return;
  chat.pinned = !chat.pinned;
  saveJSON(STORAGE_KEYS.chats, chats);
  renderHistory();
  showToast(chat.pinned ? 'Chat pinned' : 'Chat unpinned');
}

function renameChat(chatId) {
  const chat = getChatById(chatId);
  if (!chat) return;
  const next = window.prompt('Rename chat:', chat.title || 'New chat');
  if (next === null) return;
  const clean = next.trim().slice(0, 80);
  if (!clean) return;
  chat.title = clean;
  saveJSON(STORAGE_KEYS.chats, chats);
  renderHistory();
  if (activeChatId === chatId) activeChatTitle.textContent = clean;
}

function shareChatText(chatId) {
  const chat = getChatById(chatId);
  if (!chat) return;
  const transcript = (chat.messages || [])
    .map((m) => `${m.role === 'user' ? 'You' : 'Anipathi'}: ${m.content}`)
    .join('\n\n');
  navigator.clipboard?.writeText(transcript || chat.title || 'Anipathi chat');
  showToast('Chat copied to clipboard');
}

function copyChatLink(chatId) {
  const url = `${window.location.origin}${window.location.pathname}#chat=${encodeURIComponent(chatId)}`;
  navigator.clipboard?.writeText(url);
  showToast('Link copied');
}

function toggleLockChat(chatId) {
  const chat = getChatById(chatId);
  if (!chat) return;
  if (chat.locked && !verifyPinIfNeeded('unlock this chat')) return;
  chat.locked = !chat.locked;
  saveJSON(STORAGE_KEYS.chats, chats);
  renderHistory();
  showToast(chat.locked ? 'Chat locked' : 'Chat unlocked');
}

function archiveChat(chatId) {
  const chat = getChatById(chatId);
  if (!chat) return;
  chat.archived = !chat.archived;
  if (chat.archived && activeChatId === chatId) {
    activeChatId = chats.find((c) => !c.archived)?.id || null;
  }
  saveJSON(STORAGE_KEYS.chats, chats);
  renderHistory();
  renderMessages();
  showToast(chat.archived ? 'Chat archived' : 'Chat restored');
}

function deleteChat(chatId) {
  const chat = getChatById(chatId);
  if (!chat) return;
  if (chat.locked) {
    if (!verifyPinIfNeeded('delete this locked chat')) return;
    if (!window.confirm('This chat is locked. Delete it anyway?')) return;
  }
  chats = chats.filter((c) => c.id !== chatId);
  if (activeChatId === chatId) activeChatId = chats.find((c) => !c.archived)?.id || null;
  saveJSON(STORAGE_KEYS.chats, chats);
  renderHistory();
  renderMessages();
  showToast('Chat deleted');
}

function renderArchivedList() {
  archivedList.innerHTML = '';
  const archived = chats.filter((c) => c.archived);
  if (!archived.length) {
    const empty = document.createElement('p');
    empty.className = 'gallery-empty';
    empty.textContent = 'No archived chats yet.';
    archivedList.appendChild(empty);
    return;
  }
  archived.forEach((chat) => {
    const row = document.createElement('div');
    row.className = 'archived-row';
    const title = document.createElement('span');
    title.className = 'archived-title';
    title.textContent = chat.title || 'Untitled chat';
    const actions = document.createElement('div');
    actions.className = 'archived-actions';
    const restoreBtn = document.createElement('button');
    restoreBtn.type = 'button';
    restoreBtn.className = 'mini-ghost-btn';
    restoreBtn.textContent = 'Restore';
    restoreBtn.addEventListener('click', () => {
      chat.archived = false;
      activeChatId = chat.id;
      saveJSON(STORAGE_KEYS.chats, chats);
      renderArchivedList();
      renderHistory();
      renderMessages();
    });
    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'mini-ghost-btn';
    delBtn.textContent = 'Delete';
    delBtn.addEventListener('click', () => {
      chats = chats.filter((c) => c.id !== chat.id);
      saveJSON(STORAGE_KEYS.chats, chats);
      renderArchivedList();
      renderHistory();
    });
    actions.appendChild(restoreBtn);
    actions.appendChild(delBtn);
    row.appendChild(title);
    row.appendChild(actions);
    archivedList.appendChild(row);
  });
}

function renderMemoryList() {
  memoryList.innerHTML = '';
  if (!memories.length) {
    const empty = document.createElement('p');
    empty.className = 'gallery-empty';
    empty.textContent = 'No saved memories yet.';
    memoryList.appendChild(empty);
    return;
  }
  memories.forEach((mem) => {
    const row = document.createElement('div');
    row.className = 'archived-row';
    const text = document.createElement('span');
    text.className = 'archived-title';
    text.textContent = mem.note;
    text.title = mem.note;
    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'mini-ghost-btn';
    delBtn.textContent = 'Delete';
    delBtn.addEventListener('click', () => {
      memories = memories.filter((m) => m.id !== mem.id);
      saveJSON(STORAGE_KEYS.memories, memories);
      renderMemoryList();
    });
    row.appendChild(text);
    row.appendChild(delBtn);
    memoryList.appendChild(row);
  });
}

function renderHistory() {
  historyList.innerHTML = '';
  if (!isSignedInUser(currentUser)) return;
  const q = searchQuery.trim().toLowerCase();
  const visibleChats = chats
    .filter((c) => !c.archived)
    .filter((c) => !q || (c.title || '').toLowerCase().includes(q))
    .sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)));

  visibleChats.forEach((chat) => {
    const row = document.createElement('div');
    row.className = `history-row ${chat.id === activeChatId ? 'is-active' : ''}`;
    const selectBtn = document.createElement('button');
    selectBtn.type = 'button';
    selectBtn.className = 'history-select';
    selectBtn.addEventListener('click', () => {
      closeAllMenus();
      if (chat.locked && !verifyPinIfNeeded('open this locked chat')) return;
      activeChatId = chat.id;
      renderHistory();
      renderMessages();
    });
    if (chat.pinned) {
      const pinBadge = document.createElement('span');
      pinBadge.className = 'history-flag-icon';
      pinBadge.innerHTML = '<svg viewBox="0 0 24 24" width="12" height="12" fill="currentColor"><path d="M16 3H8v2h1v5l-2 2v2h4v6l1 1 1-1v-6h4v-2l-2-2V5h1V3z"/></svg>';
      selectBtn.appendChild(pinBadge);
    }
    if (chat.locked) {
      const lockBadge = document.createElement('span');
      lockBadge.className = 'history-flag-icon';
      lockBadge.innerHTML = '<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.2"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>';
      selectBtn.appendChild(lockBadge);
    }
    const label = document.createElement('span');
    label.style.overflow = 'hidden';
    label.style.textOverflow = 'ellipsis';
    label.textContent = chat.title || 'New chat';
    selectBtn.appendChild(label);

    const actions = document.createElement('div');
    actions.className = 'history-row-actions';
    const pinBtn = document.createElement('button');
    pinBtn.type = 'button';
    pinBtn.className = `history-action-btn ${chat.pinned ? 'is-pinned' : ''}`;
    pinBtn.title = chat.pinned ? 'Unpin' : 'Pin';
    pinBtn.innerHTML = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.9"><line x1="12" y1="17" x2="12" y2="22"></line><path d="M5 17h14v-1.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V6h1a2 2 0 0 0 0-4H8a2 2 0 0 0 0 4h1v4.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24Z"></path></svg>';
    pinBtn.addEventListener('click', (e) => { e.stopPropagation(); togglePinChat(chat.id); });
    const moreBtn = document.createElement('button');
    moreBtn.type = 'button';
    moreBtn.className = 'history-action-btn';
    moreBtn.title = 'More';
    moreBtn.innerHTML = '<svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor"><circle cx="5" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="19" cy="12" r="1.8"/></svg>';
    moreBtn.addEventListener('click', (e) => { e.stopPropagation(); openChatContextMenu(chat.id, moreBtn, row); });
    actions.appendChild(pinBtn);
    actions.appendChild(moreBtn);
    row.appendChild(selectBtn);
    row.appendChild(actions);
    historyList.appendChild(row);
  });
}

function openLightbox(src) {
  lightboxImg.src = src;
  imageLightbox.showModal();
}

const ICONS = {
  copy: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>',
  check: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>',
  listen: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>',
  stopAudio: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.9"><rect x="6" y="6" width="12" height="12" rx="2"/></svg>',
  regenerate: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-2.64-6.36"/><polyline points="21 3 21 9 15 9"/></svg>',
  polish: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><path d="M20.24 12.24a6 6 0 0 0-8.49-8.49L5 10.5V19h8.5z"/><line x1="16" y1="8" x2="2" y2="22"/><line x1="17.5" y1="15" x2="9" y2="15"/></svg>'
};

let selectedWriteAction = 'rewrite';

function stripMarkdownForSpeech(raw) {
  return String(raw || '')
    .replace(/```[\s\S]*?```/g, ' Code block omitted. ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/https?:\/\/\S+/g, '')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/[*_~>#]+/g, '')
    .replace(/^\s*[-•]\s+/gm, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 3500);
}

function pickBestVoice(lang) {
  if (!('speechSynthesis' in window)) return null;
  const voices = window.speechSynthesis.getVoices() || [];
  if (!voices.length) return null;
  const prefix = String(lang || 'en-US').toLowerCase().split('-')[0];
  const matching = voices.filter((v) => String(v.lang || '').toLowerCase().startsWith(prefix));
  const pool = matching.length ? matching : voices;
  return (
    pool.find((v) => /natural|neural|aria|jenny|guy|samantha|google.*us|google.*uk|enhanced/i.test(v.name)) ||
    pool.find((v) => /google|microsoft/i.test(v.name)) ||
    pool[0]
  );
}

function speakText(text, btn, options = {}) {
  if (!('speechSynthesis' in window)) {
    if (options.onDone) options.onDone();
    return;
  }
  if (!options.force && window.speechSynthesis.speaking) {
    window.speechSynthesis.cancel();
    if (btn) { btn.innerHTML = ICONS.listen; btn.setAttribute('data-tooltip', 'Listen'); btn.setAttribute('aria-label', 'Listen'); }
    return;
  }
  window.speechSynthesis.cancel();
  const clean = stripMarkdownForSpeech(text);
  if (!clean) {
    if (options.onDone) options.onDone();
    return;
  }
  const utterance = new SpeechSynthesisUtterance(clean);
  utterance.lang = settings.voiceLang || 'en-US';
  utterance.rate = 1.02;
  const bestVoice = pickBestVoice(utterance.lang);
  if (bestVoice) utterance.voice = bestVoice;
  const finish = () => {
    if (btn) { btn.innerHTML = ICONS.listen; btn.setAttribute('data-tooltip', 'Listen'); btn.setAttribute('aria-label', 'Listen'); }
    if (options.onDone) options.onDone();
  };
  utterance.onend = finish;
  utterance.onerror = finish;
  if (btn) { btn.innerHTML = ICONS.stopAudio; btn.setAttribute('data-tooltip', 'Stop audio'); btn.setAttribute('aria-label', 'Stop audio'); }
  window.speechSynthesis.speak(utterance);
}

function createAssistantActions(contentText, includeRegenerate) {
  const actions = document.createElement('div');
  actions.className = 'message-actions';
  const copyBtn = document.createElement('button');
  copyBtn.type = 'button';
  copyBtn.className = 'msg-icon-btn';
  copyBtn.setAttribute('data-tooltip', 'Copy');
  copyBtn.setAttribute('aria-label', 'Copy');
  copyBtn.innerHTML = ICONS.copy;
  copyBtn.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(contentText);
      copyBtn.innerHTML = ICONS.check;
      copyBtn.setAttribute('data-tooltip', 'Copied');
      setTimeout(() => { copyBtn.innerHTML = ICONS.copy; copyBtn.setAttribute('data-tooltip', 'Copy'); }, 1200);
    } catch { showToast('Copy failed'); }
  });
  actions.appendChild(copyBtn);

  if ('speechSynthesis' in window) {
    const speakBtn = document.createElement('button');
    speakBtn.type = 'button';
    speakBtn.className = 'msg-icon-btn';
    speakBtn.setAttribute('data-tooltip', 'Listen');
    speakBtn.setAttribute('aria-label', 'Listen');
    speakBtn.innerHTML = ICONS.listen;
    speakBtn.addEventListener('click', () => speakText(contentText, speakBtn));
    actions.appendChild(speakBtn);
  }
  if (includeRegenerate) {
    const regenBtn = document.createElement('button');
    regenBtn.type = 'button';
    regenBtn.className = 'msg-icon-btn';
    regenBtn.setAttribute('data-tooltip', 'Regenerate');
    regenBtn.setAttribute('aria-label', 'Regenerate');
    regenBtn.innerHTML = ICONS.regenerate;
    regenBtn.addEventListener('click', regenerateLastReply);
    actions.appendChild(regenBtn);
  }
  return actions;
}

function getSourceHost(rawUrl) {
  try { return new URL(rawUrl).hostname.replace(/^www\./i, ''); } catch { return ''; }
}

function getSourceDisplayName(src) {
  if (src?.site) return String(src.site).trim();
  const host = getSourceHost(src?.siteUrl || src?.url || '');
  if (host) {
    const base = host.split('.')[0] || host;
    return base.charAt(0).toUpperCase() + base.slice(1);
  }
  return String(src?.title || 'Source').slice(0, 22);
}

function renderSourcesElement(sources) {
  if (!Array.isArray(sources) || sources.length === 0) return null;
  const row = document.createElement('div');
  row.className = 'sources-row';

  const label = document.createElement('span');
  label.className = 'sources-label';
  label.textContent = 'Sources';
  row.appendChild(label);

  const seenSites = new Set();
  sources.forEach((src) => {
    if (!src?.url) return;
    const siteName = getSourceDisplayName(src);
    const key = siteName.toLowerCase();
    if (seenSites.has(key)) return;
    seenSites.add(key);

    const link = document.createElement('a');
    link.className = 'source-chip';
    link.href = src.url;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.title = src.title || src.snippet || src.url;

    const host = getSourceHost(src.siteUrl || src.url);
    if (host && host !== 'news.google.com') {
      const icon = document.createElement('img');
      icon.className = 'source-favicon';
      icon.src = `https://www.google.com/s2/favicons?domain=${encodeURIComponent(host)}&sz=32`;
      icon.alt = '';
      icon.loading = 'lazy';
      icon.onerror = () => icon.remove();
      link.appendChild(icon);
    }

    const nameEl = document.createElement('span');
    nameEl.className = 'source-name';
    nameEl.textContent = siteName;
    link.appendChild(nameEl);
    row.appendChild(link);
  });
  return row.children.length > 1 ? row : null;
}

function appendThoughtPanel(bubble, thoughtText) {
  if (!thoughtText) return;
  const details = document.createElement('details');
  details.className = 'thought-panel';
  const summary = document.createElement('summary');
  summary.textContent = 'Thought';
  const body = document.createElement('div');
  body.className = 'thought-content';
  body.textContent = thoughtText;
  details.appendChild(summary);
  details.appendChild(body);
  bubble.appendChild(details);
}

function pickEmptyGreeting() {
  if (!emptyGreeting) return;
  const signedIn = isSignedInUser(currentUser);
  const firstName = signedIn ? String(getDisplayName()).trim().split(/\s+/)[0] : '';
  const pool = [...EMPTY_GREETINGS];
  if (firstName && firstName !== 'Guest' && firstName !== 'Account') {
    pool.push(`Good to see you, ${firstName}.`, `Ready when you are, ${firstName}.`);
  }
  let idx = Math.floor(Math.random() * pool.length);
  if (pool.length > 1 && idx === lastGreetingIndex) {
    idx = (idx + 1) % pool.length;
  }
  lastGreetingIndex = idx;
  emptyGreeting.textContent = pool[idx];
}

function renderMessages() {
  const chat = getActiveChat();
  const fallbackTitle = 'Anipathi';
  activeChatTitle.textContent = (!chat || !chat.messages?.length || chat.title === 'New chat')
    ? fallbackTitle
    : (chat.title || fallbackTitle);
  Array.from(messagesList.children).forEach((child) => { if (child !== emptyState) child.remove(); });
  const isEmpty = !chat || !chat.messages || chat.messages.length === 0;
  chatShell.classList.toggle('is-empty', isEmpty);
  if (isEmpty) {
    pickEmptyGreeting();
    emptyState.classList.remove('is-hidden');
    return;
  }
  emptyState.classList.add('is-hidden');
  chat.messages.forEach((msg, index) => {
    appendMessageRow(msg.role, msg.content, {
      images: msg.images || [],
      thought: msg.thought || '',
      sources: msg.sources || [],
      showActions: msg.role === 'assistant',
      showRegenerate: msg.role === 'assistant' && index === chat.messages.length - 1
    });
  });
  messagesList.scrollTop = messagesList.scrollHeight;
}

function buildGeneratedImageCard(src, altText) {
  const card = document.createElement('div');
  card.className = 'generated-image-card';

  const frame = document.createElement('div');
  frame.className = 'generated-image-frame';

  const img = document.createElement('img');
  img.src = src;
  img.alt = altText || 'Created with Pencil 1';
  img.className = 'generated-image-img';
  img.addEventListener('click', () => openLightbox(src));
  frame.appendChild(img);

  const wm = document.createElement('img');
  wm.src = './anipathi-favicon.png';
  wm.alt = '';
  wm.className = 'generated-image-watermark';
  wm.setAttribute('aria-hidden', 'true');
  frame.appendChild(wm);

  const actRow = document.createElement('div');
  actRow.className = 'generated-image-actions';
  const brandTag = document.createElement('span');
  brandTag.className = 'generated-image-brand';
  brandTag.innerHTML = '<img src="./anipathi-favicon.png" alt="" /> Created with <strong>Pencil 1</strong>';

  const dlBtn = document.createElement('button');
  dlBtn.type = 'button';
  dlBtn.className = 'mini-ghost-btn';
  dlBtn.textContent = 'Download';
  dlBtn.addEventListener('click', async () => {
    try {
      const baseImg = new Image();
      baseImg.crossOrigin = 'anonymous';
      await new Promise((res, rej) => { baseImg.onload = res; baseImg.onerror = rej; baseImg.src = src; });
      const canvas = document.createElement('canvas');
      canvas.width = baseImg.naturalWidth || 768;
      canvas.height = baseImg.naturalHeight || 768;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(baseImg, 0, 0, canvas.width, canvas.height);

      const logo = new Image();
      await new Promise((res, rej) => { logo.onload = res; logo.onerror = rej; logo.src = './anipathi-favicon.png'; });
      const size = Math.max(28, Math.round(canvas.width * 0.065));
      const pad = Math.round(size * 0.45);
      ctx.globalAlpha = 0.45;
      ctx.drawImage(logo, canvas.width - size - pad, canvas.height - size - pad, size, size);
      ctx.globalAlpha = 1;

      const a = document.createElement('a');
      a.href = canvas.toDataURL('image/png');
      a.download = 'anipathi-pencil1.png';
      a.click();
    } catch {
      const a = document.createElement('a');
      a.href = src;
      a.target = '_blank';
      a.download = 'anipathi-pencil1.png';
      a.click();
    }
  });

  actRow.appendChild(brandTag);
  actRow.appendChild(dlBtn);
  card.appendChild(frame);
  card.appendChild(actRow);
  return card;
}

function appendMessageRow(role, content, options = {}) {
  emptyState.classList.add('is-hidden');
  chatShell.classList.remove('is-empty');
  const row = document.createElement('div');
  row.className = `message-row message-row--${role}`;
  if (role === 'user' && Array.isArray(options.images) && options.images.length > 0) {
    const imgGrid = document.createElement('div');
    imgGrid.className = 'message-images';
    options.images.forEach((src) => {
      const img = document.createElement('img');
      img.src = src;
      img.alt = 'Attached image';
      img.className = 'message-image-thumb';
      img.addEventListener('click', () => openLightbox(src));
      imgGrid.appendChild(img);
    });
    row.appendChild(imgGrid);
  }
  const bubble = document.createElement('div');
  bubble.className = 'message-bubble';
  if (role === 'user') {
    bubble.textContent = content;
  } else if (Array.isArray(options.images) && options.images.length > 0) {
    options.images.forEach((src) => {
      bubble.appendChild(buildGeneratedImageCard(src, content));
    });
  } else {
    appendThoughtPanel(bubble, options.thought);
    const answerEl = document.createElement('div');
    answerEl.innerHTML = formatAssistantHtml(content);
    bubble.appendChild(answerEl);
    const sourcesEl = renderSourcesElement(options.sources);
    if (sourcesEl) bubble.appendChild(sourcesEl);
  }
  row.appendChild(bubble);
  if (role === 'assistant' && options.showActions && content) {
    row.appendChild(createAssistantActions(content, Boolean(options.showRegenerate)));
  }
  messagesList.appendChild(row);
  messagesList.scrollTop = messagesList.scrollHeight;
  return { row, bubble };
}

function setGeneratingState(state) {
  isGenerating = state;
  sendBtn.classList.toggle('is-hidden', state);
  stopBtn.classList.toggle('is-hidden', !state);
  if (plusMenuBtn) plusMenuBtn.disabled = state;
}

function autoResizePrompt() {
  promptInput.style.height = 'auto';
  promptInput.style.height = Math.min(promptInput.scrollHeight, 160) + 'px';
}

function compressImageFile(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read image.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file.'));
      img.onload = () => {
        // 672px JPEG keeps details sharp while cutting vision tokens for fast 3-8s analysis
        const maxDim = 672;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          const ratio = Math.min(maxDim / width, maxDim / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        canvas.getContext('2d').drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', 0.78));
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

async function addImageFiles(fileList) {
  const all = Array.from(fileList || []);
  const images = all.filter((f) => f.type.startsWith('image/'));
  const textFiles = all.filter((f) => /\.(txt|md|csv|json)$/i.test(f.name || '') || f.type.startsWith('text/'));
  for (const file of images) {
    if (pendingImages.length >= 4) break;
    try { pendingImages.push(await compressImageFile(file)); } catch {}
  }
  for (const file of textFiles.slice(0, 3)) {
    try {
      const content = (await file.text()).slice(0, 12000);
      const header = `\n[File: ${file.name}]\n${content}\n`;
      promptInput.value = (promptInput.value ? promptInput.value.trimEnd() + '\n' : '') + header.trimStart();
      autoResizePrompt();
      showToast(`Added ${file.name}`);
    } catch {}
  }
  renderImagePreviews();
  promptInput.focus();
}

function renderImagePreviews() {
  if (!imagePreviewStrip) return;
  imagePreviewStrip.innerHTML = '';
  if (!pendingImages.length) { imagePreviewStrip.classList.add('is-hidden'); return; }
  imagePreviewStrip.classList.remove('is-hidden');
  pendingImages.forEach((src, index) => {
    const item = document.createElement('div');
    item.className = 'preview-item';
    const img = document.createElement('img');
    img.src = src;
    img.alt = `Selected image ${index + 1}`;
    img.addEventListener('click', () => openLightbox(src));
    const removeBtn = document.createElement('button');
    removeBtn.type = 'button';
    removeBtn.className = 'preview-remove-btn';
    removeBtn.textContent = '×';
    removeBtn.addEventListener('click', () => { pendingImages.splice(index, 1); renderImagePreviews(); });
    item.appendChild(img);
    item.appendChild(removeBtn);
    imagePreviewStrip.appendChild(item);
  });
}

function buildApiMessages(history, searchResults = [], searchWasRun = false) {
  const systemParts = [BASE_SYSTEM_PROMPT];
  systemParts.push(STYLE_PROMPTS[personalization.replyStyle] || STYLE_PROMPTS.balanced);
  systemParts.push(EMOJI_PROMPTS[personalization.emojiMode] || EMOJI_PROMPTS.natural);

  if (settings.language && settings.language !== 'auto') {
    systemParts.push(`Respond in ${settings.language}.`);
  } else {
    systemParts.push("Match the language of the user's latest message.");
  }

  if (settings.safeMode !== false) {
    systemParts.push('Keep responses safe, respectful, and age-appropriate.');
  }

  if (personalization.customInstructions?.trim()) {
    systemParts.push(`User preferences:\n${personalization.customInstructions.trim()}`);
  }

  if (settings.memoryEnabled !== false && memories.length > 0) {
    const memLines = memories.slice(0, 20).map((m) => `- ${m.note}`).join('\n');
    systemParts.push(`Saved memories about the user:\n${memLines}`);
  }

  let searchContextBlock = '';
  if (Array.isArray(searchResults) && searchResults.length > 0) {
    const hits = searchResults
      .slice(0, 5)
      .map((r, i) => `[${i + 1}] ${r.title || 'Source'}\n${r.snippet || ''}`)
      .join('\n\n');
    searchContextBlock =
      `[LIVE WEB SEARCH RESULTS — Web search IS ALREADY ON. Answer directly from these results using exact facts/numbers/dates. Do NOT tell the user to turn on Web Search and do NOT mention cutoff dates.]\n${hits}\n\n---\nUser question: `;
  } else if (searchWasRun) {
    searchContextBlock =
      '[NOTE: Web search IS ON, but returned no matching results. Be honest if you do not have the exact latest figure, and do NOT tell the user to turn on Web Search or mention cutoff dates.]\n\nUser question: ';
  }

  const messages = [{ role: 'system', content: systemParts.join('\n\n') }];

  // Rotating diverse few-shot example so replies vary emojis and use rich formatting
  const emojiMode = personalization.emojiMode || 'natural';
  if (emojiMode !== 'off') {
    const ex = FORMATTING_EXAMPLES[formattingExampleIdx % FORMATTING_EXAMPLES.length];
    formattingExampleIdx++;
    messages.push(
      { role: 'user', content: ex.user },
      { role: 'assistant', content: ex.assistant }
    );
  }

  // Attach raw images and live web search results directly to the latest user turn
  const recent = history.slice(-6);
  const lastUserIdx = recent.reduce((idx, m, i) => (m.role === 'user' ? i : idx), -1);
  for (let i = 0; i < recent.length; i++) {
    const msg = recent[i];
    const isLatestUser = i === lastUserIdx && msg.role === 'user';
    const userText = isLatestUser
      ? `${searchContextBlock}${String(msg.content || (msg.images?.length ? 'Analyze this image carefully and clearly.' : ''))}`
      : String(msg.content || '');
    if (isLatestUser && Array.isArray(msg.images) && msg.images.length > 0) {
      messages.push({
        role: 'user',
        content: [
          { type: 'text', text: userText },
          ...msg.images.map((url) => ({ type: 'image_url', image_url: { url } }))
        ]
      });
    } else {
      messages.push({ role: msg.role, content: userText });
    }
  }
  return messages;
}

async function runWebSearch(query, signal) {
  try {
    const res = await fetch(apiUrl('/api/search'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query }),
      signal
    });
    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data.results) ? data.results : [];
  } catch {
    return [];
  }
}

async function generateAssistantReply(chat, { useSearch, searchText, hasImages }) {
  const { row, bubble } = appendMessageRow('assistant', '');
  const showStatus = (label, foundSources = searchResults) => {
    bubble.innerHTML = '';
    bubble.appendChild(createStatusIndicator(label, foundSources));
    messagesList.scrollTop = messagesList.scrollHeight;
  };

  setGeneratingState(true);
  activeAbortController = new AbortController();
  const signal = activeAbortController.signal;

  let searchResults = [];
  let rawCollected = '';
  let reasoningCollected = '';
  const lastUserMsg = [...(chat.messages || [])].reverse().find((m) => m.role === 'user');
  const promptForThink = lastUserMsg?.content || searchText || '';
  const needsLongThinking = isComplexPrompt(promptForThink);
  // Only enable deep thinking for genuinely long/complex answers (never waste time on short chat!)
  const shouldThink =
    (Boolean(settings.enableThinking) && needsLongThinking) ||
    (Boolean(settings.autoThink) && needsLongThinking);

  try {
    if (useSearch && searchText) {
      showStatus('Searching', []);
      searchResults = await runWebSearch(searchText, signal);
    }
    if (signal.aborted) throw new DOMException('Aborted', 'AbortError');
    if (searchResults.length > 0) {
      showStatus('Searching', searchResults);
    } else {
      showStatus(hasImages ? 'Analyzing' : (shouldThink ? 'Thinking' : ''), []);
    }

    const requestPayload = JSON.stringify({
      endpoint: settings.endpoint,
      model: settings.model || 'auto',
      enableThinking: shouldThink,
      useSearch: Boolean(useSearch),
      stream: true,
      messages: buildApiMessages(chat.messages, searchResults, useSearch)
    });

    let response;
    const ownerHeaders = await getOwnerAuthHeaders();
    try {
      response = await fetch(apiUrl('/api/chat'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...ownerHeaders },
        signal,
        body: requestPayload
      });
    } catch (netErr) {
      if (netErr?.name === 'AbortError') throw netErr;
      // Render free tier sleeps after inactivity — wake it up and retry automatically!
      showStatus('Waking up', []);
      await fetch(apiUrl('/api/health'), { signal }).catch(() => {});
      await new Promise((r) => setTimeout(r, 1800));
      if (signal.aborted) throw new DOMException('Aborted', 'AbortError');
      response = await fetch(apiUrl('/api/chat'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...ownerHeaders },
        signal,
        body: requestPayload
      });
    }

    if (!response.ok) {
      const errData = await response.json().catch(() => ({}));
      if (response.status === 429 || errData?.code === 'LIMIT_REACHED') {
        showLimitPopup(errData?.limitType || 'daily');
      }
      throw new Error(errData.error || `Request failed (${response.status})`);
    }

    // Show clean percentage-only reminder after 50% of today's limit is used
    const qLimit = Number(response.headers.get('X-RateLimit-Limit') || 0);
    const qUsed = Number(response.headers.get('X-RateLimit-Used') || 0);
    const qRem = Number(response.headers.get('X-RateLimit-Remaining') || 0);
    if (qLimit > 0 && qUsed >= Math.ceil(qLimit * 0.5)) {
      const pctLeft = Math.max(0, Math.round((qRem / qLimit) * 100));
      showToast(`${pctLeft}% of today's limit left`);
    }
    recordUsageEvent('msg');

    const contentType = response.headers.get('content-type') || '';
    if (contentType.includes('text/event-stream') && response.body) {
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';
        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed.startsWith('data:')) continue;
          const data = trimmed.slice(5).trim();
          if (!data || data === '[DONE]') continue;
          try {
            const parsed = JSON.parse(data);
            const deltaObj = parsed.choices?.[0]?.delta || {};
            if (deltaObj.reasoning_content) reasoningCollected += deltaObj.reasoning_content;
            if (deltaObj.content) rawCollected += deltaObj.content;
            const { visible, insideThink } = splitThinking(rawCollected, reasoningCollected);
            if (!visible) {
              if (insideThink || reasoningCollected) showStatus('Thinking');
              else if (searchResults.length > 0) showStatus('Searching', searchResults);
              else showStatus(hasImages ? 'Analyzing' : (shouldThink ? 'Thinking' : ''));
            } else {
              bubble.innerHTML = formatAssistantHtml(visible);
            }
          } catch {}
        }
        messagesList.scrollTop = messagesList.scrollHeight;
      }
    } else {
      const json = await response.json();
      const msgObj = json.choices?.[0]?.message || {};
      rawCollected = msgObj.content || '';
      reasoningCollected = msgObj.reasoning_content || '';
    }

    const finalParts = splitThinking(rawCollected, reasoningCollected);
    const finalText = finalParts.visible.trim() || 'No response received.';

    bubble.innerHTML = '';
    appendThoughtPanel(bubble, finalParts.thought);
    const answerEl = document.createElement('div');
    answerEl.innerHTML = formatAssistantHtml(finalText);
    bubble.appendChild(answerEl);
    const sourcesEl = renderSourcesElement(searchResults);
    if (sourcesEl) bubble.appendChild(sourcesEl);
    row.appendChild(createAssistantActions(finalText, true));

    chat.messages.push({ role: 'assistant', content: finalText, thought: finalParts.thought, sources: searchResults });
    if (!chat.temp && !tempChatActive) saveJSON(STORAGE_KEYS.chats, chats);

    // Let Anipathi generate a proper summarizing chat title after the first exchange
    if (!chat.temp && !tempChatActive && !chat.autoTitled && chat.messages.length === 2) {
      generateSmartChatTitle(chat, searchText, finalText);
    }

    if (settings.autoSpeak) {
      speakText(finalText, null);
    }
  } catch (err) {
    const partial = splitThinking(rawCollected, reasoningCollected).visible.trim();
    if (err.name === 'AbortError') {
      bubble.innerHTML = formatAssistantHtml(partial || 'Generation stopped.');
      if (partial) { chat.messages.push({ role: 'assistant', content: partial }); saveJSON(STORAGE_KEYS.chats, chats); }
    } else if (/failed to fetch|networkerror|load failed/i.test(String(err.message || ''))) {
      bubble.textContent = 'Could not reach the server right now (it may still be waking up). Please wait a moment and try again.';
    } else {
      bubble.textContent = `Error: ${err.message}`;
    }
  } finally {
    setGeneratingState(false);
    activeAbortController = null;
    messagesList.scrollTop = messagesList.scrollHeight;
  }
}

function createPencilLoader() {
  const box = document.createElement('div');
  box.className = 'pencil-canvas-loader';
  box.setAttribute('role', 'status');
  box.innerHTML =
    '<div class="pencil-canvas-label">Creating image<span class="pencil-canvas-dots"></span></div>' +
    '<div class="pencil-sketch-stage">' +
      '<svg class="pencil-scribble-svg" viewBox="0 0 260 160" preserveAspectRatio="xMidYMid meet">' +
        '<path class="pencil-scribble-path" pathLength="100" d="M62 28 L196 46 L68 84 L198 104 L106 138" />' +
        '<g class="pencil-tip-mover">' +
          '<g transform="translate(-3.7, -40.7) scale(1.85)">' +
            '<path d="M17 3a2.828 2.828 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5L17 3z" fill="#fff" stroke="#111" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/>' +
            '<path d="M15 5l4 4" fill="none" stroke="#111" stroke-width="1.3" stroke-linecap="round"/>' +
          '</g>' +
        '</g>' +
      '</svg>' +
    '</div>';
  return box;
}

async function generatePencilImage(promptText, style = 'default', aspect = 'square', enhance = true) {
  if (isGenerating) return;
  if (checkStrictLimitBeforeSend('image')) return;
  const cleanPrompt = String(promptText || '').trim();
  if (!cleanPrompt) return;

  let chat = getActiveChat();
  if (!chat) {
    chat = { id: `chat_${Date.now()}`, title: 'New chat', pinned: false, locked: false, archived: false, messages: [] };
    chats.unshift(chat);
    activeChatId = chat.id;
  }

  chat.messages.push({ role: 'user', content: `Create image: ${cleanPrompt}`, images: [] });
  saveJSON(STORAGE_KEYS.chats, chats);
  renderHistory();
  appendMessageRow('user', `Create image: ${cleanPrompt}`);

  const { row, bubble } = appendMessageRow('assistant', '');
  bubble.innerHTML = '';
  bubble.appendChild(createPencilLoader());
  setGeneratingState(true);
  messagesList.scrollTop = messagesList.scrollHeight;

  try {
    const reqBody = JSON.stringify({ prompt: cleanPrompt, style, aspect, enhance });
    const ownerHeaders = await getOwnerAuthHeaders();
    let res;
    try {
      res = await fetch(apiUrl('/api/imagine'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...ownerHeaders },
        body: reqBody
      });
    } catch {
      // Render free tier may be waking up — ping health and retry automatically
      await fetch(apiUrl('/api/health')).catch(() => {});
      await new Promise((r) => setTimeout(r, 2500));
      res = await fetch(apiUrl('/api/imagine'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...ownerHeaders },
        body: reqBody
      });
    }
    const data = await res.json().catch(() => ({}));
    if (res.status === 429 || data?.code === 'LIMIT_REACHED') {
      showLimitPopup(data?.limitType || 'image');
      bubble.textContent = 'You’ve reached 100% of your daily Pencil 1 image limit. It resets automatically tomorrow.';
      return;
    }
    const finalImageSrc = data?.image || '';
    if (!res.ok || !finalImageSrc) {
      const detail = Array.isArray(data?.attempts) && data.attempts.length ? ` (${data.attempts[0]})` : '';
      throw new Error((data?.error || 'Could not create the image right now.') + detail);
    }

    // Preload while keeping the Pencil 1 scribble animation visible until the real image arrives
    await new Promise((resolve, reject) => {
      const pre = new Image();
      const timer = setTimeout(() => reject(new Error('Image generation timed out. Please try again.')), 45000);
      pre.onload = () => { clearTimeout(timer); resolve(); };
      pre.onerror = () => { clearTimeout(timer); reject(new Error('Could not load generated image. Please try again.')); };
      pre.src = finalImageSrc;
    });

    bubble.innerHTML = '';
    bubble.appendChild(buildGeneratedImageCard(finalImageSrc, cleanPrompt));

    chat.messages.push({ role: 'assistant', content: `Created image with Pencil 1: ${cleanPrompt}`, images: [finalImageSrc] });
    saveJSON(STORAGE_KEYS.chats, chats);
    recordUsageEvent('img');
  } catch (err) {
    if (/failed to fetch|networkerror|load failed/i.test(String(err.message || ''))) {
      bubble.textContent = 'Pencil 1 is waking up — please wait a few seconds and try again.';
    } else {
      bubble.textContent = `Error: ${err.message}`;
    }
  } finally {
    setGeneratingState(false);
    messagesList.scrollTop = messagesList.scrollHeight;
  }
}

async function handleSend(event) {
  event.preventDefault();
  if (isGenerating) return;
  closeAllMenus();

  let text = promptInput.value.trim();
  const images = [...pendingImages];
  if (!text && images.length === 0) return;

  if (imagineModeActive && images.length === 0) {
    if (checkStrictLimitBeforeSend('image')) return;
    const imgPrompt = text;
    const styleToUse = selectedImagineStyle;
    const aspectToUse = selectedImagineAspect;
    const enhanceToUse = imagineEnhanceEnabled;
    setImagineMode(false);
    promptInput.value = '';
    autoResizePrompt();
    await generatePencilImage(imgPrompt, styleToUse, aspectToUse, enhanceToUse);
    return;
  }

  if (/^\/imagine\s+/i.test(text) && images.length === 0) {
    const imgPrompt = text.replace(/^\/imagine\s+/i, '').trim();
    promptInput.value = '';
    autoResizePrompt();
    if (imgPrompt) await generatePencilImage(imgPrompt);
    return;
  }

  const rememberMatch = text.match(/^\s*(?:remember|save to memory)\s*[:,-]?\s*(.+)$/i);
  if (rememberMatch && images.length === 0) {
    if (!isSignedInUser(currentUser)) {
      showToast('Sign in to save memories');
      return;
    }
    memories.unshift({ id: `mem_${Date.now()}`, note: rememberMatch[1].trim() });
    saveJSON(STORAGE_KEYS.memories, memories);
    promptInput.value = '';
    autoResizePrompt();
    showToast('Saved to memory');
    return;
  }

  let useSearch = !isLockdownActive() && (webSearchEnabled || (images.length === 0 && shouldAutoSearch(text)));
  let effectiveSearchQuery = text;
  const isFollowUpSearchCmd = /^(?:search|search it|search that|search online|search the web|look it up|look that up|check online|google it|find online|verify online)[.!?]*$/i.test(text) || /\b(?:s?earch(?:ing)?\s+(?:on|the)\s+(?:net|web|online|google)|google\s+(?:it|that|this))\b/i.test(text);
  if (/^\/search\s+/i.test(text)) {
    useSearch = true;
    text = text.replace(/^\/search\s+/i, '').trim();
    effectiveSearchQuery = text;
  } else if (isFollowUpSearchCmd) {
    useSearch = true;
    const prevChat = getActiveChat();
    const prevUser = prevChat
      ? [...(prevChat.messages || [])].reverse().find((m) => m.role === 'user' && m.content?.trim())
      : null;
    effectiveSearchQuery = prevUser ? prevUser.content.trim() : text;
  }

  const displayText = text || 'Analyze this image.';
  if (checkStrictLimitBeforeSend('message')) return;
  let chat = tempChatActive ? tempChatSession : getActiveChat();
  if (!chat) {
    chat = tempChatActive
      ? { id: `temp_${Date.now()}`, title: 'Temporary chat', pinned: false, locked: false, archived: false, messages: [], temp: true }
      : { id: `chat_${Date.now()}`, title: 'New chat', pinned: false, locked: false, archived: false, messages: [] };
    if (tempChatActive) {
      tempChatSession = chat;
    } else {
      chats.unshift(chat);
      activeChatId = chat.id;
    }
  }
  if (!tempChatActive && chat.messages.length === 0) {
    chat.title = 'New chat';
  }

  chat.messages.push({ role: 'user', content: displayText, images });
  if (!tempChatActive) {
    saveJSON(STORAGE_KEYS.chats, chats);
    renderHistory();
  }
  appendMessageRow('user', displayText, { images });

  promptInput.value = '';
  promptInput.style.height = 'auto';
  pendingImages = [];
  renderImagePreviews();

  await generateAssistantReply(chat, { useSearch, searchText: effectiveSearchQuery || displayText, hasImages: images.length > 0 });
}

async function regenerateLastReply() {
  if (isGenerating) return;
  const chat = getActiveChat();
  if (!chat || chat.messages.length === 0) return;
  if (chat.messages[chat.messages.length - 1].role === 'assistant') {
    chat.messages.pop();
    saveJSON(STORAGE_KEYS.chats, chats);
  }
  const lastUser = [...chat.messages].reverse().find((m) => m.role === 'user');
  if (!lastUser) return;
  renderMessages();
  await generateAssistantReply(chat, {
    useSearch: webSearchEnabled || shouldAutoSearch(lastUser.content),
    searchText: lastUser.content,
    hasImages: Array.isArray(lastUser.images) && lastUser.images.length > 0
  });
}

async function checkServerHealth() {
  try {
    const params = new URLSearchParams({ endpoint: settings.endpoint || DEFAULT_SETTINGS.endpoint });
    const res = await fetch(apiUrl(`/api/health?${params.toString()}`));
    const data = await res.json();
    statusDot.classList.toggle('is-online', Boolean(data.modelAvailable));
    statusDot.title = data.modelAvailable
      ? `Connected: ${data.selectedModel || 'Qwen 3.5'}`
      : 'Waiting for Ollama (11434) or llama-server (8080)';
  } catch {
    statusDot.classList.remove('is-online');
    statusDot.title = 'Endpoint unreachable';
  }
}

function initVoiceInput() {
  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!Recognition) { voiceBtn.classList.add('is-hidden'); return; }
  speechRecognition = new Recognition();
  speechRecognition.lang = settings.voiceLang || 'en-US';
  speechRecognition.interimResults = true;
  speechRecognition.continuous = false;
  speechRecognition.onstart = () => { isListening = true; voiceBtn.classList.add('is-listening'); };
  speechRecognition.onresult = (event) => {
    let transcript = '';
    for (let i = 0; i < event.results.length; i++) transcript += event.results[i][0].transcript;
    promptInput.value = transcript;
    autoResizePrompt();
  };
  speechRecognition.onerror = () => { isListening = false; voiceBtn.classList.remove('is-listening'); };
  speechRecognition.onend = () => { isListening = false; voiceBtn.classList.remove('is-listening'); };
  voiceBtn.addEventListener('click', () => {
    speechRecognition.lang = settings.voiceLang || 'en-US';
    if (isListening) speechRecognition.stop();
    else speechRecognition.start();
  });
}

function waitForFirebaseAuth(timeoutMs = 8000) {
  if (window.AnipathiAuth) return Promise.resolve(window.AnipathiAuth);
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Firebase Authentication failed to load. Check your internet connection.')), timeoutMs);
    window.addEventListener('anipathi-auth-ready', () => { clearTimeout(timer); resolve(window.AnipathiAuth); }, { once: true });
  });
}

function setAuthBusy(busy) {
  authSubmitBtn.disabled = busy;
  googleSignInBtn.disabled = busy;
}

// ---------------- EVENT LISTENERS ----------------

document.addEventListener('click', (e) => {
  if (
    !e.target.closest('#chatContextMenu') &&
    !e.target.closest('.history-action-btn') &&
    !e.target.closest('#accountRow') &&
    !e.target.closest('.plus-menu-wrap')
  ) {
    closeAllMenus();
  }
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') { closeAllMenus(); return; }
  if (!openMenuChatId || chatContextMenu.classList.contains('is-hidden')) return;
  const k = e.key.toLowerCase();
  if (k === 'p') { e.preventDefault(); const id = openMenuChatId; closeAllMenus(); togglePinChat(id); }
  else if (k === 'r') { e.preventDefault(); const id = openMenuChatId; closeAllMenus(); renameChat(id); }
  else if (k === 'a') { e.preventDefault(); const id = openMenuChatId; closeAllMenus(); archiveChat(id); }
});

// Context menu
ctxPinBtn.addEventListener('click', () => { const id = openMenuChatId; closeAllMenus(); if (id) togglePinChat(id); });
ctxRenameBtn.addEventListener('click', () => { const id = openMenuChatId; closeAllMenus(); if (id) renameChat(id); });
ctxShareBtn.addEventListener('click', () => { const id = openMenuChatId; closeAllMenus(); if (id) shareChatText(id); });
ctxCopyLinkBtn.addEventListener('click', () => { const id = openMenuChatId; closeAllMenus(); if (id) copyChatLink(id); });
ctxLockBtn.addEventListener('click', () => { const id = openMenuChatId; closeAllMenus(); if (id) toggleLockChat(id); });
ctxArchiveBtn.addEventListener('click', () => { const id = openMenuChatId; closeAllMenus(); if (id) archiveChat(id); });
ctxDeleteBtn.addEventListener('click', () => { const id = openMenuChatId; closeAllMenus(); if (id) deleteChat(id); });

messagesList.addEventListener('click', (e) => {
  const block = e.target.closest('.code-block');
  const codeEl = block?.querySelector('code');
  if (!codeEl) return;
  const text = codeEl.textContent || '';
  const copyBtn = e.target.closest('.copy-code-btn');
  if (copyBtn) {
    navigator.clipboard?.writeText(text);
    copyBtn.textContent = 'Copied';
    setTimeout(() => { copyBtn.textContent = 'Copy'; }, 1200);
    return;
  }
  const previewBtn = e.target.closest('.preview-code-btn');
  if (previewBtn && codePreviewModal && codePreviewFrame) {
    codePreviewFrame.srcdoc = text;
    codePreviewModal.showModal();
    return;
  }
  const dlBtn = e.target.closest('.download-code-btn');
  if (dlBtn) {
    const extMap = { html: 'html', htm: 'html', css: 'css', js: 'js', javascript: 'js', ts: 'ts', typescript: 'ts', py: 'py', python: 'py', json: 'json', sql: 'sql', svg: 'svg', cpp: 'cpp', java: 'java' };
    const lang = (block.getAttribute('data-lang') || 'txt').toLowerCase();
    const ext = extMap[lang] || 'txt';
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `anipathi-code.${ext}`;
    a.click();
    URL.revokeObjectURL(url);
    showToast(`Downloaded anipathi-code.${ext}`);
  }
});

// Auth listeners
tabSignup.addEventListener('click', () => setAuthTab('signup'));
tabLogin.addEventListener('click', () => setAuthTab('login'));
authForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const email = authEmail.value.trim().toLowerCase();
  const password = authPassword ? authPassword.value : '';
  if (!email) return;
  if (!password || password.length < 6) {
    authFeedback.classList.remove('is-success');
    authFeedback.textContent = 'Enter a password (at least 6 characters), or click Send Sign-In Link below.';
    return;
  }
  authFeedback.classList.remove('is-success');
  authFeedback.textContent = '';
  setAuthBusy(true);
  try {
    const fbAuth = await waitForFirebaseAuth();
    const profile =
      authMode === 'signup'
        ? await fbAuth.signUpWithEmailPassword(email, password)
        : await fbAuth.signInWithEmailPassword(email, password);
    enterWorkspace(profile, { showSplash: true });
  } catch (err) {
    authFeedback.textContent = window.AnipathiAuth?.formatAuthError
      ? window.AnipathiAuth.formatAuthError(err)
      : (err?.message || 'Authentication failed.');
  } finally {
    setAuthBusy(false);
  }
});

if (emailLinkBtn) {
  emailLinkBtn.addEventListener('click', async () => {
    const email = authEmail.value.trim().toLowerCase();
    if (!email) {
      authFeedback.classList.remove('is-success');
      authFeedback.textContent = 'Please enter your email address first.';
      authEmail.focus();
      return;
    }
    authFeedback.classList.remove('is-success');
    authFeedback.textContent = '';
    setAuthBusy(true);
    try {
      const fbAuth = await waitForFirebaseAuth();
      await fbAuth.sendEmailLink(email);
      authFeedback.classList.add('is-success');
      authFeedback.textContent = `Check your email! We sent a sign-in link to ${email}.`;
    } catch (err) {
      authFeedback.textContent = window.AnipathiAuth?.formatAuthError
        ? window.AnipathiAuth.formatAuthError(err)
        : (err?.message || 'Could not send sign-in link.');
    } finally {
      setAuthBusy(false);
    }
  });
}
const GUEST_START_KEY = 'anipathi_guest_start_ts';
const GUEST_LIMIT_MS = 30 * 60 * 1000;
let guestExpiryTimer = null;

function getGuestRemainingMs() {
  const start = Number(localStorage.getItem(GUEST_START_KEY) || 0);
  if (!start) return GUEST_LIMIT_MS;
  return Math.max(0, GUEST_LIMIT_MS - (Date.now() - start));
}

function enforceGuestExpiry() {
  if (guestExpiryTimer) { clearInterval(guestExpiryTimer); guestExpiryTimer = null; }
  const timerPill = document.getElementById('guestTimerPill');
  if (!currentUser || currentUser.provider !== 'guest') {
    if (timerPill) timerPill.classList.add('is-hidden');
    return;
  }
  const check = () => {
    const rem = getGuestRemainingMs();
    if (rem <= 0) {
      if (guestExpiryTimer) { clearInterval(guestExpiryTimer); guestExpiryTimer = null; }
      if (timerPill) timerPill.classList.add('is-hidden');
      logOut();
      authFeedback.classList.remove('is-success');
      authFeedback.textContent = 'Your 30-minute guest preview has ended. Sign in to keep chatting with Anipathi.';
      if (skipAuthBtn) {
        skipAuthBtn.textContent = 'Guest ended — Sign in';
        skipAuthBtn.disabled = true;
      }
      return;
    }
    if (timerPill) {
      timerPill.classList.remove('is-hidden');
      const totalSec = Math.ceil(rem / 1000);
      if (rem < 3 * 60 * 1000) {
        const mins = Math.floor(totalSec / 60);
        const secs = String(totalSec % 60).padStart(2, '0');
        timerPill.textContent = `Trial · ${mins}:${secs} left`;
        timerPill.classList.add('is-urgent');
      } else {
        const mins = Math.ceil(rem / 60000);
        timerPill.textContent = `Trial · ${mins}m left`;
        timerPill.classList.remove('is-urgent');
      }
    }
  };
  check();
  guestExpiryTimer = setInterval(check, 1000);
}

let landingDismissed = false;
const landingView = document.getElementById('landingView');
const launchSiteBtn = document.getElementById('launchSiteBtn');
if (launchSiteBtn && landingView) {
  launchSiteBtn.addEventListener('click', () => {
    landingDismissed = true;
    landingView.classList.add('is-hidden');
    if (currentUser && (isSignedInUser(currentUser) || (currentUser.provider === 'guest' && getGuestRemainingMs() > 0))) {
      enterWorkspace(currentUser, { showSplash: true });
    } else {
      authView.classList.remove('is-hidden');
    }
  });
}

document.getElementById('backToHomeFromAuthBtn')?.addEventListener('click', () => {
  landingDismissed = false;
  authView.classList.add('is-hidden');
  if (landingView) landingView.classList.remove('is-hidden');
});

if (skipAuthBtn) {
  if (getGuestRemainingMs() <= 0 && localStorage.getItem(GUEST_START_KEY)) {
    skipAuthBtn.textContent = 'Guest ended — Sign in';
    skipAuthBtn.disabled = true;
  }
  skipAuthBtn.addEventListener('click', () => {
    if (localStorage.getItem(GUEST_START_KEY) && getGuestRemainingMs() <= 0) {
      authFeedback.classList.remove('is-success');
      authFeedback.textContent = 'Your 30-minute guest preview has ended on this device. Please sign in to continue.';
      return;
    }
    if (!localStorage.getItem(GUEST_START_KEY)) {
      localStorage.setItem(GUEST_START_KEY, String(Date.now()));
    }
    authFeedback.textContent = '';
    if (landingView) landingView.classList.add('is-hidden');
    enterWorkspace({ name: 'Guest', email: '', provider: 'guest' }, { showSplash: true });
    const minsLeft = Math.max(1, Math.ceil(getGuestRemainingMs() / 60000));
    showToast(`Guest preview: ${minsLeft} min remaining`);
    enforceGuestExpiry();
  });
}

googleSignInBtn.addEventListener('click', async () => {
  authFeedback.textContent = '';
  setAuthBusy(true);
  try {
    const fbAuth = await waitForFirebaseAuth();
    enterWorkspace(await fbAuth.signInWithGoogle(), { showSplash: true });
  } catch (err) {
    authFeedback.textContent = window.AnipathiAuth?.formatAuthError ? window.AnipathiAuth.formatAuthError(err) : (err?.message || 'Google sign-in failed.');
  } finally { setAuthBusy(false); }
});

// Sidebar controls
collapseSidebarBtn.addEventListener('click', () => { sidebar.classList.add('is-collapsed'); expandSidebarBtn.classList.remove('is-hidden'); closeAllMenus(); });
expandSidebarBtn.addEventListener('click', () => { sidebar.classList.remove('is-collapsed'); expandSidebarBtn.classList.add('is-hidden'); });
toggleSearchBtn.addEventListener('click', () => {
  const willShow = sidebarSearchWrap.classList.contains('is-hidden');
  sidebarSearchWrap.classList.toggle('is-hidden', !willShow);
  if (willShow) chatSearchInput.focus();
  else { chatSearchInput.value = ''; searchQuery = ''; renderHistory(); }
});
recentsToggleBtn.addEventListener('click', () => {
  const expanded = recentsToggleBtn.getAttribute('aria-expanded') === 'true';
  recentsToggleBtn.setAttribute('aria-expanded', String(!expanded));
  historyList.classList.toggle('is-hidden', expanded);
});
newChatBtn.addEventListener('click', createNewChat);
chatSearchInput.addEventListener('input', (e) => { searchQuery = e.target.value; renderHistory(); });

// Account popover -> opens full-page Settings sections!
sidebarSignInBtn.addEventListener('click', openAuthScreen);
topbarSignInBtn.addEventListener('click', openAuthScreen);
accountMenuBtn.addEventListener('click', (e) => {
  e.stopPropagation();
  const isOpen = !accountPopover.classList.contains('is-hidden');
  closeAllMenus();
  accountPopover.classList.toggle('is-hidden', isOpen);
  accountMenuBtn.setAttribute('aria-expanded', String(!isOpen));
});
menuProfileBtn.addEventListener('click', () => openSettingsPage('account'));
menuPersonalizationBtn.addEventListener('click', () => openSettingsPage('personalization'));
menuMemoryBtn.addEventListener('click', () => openSettingsPage('memory'));
menuThemeBtn.addEventListener('click', (e) => {
  e.stopPropagation();
  const willShow = themeSubmenu.classList.contains('is-hidden');
  themeSubmenu.classList.toggle('is-hidden', !willShow);
  menuThemeBtn.setAttribute('aria-expanded', String(willShow));
});
openSettingsMenuBtn.addEventListener('click', () => openSettingsPage('general'));
topbarSettingsBtn.addEventListener('click', () => openSettingsPage('general'));
signOutBtn.addEventListener('click', logOut);

// Settings page navigation & controls
backToAppBtn.addEventListener('click', closeSettingsPage);
settingsProfileCardBtn.addEventListener('click', () => switchSettingsTab('account'));
document.querySelectorAll('.settings-nav-item').forEach((btn) => {
  btn.addEventListener('click', () => switchSettingsTab(btn.getAttribute('data-settings-tab')));
});
settingsSearchInput.addEventListener('input', () => {
  const q = settingsSearchInput.value.trim().toLowerCase();
  document.querySelectorAll('.settings-nav-item').forEach((btn) => {
    btn.classList.toggle('is-hidden', q && !btn.textContent.toLowerCase().includes(q));
  });
});

editNameBtn.addEventListener('click', () => {
  const next = window.prompt('Display name:', getDisplayName());
  if (next && next.trim()) {
    profileExtra.name = next.trim().slice(0, 60);
    saveJSON(STORAGE_KEYS.profileExtra, profileExtra);
    updateAccountChrome();
    showToast('Name updated');
  }
});
editUsernameBtn.addEventListener('click', () => {
  const next = window.prompt('Username (without spaces):', getUsername().replace(/^@/, ''));
  if (next && next.trim()) {
    profileExtra.username = '@' + next.trim().replace(/[^a-zA-Z0-9_]/g, '').toLowerCase().slice(0, 30);
    saveJSON(STORAGE_KEYS.profileExtra, profileExtra);
    updateAccountChrome();
    showToast('Username updated');
  }
});
if (ageRangeSelect) ageRangeSelect.addEventListener('change', () => { settings.ageRange = ageRangeSelect.value; saveJSON(STORAGE_KEYS.settings, settings); });
deleteAccountBtn.addEventListener('click', () => {
  if (!window.confirm('Clear your local profile and sign out?')) return;
  profileExtra = { name: '', username: '' };
  localStorage.removeItem(STORAGE_KEYS.profileExtra);
  logOut();
});
secAuthBtn.addEventListener('click', () => { if (isSignedInUser(currentUser)) logOut(); else openAuthScreen(); });
setPinBtn.addEventListener('click', () => {
  const pin = window.prompt('Set a 4-digit Account PIN (leave blank to remove):', '');
  if (pin === null) return;
  settings.accountPin = pin.trim();
  saveJSON(STORAGE_KEYS.settings, settings);
  showToast(settings.accountPin ? 'Account PIN saved' : 'Account PIN removed');
});
if (safeModeToggle) safeModeToggle.addEventListener('change', () => { settings.safeMode = safeModeToggle.checked; saveJSON(STORAGE_KEYS.settings, settings); });
quietHoursToggle.addEventListener('change', () => { settings.quietHours = quietHoursToggle.checked; saveJSON(STORAGE_KEYS.settings, settings); });
languageSelect.addEventListener('change', () => { settings.language = languageSelect.value; saveJSON(STORAGE_KEYS.settings, settings); showToast('Language updated'); });
sendKeySelect.addEventListener('change', () => { settings.sendKey = sendKeySelect.value; saveJSON(STORAGE_KEYS.settings, settings); });
if (autoSearchToggle) autoSearchToggle.addEventListener('change', () => { settings.autoSearch = false; saveJSON(STORAGE_KEYS.settings, settings); });
autoThinkToggle.addEventListener('change', () => { settings.autoThink = autoThinkToggle.checked; saveJSON(STORAGE_KEYS.settings, settings); });
fontSizeSelect.addEventListener('change', () => {
  settings.fontSize = fontSizeSelect.value;
  saveJSON(STORAGE_KEYS.settings, settings);
  applyAppearance();
  showToast(`Text size: ${settings.fontSize}`);
});
if (themeSelect) {
  themeSelect.addEventListener('change', () => {
    settings.theme = themeSelect.value || 'system';
    saveJSON(STORAGE_KEYS.settings, settings);
    applyAppearance();
    showToast(`Theme: ${settings.theme.charAt(0).toUpperCase() + settings.theme.slice(1)}`);
  });
}
document.querySelectorAll('.theme-option-btn').forEach((btn) => {
  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    settings.theme = btn.getAttribute('data-theme-option') || 'system';
    saveJSON(STORAGE_KEYS.settings, settings);
    applyAppearance();
    themeSubmenu.classList.add('is-hidden');
    menuThemeBtn.setAttribute('aria-expanded', 'false');
    showToast(`Theme: ${settings.theme.charAt(0).toUpperCase() + settings.theme.slice(1)}`);
  });
});
if (window.matchMedia) {
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
    if ((settings.theme || 'system') === 'system') applyAppearance();
  });
}
voiceLangSelect.addEventListener('change', () => { settings.voiceLang = voiceLangSelect.value; saveJSON(STORAGE_KEYS.settings, settings); });
autoSpeakToggle.addEventListener('change', () => { settings.autoSpeak = autoSpeakToggle.checked; saveJSON(STORAGE_KEYS.settings, settings); });
savePersonalizationBtn.addEventListener('click', () => {
  personalization = {
    replyStyle: replyStyleSelect.value || 'balanced',
    emojiMode: emojiModeSelect.value || 'natural',
    customInstructions: customInstructionsInput.value.trim()
  };
  saveJSON(STORAGE_KEYS.personalization, personalization);
  showToast('Personalization saved');
});
memoryEnabledToggle.addEventListener('change', () => { settings.memoryEnabled = memoryEnabledToggle.checked; saveJSON(STORAGE_KEYS.settings, settings); });
addMemoryForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const note = newMemoryInput.value.trim();
  if (!note) return;
  memories.unshift({ id: `mem_${Date.now()}`, note });
  saveJSON(STORAGE_KEYS.memories, memories);
  newMemoryInput.value = '';
  renderMemoryList();
  showToast('Memory added');
});
if (exportChatsBtn) {
  exportChatsBtn.addEventListener('click', () => {
    const blob = new Blob([JSON.stringify(chats, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'anipathi-chats.json';
    a.click();
    URL.revokeObjectURL(url);
  });
}
clearChatsBtn.addEventListener('click', () => {
  if (!window.confirm('Delete all saved chats?')) return;
  chats = [];
  activeChatId = null;
  saveJSON(STORAGE_KEYS.chats, chats);
  renderHistory();
  renderMessages();
  showToast('All chats cleared');
});
if (saveConnectionBtn) {
  saveConnectionBtn.addEventListener('click', () => {
    settings.endpoint = endpointInput?.value?.trim() || DEFAULT_SETTINGS.endpoint;
    settings.model = modelNameInput?.value?.trim() || 'auto';
    saveJSON(STORAGE_KEYS.settings, settings);
    checkServerHealth();
    showToast('Connection saved');
  });
}

// Composer plus popover
if (plusMenuBtn && plusPopover) {
  plusMenuBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    const isOpen = !plusPopover.classList.contains('is-hidden');
    closeAllMenus();
    plusPopover.classList.toggle('is-hidden', isOpen);
    plusMenuBtn.setAttribute('aria-expanded', String(!isOpen));
  });
}
if (attachBtn && imageInput) attachBtn.addEventListener('click', () => { closeAllMenus(); imageInput.click(); });
if (menuSearchToggleBtn) {
  menuSearchToggleBtn.addEventListener('click', () => {
    webSearchEnabled = !webSearchEnabled;
    updateSearchButton();
    closeAllMenus();
    promptInput.focus();
  });
}
if (searchToggleBtn) {
  searchToggleBtn.addEventListener('click', () => {
    webSearchEnabled = !webSearchEnabled;
    updateSearchButton();
  });
}
if (menuLibraryBtn && libraryModal) {
  const renderLibrary = () => {
    libraryGrid.innerHTML = '';
    const q = (librarySearchInput?.value || '').trim().toLowerCase();
    const items = [];
    for (const c of chats) {
      if (q && !(c.title || '').toLowerCase().includes(q)) continue;
      for (const m of c.messages || []) {
        for (const src of m.images || []) {
          items.push({ src, title: c.title || 'Image' });
        }
      }
    }
    if (!items.length) {
      const p = document.createElement('p');
      p.className = 'gallery-empty';
      p.style.gridColumn = '1 / -1';
      p.textContent = 'No saved photos yet. Upload one with Add photos & files!';
      libraryGrid.appendChild(p);
      return;
    }
    items.forEach((item) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'library-item';
      btn.title = `Attach from: ${item.title}`;
      const img = document.createElement('img');
      img.src = item.src;
      img.alt = item.title;
      btn.appendChild(img);
      btn.addEventListener('click', () => {
        if (pendingImages.length < 4) {
          pendingImages.push(item.src);
          renderImagePreviews();
        }
        libraryModal.close();
        promptInput.focus();
      });
      libraryGrid.appendChild(btn);
    });
  };
  menuLibraryBtn.addEventListener('click', () => {
    closeAllMenus();
    if (librarySearchInput) librarySearchInput.value = '';
    renderLibrary();
    libraryModal.showModal();
  });
  if (librarySearchInput) librarySearchInput.addEventListener('input', renderLibrary);
  if (closeLibraryBtn) closeLibraryBtn.addEventListener('click', () => libraryModal.close());
}
document.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'u' && imageInput) {
    e.preventDefault();
    imageInput.click();
  }
});
if (thinkingToggleBtn) thinkingToggleBtn.addEventListener('click', () => { settings.enableThinking = !settings.enableThinking; saveJSON(STORAGE_KEYS.settings, settings); updateThinkingButton(); });
if (imageInput) imageInput.addEventListener('change', async () => { await addImageFiles(imageInput.files); imageInput.value = ''; });
promptInput.addEventListener('input', autoResizePrompt);
promptInput.addEventListener('keydown', (e) => {
  const mode = settings.sendKey || 'enter';
  if (mode === 'enter' && e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault();
    composerForm.requestSubmit();
  } else if (mode === 'ctrl_enter_multi' && e.key === 'Enter' && e.ctrlKey) {
    e.preventDefault();
    composerForm.requestSubmit();
  } else if (mode === 'ctrl_enter_always' && e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
    e.preventDefault();
    composerForm.requestSubmit();
  }
});
promptInput.addEventListener('paste', (e) => {
  const imageFiles = Array.from(e.clipboardData?.items || [])
    .filter((item) => item.type.startsWith('image/'))
    .map((item) => item.getAsFile())
    .filter(Boolean);
  if (imageFiles.length > 0) { e.preventDefault(); addImageFiles(imageFiles); }
});
emptySuggestions.querySelectorAll('.suggestion-row').forEach((btn) => {
  btn.addEventListener('click', () => {
    const prompt = btn.getAttribute('data-prompt');
    const action = btn.getAttribute('data-action');
    if (action === 'search') { webSearchEnabled = true; updateSearchButton(); promptInput.focus(); }
    else if (prompt) { promptInput.value = prompt; autoResizePrompt(); promptInput.focus(); }
  });
});

let dragDepth = 0;
if (dropOverlay) {
  chatShell.addEventListener('dragenter', (e) => { if (!e.dataTransfer?.types?.includes('Files')) return; e.preventDefault(); dragDepth++; dropOverlay.classList.remove('is-hidden'); });
  chatShell.addEventListener('dragover', (e) => { if (!e.dataTransfer?.types?.includes('Files')) return; e.preventDefault(); });
  chatShell.addEventListener('dragleave', () => { dragDepth = Math.max(0, dragDepth - 1); if (dragDepth === 0) dropOverlay.classList.add('is-hidden'); });
  chatShell.addEventListener('drop', async (e) => { e.preventDefault(); dragDepth = 0; dropOverlay.classList.add('is-hidden'); if (e.dataTransfer?.files?.length) await addImageFiles(e.dataTransfer.files); });
}

// Writing Studio (Anipathi 1.2 Quill)
const WRITE_ACTION_PROMPTS = {
  rewrite: 'Rewrite the following text so it reads clearly, naturally, and smoothly',
  grammar: 'Fix all grammar, spelling, and punctuation errors in the following text without changing its meaning',
  shorter: 'Make the following text much shorter and tighter while keeping every key point',
  longer: 'Expand and enrich the following text with clear, helpful details and smooth flow',
  email: 'Turn the following notes into a clear, ready-to-send email with a subject line',
  summary: 'Summarize the following text clearly in a few crisp lines',
  bullets: 'Organize the following text into clean, easy-to-scan bullet points'
};

if (menuWritingBtn && writingModal) {
  menuWritingBtn.addEventListener('click', () => {
    closeAllMenus();
    if (writingDraftInput && !writingDraftInput.value.trim() && promptInput.value.trim()) {
      writingDraftInput.value = promptInput.value.trim();
    }
    writingModal.showModal();
    writingDraftInput?.focus();
  });
}
if (closeWritingBtn && writingModal) {
  closeWritingBtn.addEventListener('click', () => writingModal.close());
}
if (writingModal) {
  writingModal.addEventListener('click', (e) => {
    if (e.target === writingModal) writingModal.close();
  });
}
document.querySelectorAll('.writing-chip').forEach((chip) => {
  chip.addEventListener('click', () => {
    selectedWriteAction = chip.getAttribute('data-write-action') || 'rewrite';
    document.querySelectorAll('.writing-chip').forEach((c) => c.classList.toggle('is-active', c === chip));
  });
});
if (applyWritingBtn && writingModal) {
  applyWritingBtn.addEventListener('click', () => {
    const draft = (writingDraftInput?.value || '').trim();
    if (!draft) {
      showToast('Paste or type some text first');
      writingDraftInput?.focus();
      return;
    }
    const tone = writingToneSelect?.value || 'natural';
    const instr = WRITE_ACTION_PROMPTS[selectedWriteAction] || WRITE_ACTION_PROMPTS.rewrite;
    promptInput.value = `${instr} in a ${tone} tone:\n\n${draft}`;
    writingModal.close();
    composerForm.requestSubmit();
  });
}

// Code Studio (Anipathi 1.3 Forge)
let selectedCodeAction = 'write';
const CODE_ACTION_PROMPTS = {
  write: 'Write clean, complete, runnable code in',
  debug: 'Find and fix every bug in the following code, explain the fix briefly, and return the working code in',
  explain: 'Explain clearly step by step how the following code works in',
  optimize: 'Refactor and optimize the following code for clarity and speed in',
  convert: 'Convert the following code cleanly into'
};

if (menuCodeBtn && codeModal) {
  menuCodeBtn.addEventListener('click', () => {
    closeAllMenus();
    if (codePromptInput && !codePromptInput.value.trim() && promptInput.value.trim()) {
      codePromptInput.value = promptInput.value.trim();
    }
    codeModal.showModal();
    codePromptInput?.focus();
  });
}
if (closeCodeBtn && codeModal) closeCodeBtn.addEventListener('click', () => codeModal.close());
if (codeModal) {
  codeModal.addEventListener('click', (e) => {
    if (e.target === codeModal) codeModal.close();
  });
}
document.querySelectorAll('.code-chip').forEach((chip) => {
  chip.addEventListener('click', () => {
    selectedCodeAction = chip.getAttribute('data-code-action') || 'write';
    document.querySelectorAll('.code-chip').forEach((c) => c.classList.toggle('is-active', c === chip));
  });
});
if (applyCodeBtn && codeModal) {
  applyCodeBtn.addEventListener('click', () => {
    const reqText = (codePromptInput?.value || '').trim();
    if (!reqText) {
      showToast('Describe what to build or paste code first');
      codePromptInput?.focus();
      return;
    }
    const lang = codeLangSelect?.value || 'HTML/CSS/JS';
    const instr = CODE_ACTION_PROMPTS[selectedCodeAction] || CODE_ACTION_PROMPTS.write;
    promptInput.value = `${instr} ${lang}:\n\n${reqText}`;
    codeModal.close();
    composerForm.requestSubmit();
  });
}
if (closePreviewBtn && codePreviewModal) {
  closePreviewBtn.addEventListener('click', () => {
    if (codePreviewFrame) codePreviewFrame.srcdoc = '';
    codePreviewModal.close();
  });
}
if (codePreviewModal) {
  codePreviewModal.addEventListener('click', (e) => {
    if (e.target === codePreviewModal) {
      if (codePreviewFrame) codePreviewFrame.srcdoc = '';
      codePreviewModal.close();
    }
  });
}

// Release announcement pill & Creative 1.3 Forge What's New popup
const releasePill = document.getElementById('releasePill');
const dismissReleaseBtn = document.getElementById('dismissReleaseBtn');
const whatsNewModal = document.getElementById('whatsNewModal');
const closeWhatsNewBtn = document.getElementById('closeWhatsNewBtn');
const tryWhatsNewBtn = document.getElementById('tryWhatsNewBtn');

function openWhatsNewPopup() {
  if (whatsNewModal && typeof whatsNewModal.showModal === 'function' && !whatsNewModal.open) {
    whatsNewModal.showModal();
  }
}

function closeWhatsNewPopup() {
  if (whatsNewModal?.open) whatsNewModal.close();
  localStorage.setItem('anipathi_seen_popup_1_3_forge', '1');
}

// Pencil 1 Pro Image Creation — Inline chip + style/ratio/enhance bar right inside the writing box
let selectedImagineStyle = 'default';
let selectedImagineAspect = 'auto';
let imagineEnhanceEnabled = true;
let imagineModeActive = false;
const pencilProBar = document.getElementById('pencilProBar');
const pencilProEnhanceBtn = document.getElementById('pencilProEnhanceBtn');
const pencilRatioToggleBtn = document.getElementById('pencilRatioToggleBtn');
const pencilMobileSummary = document.getElementById('pencilMobileSummary');
const composerPillEl = document.querySelector('.composer-pill');

function updatePencilMobileSummary() {
  if (!pencilMobileSummary) return;
  const styleLabels = {
    default: 'Auto',
    photorealistic: 'Photo',
    'digital illustration': 'Illustration',
    '3d render': '3D',
    'minimalist vector': 'Minimal',
    'anime art': 'Anime'
  };
  const ratioLabels = { auto: 'Auto', square: '1:1', landscape: '16:9', portrait: '9:16' };
  pencilMobileSummary.textContent = `${styleLabels[selectedImagineStyle] || 'Auto'} · ${ratioLabels[selectedImagineAspect] || 'Auto'}`;
}

function setImagineMode(active) {
  imagineModeActive = Boolean(active);
  if (imagineInlineChip) imagineInlineChip.classList.toggle('is-hidden', !imagineModeActive);
  if (composerPillEl) composerPillEl.classList.toggle('is-imagine-mode', imagineModeActive);
  if (pencilRatioToggleBtn) {
    pencilRatioToggleBtn.classList.toggle('is-hidden', !imagineModeActive);
    pencilRatioToggleBtn.setAttribute('aria-expanded', 'false');
  }
  if (pencilProBar) {
    const isPhone = window.innerWidth <= 720;
    pencilProBar.classList.toggle('is-hidden', !imagineModeActive || isPhone);
  }
  updatePencilMobileSummary();
  promptInput.placeholder = imagineModeActive ? 'Describe your image' : 'Ask Anipathi';
  if (imagineModeActive) promptInput.focus();
}

if (pencilRatioToggleBtn && pencilProBar) {
  pencilRatioToggleBtn.addEventListener('click', () => {
    const openNow = pencilProBar.classList.toggle('is-hidden');
    pencilRatioToggleBtn.setAttribute('aria-expanded', String(!openNow));
  });
}

document.querySelectorAll('.pencil-pro-style').forEach((btn) => {
  btn.addEventListener('click', () => {
    selectedImagineStyle = btn.getAttribute('data-p-style') || 'default';
    document.querySelectorAll('.pencil-pro-style').forEach((b) => b.classList.toggle('is-active', b === btn));
    updatePencilMobileSummary();
  });
});

document.querySelectorAll('.pencil-pro-aspect').forEach((btn) => {
  btn.addEventListener('click', () => {
    selectedImagineAspect = btn.getAttribute('data-p-aspect') || 'auto';
    document.querySelectorAll('.pencil-pro-aspect').forEach((b) => b.classList.toggle('is-active', b === btn));
    updatePencilMobileSummary();
  });
});

if (pencilProEnhanceBtn) {
  pencilProEnhanceBtn.addEventListener('click', () => {
    imagineEnhanceEnabled = !imagineEnhanceEnabled;
    pencilProEnhanceBtn.classList.toggle('is-active', imagineEnhanceEnabled);
    pencilProEnhanceBtn.setAttribute('aria-pressed', String(imagineEnhanceEnabled));
  });
}

const LAST_ACCOUNT_KEY = 'anipathi_last_account_v1';
const lastAccountCard = document.getElementById('lastAccountCard');
const continueLastAccountBtn = document.getElementById('continueLastAccountBtn');
const lastAccountAvatar = document.getElementById('lastAccountAvatar');
const lastAccountName = document.getElementById('lastAccountName');
const lastAccountEmail = document.getElementById('lastAccountEmail');
const forgetLastAccountBtn = document.getElementById('forgetLastAccountBtn');

function saveLastAccount(user) {
  if (!isSignedInUser(user)) return;
  saveJSON(LAST_ACCOUNT_KEY, {
    name: user.name || user.email || 'Account',
    email: user.email || '',
    photoURL: user.photoURL || '',
    provider: user.provider || 'firebase'
  });
}

function renderLastAccountCard() {
  if (!lastAccountCard) return;
  const last = loadJSON(LAST_ACCOUNT_KEY, null);
  if (!last || (!last.email && !last.name)) {
    lastAccountCard.classList.add('is-hidden');
    return;
  }
  lastAccountCard.classList.remove('is-hidden');
  if (lastAccountName) lastAccountName.textContent = `Continue as ${last.name || last.email}`;
  if (lastAccountEmail) lastAccountEmail.textContent = last.email || (last.provider === 'google' ? 'Google' : 'Email');
  if (lastAccountAvatar) renderAvatarInto(lastAccountAvatar, last, last.name || last.email || 'A');
}

if (continueLastAccountBtn) {
  continueLastAccountBtn.addEventListener('click', async () => {
    const last = loadJSON(LAST_ACCOUNT_KEY, null);
    if (!last) return;
    if (last.provider === 'google') {
      googleSignInBtn.click();
    } else {
      setAuthTab('login');
      if (authEmail && last.email) authEmail.value = last.email;
      authPassword?.focus();
      showToast('Enter your account password or click Send Sign-In Link');
    }
  });
}
if (forgetLastAccountBtn) {
  forgetLastAccountBtn.addEventListener('click', () => {
    localStorage.removeItem(LAST_ACCOUNT_KEY);
    renderLastAccountCard();
  });
}

function openImagineInline() {
  closeAllMenus();
  if (!isSignedInUser(currentUser)) {
    showToast('Sign in to use Pencil 1 image creation');
    return;
  }
  if (checkStrictLimitBeforeSend('image')) return;
  setImagineMode(true);
}

if (menuImagineBtn) menuImagineBtn.addEventListener('click', openImagineInline);
if (tryPencilBtn) tryPencilBtn.addEventListener('click', openImagineInline);
if (removeImagineChipBtn) removeImagineChipBtn.addEventListener('click', () => setImagineMode(false));
if (closeImagineBtn && imagineModal) closeImagineBtn.addEventListener('click', () => imagineModal.close());
if (imagineModal) {
  imagineModal.addEventListener('click', (e) => {
    if (e.target === imagineModal) imagineModal.close();
  });
}
document.querySelectorAll('.imagine-style-chip').forEach((chip) => {
  chip.addEventListener('click', () => {
    selectedImagineStyle = chip.getAttribute('data-img-style') || 'default';
    document.querySelectorAll('.imagine-style-chip').forEach((c) => c.classList.toggle('is-active', c === chip));
  });
});
if (applyImagineBtn && imagineModal) {
  applyImagineBtn.addEventListener('click', async () => {
    const p = (imaginePromptInput?.value || '').trim();
    if (!p) {
      showToast('Describe the image first');
      imaginePromptInput?.focus();
      return;
    }
    const aspect = imagineAspectSelect?.value || 'square';
    imagineModal.close();
    imaginePromptInput.value = '';
    await generatePencilImage(p, selectedImagineStyle, aspect);
  });
}

// ---------- Usage Tracking & Percentage Analytics Graph ----------
const USAGE_KEY = 'anipathi_usage_log_v1';
const DAILY_MSG_CAP = 50;
const WEEKLY_MSG_CAP = 350;
const DAILY_IMG_CAP = 5;
const OWNER_EMAILS = ['atechracers@gmail.com', 'anantakm01@gmail.com'];
let currentUsageRange = 'daily';

function isOwnerUser(user = currentUser) {
  const email = String(user?.email || '').trim().toLowerCase();
  return Boolean(email && isSignedInUser(user) && OWNER_EMAILS.includes(email));
}

async function getOwnerAuthHeaders() {
  if (!isOwnerUser(currentUser) || !window.AnipathiAuth?.getIdToken) return {};
  const token = await window.AnipathiAuth.getIdToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
}

function syncOwnerUI() {
  const owner = isOwnerUser(currentUser);
  const ownerNavBtn = document.getElementById('ownerNavBtn');
  if (ownerNavBtn) ownerNavBtn.classList.toggle('is-hidden', !owner);
  document.getElementById('accountAvatar')?.classList.toggle('is-owner-avatar', owner);
  document.getElementById('popoverAvatar')?.classList.toggle('is-owner-avatar', owner);
  document.getElementById('settingsProfileAvatar')?.classList.toggle('is-owner-avatar', owner);
  document.querySelectorAll('.usage-bar-fill').forEach((bar) => {
    bar.classList.toggle('is-owner-gold', owner);
  });
  const accountNameEl = document.getElementById('accountName');
  const popoverNameEl = document.getElementById('popoverName');
  [accountNameEl, popoverNameEl].forEach((el) => {
    if (!el) return;
    const existing = el.querySelector('.owner-badge');
    if (owner && !existing) {
      const badge = document.createElement('span');
      badge.className = 'owner-badge';
      badge.textContent = '★ Owner';
      el.appendChild(badge);
    } else if (!owner && existing) {
      existing.remove();
    }
  });
}

async function loadOwnerStats() {
  if (!isOwnerUser(currentUser)) return;
  const chatsEl = document.getElementById('ownerChatsToday');
  const imgsEl = document.getElementById('ownerImagesToday');
  const bkEl = document.getElementById('ownerImageBackups');
  try {
    const headers = await getOwnerAuthHeaders();
    const res = await fetch(apiUrl('/api/owner/stats'), { headers });
    if (!res.ok) return;
    const data = await res.json();
    if (chatsEl) chatsEl.textContent = String(data.chatsToday ?? 0);
    if (imgsEl) imgsEl.textContent = String(data.imagesToday ?? 0);
    if (bkEl) bkEl.textContent = String(data.imageBackups ?? 0);
  } catch {}
}

document.getElementById('ownerBannerConsoleBtn')?.addEventListener('click', () => {
  openSettingsPage('owner');
});
document.getElementById('ownerBannerCloseBtn')?.addEventListener('click', () => {
  document.getElementById('ownerWelcomeBanner')?.classList.add('is-hidden');
});

const welcomeModal = document.getElementById('welcomeModal');
const welcomeStartBtn = document.getElementById('welcomeStartBtn');
if (welcomeStartBtn && welcomeModal) {
  welcomeStartBtn.addEventListener('click', () => welcomeModal.close());
}
if (welcomeModal) {
  welcomeModal.addEventListener('click', (e) => {
    if (e.target === welcomeModal) welcomeModal.close();
  });
}

let welcomeShownThisLoad = false;
function showWelcomeExperience(user) {
  if (!isSignedInUser(user) || welcomeShownThisLoad) return;
  welcomeShownThisLoad = true;
  const uidKey = String(user.uid || user.email || 'user').trim().toLowerCase();
  const seenKey = `anipathi_seen_welcome::${uidKey}`;
  const firstName = String(user.name || user.email || 'there').trim().split(/\s+/)[0];
  const isOwner = isOwnerUser(user);

  const ownerBanner = document.getElementById('ownerWelcomeBanner');
  const ownerTitle = document.getElementById('ownerWelcomeTitle');
  if (isOwner) {
    if (ownerTitle) ownerTitle.textContent = `Welcome back, ${firstName}`;
    if (ownerBanner) ownerBanner.classList.remove('is-hidden');
    if (emptyGreeting) emptyGreeting.textContent = `Welcome back, ${firstName} ★`;
  } else if (ownerBanner) {
    ownerBanner.classList.add('is-hidden');
  }

  const isNewUser = !localStorage.getItem(seenKey);
  if (isNewUser) {
    localStorage.setItem(seenKey, '1');
  }

  // Show centered Welcome / Welcome back popup dead-center on screen
  if (welcomeModal && typeof welcomeModal.showModal === 'function') {
    const titleEl = welcomeModal.querySelector('h3');
    const descEl = welcomeModal.querySelector('.limit-modal-desc');
    const hintsEl = welcomeModal.querySelector('.welcome-hints-row');
    if (isNewUser) {
      if (titleEl) titleEl.textContent = 'Welcome to Anipathi';
      if (descEl) descEl.innerHTML = 'Your fast, private AI workspace by <strong>Atech Racers</strong> — ready for everyday creativity and learning.';
      if (hintsEl) hintsEl.classList.remove('is-hidden');
    } else {
      if (titleEl) titleEl.textContent = isOwner ? `★ Welcome back, ${firstName}` : `Welcome back, ${firstName}`;
      if (descEl) descEl.textContent = isOwner
        ? 'Owner Mode is active — you have unlimited access and full Owner Console controls.'
        : 'Great to see you again! Pick up where you left off or start something new.';
      if (hintsEl) hintsEl.classList.add('is-hidden');
    }
    if (!welcomeModal.open) welcomeModal.showModal();
  } else {
    showToast(isNewUser
      ? 'Welcome to Anipathi — Create image, text, write code!'
      : (isOwner ? `★ Welcome back, ${firstName} (Owner Mode)` : `Welcome back, ${firstName}!`));
  }
}

document.getElementById('ownerRefreshStatsBtn')?.addEventListener('click', () => {
  loadOwnerStats();
  showToast('Stats refreshed');
});
document.getElementById('ownerTestLimitBtn')?.addEventListener('click', () => {
  showLimitPopup('daily');
});
document.getElementById('ownerNavBtn')?.addEventListener('click', () => {
  loadOwnerStats();
});
document.getElementById('ctrlEnhanceToggle')?.addEventListener('change', (e) => {
  imagineEnhanceEnabled = Boolean(e.target.checked);
  if (pencilProEnhanceBtn) {
    pencilProEnhanceBtn.classList.toggle('is-active', imagineEnhanceEnabled);
    pencilProEnhanceBtn.setAttribute('aria-pressed', String(imagineEnhanceEnabled));
  }
});
document.getElementById('ctrlResetBannerBtn')?.addEventListener('click', () => {
  localStorage.removeItem('anipathi_dismiss_2_0_creation');
  releasePill?.classList.remove('is-hidden');
  showToast('Home showcase banner restored');
});

// Temporary / Incognito Chat Mode (never saved to history or memories)
let tempChatActive = false;
let tempChatSession = null;
const tempChatBtn = document.getElementById('tempChatBtn');
const tempChatBanner = document.getElementById('tempChatBanner');
const exitTempChatBtn = document.getElementById('exitTempChatBtn');

function setTempChatMode(on) {
  tempChatActive = Boolean(on);
  tempChatSession = tempChatActive
    ? { id: `temp_${Date.now()}`, title: 'Temporary chat', pinned: false, locked: false, archived: false, messages: [], temp: true }
    : null;
  if (tempChatBtn) {
    tempChatBtn.classList.toggle('is-active', tempChatActive);
    tempChatBtn.setAttribute('aria-pressed', String(tempChatActive));
  }
  if (tempChatBanner) tempChatBanner.classList.toggle('is-hidden', !tempChatActive);
  if (tempChatActive) {
    activeChatId = null;
    if (activeChatTitle) activeChatTitle.textContent = 'Temporary chat';
    messagesList.innerHTML = '';
    chatShell?.classList.add('is-empty');
    if (emptyState) messagesList.appendChild(emptyState);
    showToast('Temporary chat on — not saved to history');
  } else {
    if (activeChatTitle) activeChatTitle.textContent = 'Anipathi';
    renderMessages();
    showToast('Back to regular chat');
  }
}

tempChatBtn?.addEventListener('click', () => setTempChatMode(!tempChatActive));
exitTempChatBtn?.addEventListener('click', () => setTempChatMode(false));

// Privacy Center sub-navigation & quick jumps inside Settings
function showPrivacyCenterView(viewId) {
  document.querySelectorAll('.pc-view').forEach((v) => {
    v.classList.toggle('is-hidden', v.id !== viewId);
  });
}

document.querySelectorAll('[data-pc-target]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const target = btn.getAttribute('data-pc-target');
    if (target) showPrivacyCenterView(target);
  });
});

document.querySelectorAll('[data-pc-back]').forEach((btn) => {
  btn.addEventListener('click', () => {
    showPrivacyCenterView(btn.getAttribute('data-pc-back') || 'pcHubView');
  });
});

document.querySelectorAll('[data-jump-settings]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const tab = btn.getAttribute('data-jump-settings');
    if (!tab) return;
    document.querySelector(`.settings-nav-item[data-settings-tab="${tab}"]`)?.click();
  });
});

  // Study hours toggle (persisted locally)
const STUDY_HOURS_KEY = 'anipathi_study_hours_v1';
const LOCKDOWN_MODE_KEY = 'anipathi_lockdown_mode_v1';
const NICKNAME_KEY = 'anipathi_nickname_v1';
const HOME_SUGGESTIONS_KEY = 'anipathi_home_suggestions_v1';

function isLockdownActive() {
  return localStorage.getItem(LOCKDOWN_MODE_KEY) === '1';
}

const lockdownToggle = document.getElementById('lockdownModeToggle');
if (lockdownToggle) {
  lockdownToggle.checked = isLockdownActive();
  lockdownToggle.addEventListener('change', () => {
    localStorage.setItem(LOCKDOWN_MODE_KEY, lockdownToggle.checked ? '1' : '0');
    if (lockdownToggle.checked) {
      webSearchEnabled = false;
      searchToggleBtn?.classList.remove('is-active');
      searchToggleBtn?.setAttribute('aria-pressed', 'false');
    }
    showToast(lockdownToggle.checked ? 'Lockdown mode on — live web search paused' : 'Lockdown mode turned off');
  });
}

function applyNicknameGreeting() {
  const nick = (localStorage.getItem(NICKNAME_KEY) || '').trim();
  const greetEl = document.getElementById('emptyGreeting');
  if (greetEl) {
    greetEl.textContent = nick ? `Ready when you are, ${nick}.` : 'Ready when you are.';
  }
}

const nicknameInput = document.getElementById('nicknameInput');
if (nicknameInput) {
  nicknameInput.value = localStorage.getItem(NICKNAME_KEY) || '';
  nicknameInput.addEventListener('change', () => {
    localStorage.setItem(NICKNAME_KEY, nicknameInput.value.trim());
    applyNicknameGreeting();
    showToast('Nickname saved');
  });
}
applyNicknameGreeting();

function applyHomeSuggestionsToggle() {
  const enabled = localStorage.getItem(HOME_SUGGESTIONS_KEY) !== '0';
  const box = document.getElementById('emptySuggestions');
  if (box) box.classList.toggle('is-hidden', !enabled);
}

const homeSuggestionsToggle = document.getElementById('homeSuggestionsToggle');
if (homeSuggestionsToggle) {
  homeSuggestionsToggle.checked = localStorage.getItem(HOME_SUGGESTIONS_KEY) !== '0';
  homeSuggestionsToggle.addEventListener('change', () => {
    localStorage.setItem(HOME_SUGGESTIONS_KEY, homeSuggestionsToggle.checked ? '1' : '0');
    applyHomeSuggestionsToggle();
  });
}
applyHomeSuggestionsToggle();
const studyHoursToggle = document.getElementById('studyHoursToggle');
if (studyHoursToggle) {
  studyHoursToggle.checked = localStorage.getItem(STUDY_HOURS_KEY) === '1';
  studyHoursToggle.addEventListener('change', () => {
    localStorage.setItem(STUDY_HOURS_KEY, studyHoursToggle.checked ? '1' : '0');
    showToast(studyHoursToggle.checked ? 'Study hours enabled' : 'Study hours turned off');
  });
}

// Live Storage Breakdown viewer (Settings -> Storage)
function formatBytesShort(bytes) {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${bytes} B`;
}

function renderStoragePanel() {
  const totalEl = document.getElementById('storageTotalLabel');
  const barEl = document.getElementById('storageUsedBar');
  const textEl = document.getElementById('storageTextBytes');
  const imgEl = document.getElementById('storageImageBytes');
  if (!totalEl) return;

  let textBytes = 0;
  let imageBytes = 0;
  try {
    (chats || []).forEach((c) => {
      (c.messages || []).forEach((m) => {
        textBytes += new Blob([String(m.content || '')]).size;
        (m.images || []).forEach((img) => {
          imageBytes += String(img || '').length;
        });
      });
    });
  } catch {}
  const totalBytes = textBytes + imageBytes;
  const maxBytes = 5 * 1024 * 1024;
  const pct = Math.min(100, Math.max(totalBytes > 0 ? 2 : 0, (totalBytes / maxBytes) * 100));
  totalEl.textContent = `${formatBytesShort(totalBytes)} of 5.0 MB used`;
  if (barEl) barEl.style.width = `${pct.toFixed(1)}%`;
  if (textEl) textEl.textContent = formatBytesShort(textBytes);
  if (imgEl) imgEl.textContent = formatBytesShort(imageBytes);
}

document.getElementById('refreshStorageBtn')?.addEventListener('click', () => {
  renderStoragePanel();
  showToast('Storage updated');
});
document.querySelector('.settings-nav-item[data-settings-tab="storage"]')?.addEventListener('click', renderStoragePanel);

// Archive all chats from History & Data
document.getElementById('archiveAllChatsBtn')?.addEventListener('click', () => {
  if (!chats.length) { showToast('No chats to archive'); return; }
  if (!confirm('Archive all active chats?')) return;
  chats.forEach((c) => { c.archived = true; });
  saveJSON(STORAGE_KEYS.chats, chats);
  renderHistory();
  if (typeof renderArchivedList === 'function') renderArchivedList();
  showToast('All chats archived');
});

const limitReachedModal = document.getElementById('limitReachedModal');
const limitModalTitle = document.getElementById('limitModalTitle');
const limitModalDesc = document.getElementById('limitModalDesc');
const limitModalOkBtn = document.getElementById('limitModalOkBtn');
const limitViewUsageBtn = document.getElementById('limitViewUsageBtn');

function showLimitPopup(kind = 'daily') {
  if (!limitReachedModal) {
    showToast('Usage limit reached (100% used)');
    return;
  }
  const copy = {
    daily: {
      title: 'Daily limit reached',
      desc: "You've used 100% of your daily message allowance. Your limit resets automatically tomorrow."
    },
    weekly: {
      title: 'Weekly limit reached',
      desc: "You've used 100% of your weekly message allowance. It resets automatically on a rolling 7-day window."
    },
    image: {
      title: 'Image limit reached',
      desc: "You've used 100% of your daily Pencil 1 image allowance. Your image limit resets automatically tomorrow."
    }
  };
  const chosen = copy[kind] || copy.daily;
  if (limitModalTitle) limitModalTitle.textContent = chosen.title;
  if (limitModalDesc) limitModalDesc.textContent = chosen.desc;
  if (!limitReachedModal.open) limitReachedModal.showModal();
}

function checkStrictLimitBeforeSend(kind = 'message') {
  if (isOwnerUser(currentUser)) return false;
  const log = loadUsageLog();
  const today = log[getTodayKey(0)] || { msgs: 0, imgs: 0 };
  if (kind === 'image') {
    if ((today.imgs || 0) >= DAILY_IMG_CAP) {
      showLimitPopup('image');
      return true;
    }
    return false;
  }
  if ((today.msgs || 0) >= DAILY_MSG_CAP) {
    showLimitPopup('daily');
    return true;
  }
  let weekMsgs = 0;
  for (let i = 0; i < 7; i++) weekMsgs += log[getTodayKey(i)]?.msgs || 0;
  if (weekMsgs >= WEEKLY_MSG_CAP) {
    showLimitPopup('weekly');
    return true;
  }
  return false;
}

if (limitModalOkBtn && limitReachedModal) {
  limitModalOkBtn.addEventListener('click', () => limitReachedModal.close());
}
if (limitViewUsageBtn && limitReachedModal) {
  limitViewUsageBtn.addEventListener('click', () => {
    limitReachedModal.close();
    if (typeof openSettingsPanel === 'function') openSettingsPanel('usage');
    else document.getElementById('topbarSettingsBtn')?.click();
  });
}
if (limitReachedModal) {
  limitReachedModal.addEventListener('click', (e) => {
    if (e.target === limitReachedModal) limitReachedModal.close();
  });
}

function getTodayKey(offsetDays = 0) {
  const d = new Date();
  d.setDate(d.getDate() - offsetDays);
  return d.toISOString().slice(0, 10);
}

function getAccountUsageKey() {
  if (isSignedInUser(currentUser)) {
    const id = String(currentUser.uid || currentUser.email || 'user').trim().toLowerCase();
    return `${USAGE_KEY}::${id}`;
  }
  return `${USAGE_KEY}::guest`;
}

function loadUsageLog() {
  const raw = loadJSON(getAccountUsageKey(), {});
  return raw && typeof raw === 'object' ? raw : {};
}

function recordUsageEvent(kind) {
  const log = loadUsageLog();
  const key = getTodayKey(0);
  if (!log[key]) log[key] = { msgs: 0, imgs: 0 };
  if (kind === 'img') {
    // Creating a Pencil 1 image also counts toward message usage
    log[key].imgs = (log[key].imgs || 0) + 1;
    log[key].msgs = (log[key].msgs || 0) + 1;
  } else {
    log[key].msgs = (log[key].msgs || 0) + 1;
  }
  // Keep last 120 days
  const keys = Object.keys(log).sort();
  if (keys.length > 120) keys.slice(0, keys.length - 120).forEach((k) => delete log[k]);
  saveJSON(getAccountUsageKey(), log);
  if (kind === 'img' && log[key].imgs >= 3 && !isOwnerUser(currentUser)) {
    const pctLeft = Math.max(0, Math.round(((DAILY_IMG_CAP - log[key].imgs) / DAILY_IMG_CAP) * 100));
    showToast(`Pencil 1: ${pctLeft}% left today`);
  }
  syncLimitDisabledUI();
}

function syncLimitDisabledUI() {
  const owner = isOwnerUser(currentUser);
  const log = loadUsageLog();
  const today = log[getTodayKey(0)] || { msgs: 0, imgs: 0 };
  let weekMsgs = 0;
  for (let i = 0; i < 7; i++) weekMsgs += log[getTodayKey(i)]?.msgs || 0;

  const msgLimitFull = !owner && ((today.msgs || 0) >= DAILY_MSG_CAP || weekMsgs >= WEEKLY_MSG_CAP);
  const imgLimitFull = !owner && (today.imgs || 0) >= DAILY_IMG_CAP;
  const guestBlocked = !isSignedInUser(currentUser);

  if (sendBtn) {
    sendBtn.classList.toggle('is-limit-locked', msgLimitFull);
    sendBtn.setAttribute('aria-disabled', String(msgLimitFull));
    sendBtn.title = msgLimitFull ? 'Usage limit reached' : 'Send';
  }
  if (menuImagineBtn) {
    const lockImg = guestBlocked || imgLimitFull || msgLimitFull;
    menuImagineBtn.classList.toggle('is-locked', lockImg);
    const subSpan = menuImagineBtn.querySelector('.menu-item-body span');
    if (subSpan) {
      if (guestBlocked) subSpan.textContent = 'Sign in required';
      else if (imgLimitFull) subSpan.textContent = 'Daily image limit reached';
      else if (msgLimitFull) subSpan.textContent = 'Usage limit reached';
      else subSpan.textContent = 'Draw anything with Pencil 1';
    }
  }
  if (tryPencilBtn) {
    tryPencilBtn.classList.toggle('is-limit-locked', guestBlocked || imgLimitFull || msgLimitFull);
  }
}

function renderUsagePanel() {
  syncOwnerUI();
  syncLimitDisabledUI();
  if (isOwnerUser(currentUser)) {
    ['dailyUsagePct', 'weeklyUsagePct', 'imageUsagePct'].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.textContent = 'Unlimited';
    });
    ['dailyUsageText', 'weeklyUsageText', 'imageUsageText'].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.textContent = 'Owner account — no cap';
    });
    ['dailyUsageBar', 'weeklyUsageBar', 'imageUsageBar'].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.style.width = '100%';
    });
    renderUsageChart(currentUsageRange);
    return;
  }
  const log = loadUsageLog();
  const today = log[getTodayKey(0)] || { msgs: 0, imgs: 0 };
  let weekMsgs = 0;
  for (let i = 0; i < 7; i++) weekMsgs += log[getTodayKey(i)]?.msgs || 0;

  const setMeter = (pctId, textId, barId, used, cap, periodLabel) => {
    const pctLeft = Math.max(0, Math.round(((cap - used) / cap) * 100));
    const pctUsed = Math.min(100, Math.round((used / cap) * 100));
    const pEl = document.getElementById(pctId);
    const tEl = document.getElementById(textId);
    const bEl = document.getElementById(barId);
    if (pEl) pEl.textContent = `${pctLeft}% remaining`;
    if (tEl) tEl.textContent = `${pctUsed}% used ${periodLabel}`;
    if (bEl) bEl.style.width = `${pctUsed}%`;
  };

  setMeter('dailyUsagePct', 'dailyUsageText', 'dailyUsageBar', today.msgs, DAILY_MSG_CAP, 'today');
  setMeter('weeklyUsagePct', 'weeklyUsageText', 'weeklyUsageBar', weekMsgs, WEEKLY_MSG_CAP, 'this week');
  setMeter('imageUsagePct', 'imageUsageText', 'imageUsageBar', today.imgs, DAILY_IMG_CAP, 'today');
  renderUsageChart(currentUsageRange);
}

function renderUsageChart(range) {
  const chart = document.getElementById('usageBarChart');
  if (!chart) return;
  const log = loadUsageLog();
  let buckets = [];
  let msgCapPerBucket = DAILY_MSG_CAP;
  let imgCapPerBucket = DAILY_IMG_CAP;

  if (range === 'daily') {
    for (let i = 6; i >= 0; i--) {
      const key = getTodayKey(i);
      const d = new Date(key + 'T00:00:00');
      const lbl = i === 0 ? 'Today' : d.toLocaleDateString('en-US', { weekday: 'short' });
      buckets.push({ label: lbl, msgs: log[key]?.msgs || 0, imgs: log[key]?.imgs || 0 });
    }
  } else if (range === 'weekly') {
    msgCapPerBucket = WEEKLY_MSG_CAP;
    imgCapPerBucket = DAILY_IMG_CAP * 7;
    for (let w = 3; w >= 0; w--) {
      let msgs = 0; let imgs = 0;
      for (let d = 0; d < 7; d++) {
        const entry = log[getTodayKey(w * 7 + d)];
        if (entry) { msgs += entry.msgs || 0; imgs += entry.imgs || 0; }
      }
      buckets.push({ label: w === 0 ? 'This wk' : `${w}w ago`, msgs, imgs });
    }
  } else {
    msgCapPerBucket = DAILY_MSG_CAP * 30;
    imgCapPerBucket = DAILY_IMG_CAP * 30;
    const now = new Date();
    for (let m = 5; m >= 0; m--) {
      const dt = new Date(now.getFullYear(), now.getMonth() - m, 1);
      const prefix = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
      let msgs = 0; let imgs = 0;
      for (const [k, v] of Object.entries(log)) {
        if (k.startsWith(prefix)) { msgs += v?.msgs || 0; imgs += v?.imgs || 0; }
      }
      buckets.push({ label: dt.toLocaleDateString('en-US', { month: 'short' }), msgs, imgs });
    }
  }

  let totalMsgPct = 0; let totalImgPct = 0; let peakLbl = '—'; let peakPct = 0;
  const rows = buckets.map((b) => {
    const msgPct = Math.min(100, Math.round((b.msgs / msgCapPerBucket) * 100));
    const imgPct = Math.min(100, Math.round((b.imgs / imgCapPerBucket) * 100));
    totalMsgPct += msgPct;
    totalImgPct += imgPct;
    const top = Math.max(msgPct, imgPct);
    if (top > peakPct) { peakPct = top; peakLbl = b.label; }
    return { label: b.label, msgPct, imgPct };
  });

  const avgMsgPct = Math.round(totalMsgPct / Math.max(1, rows.length));
  const avgImgPct = Math.round(totalImgPct / Math.max(1, rows.length));
  const sM = document.getElementById('statTotalMsgs');
  const sI = document.getElementById('statTotalImgs');
  const sP = document.getElementById('statPeakLabel');
  if (sM) sM.textContent = `${avgMsgPct}%`;
  if (sI) sI.textContent = `${avgImgPct}%`;
  if (sP) sP.textContent = peakLbl;

  // Render crisp SVG point-and-line chart with Y-axis %, gridlines, shaded area, and data dots
  const W = 580;
  const H = 205;
  const padL = 42;
  const padR = 20;
  const padT = 18;
  const padB = 34;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;
  const maxY = Math.max(25, Math.ceil(Math.max(peakPct, 10) / 25) * 25);
  const stepX = rows.length > 1 ? plotW / (rows.length - 1) : 0;
  const xAt = (i) => (rows.length > 1 ? padL + i * stepX : padL + plotW / 2);
  const yAt = (val) => padT + plotH - (Math.min(maxY, val) / maxY) * plotH;

  let gridSvg = '';
  for (let g = 0; g <= 4; g++) {
    const val = Math.round((maxY * g) / 4);
    const y = yAt(val).toFixed(1);
    gridSvg +=
      `<line x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}" stroke="currentColor" stroke-opacity="0.1" stroke-dasharray="3 4" />` +
      `<text x="${padL - 8}" y="${(Number(y) + 4).toFixed(1)}" text-anchor="end" font-size="11" fill="currentColor" opacity="0.55">${val}%</text>`;
  }

  const msgPts = rows.map((r, i) => [xAt(i), yAt(r.msgPct), r.msgPct, r.label]);
  const imgPts = rows.map((r, i) => [xAt(i), yAt(r.imgPct), r.imgPct, r.label]);
  const toLine = (pts) => pts.map((p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');
  const toArea = (pts) => {
    if (!pts.length) return '';
    const base = (padT + plotH).toFixed(1);
    return `M${pts[0][0].toFixed(1)},${base} ` + pts.map((p) => `L${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ') + ` L${pts[pts.length - 1][0].toFixed(1)},${base} Z`;
  };

  const dotsSvg = (pts, color, kind) =>
    pts
      .map(
        (p) =>
          `<g class="lg-point">` +
            `<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="4.5" fill="${color}" stroke="#FFFFFF" stroke-width="2"><title>${escapeHtml(p[3])} · ${kind}: ${p[2]}%</title></circle>` +
            (p[2] > 0
              ? `<text x="${p[0].toFixed(1)}" y="${Math.max(12, p[1] - 10).toFixed(1)}" text-anchor="middle" font-size="10.5" font-weight="700" fill="${color}">${p[2]}%</text>`
              : '') +
          `</g>`
      )
      .join('');

  const xLabelsSvg = rows
    .map(
      (r, i) =>
        `<text x="${xAt(i).toFixed(1)}" y="${H - 10}" text-anchor="middle" font-size="11.5" fill="currentColor" opacity="0.65">${escapeHtml(r.label)}</text>`
    )
    .join('');

  chart.innerHTML =
    `<svg class="usage-line-svg" viewBox="0 0 ${W} ${H}" width="100%" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Usage percentage line graph">` +
      `<defs>` +
        `<linearGradient id="lgMsgGrad" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#252525" stop-opacity="0.18"/><stop offset="100%" stop-color="#252525" stop-opacity="0.01"/></linearGradient>` +
        `<linearGradient id="lgImgGrad" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#B8734F" stop-opacity="0.28"/><stop offset="100%" stop-color="#B8734F" stop-opacity="0.02"/></linearGradient>` +
      `</defs>` +
      gridSvg +
      `<path d="${toArea(msgPts)}" fill="url(#lgMsgGrad)" />` +
      `<path d="${toArea(imgPts)}" fill="url(#lgImgGrad)" />` +
      `<polyline points="${toLine(msgPts)}" fill="none" stroke="#252525" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" />` +
      `<polyline points="${toLine(imgPts)}" fill="none" stroke="#B8734F" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" />` +
      dotsSvg(msgPts, '#252525', 'Messages') +
      dotsSvg(imgPts, '#B8734F', 'Images') +
      xLabelsSvg +
    `</svg>`;
}

document.querySelectorAll('.usage-tab-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    const tab = btn.getAttribute('data-usage-tab');
    document.querySelectorAll('.usage-tab-btn').forEach((b) => b.classList.toggle('is-active', b === btn));
    document.getElementById('usageOverviewView')?.classList.toggle('is-hidden', tab !== 'overview');
    document.getElementById('usageAnalyticsView')?.classList.toggle('is-hidden', tab !== 'analytics');
    if (tab === 'analytics') renderUsageChart(currentUsageRange);
  });
});

document.querySelectorAll('.analytics-range-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    currentUsageRange = btn.getAttribute('data-chart-range') || 'daily';
    document.querySelectorAll('.analytics-range-btn').forEach((b) => b.classList.toggle('is-active', b === btn));
    renderUsageChart(currentUsageRange);
  });
});

// Introducing Pencil 1 banner stays permanently visible on the empty new chat screen
if (releasePill) {
  releasePill.classList.remove('is-hidden');
}
if (closeWhatsNewBtn) closeWhatsNewBtn.addEventListener('click', closeWhatsNewPopup);
if (tryWhatsNewBtn) tryWhatsNewBtn.addEventListener('click', closeWhatsNewPopup);
if (whatsNewModal) {
  whatsNewModal.addEventListener('click', (e) => {
    if (e.target === whatsNewModal) closeWhatsNewPopup();
  });
}

stopBtn.addEventListener('click', () => { if (activeAbortController) activeAbortController.abort(); });
composerForm.addEventListener('submit', handleSend);
closeLightboxBtn.addEventListener('click', () => imageLightbox.close());
imageLightbox.addEventListener('click', (e) => { if (e.target === imageLightbox) imageLightbox.close(); });

// Clear old fake placeholder Google session automatically
if (currentUser && currentUser.email === 'google-account@local') {
  currentUser = null;
  localStorage.removeItem(STORAGE_KEYS.session);
}

function syncMobileSidebarDefault() {
  if (window.innerWidth <= 768) {
    sidebar.classList.add('is-collapsed');
    expandSidebarBtn.classList.remove('is-hidden');
  }
}

applyAppearance();
initVoiceInput();
syncMobileSidebarDefault();
renderLastAccountCard();
syncLimitDisabledUI();
dismissSplashScreen();
// Gently wake up the Render backend in the background as soon as the app opens
if (API_BASE) { fetch(apiUrl('/api/health')).catch(() => {}); }

if (currentUser && currentUser.provider === 'guest') {
  if (landingDismissed) enterWorkspace(currentUser);
}

function attachFirebaseAuthObserver() {
  if (!window.AnipathiAuth?.onAuthChange) return;
  if (window.AnipathiAuth.completeEmailLinkSignIn) {
    window.AnipathiAuth.completeEmailLinkSignIn()
      .then((profile) => {
        if (profile) {
          landingDismissed = true;
          enterWorkspace(profile, { showSplash: true });
        }
      })
      .catch((err) => {
        authFeedback.classList.remove('is-success');
        authFeedback.textContent = window.AnipathiAuth?.formatAuthError
          ? window.AnipathiAuth.formatAuthError(err)
          : (err?.message || 'Could not complete email sign-in.');
      });
  }
  window.AnipathiAuth.onAuthChange((fbUser) => {
    if (fbUser) {
      currentUser = fbUser;
      saveJSON(STORAGE_KEYS.session, currentUser);
      if (landingDismissed) {
        enterWorkspace(fbUser);
      } else if (launchSiteBtn) {
        launchSiteBtn.textContent = 'Go to Web App →';
      }
      syncOwnerUI();
  syncLimitDisabledUI();
    } else if (isSignedInUser(currentUser)) {
      currentUser = null;
      localStorage.removeItem(STORAGE_KEYS.session);
      updateAccountChrome();
      settingsView.classList.add('is-hidden');
      workspaceView.classList.add('is-hidden');
      if (landingDismissed) authView.classList.remove('is-hidden');
    }
  });
}

if (window.AnipathiAuth) attachFirebaseAuthObserver();
else window.addEventListener('anipathi-auth-ready', attachFirebaseAuthObserver, { once: true });
