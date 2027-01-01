const MARKETING = {
  storageKey: 'dimad_marketing_v2',
  legacyKey: 'dimad_marketing_v1',
  pane: 'home',
  pendingPane: '',
  studioView: 'board',
  libraryCategory: 'all',
  libraryQuery: '',
  showArchived: false,
  selectedDocId: '',
  docEditing: false,
  docDraft: null,
  docHistoryOpen: false,
  docHistoryId: '',
  selectedContentId: '',
  contentQuery: '',
  contentStatus: 'all',
  contentPlatform: 'all',
  contentType: 'all',
  contentCampaign: 'all',
  contentTopic: 'all',
  aiOpen: false,
  aiExpanded: false,
  review: null,

  dests: [
    { id: 'home', label: 'Marketing Home' },
    { id: 'library', label: 'Library' },
    { id: 'studio', label: 'Studio' },
    { id: 'analytics', label: 'Analytics' }
  ],
  studioViews: [
    { id: 'calendar', label: 'Calendar' },
    { id: 'board', label: 'Board' },
    { id: 'library', label: 'Library' }
  ],
  categories: [
    { id: 'brand', label: 'Brand & Identity' },
    { id: 'audience', label: 'Audience & Market' },
    { id: 'strategy', label: 'Strategy & Planning' }
  ],
  docTypes: {
    brand: [
      { id: 'mission', label: 'Mission, vision, values' },
      { id: 'personality', label: 'Personality & positioning' },
      { id: 'voice', label: 'Brand voice' },
      { id: 'messaging', label: 'Messaging guidelines' },
      { id: 'visual', label: 'Visual direction' },
      { id: 'products', label: 'Products & services' }
    ],
    audience: [
      { id: 'icp', label: 'Ideal customer profile' },
      { id: 'segments', label: 'Audience segments' },
      { id: 'motivations', label: 'Needs & motivations' },
      { id: 'competitors', label: 'Competitors' },
      { id: 'influences', label: 'Influential brands' },
      { id: 'research', label: 'Market research' }
    ],
    strategy: [
      { id: 'plan', label: 'Marketing plan' },
      { id: 'content-strategy', label: 'Content strategy' },
      { id: 'goals', label: 'Goals & priorities' },
      { id: 'platforms', label: 'Platforms' },
      { id: 'themes', label: 'Content themes' },
      { id: 'decision', label: 'Marketing decision' }
    ]
  },
  contentTypes: [
    { id: 'post', label: 'Social post' },
    { id: 'short-video', label: 'Short-form video' },
    { id: 'long-video', label: 'Long-form video' },
    { id: 'article', label: 'Article' },
    { id: 'newsletter', label: 'Newsletter' },
    { id: 'idea', label: 'Idea / inspiration' },
    { id: 'image', label: 'Image concept' },
    { id: 'custom', label: 'Custom format' }
  ],
  statuses: ['idea', 'draft', 'ready', 'scheduled', 'published'],
  platforms: ['Instagram', 'LinkedIn', 'TikTok', 'YouTube', 'X', 'Blog', 'Email', 'Newsletter', 'Podcast', 'Facebook', 'Threads', 'Pinterest'],

  escape(value) {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  },

  now() {
    return new Date().toISOString();
  },

  uid(prefix) {
    return prefix + '-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  },

  fmtDate(value) {
    if (!value) return '';
    const raw = String(value);
    const date = /^\d{4}-\d{2}-\d{2}$/.test(raw) ? new Date(raw + 'T00:00:00') : new Date(raw);
    if (Number.isNaN(date.getTime())) return raw.slice(0, 10);
    return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  },

  fmtStamp(value) {
    if (!value) return '';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '';
    return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
  },

  fmtChatStamp(value) {
    if (!value) return '';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '';
    return date.toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  },

  statusLabel(status) {
    return String(status || 'draft').replace(/^\w/, (c) => c.toUpperCase());
  },

  typeLabel(type) {
    return (this.contentTypes.find((item) => item.id === type) || {}).label || 'Content';
  },

  categoryLabel(id) {
    return (this.categories.find((item) => item.id === id) || {}).label || 'Library';
  },

  docTypeLabel(category, type) {
    return ((this.docTypes[category] || []).find((item) => item.id === type) || {}).label || 'Document';
  },

  demoDoc(partial) {
    return {
      tags: [],
      links: [],
      archived: false,
      demo: true,
      revisions: [],
      createdAt: '2026-12-20T10:00:00.000Z',
      updatedAt: '2026-12-28T15:00:00.000Z',
      ...partial
    };
  },

  demoContent(partial) {
    return {
      campaign: '',
      topic: '',
      goal: '',
      date: '',
      time: '12:00',
      liveUrl: '',
      assetIds: [],
      linkedDocIds: [],
      demo: true,
      createdAt: '2026-12-22T10:00:00.000Z',
      updatedAt: '2026-12-29T12:00:00.000Z',
      ...partial
    };
  },

  demoStore() {
    return {
      version: 2,
      usingDemo: true,
      onboarded: false,
      importedScheduler: false,
      profile: {
        name: 'Lumen Desk',
        description: 'Clear offer and weekly content help for independent consultants who sell expertise.',
        audience: 'independent consultants and small studio owners'
      },
      strategySummary: 'Stay visible every week with useful owner notes, then invite the right people into a short consult.',
      priorities: [
        'Publish two owner notes a week',
        'Keep the consult offer obvious',
        'Turn audience questions into Library knowledge'
      ],
      library: [
        this.demoDoc({
          id: 'demo-voice',
          category: 'brand',
          type: 'voice',
          title: 'Brand voice',
          body: 'Warm, direct, and specific. Write like a working owner. No hype, no jargon stacks, no fake urgency.',
          links: ['demo-icp']
        }),
        this.demoDoc({
          id: 'demo-mission',
          category: 'brand',
          type: 'mission',
          title: 'Mission and positioning',
          body: 'Lumen Desk helps independent consultants explain what they do, who it is for, and why someone should book a conversation.'
        }),
        this.demoDoc({
          id: 'demo-offer',
          category: 'brand',
          type: 'products',
          title: 'Offer: Clarity consult',
          body: 'A 45-minute consult that turns a muddy offer into one sentence, one audience, and one next piece of content.'
        }),
        this.demoDoc({
          id: 'demo-icp',
          category: 'audience',
          type: 'icp',
          title: 'Ideal customer',
          body: 'Independent consultants who already have clients, but whose marketing lives in chat threads and unfinished drafts.',
          links: ['demo-voice', 'demo-plan']
        }),
        this.demoDoc({
          id: 'demo-needs',
          category: 'audience',
          type: 'motivations',
          title: 'Needs and motivations',
          body: 'They want a steadier pipeline without becoming a content machine. They care about sounding like themselves.'
        }),
        this.demoDoc({
          id: 'demo-plan',
          category: 'strategy',
          type: 'plan',
          title: 'Q1 marketing plan',
          body: 'One offer, two weekly posts, one monthly note. LinkedIn for trust, Instagram for reminders, email for the people already paying attention.',
          links: ['demo-icp', 'demo-goals']
        }),
        this.demoDoc({
          id: 'demo-goals',
          category: 'strategy',
          type: 'goals',
          title: 'Current priorities',
          body: '1. Publish two owner notes a week.\n2. Keep the consult offer obvious.\n3. Save audience questions into Library the same day.'
        }),
        this.demoDoc({
          id: 'demo-themes',
          category: 'strategy',
          type: 'themes',
          title: 'Content themes',
          body: 'Offer clarity. Weekly consistency. Owner-operated marketing. Quiet proof from real client work.'
        })
      ],
      content: [
        this.demoContent({
          id: 'demo-idea-1',
          type: 'idea',
          title: 'The cost of explaining your offer three different ways',
          body: 'A short post about why inconsistent language makes good work harder to buy.',
          status: 'idea',
          platform: 'LinkedIn',
          topic: 'Offer clarity',
          goal: 'Keep the consult offer obvious',
          linkedDocIds: ['demo-voice', 'demo-offer']
        }),
        this.demoContent({
          id: 'demo-draft-1',
          type: 'post',
          title: 'Owner note: one sentence before one post',
          body: 'If the offer is muddy, more posts will not fix it. Write the sentence first. Then make the week\'s content serve that sentence.',
          status: 'draft',
          platform: 'LinkedIn',
          campaign: 'January consistency',
          topic: 'Offer clarity',
          goal: 'Keep the consult offer obvious',
          linkedDocIds: ['demo-voice', 'demo-plan']
        }),
        this.demoContent({
          id: 'demo-ready-1',
          type: 'newsletter',
          title: 'January note: a quieter marketing week',
          body: 'This month we are keeping one offer, two posts, and a Friday note. If you want the sentence-first worksheet, reply and I will send it.',
          status: 'ready',
          platform: 'Email',
          campaign: 'January consistency',
          topic: 'Weekly consistency',
          goal: 'Publish two owner notes a week'
        }),
        this.demoContent({
          id: 'demo-sched-1',
          type: 'post',
          title: 'What I stopped tracking this quarter',
          body: 'I stopped counting vanity metrics I cannot act on. I still track conversations, booked consults, and whether the week\'s two notes actually shipped.',
          status: 'scheduled',
          platform: 'Instagram',
          date: '2027-01-02',
          campaign: 'January consistency',
          topic: 'Quiet proof',
          goal: 'Publish two owner notes a week'
        }),
        this.demoContent({
          id: 'demo-sched-2',
          type: 'short-video',
          title: '60 seconds: say the offer out loud',
          body: 'Hook: If you cannot say who you help in one breath, your homepage is doing too much work.\nClose: Try the sentence, then make this week\'s post serve it.',
          status: 'scheduled',
          platform: 'TikTok',
          date: '2027-01-08',
          campaign: 'January consistency',
          topic: 'Offer clarity',
          goal: 'Keep the consult offer obvious'
        }),
        this.demoContent({
          id: 'demo-pub-1',
          type: 'article',
          title: 'Marketing for people who already have the work',
          body: 'Most independent consultants do not need a brand campaign. They need a remembered offer and a weekly habit.',
          status: 'published',
          platform: 'Blog',
          date: '2026-12-18',
          liveUrl: 'https://example.com/lumen-desk/remembered-offer',
          campaign: 'Foundation',
          topic: 'Owner-operated marketing',
          goal: 'Publish two owner notes a week',
          publishedAt: '2026-12-18T14:00:00.000Z'
        })
      ],
      activity: [
        { id: 'demo-act-1', title: 'Demo workspace loaded for Lumen Desk', at: '2026-12-29T12:00:00.000Z', demo: true }
      ],
      ai: this.helloMessages()
    };
  },

  helloMessages() {
    return [
      {
        id: this.uid('ai'),
        role: 'ai',
        text: 'I am dimad AI. In Marketing I can read saved Library knowledge and Studio work. If I draft something useful, I will offer to save it as a real record. Nothing overwrites your brand or strategy until you approve it.',
        at: this.now()
      }
    ];
  },

  migrateV1(raw) {
    const store = this.demoStore();
    store.usingDemo = false;
    store.onboarded = true;
    store.profile = raw.profile || store.profile;
    store.library = (raw.library || []).map((item) => ({
      id: item.id || this.uid('doc'),
      category: item.kind === 'audience' ? 'audience' : item.kind === 'strategy' || item.kind === 'decision' ? 'strategy' : 'brand',
      type: item.kind === 'decision' ? 'decision' : item.kind === 'audience' ? 'icp' : item.kind === 'offer' ? 'products' : item.kind === 'strategy' ? 'plan' : 'voice',
      title: item.title || 'Untitled document',
      body: item.body || '',
      tags: item.tags || [],
      links: [],
      archived: false,
      demo: false,
      revisions: [],
      createdAt: item.createdAt || this.now(),
      updatedAt: item.updatedAt || this.now()
    }));
    store.content = (raw.drafts || []).map((item) => ({
      id: item.id || this.uid('cnt'),
      type: item.type === 'newsletter' ? 'newsletter' : item.type === 'script' ? 'short-video' : 'post',
      title: item.title || 'Untitled content',
      body: item.body || '',
      status: item.status === 'scheduled' ? 'scheduled' : 'draft',
      platform: item.platform || 'Instagram',
      campaign: '',
      topic: '',
      goal: '',
      date: item.date || '',
      time: '12:00',
      liveUrl: '',
      assetIds: [],
      linkedDocIds: [],
      demo: false,
      createdAt: item.createdAt || this.now(),
      updatedAt: item.updatedAt || this.now()
    }));
    store.activity = raw.activity || [];
    store.ai = raw.ai || store.ai;
    this.ensureChats(store);
    store.strategySummary = store.profile.description || '';
    store.priorities = [];
    return store;
  },

  isUnchangedSchedulerSeed(row) {
    if (!row || typeof SCHEDULER === 'undefined' || !Array.isArray(SCHEDULER.seed)) return false;
    return SCHEDULER.seed.some((seed) => String(seed.id) === String(row.id || row.sourceLegacyId) && seed.title === row.title);
  },

  stripImportedSeeds(store) {
    const next = (store.content || []).filter((item) => !(item.sourceLegacyId && this.isUnchangedSchedulerSeed(item)));
    const changed = next.length !== (store.content || []).length;
    if (changed) store.content = next;
    return changed;
  },

  syncDemoFlag(store) {
    const library = store.library || [];
    const content = store.content || [];
    store.usingDemo = library.length + content.length > 0 && library.every((item) => item.demo) && content.every((item) => item.demo);
  },

  importScheduler(store) {
    if (store.usingDemo) return store;
    if (store.importedScheduler || typeof SCHEDULER === 'undefined' || !SCHEDULER.load) return store;
    const existing = new Set(store.content.map((item) => String(item.sourceLegacyId || '')));
    SCHEDULER.load().forEach((row) => {
      if (!row || existing.has(String(row.id))) return;
      if (this.isUnchangedSchedulerSeed(row)) return;
      const already = store.content.some((item) => item.title === row.title && item.date === row.date && item.platform === row.platform);
      if (already) return;
      store.content.push({
        id: 'legacy-' + row.id,
        sourceLegacyId: String(row.id),
        type: 'post',
        title: row.title || 'Imported post',
        body: row.caption || '',
        status: row.posted || row.status === 'Published' ? 'published' : row.date ? 'scheduled' : 'draft',
        platform: row.platform || 'Instagram',
        campaign: '',
        topic: '',
        goal: '',
        date: row.date || '',
        time: row.time || '12:00',
        liveUrl: '',
        assetIds: row.mediaIds || [],
        linkedDocIds: [],
        demo: false,
        createdAt: this.now(),
        updatedAt: this.now()
      });
    });
    store.importedScheduler = true;
    return store;
  },

  load() {
    try {
      const raw = JSON.parse(localStorage.getItem(this.storageKey) || 'null');
      if (raw && raw.version === 2 && Array.isArray(raw.library) && Array.isArray(raw.content)) {
        raw.ai = Array.isArray(raw.ai) && raw.ai.length ? raw.ai : this.helloMessages();
        raw.activity = Array.isArray(raw.activity) ? raw.activity : [];
        raw.priorities = Array.isArray(raw.priorities) ? raw.priorities : [];
        const hadChats = Array.isArray(raw.chats) && raw.chats.length;
        const missingThreads = (raw.library || []).some((doc) => !doc.chatId);
        this.ensureChats(raw);
        this.ensureDocThreads(raw);
        const wasImported = !!raw.importedScheduler;
        const beforeDemo = !!raw.usingDemo;
        if (raw.usingDemo) {
          raw.content = (raw.content || []).filter((item) => item.demo);
        }
        this.importScheduler(raw);
        const stripped = this.stripImportedSeeds(raw);
        this.syncDemoFlag(raw);
        if (!hadChats || missingThreads || !wasImported || stripped || beforeDemo !== raw.usingDemo) this.persist(raw);
        return raw;
      }
    } catch (err) { /* empty */ }
    let store = null;
    try {
      const legacy = JSON.parse(localStorage.getItem(this.legacyKey) || 'null');
      if (legacy && Array.isArray(legacy.library)) store = this.migrateV1(legacy);
    } catch (err) { /* empty */ }
    if (!store) store = this.demoStore();
    store = this.importScheduler(store);
    this.stripImportedSeeds(store);
    this.ensureChats(store);
    this.ensureDocThreads(store);
    this.persist(store);
    return store;
  },

  chatTitle(messages) {
    const user = (messages || []).find((msg) => msg.role === 'user' && String(msg.text || '').trim());
    if (!user) return 'New chat';
    const title = String(user.text).replace(/\s+/g, ' ').trim();
    return title.length > 42 ? title.slice(0, 41) + '…' : title;
  },

  activeChat(store) {
    return (store.chats || []).find((chat) => chat.id === store.activeChatId) || (store.chats || [])[0] || null;
  },

  ensureChats(store) {
    if (!Array.isArray(store.chats) || !store.chats.length) {
      const messages = Array.isArray(store.ai) && store.ai.length ? store.ai : this.helloMessages();
      store.chats = [{
        id: this.uid('chat'),
        title: this.chatTitle(messages),
        messages,
        createdAt: this.now(),
        updatedAt: this.now()
      }];
    }
    store.chats.forEach((chat) => {
      if (!Array.isArray(chat.messages) || !chat.messages.length) chat.messages = this.helloMessages();
      if (!chat.title) chat.title = this.chatTitle(chat.messages);
    });
    if (!store.activeChatId || !store.chats.some((chat) => chat.id === store.activeChatId)) {
      store.activeChatId = store.chats[0].id;
    }
    store.ai = this.activeChat(store).messages;
    return store;
  },

  syncActiveChat(store) {
    this.ensureChats(store);
    const chat = this.activeChat(store);
    chat.messages = store.ai;
    chat.updatedAt = this.now();
    chat.title = this.chatTitle(chat.messages);
    return chat;
  },

  persist(store) {
    localStorage.setItem(this.storageKey, JSON.stringify(store));
    this.syncHubChats(store);
  },

  docThreadHello(doc) {
    return [{
      id: this.uid('ai'),
      role: 'ai',
      text: 'This thread belongs to ' + (doc.title || 'this document') + '. Ask me to revise it, and I will update the open document as we go.',
      at: this.now()
    }];
  },

  ensureDocThreads(store) {
    this.ensureChats(store);
    (store.library || []).forEach((doc) => {
      let chat = (doc.chatId && (store.chats || []).find((row) => row.id === doc.chatId))
        || (store.chats || []).find((row) => row.docId === doc.id);
      if (!chat) {
        chat = {
          id: this.uid('chat'),
          title: doc.title || 'Document thread',
          docId: doc.id,
          messages: this.docThreadHello(doc),
          createdAt: this.now(),
          updatedAt: this.now()
        };
        store.chats.push(chat);
      }
      chat.docId = doc.id;
      if (doc.title) chat.title = doc.title;
      doc.chatId = chat.id;
      if (!Array.isArray(doc.revisions)) doc.revisions = [];
    });
    return store;
  },

  bindOpenDocumentThread(store) {
    if (this.pane !== 'library' || !this.selectedDocId) return store;
    this.ensureDocThreads(store);
    const doc = (store.library || []).find((row) => row.id === this.selectedDocId);
    if (!doc || !doc.chatId || store.activeChatId === doc.chatId) return store;
    this.syncActiveChat(store);
    const chat = (store.chats || []).find((row) => row.id === doc.chatId);
    if (!chat) return store;
    store.activeChatId = chat.id;
    store.ai = chat.messages;
    this.persist(store);
    return store;
  },

  openLibraryDoc(store) {
    if (this.pane !== 'library' || !this.selectedDocId) return null;
    return (store.library || []).find((row) => row.id === this.selectedDocId) || null;
  },

  syncHubChats(store) {
    let hub = { chats: [], pinnedVault: [], activeChatId: null };
    try {
      const raw = JSON.parse(localStorage.getItem('dimad_ai_chats') || 'null');
      if (raw && typeof raw === 'object') hub = raw;
    } catch (err) { /* empty */ }
    if (typeof DIMAD_AI_STATE !== 'undefined' && Array.isArray(DIMAD_AI_STATE.chats)) {
      hub.chats = DIMAD_AI_STATE.chats;
      hub.pinnedVault = DIMAD_AI_STATE.pinnedVault || [];
      hub.activeChatId = DIMAD_AI_STATE.activeChatId || hub.activeChatId;
    }
    const mapped = (store.chats || []).map((chat) => {
      const doc = chat.docId ? (store.library || []).find((row) => row.id === chat.docId) : null;
      return {
        id: 'mkt-' + chat.id,
        mode: 'creator',
        title: (doc && doc.title) || chat.title || 'Marketing chat',
        updatedAt: Date.parse(chat.updatedAt || chat.createdAt || '') || Date.now(),
        messages: (chat.messages || []).map((msg) => ({ role: msg.role === 'user' ? 'user' : 'ai', text: msg.text })),
        marketingChatId: chat.id,
        marketingDocId: chat.docId || ''
      };
    });
    const others = (hub.chats || []).filter((chat) => !chat.marketingChatId && !String(chat.id || '').startsWith('mkt-'));
    hub.chats = mapped.concat(others);
    try {
      localStorage.setItem('dimad_ai_chats', JSON.stringify(hub));
    } catch (err) { /* ignore */ }
    if (typeof DIMAD_AI_STATE !== 'undefined') {
      DIMAD_AI_STATE.chats = hub.chats;
      if (typeof renderChatList === 'function') renderChatList();
    }
  },

  log(store, title) {
    store.activity.unshift({ id: this.uid('act'), title, at: this.now(), demo: false });
    store.activity = store.activity.slice(0, 40);
  },

  liveDocs(store) {
    return (store.library || []).filter((item) => this.showArchived || !item.archived);
  },

  liveContent(store) {
    return store.content || [];
  },

  calendarItems() {
    return this.liveContent(this.load())
      .filter((item) => item.date && (item.status === 'scheduled' || item.status === 'published'))
      .map((item) => ({
        id: 'mkt-' + item.id,
        kind: 'marketing',
        marketingId: item.id,
        title: item.title,
        platform: item.platform || 'Post',
        date: item.date,
        time: item.time || '12:00',
        caption: item.body || '',
        posted: item.status === 'published',
        sponsored: false,
        reminder: item.status === 'published' ? 'Published' : 'Scheduled'
      }));
  },

  open(pane) {
    if (pane === 'calendar') {
      this.pendingPane = 'studio';
      this.studioView = 'calendar';
      this.pane = 'studio';
    } else {
      this.pendingPane = pane || 'home';
      this.pane = this.pendingPane;
    }
    const view = document.getElementById('view-creator-scheduler');
    if (view && !view.classList.contains('hidden')) this.render();
  },

  mount() {
    this.bindAiOverlay();
    if (this.pendingPane) {
      this.pane = this.pendingPane;
      this.pendingPane = '';
    } else {
      this.pane = 'home';
    }
    this.render();
    if (this.aiExpanded) this.expandAi();
  },

  setPane(pane) {
    this.pane = pane;
    this.render();
  },

  setStudioView(view) {
    this.pane = 'studio';
    this.studioView = view;
    this.render();
  },

  toggleAi() {
    this.aiOpen = !this.aiOpen;
    const ai = document.getElementById('mkt-ai');
    if (ai) ai.classList.toggle('is-open', this.aiOpen);
  },

  placeOverlay() {
    const overlay = document.getElementById('mkt-ai-overlay');
    const vc = document.getElementById('view-container');
    if (!overlay || !vc) return;
    const box = vc.getBoundingClientRect();
    overlay.style.top = Math.round(box.top) + 'px';
    overlay.style.left = Math.round(box.left) + 'px';
    overlay.style.width = Math.round(box.width) + 'px';
    overlay.style.height = Math.round(box.height) + 'px';
  },

  expandAi() {
    this.aiExpanded = true;
    this.aiOpen = true;
    const ai = document.getElementById('mkt-ai');
    if (ai) ai.classList.add('is-open');
    const overlay = document.getElementById('mkt-ai-overlay');
    if (overlay) {
      overlay.classList.add('is-open');
      overlay.setAttribute('aria-hidden', 'false');
    }
    this.placeOverlay();
    const docked = document.getElementById('mkt-ai-input');
    const expanded = document.getElementById('mkt-ai-overlay-input');
    if (docked && expanded && docked.value && !expanded.value) expanded.value = docked.value;
    this.renderAi();
    if (expanded) {
      this.growAiInput(expanded);
      expanded.focus();
    }
  },

  collapseAi() {
    this.aiExpanded = false;
    const overlay = document.getElementById('mkt-ai-overlay');
    if (overlay) {
      overlay.classList.remove('is-open');
      overlay.setAttribute('aria-hidden', 'true');
    }
    const docked = document.getElementById('mkt-ai-input');
    const expanded = document.getElementById('mkt-ai-overlay-input');
    if (docked && expanded) docked.value = expanded.value;
  },

  bindAiOverlay() {
    if (this._aiOverlayBound) return;
    this._aiOverlayBound = true;
    window.addEventListener('resize', () => {
      this.fitMarketingPanels();
      if (this.aiExpanded) this.placeOverlay();
    });
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && this.aiExpanded) this.collapseAi();
    });
  },

  newChat() {
    const store = this.load();
    this.syncActiveChat(store);
    const chat = {
      id: this.uid('chat'),
      title: 'New chat',
      messages: this.helloMessages(),
      createdAt: this.now(),
      updatedAt: this.now()
    };
    store.chats.unshift(chat);
    store.activeChatId = chat.id;
    store.ai = chat.messages;
    this.persist(store);
    this.renderAi();
    const input = document.getElementById(this.aiExpanded ? 'mkt-ai-overlay-input' : 'mkt-ai-input');
    if (input) input.focus();
  },

  openChat(id) {
    const store = this.load();
    this.syncActiveChat(store);
    const chat = (store.chats || []).find((row) => row.id === id);
    if (!chat) return;
    store.activeChatId = chat.id;
    store.ai = chat.messages;
    this.persist(store);
    if (chat.docId) {
      this.selectedDocId = chat.docId;
      this.pane = 'library';
      this.render();
      return;
    }
    this.renderAi();
  },

  render() {
    this.captureDocDraft();
    if (this.pane !== 'library' && this.docEditing) this.lockDoc(false);
    this.renderDests();
    const page = document.getElementById('mkt-page');
    const calendar = document.getElementById('mkt-calendar-pane');
    if (!page || !calendar) return;
    const calendarOn = this.pane === 'studio' && this.studioView === 'calendar';
    page.classList.toggle('hidden', calendarOn);
    calendar.classList.toggle('hidden', !calendarOn);
    this.renderStudioViews(calendarOn);
    if (calendarOn) {
      if (typeof SCHEDULER !== 'undefined') SCHEDULER.mount();
    } else if (this.pane === 'library') {
      page.innerHTML = this.renderLibrary();
      this.bindOpenDocumentThread(this.load());
      this.growDocBody(document.getElementById('mkt-doc-body'));
    } else if (this.pane === 'studio') {
      page.innerHTML = this.renderStudio();
    } else if (this.pane === 'analytics') {
      page.innerHTML = this.renderAnalytics();
    } else {
      page.innerHTML = this.renderHome();
    }
    this.renderAi();
    this.fitMarketingPanels();
    requestAnimationFrame(() => this.fitMarketingPanels());
    if (this.aiExpanded) this.placeOverlay();
  },

  renderDests() {
    const root = document.getElementById('mkt-dests');
    if (!root) return;
    root.innerHTML = this.dests.map((dest) => {
      const on = this.pane === dest.id;
      const soon = dest.id === 'analytics' ? ' · Soon' : '';
      return `<button type="button" onclick="MARKETING.setPane('${dest.id}')" class="mkt-dest ${on ? 'is-on' : ''}">${this.escape(dest.label)}${soon}</button>`;
    }).join('');
  },

  renderStudioViews(calendarOn) {
    const root = document.getElementById('mkt-studio-views');
    if (!root) return;
    if (!calendarOn && this.pane !== 'studio') {
      root.innerHTML = '';
      return;
    }
    root.innerHTML = this.studioViews.map((view) =>
      `<button type="button" onclick="MARKETING.setStudioView('${view.id}')" class="mkt-chip ${this.studioView === view.id ? 'is-on' : ''}">${this.escape(view.label)}</button>`
    ).join('');
  },

  demoBadge(item) {
    return item && item.demo ? '<span class="mkt-demo">Demo</span>' : '';
  },

  banner(store) {
    if (!store.usingDemo) return '';
    return `
      <div class="mkt-card p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div class="text-[12px] font-semibold text-amber-200">Demo workspace</div>
          <p class="text-[12px] text-slate-400 mt-1">Lumen Desk is sample data so you can see how Library, Studio, and dimad AI fit together. It is not your live business.</p>
        </div>
        <div class="flex gap-2">
          <button type="button" onclick="MARKETING.startOwnWorkspace()" class="px-3 py-1.5 rounded-full bg-amber-500 text-slate-950 text-[10px] font-bold">Start with my business</button>
        </div>
      </div>
    `;
  },

  onboarding(store) {
    if (store.onboarded) return '';
    const docs = store.library.filter((item) => !item.demo && !item.archived);
    const content = store.content.filter((item) => !item.demo);
    const steps = [
      { done: !!(store.profile.name && store.profile.description && !store.usingDemo), label: 'Name the business', action: 'MARKETING.openProfile()' },
      { done: docs.some((item) => item.type === 'voice'), label: 'Save a brand voice document', action: "MARKETING.createDoc('brand','voice')" },
      { done: docs.some((item) => item.category === 'audience'), label: 'Describe who you help', action: "MARKETING.createDoc('audience','icp')" },
      { done: content.length > 0, label: 'Create the first Studio piece', action: "MARKETING.createContent('idea')" }
    ];
    return `
      <section class="mkt-card p-4">
        <div class="micro-label">Welcome</div>
        <h3 class="mt-1 text-sm font-semibold text-slate-50">Build the business knowledge first</h3>
        <p class="mt-1 text-[12px] text-slate-400">Dimad can only remember what you save. These four steps give Library and Studio something real to work from.</p>
        <div class="mt-3 grid grid-cols-1 md:grid-cols-2 gap-2">
          ${steps.map((step, index) => `
            <button type="button" onclick="${step.action}" class="text-left rounded-xl px-3 py-2 ring-1 ${step.done ? 'ring-emerald-400/30 bg-emerald-400/10' : 'ring-white/[0.06] bg-white/[0.02]'}">
              <div class="text-[10px] text-slate-500">Step ${index + 1}</div>
              <div class="text-[12px] font-semibold text-slate-100">${this.escape(step.label)}</div>
            </button>
          `).join('')}
        </div>
      </section>
    `;
  },

  renderHome() {
    const store = this.load();
    const docs = store.library.filter((item) => !item.archived);
    const content = store.content;
    const today = new Date();
    const todayKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
    const upcoming = content.filter((item) => item.date && item.status === 'scheduled' && String(item.date) >= todayKey).sort((a, b) => String(a.date).localeCompare(String(b.date))).slice(0, 4);
    const planDoc = docs.find((item) => item.type === 'plan');
    const goalsDoc = docs.find((item) => item.type === 'goals');
    const strategy = store.strategySummary || (planDoc && String(planDoc.body || '').split('\n')[0]) || '';
    const priorities = (store.priorities || []).length ? store.priorities : (goalsDoc ? String(goalsDoc.body || '').split('\n').map((line) => line.replace(/^\d+\.\s*/, '').trim()).filter(Boolean).slice(0, 5) : []);
    const recentDocs = docs.slice().sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt))).slice(0, 4);
    const recentContent = content.slice().sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt))).slice(0, 4);
    const growth = this.realGrowth();
    const counts = this.statuses.map((status) => ({ status, count: content.filter((item) => item.status === status).length }));
    return `
      <div class="space-y-3 pb-4">
        ${this.banner(store)}
        ${this.onboarding(store)}
        <section class="mkt-card p-4">
          <div class="flex flex-wrap items-start justify-between gap-3">
            <div class="min-w-0">
              <div class="micro-label">Business ${store.usingDemo ? '<span class="mkt-demo">Demo</span>' : ''}</div>
              <h2 class="mt-1 text-sm font-semibold text-slate-50">${this.escape(store.profile.name || 'Your business')}</h2>
              <p class="mt-1 max-w-2xl text-[13px] leading-relaxed text-slate-400">${this.escape(store.profile.description || 'Add a short description so this workspace always opens on what you do.')}</p>
            </div>
            <div class="flex flex-wrap gap-2">
              <button type="button" onclick="MARKETING.createDoc()" class="px-3 py-1.5 rounded-full bg-white/[0.03] ring-1 ring-white/[0.08] text-[10px] font-semibold text-slate-200">New document</button>
              <button type="button" onclick="MARKETING.createContent('draft')" class="px-3 py-1.5 rounded-full bg-amber-500 text-slate-950 text-[10px] font-bold">New content</button>
            </div>
          </div>
          <div class="mt-3 grid grid-cols-1 lg:grid-cols-[1.4fr_0.8fr] gap-3">
            <div>
              <div class="micro-label">Strategy</div>
              <p class="mt-1 text-[13px] text-slate-300">${this.escape(strategy || 'Save a marketing plan in Library so Home can keep the current direction in view.')}</p>
            </div>
            <div>
              <div class="micro-label">Current priorities</div>
              <ul class="mt-1 space-y-1 text-[12px] text-slate-300">
                ${priorities.length ? priorities.map((item) => `<li>${this.escape(item)}</li>`).join('') : '<li class="text-slate-500">No priorities saved yet.</li>'}
              </ul>
            </div>
          </div>
        </section>

        <section class="grid grid-cols-1 xl:grid-cols-2 gap-3">
          <div class="mkt-card p-4">
            <div class="flex items-center justify-between mb-3">
              <h3 class="text-sm font-semibold text-slate-100">Library</h3>
              <button type="button" onclick="MARKETING.setPane('library')" class="text-[10px] font-semibold text-amber-300">Open Library</button>
            </div>
            ${['brand', 'audience', 'strategy'].map((category) => {
              const rows = docs.filter((item) => item.category === category).slice(0, 2);
              return `<div class="mb-3"><div class="text-[10px] uppercase tracking-[0.12em] text-slate-500 mb-1">${this.escape(this.categoryLabel(category))}</div>${
                rows.length ? rows.map((item) => this.docLink(item)).join('') : '<p class="text-[12px] text-slate-500">No documents yet.</p>'
              }</div>`;
            }).join('')}
          </div>
          <div class="mkt-card p-4">
            <div class="flex items-center justify-between mb-3">
              <h3 class="text-sm font-semibold text-slate-100">Studio</h3>
              <button type="button" onclick="MARKETING.setPane('studio')" class="text-[10px] font-semibold text-amber-300">Open Studio</button>
            </div>
            <div class="grid grid-cols-5 gap-1.5 mb-3">
              ${counts.map((item) => `<button type="button" onclick="MARKETING.openStudioStatus('${item.status}')" class="rounded-xl px-2 py-2 bg-white/[0.02] ring-1 ring-white/[0.05] text-left"><div class="text-[9px] uppercase text-slate-500">${this.escape(this.statusLabel(item.status))}</div><div class="text-lg font-semibold text-slate-50">${item.count}</div></button>`).join('')}
            </div>
            ${recentContent.map((item) => this.contentLink(item)).join('') || '<p class="text-[12px] text-slate-500">No Studio records yet.</p>'}
          </div>
        </section>

        <section class="grid grid-cols-1 xl:grid-cols-2 gap-3">
          <div class="mkt-card p-4">
            <div class="flex items-center justify-between mb-3">
              <h3 class="text-sm font-semibold text-slate-100">Upcoming</h3>
              <button type="button" onclick="MARKETING.setStudioView('calendar')" class="text-[10px] font-semibold text-amber-300">Open calendar</button>
            </div>
            ${upcoming.map((item) => this.contentLink(item, item.platform + ' · ' + this.fmtDate(item.date))).join('') || '<p class="text-[12px] text-slate-500">Nothing scheduled yet.</p>'}
          </div>
          <div class="mkt-card p-4">
            <div class="flex items-center justify-between mb-3">
              <h3 class="text-sm font-semibold text-slate-100">Recently edited documents</h3>
              <button type="button" onclick="MARKETING.setPane('library')" class="text-[10px] font-semibold text-amber-300">Open Library</button>
            </div>
            ${recentDocs.map((item) => this.docLink(item)).join('') || '<p class="text-[12px] text-slate-500">No documents yet.</p>'}
          </div>
        </section>

        ${growth.length ? `
          <section class="mkt-card p-4">
            <h3 class="text-sm font-semibold text-slate-100 mb-2">Connected channel snapshot</h3>
            <p class="text-[11px] text-slate-500 mb-2">These figures come from connected Growth data, not Marketing demo records.</p>
            ${growth.map((row) => `<div class="flex justify-between text-[12px] py-1"><span>${this.escape(row.label)}</span><span class="font-semibold">${this.escape(row.value)}</span></div>`).join('')}
          </section>
        ` : ''}

        <section class="mkt-card p-4">
          <h3 class="text-sm font-semibold text-slate-100 mb-3">Suggested next actions</h3>
          ${this.nextActions(store).map((item) => `
            <button type="button" onclick="${item.action}" class="w-full text-left rounded-xl px-3 py-2 mb-2 bg-white/[0.02] ring-1 ring-white/[0.05]">
              <div class="text-[12px] font-semibold text-slate-100">${this.escape(item.title)}</div>
              <div class="text-[11px] text-slate-500">${this.escape(item.body)}</div>
            </button>
          `).join('')}
        </section>
      </div>
    `;
  },

  docLink(item) {
    return `<button type="button" onclick="MARKETING.openDoc('${this.escape(item.id)}')" class="w-full text-left rounded-xl px-3 py-2 mb-1.5 bg-white/[0.02] ring-1 ring-white/[0.05]">
      <div class="flex items-center justify-between gap-2"><span class="text-[12px] font-semibold text-slate-100">${this.escape(item.title)}</span>${this.demoBadge(item)}</div>
      <div class="text-[10px] text-slate-500">${this.escape(this.docTypeLabel(item.category, item.type))} · Updated ${this.escape(this.fmtStamp(item.updatedAt))}</div>
    </button>`;
  },

  contentLink(item, meta) {
    return `<button type="button" onclick="MARKETING.openContent('${this.escape(item.id)}')" class="w-full text-left rounded-xl px-3 py-2 mb-1.5 bg-white/[0.02] ring-1 ring-white/[0.05]">
      <div class="flex items-center justify-between gap-2"><span class="text-[12px] font-semibold text-slate-100">${this.escape(item.title)}</span>${this.demoBadge(item)}</div>
      <div class="text-[10px] text-slate-500">${this.escape(meta || (this.typeLabel(item.type) + ' · ' + this.statusLabel(item.status)))}</div>
    </button>`;
  },

  nextActions(store) {
    const actions = [];
    if (store.usingDemo) actions.push({ title: 'Replace the demo with your business', body: 'Home, Library, and Studio should remember your work, not Lumen Desk.', action: 'MARKETING.startOwnWorkspace()' });
    if (!store.library.some((item) => item.type === 'voice' && !item.demo && !item.archived)) actions.push({ title: 'Save your brand voice', body: 'Studio and dimad AI use the latest saved voice document.', action: "MARKETING.createDoc('brand','voice')" });
    if (!store.library.some((item) => item.category === 'audience' && !item.demo && !item.archived)) actions.push({ title: 'Write who you help', body: 'An audience document keeps drafts from sounding generic.', action: "MARKETING.createDoc('audience','icp')" });
    if (!store.content.some((item) => item.status === 'scheduled')) actions.push({ title: 'Schedule one Studio piece', body: 'The calendar shows the same Studio record, not a copy.', action: "MARKETING.setStudioView('board')" });
    if (!actions.length) actions.push({ title: 'Review this week’s Studio board', body: 'Move one piece forward from draft to ready or scheduled.', action: "MARKETING.setStudioView('board')" });
    return actions.slice(0, 4);
  },

  realGrowth() {
    try {
      const raw = JSON.parse(localStorage.getItem('dimad_growth_events_v1') || 'null');
      const events = raw && Array.isArray(raw.events) ? raw.events : [];
      if (!events.length) return [];
      const latest = {};
      events.forEach((event) => {
        const key = event.platformLabel || event.source;
        if (!key) return;
        if (!latest[key] || String(event.date) > String(latest[key].date)) latest[key] = event;
      });
      return Object.keys(latest).slice(0, 4).map((key) => ({ label: key, value: Number(latest[key].value || 0).toLocaleString() }));
    } catch (err) {
      return [];
    }
  },

  renderLibrary() {
    const store = this.load();
    const query = this.libraryQuery.trim().toLowerCase();
    const rows = this.liveDocs(store)
      .filter((item) => this.libraryCategory === 'all' || item.category === this.libraryCategory)
      .filter((item) => !query || [item.title, item.body, this.docTypeLabel(item.category, item.type)].join(' ').toLowerCase().includes(query))
      .sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
    const selected = store.library.find((item) => item.id === this.selectedDocId) || rows[0] || null;
    if (selected) this.selectedDocId = selected.id;
    return `
      <div>
        ${this.banner(store)}
        <div class="mkt-library-board">
          <div class="mkt-card p-3 mkt-library-list">
            <input value="${this.escape(this.libraryQuery)}" oninput="MARKETING.setLibraryQuery(this.value)" placeholder="Search Library documents..." class="w-full mb-2 bg-white/[0.03] ring-1 ring-white/[0.08] rounded-xl px-3 py-2 text-[12px] text-slate-200 focus:outline-none focus:ring-amber-500/40">
            <div class="flex flex-wrap gap-1.5 mb-2">
              <button type="button" onclick="MARKETING.toggleArchived()" class="mkt-chip ${this.showArchived ? 'is-on' : ''}">${this.showArchived ? 'Hide archived' : 'Show archived'}</button>
              <button type="button" onclick="document.getElementById('mkt-doc-upload').click()" class="mkt-chip">Upload file</button>
              <button type="button" onclick="MARKETING.createDoc()" class="px-2.5 py-1 rounded-full bg-amber-500 text-slate-950 text-[10px] font-bold">New document</button>
            </div>
            ${rows.map((item) => `
              <button type="button" onclick="MARKETING.openDoc('${this.escape(item.id)}')" class="w-full text-left rounded-xl px-3 py-1.5 mb-1.5 ${selected && selected.id === item.id ? 'bg-amber-500/10 ring-1 ring-amber-500/30' : 'bg-white/[0.02] ring-1 ring-white/[0.05]'}">
                <div class="flex items-center justify-between gap-2"><span class="text-[12px] font-semibold text-slate-100">${this.escape(item.title)}</span>${this.demoBadge(item)}</div>
                <div class="text-[10px] text-slate-500">${this.escape(this.categoryLabel(item.category))} · ${this.escape(this.docTypeLabel(item.category, item.type))}${item.archived ? ' · Archived' : ''}</div>
              </button>
            `).join('') || '<p class="text-[12px] text-slate-500 p-2">No documents in this view. Create one, or ask dimad AI to draft a structured record for review.</p>'}
          </div>
          <div class="mkt-card p-4 mkt-doc-page">${selected ? this.docEditor(store, selected) : '<p class="text-[12px] text-slate-500">Select a document. Library records are the knowledge Dimad reuses later.</p>'}</div>
        </div>
      </div>
    `;
  },

  docEditor(store, item) {
    const draft = this.docEditing && this.docDraft && this.docDraft.id === item.id ? this.docDraft : null;
    const title = draft ? draft.title : item.title;
    const body = draft ? draft.body : item.body;
    const history = Array.isArray(item.revisions) ? item.revisions : [];
    const selectedRevision = history.find((row) => row.id === this.docHistoryId) || null;
    const locked = !this.docEditing;
    return `
      <div class="mkt-doc-editor">
        <div class="mkt-doc-head">
          <div class="flex flex-wrap items-center gap-2 min-w-0">
            ${this.demoBadge(item)}
            <span class="text-[10px] text-slate-500">${locked ? 'Locked' : 'Editing'}</span>
          </div>
          <div class="mkt-doc-meta">
            <div class="mkt-doc-stamps">Created ${this.escape(this.fmtStamp(item.createdAt))} · Last edited ${this.escape(this.fmtChatStamp(item.updatedAt))}</div>
            <div class="mkt-doc-actions">
              <button type="button" onclick="MARKETING.toggleDocHistory()" class="mkt-chip ${this.docHistoryOpen ? 'is-on' : ''}">History</button>
              <button type="button" onclick="MARKETING.archiveDoc('${this.escape(item.id)}')" class="mkt-chip">${item.archived ? 'Restore' : 'Archive'}</button>
              ${locked
                ? `<button type="button" onclick="MARKETING.startDocEdit()" class="px-2.5 py-1 rounded-full bg-amber-500 text-slate-950 text-[10px] font-bold">Edit</button>`
                : `<button type="button" onclick="MARKETING.lockDoc()" class="px-2.5 py-1 rounded-full bg-amber-500 text-slate-950 text-[10px] font-bold">Done</button>`}
            </div>
          </div>
        </div>
        <div class="mkt-doc-scroll">
          ${locked
            ? `<div class="mkt-doc-title">${this.escape(selectedRevision ? selectedRevision.title : item.title)}</div>`
            : `<input id="mkt-doc-title" value="${this.escape(title)}" class="mkt-doc-title" oninput="MARKETING.captureDocDraft()">`}
          <div class="mt-3">
            ${locked
              ? `<div class="mkt-doc-read">${this.escape(selectedRevision ? selectedRevision.body : item.body)}</div>`
              : `<textarea id="mkt-doc-body" class="mkt-doc-body" oninput="MARKETING.growDocBody(this); MARKETING.captureDocDraft()">${this.escape(body)}</textarea>`}
          </div>
          ${this.docHistoryOpen ? this.docHistoryHtml(item, selectedRevision) : ''}
        </div>
      </div>
    `;
  },

  docHistoryHtml(item, selectedRevision) {
    const history = Array.isArray(item.revisions) ? item.revisions : [];
    return `
      <div class="mkt-doc-history">
        <div class="text-[10px] uppercase tracking-[0.12em] text-slate-500 mb-2">Changes log</div>
        ${history.map((row) => `
          <button type="button" onclick="MARKETING.openDocRevision('${this.escape(row.id)}')" class="mkt-doc-history-item ${selectedRevision && selectedRevision.id === row.id ? 'is-on' : ''}">
            <div class="text-[11px] font-semibold">${this.escape(row.title || 'Untitled document')}</div>
            <div class="text-[9px] text-slate-500">${this.escape(this.fmtChatStamp(row.at))}${row.source ? ' · ' + this.escape(row.source) : ''}</div>
          </button>
        `).join('') || '<p class="text-[11px] text-slate-500">No earlier versions yet. The next edit will start the log.</p>'}
        ${selectedRevision ? `
          <div class="mt-2 flex flex-wrap gap-2">
            <button type="button" onclick="MARKETING.restoreDocRevision('${this.escape(selectedRevision.id)}')" class="px-2.5 py-1 rounded-full bg-amber-500 text-slate-950 text-[10px] font-bold">Restore this version</button>
            <button type="button" onclick="MARKETING.openDocRevision('')" class="mkt-chip">Back to current</button>
          </div>
        ` : ''}
      </div>
    `;
  },

  renderStudio() {
    const store = this.load();
    const views = `<div class="flex flex-wrap gap-1.5">${this.studioViews.map((view) => `<button type="button" onclick="MARKETING.setStudioView('${view.id}')" class="mkt-chip ${this.studioView === view.id ? 'is-on' : ''}">${this.escape(view.label)}</button>`).join('')}</div>`;
    if (this.studioView === 'library') return `<div class="space-y-3 pb-4">${this.banner(store)}${views}${this.renderContentLibrary(store)}</div>`;
    return `<div class="space-y-3 pb-4">${this.banner(store)}
      <div class="flex flex-wrap items-center justify-between gap-2">
        ${views}
        <div class="flex gap-2">
          <button type="button" onclick="MARKETING.askAiForContent()" class="px-3 py-1.5 rounded-full bg-white/[0.03] ring-1 ring-white/[0.08] text-[10px] font-semibold text-slate-200">Create with dimad AI</button>
          <button type="button" onclick="MARKETING.createContent('draft')" class="px-3 py-1.5 rounded-full bg-amber-500 text-slate-950 text-[10px] font-bold">New content</button>
        </div>
      </div>
      ${this.renderBoard(store)}
      ${this.selectedContentId ? `<div class="mkt-card p-4">${this.contentEditor(store, store.content.find((item) => item.id === this.selectedContentId))}</div>` : ''}
    </div>`;
  },

  renderBoard(store) {
    return `<div class="overflow-x-auto"><div class="mkt-board">${this.statuses.map((status) => {
      const rows = store.content.filter((item) => item.status === status);
      return `<div class="mkt-card p-3 min-h-[220px]">
        <div class="text-[10px] uppercase tracking-[0.12em] text-slate-500 mb-2">${this.escape(this.statusLabel(status))} · ${rows.length}</div>
        ${rows.map((item) => `
          <div class="rounded-xl px-3 py-2 mb-2 bg-white/[0.02] ring-1 ring-white/[0.05]">
            <button type="button" onclick="MARKETING.openContent('${this.escape(item.id)}')" class="w-full text-left">
              <div class="flex items-center justify-between gap-2"><span class="text-[12px] font-semibold text-slate-100">${this.escape(item.title)}</span>${this.demoBadge(item)}</div>
              <div class="text-[10px] text-slate-500">${this.escape(this.typeLabel(item.type))} · ${this.escape(item.platform || '')}</div>
            </button>
            <div class="flex flex-wrap gap-1 mt-2">${this.statuses.filter((next) => next !== status).map((next) => `<button type="button" onclick="MARKETING.moveContent('${this.escape(item.id)}','${next}')" class="text-[9px] text-amber-200/80">${this.escape(this.statusLabel(next))}</button>`).join('')}</div>
          </div>
        `).join('') || '<p class="text-[11px] text-slate-500">Empty</p>'}
      </div>`;
    }).join('')}</div></div>`;
  },

  renderContentLibrary(store) {
    const query = this.contentQuery.trim().toLowerCase();
    const campaigns = Array.from(new Set(store.content.map((item) => item.campaign).filter(Boolean))).sort();
    const topics = Array.from(new Set(store.content.map((item) => item.topic).filter(Boolean))).sort();
    const rows = store.content.filter((item) => {
      if (this.contentStatus !== 'all' && item.status !== this.contentStatus) return false;
      if (this.contentPlatform !== 'all' && item.platform !== this.contentPlatform) return false;
      if (this.contentType !== 'all' && item.type !== this.contentType) return false;
      if (this.contentCampaign !== 'all' && item.campaign !== this.contentCampaign) return false;
      if (this.contentTopic !== 'all' && item.topic !== this.contentTopic) return false;
      if (!query) return true;
      return [item.title, item.body, item.campaign, item.topic, item.goal].join(' ').toLowerCase().includes(query);
    });
    const selected = store.content.find((item) => item.id === this.selectedContentId) || rows[0] || null;
    if (selected) this.selectedContentId = selected.id;
    return `
      <div class="flex flex-wrap gap-2">
        <input value="${this.escape(this.contentQuery)}" oninput="MARKETING.setContentQuery(this.value)" placeholder="Search Studio content..." class="flex-1 min-w-[180px] bg-white/[0.03] ring-1 ring-white/[0.08] rounded-xl px-3 py-2 text-[12px] text-slate-200">
        <select onchange="MARKETING.setContentFilter('status', this.value)" class="bg-white/[0.03] ring-1 ring-white/[0.08] rounded-full px-3 py-1.5 text-[11px] text-slate-200">
          <option value="all">All statuses</option>${this.statuses.map((status) => `<option value="${status}" ${this.contentStatus === status ? 'selected' : ''}>${this.escape(this.statusLabel(status))}</option>`).join('')}
        </select>
        <select onchange="MARKETING.setContentFilter('platform', this.value)" class="bg-white/[0.03] ring-1 ring-white/[0.08] rounded-full px-3 py-1.5 text-[11px] text-slate-200">
          <option value="all">All platforms</option>${this.platforms.map((platform) => `<option ${this.contentPlatform === platform ? 'selected' : ''}>${platform}</option>`).join('')}
        </select>
        <select onchange="MARKETING.setContentFilter('type', this.value)" class="bg-white/[0.03] ring-1 ring-white/[0.08] rounded-full px-3 py-1.5 text-[11px] text-slate-200">
          <option value="all">All types</option>${this.contentTypes.map((type) => `<option value="${type.id}" ${this.contentType === type.id ? 'selected' : ''}>${this.escape(type.label)}</option>`).join('')}
        </select>
        <select onchange="MARKETING.setContentFilter('campaign', this.value)" class="bg-white/[0.03] ring-1 ring-white/[0.08] rounded-full px-3 py-1.5 text-[11px] text-slate-200">
          <option value="all">All campaigns</option>${campaigns.map((campaign) => `<option ${this.contentCampaign === campaign ? 'selected' : ''}>${this.escape(campaign)}</option>`).join('')}
        </select>
        <select onchange="MARKETING.setContentFilter('topic', this.value)" class="bg-white/[0.03] ring-1 ring-white/[0.08] rounded-full px-3 py-1.5 text-[11px] text-slate-200">
          <option value="all">All topics</option>${topics.map((topic) => `<option ${this.contentTopic === topic ? 'selected' : ''}>${this.escape(topic)}</option>`).join('')}
        </select>
      </div>
      <div class="grid grid-cols-1 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] gap-3">
        <div class="mkt-card p-3">${rows.map((item) => this.contentLink(item)).join('') || '<p class="text-[12px] text-slate-500 p-2">No content matches these filters.</p>'}</div>
        <div class="mkt-card p-4">${selected ? this.contentEditor(store, selected) : '<p class="text-[12px] text-slate-500">Studio keeps one record for each piece of content.</p>'}</div>
      </div>
    `;
  },

  contentEditor(store, item) {
    if (!item) return '';
    const docs = store.library.filter((row) => !row.archived);
    return `
      <div class="space-y-3">
        <div class="flex items-center justify-between gap-2">${this.demoBadge(item)}<span class="text-[10px] text-slate-500">Updated ${this.escape(this.fmtStamp(item.updatedAt))}</span></div>
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <select id="mkt-cnt-type" class="bg-white/[0.03] ring-1 ring-white/[0.08] rounded-xl px-3 py-2 text-[12px] text-slate-200">${this.contentTypes.map((type) => `<option value="${type.id}" ${item.type === type.id ? 'selected' : ''}>${this.escape(type.label)}</option>`).join('')}</select>
          <select id="mkt-cnt-status" class="bg-white/[0.03] ring-1 ring-white/[0.08] rounded-xl px-3 py-2 text-[12px] text-slate-200">${this.statuses.map((status) => `<option value="${status}" ${item.status === status ? 'selected' : ''}>${this.escape(this.statusLabel(status))}</option>`).join('')}</select>
          <select id="mkt-cnt-platform" class="bg-white/[0.03] ring-1 ring-white/[0.08] rounded-xl px-3 py-2 text-[12px] text-slate-200">${[item.platform, ...this.platforms].filter((platform, index, list) => platform && list.indexOf(platform) === index).map((platform) => `<option ${item.platform === platform ? 'selected' : ''}>${this.escape(platform)}</option>`).join('')}</select>
        </div>
        <input id="mkt-cnt-title" value="${this.escape(item.title)}" class="w-full bg-white/[0.03] ring-1 ring-white/[0.08] rounded-xl px-3 py-2 text-sm font-semibold text-slate-100">
        <textarea id="mkt-cnt-body" rows="8" class="w-full bg-white/[0.03] ring-1 ring-white/[0.08] rounded-xl px-3 py-2 text-[13px] leading-relaxed text-slate-200">${this.escape(item.body)}</textarea>
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <input id="mkt-cnt-campaign" value="${this.escape(item.campaign || '')}" placeholder="Campaign" class="bg-white/[0.03] ring-1 ring-white/[0.08] rounded-xl px-3 py-2 text-[12px] text-slate-200">
          <input id="mkt-cnt-topic" value="${this.escape(item.topic || '')}" placeholder="Topic" class="bg-white/[0.03] ring-1 ring-white/[0.08] rounded-xl px-3 py-2 text-[12px] text-slate-200">
          <input id="mkt-cnt-goal" value="${this.escape(item.goal || '')}" placeholder="Marketing goal" class="bg-white/[0.03] ring-1 ring-white/[0.08] rounded-xl px-3 py-2 text-[12px] text-slate-200">
        </div>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <input id="mkt-cnt-date" type="date" value="${this.escape(item.date || '')}" class="bg-white/[0.03] ring-1 ring-white/[0.08] rounded-xl px-3 py-2 text-[12px] text-slate-200 [color-scheme:dark]">
          <input id="mkt-cnt-url" value="${this.escape(item.liveUrl || '')}" placeholder="Live URL after you publish" class="bg-white/[0.03] ring-1 ring-white/[0.08] rounded-xl px-3 py-2 text-[12px] text-slate-200">
        </div>
        <div class="text-[11px] text-slate-500">Linked knowledge: ${(item.linkedDocIds || []).map((id) => {
          const doc = docs.find((row) => row.id === id);
          return doc ? `<button type="button" onclick="MARKETING.openDoc('${this.escape(doc.id)}')" class="text-amber-300">${this.escape(doc.title)}</button>` : '';
        }).filter(Boolean).join(', ') || 'None'}</div>
        <div class="text-[11px] text-slate-500">Assets: ${(item.assetIds || []).length ? (item.assetIds || []).join(', ') : 'None attached'} · <button type="button" onclick="MARKETING.attachAsset()" class="text-amber-300">Attach from Files</button></div>
        <div class="flex flex-wrap justify-between gap-2">
          <div class="flex gap-2">
            <button type="button" onclick="MARKETING.regenerateContent()" class="px-3 py-1.5 rounded-full bg-white/[0.03] ring-1 ring-white/[0.08] text-[10px] font-semibold text-slate-200">Ask dimad AI to revise</button>
            <button type="button" onclick="MARKETING.markPublished()" class="px-3 py-1.5 rounded-full bg-white/[0.03] ring-1 ring-white/[0.08] text-[10px] font-semibold text-slate-200">Mark published</button>
          </div>
          <button type="button" onclick="MARKETING.saveContent()" class="px-4 py-1.5 rounded-full bg-amber-500 text-slate-950 text-[10px] font-bold">Save content</button>
        </div>
      </div>
    `;
  },

  renderAnalytics() {
    const cards = [
      ['Audience growth', 'Followers and subscribers over time'],
      ['Reach and engagement', 'How far content traveled and who responded'],
      ['Website traffic', 'Visits from marketing activity'],
      ['Email subscribers', 'List growth and note performance'],
      ['Content performance', 'Which Studio records earned attention'],
      ['Leads and conversions', 'Marketing activity that became Pipeline work'],
      ['Campaign results', 'Outcomes for a named campaign']
    ];
    return `
      <div class="space-y-3 pb-4">
        <section class="mkt-card p-4">
          <div class="flex flex-wrap items-center gap-2">
            <span class="mkt-demo">Coming soon</span>
            <h2 class="text-sm font-semibold text-slate-50">Analytics</h2>
          </div>
          <p class="mt-2 max-w-2xl text-[13px] leading-relaxed text-slate-400">This destination is reserved for marketing performance. Live integrations are not connected yet, so Dimad is not showing audience, reach, or conversion numbers.</p>
        </section>
        <section class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3 mkt-lock">
          ${cards.map((card) => `
            <div class="mkt-card p-4">
              <div class="text-[12px] font-semibold text-slate-100">${this.escape(card[0])}</div>
              <p class="mt-1 text-[11px] text-slate-500">${this.escape(card[1])}</p>
              <div class="mt-4 text-[10px] uppercase tracking-[0.12em] text-slate-500">Locked until a channel is connected</div>
            </div>
          `).join('')}
        </section>
      </div>
    `;
  },

  contextBrief(store) {
    const live = store.library.filter((item) => !item.archived);
    const userDocs = live.filter((item) => !item.demo);
    const pick = (type) => live.find((item) => item.type === type && !item.demo) || live.find((item) => item.type === type);
    return {
      voice: pick('voice'),
      icp: pick('icp') || userDocs.find((item) => item.category === 'audience') || live.find((item) => item.category === 'audience'),
      plan: pick('plan') || userDocs.find((item) => item.category === 'strategy') || live.find((item) => item.category === 'strategy'),
      offer: pick('products'),
      usingDemo: !userDocs.length && store.usingDemo
    };
  },

  starterHtml(openDoc) {
    const chips = openDoc
      ? [
        { label: 'Revise this document', prompt: 'Revise this document so it is clearer and more specific.' },
        { label: 'Make it shorter', prompt: 'Revise this document and make it shorter.' },
        { label: 'Update the audience', prompt: 'Revise this document so the audience is more specific.' }
      ]
      : [
        { label: 'Draft a caption', prompt: 'Draft an Instagram caption in our brand voice.' },
        { label: 'Audience recap', prompt: 'Who are we talking to, and what do they care about?' },
        { label: 'Strategy draft', prompt: 'Develop a marketing strategy document from what Library already knows.' }
      ];
    return chips.map((chip) => `<button type="button" onclick='MARKETING.ask(${JSON.stringify(chip.prompt)})' class="mkt-chip">${this.escape(chip.label)}</button>`).join('');
  },

  messageHtml(msg) {
    const actions = msg.artifact ? `<div class="mt-2 flex flex-wrap gap-2">${
      msg.artifact.destination === 'library'
        ? `<button type="button" onclick="MARKETING.reviewArtifact('${this.escape(msg.id)}')" class="text-[10px] font-semibold text-amber-300">Review and save to Library</button>`
        : `<button type="button" onclick="MARKETING.reviewArtifact('${this.escape(msg.id)}')" class="text-[10px] font-semibold text-amber-300">Review and save to Studio</button>`
    }</div>` : '';
    const role = msg.role === 'user' ? 'user' : 'ai';
    return `<div class="mkt-msg mkt-msg-${role}">${role === 'ai' ? '<div class="mkt-msg-role">dimad AI</div>' : ''}<div class="mkt-msg-body">${this.escape(msg.text).replace(/\n/g, '<br>')}${actions}</div></div>`;
  },

  renderFeed(feed, messages) {
    if (!feed) return;
    feed.innerHTML = (messages || []).map((msg) => this.messageHtml(msg)).join('');
    feed.scrollTop = feed.scrollHeight;
  },

  renderChats(store) {
    const list = document.getElementById('mkt-ai-chat-list');
    if (!list) return;
    const chats = (store.chats || []).slice().sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')));
    list.innerHTML = chats.map((chat) => `
      <button type="button" onclick="MARKETING.openChat('${this.escape(chat.id)}')" class="mkt-chat-item ${chat.id === store.activeChatId ? 'is-on' : ''}">
        <div class="mkt-chat-title">${this.escape(chat.title || 'New chat')}</div>
        <div class="mkt-chat-stamp">${this.escape(this.fmtChatStamp(chat.updatedAt || chat.createdAt))}</div>
      </button>
    `).join('') || '<p class="text-[11px] text-slate-500 px-2">No chats yet.</p>';
  },

  renderAi() {
    const store = this.load();
    const openDoc = this.openLibraryDoc(store);
    const activeChat = this.activeChat(store);
    const contextText = (openDoc && openDoc.title) || (activeChat && activeChat.title) || 'Marketing';
    ['mkt-ai-context', 'mkt-ai-overlay-context'].forEach((id) => {
      const context = document.getElementById(id);
      if (context) context.textContent = contextText;
    });
    this.renderFeed(document.getElementById('mkt-ai-feed'), store.ai);
    this.renderFeed(document.getElementById('mkt-ai-overlay-feed'), store.ai);
    this.renderChats(store);
  },

  setLibraryCategory(category) {
    this.libraryCategory = category;
    this.selectedDocId = '';
    this.pane = 'library';
    this.render();
  },

  setLibraryQuery(value) {
    this.libraryQuery = value;
    this.render();
    const input = document.querySelector('#mkt-page input[placeholder="Search Library documents..."]');
    if (input) {
      input.focus();
      input.setSelectionRange(value.length, value.length);
    }
  },

  toggleArchived() {
    this.showArchived = !this.showArchived;
    this.render();
  },

  openDoc(id) {
    if (this.docEditing && this.selectedDocId && this.selectedDocId !== id) this.lockDoc(false);
    this.selectedDocId = id;
    this.docEditing = false;
    this.docDraft = null;
    this.docHistoryOpen = false;
    this.docHistoryId = '';
    this.pane = 'library';
    this.pendingPane = 'library';
    this.render();
  },

  openContent(id) {
    this.selectedContentId = id;
    this.pane = 'studio';
    this.pendingPane = 'studio';
    if (this.studioView === 'calendar') this.studioView = 'board';
    this.render();
  },

  openStudioStatus(status) {
    this.contentStatus = status;
    this.studioView = 'library';
    this.pane = 'studio';
    this.render();
  },

  createDoc(category, type) {
    const store = this.load();
    const cat = category || (this.libraryCategory === 'all' ? 'brand' : this.libraryCategory);
    const doc = {
      id: this.uid('doc'),
      category: cat,
      type: type || ((this.docTypes[cat] || [])[0] || {}).id || 'voice',
      title: 'Untitled document',
      body: '',
      tags: [],
      links: [],
      archived: false,
      demo: false,
      revisions: [],
      createdAt: this.now(),
      updatedAt: this.now()
    };
    store.library.unshift(doc);
    this.ensureDocThreads(store);
    this.syncDemoFlag(store);
    this.log(store, 'Created ' + doc.title);
    this.persist(store);
    this.openDoc(doc.id);
    this.startDocEdit();
  },

  uploadDoc(input) {
    const file = input && input.files && input.files[0];
    if (input) input.value = '';
    if (!file) return;
    if (file.size > 250000) {
      this.ask('I tried to upload ' + file.name + ', but Library keeps files under 250 KB on this device.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const store = this.load();
      const name = String(file.name || 'Uploaded document');
      const title = name.replace(/\.[^.]+$/, '') || 'Uploaded document';
      const lower = name.toLowerCase();
      const category = /audience|customer|icp/.test(lower) ? 'audience' : /plan|strategy|goal/.test(lower) ? 'strategy' : 'brand';
      const type = category === 'audience' ? 'icp' : category === 'strategy' ? 'plan' : 'voice';
      const doc = {
        id: this.uid('doc'),
        category,
        type,
        title,
        body: String(reader.result || ''),
        tags: ['upload'],
        links: [],
        archived: false,
        demo: false,
        source: 'upload',
        fileName: name,
        revisions: [],
        createdAt: this.now(),
        updatedAt: this.now()
      };
      store.library.unshift(doc);
      this.ensureDocThreads(store);
      this.syncDemoFlag(store);
      this.log(store, 'Uploaded ' + doc.title);
      this.persist(store);
      this.openDoc(doc.id);
      this.startDocEdit();
    };
    reader.readAsText(file);
  },

  refreshDocTypes() {
    const category = document.getElementById('mkt-doc-category')?.value || 'brand';
    const select = document.getElementById('mkt-doc-type');
    if (!select) return;
    select.innerHTML = (this.docTypes[category] || []).map((type) => `<option value="${type.id}">${this.escape(type.label)}</option>`).join('');
  },

  captureDocDraft() {
    if (!this.docEditing) return;
    const title = document.getElementById('mkt-doc-title');
    const body = document.getElementById('mkt-doc-body');
    if (!title && !body) return;
    this.docDraft = {
      id: this.selectedDocId,
      title: title ? title.value : (this.docDraft && this.docDraft.title) || '',
      body: body ? body.value : (this.docDraft && this.docDraft.body) || ''
    };
  },

  growDocBody(el) {
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = Math.max(el.scrollHeight, 128) + 'px';
  },

  fitMarketingPanels() {
    const view = document.getElementById('view-creator-scheduler');
    const anchor = document.querySelector('#view-creator-scheduler .mkt-library-board') || document.querySelector('#view-creator-scheduler .mkt-shell');
    if (!view || !anchor) return;
    const top = anchor.getBoundingClientRect().top;
    const vc = document.getElementById('view-container');
    const vcBottom = vc ? vc.getBoundingClientRect().bottom : window.innerHeight;
    let dockTop = window.innerHeight;
    ['cc-dimad-ai-form', 'cc-dimad-ai-logo'].forEach((id) => {
      const el = document.getElementById(id);
      if (!el || el.classList.contains('hidden')) return;
      const style = getComputedStyle(el);
      if (style.display === 'none' || style.visibility === 'hidden') return;
      const box = el.getBoundingClientRect();
      if (box.height > 0) dockTop = Math.min(dockTop, box.top);
    });
    const bottom = Math.min(vcBottom, dockTop, window.innerHeight) - 10;
    const height = Math.max(280, Math.round(bottom - top));
    view.style.setProperty('--mkt-panel-h', height + 'px');
  },

  recordDocRevision(item, source) {
    if (!item) return;
    if (!Array.isArray(item.revisions)) item.revisions = [];
    item.revisions.unshift({
      id: this.uid('rev'),
      at: this.now(),
      title: item.title || 'Untitled document',
      body: item.body || '',
      source: source || 'edit'
    });
    item.revisions = item.revisions.slice(0, 40);
  },

  applyDocFields(item, title, body) {
    const nextTitle = String(title || '').trim() || 'Untitled document';
    const nextBody = String(body || '');
    const changed = nextTitle !== (item.title || '') || nextBody !== (item.body || '');
    if (changed) this.recordDocRevision(item, 'edit');
    item.title = nextTitle;
    item.body = nextBody;
    if (changed) {
      item.demo = false;
      item.updatedAt = this.now();
    }
    return changed;
  },

  startDocEdit() {
    this.docEditing = true;
    this.docHistoryOpen = false;
    this.docHistoryId = '';
    this.docDraft = null;
    this.render();
    const title = document.getElementById('mkt-doc-title');
    if (title) title.focus();
  },

  lockDoc(shouldRender) {
    this.captureDocDraft();
    if (this.docEditing) this.saveDoc(false);
    this.docEditing = false;
    this.docDraft = null;
    if (shouldRender !== false) this.render();
  },

  toggleDocHistory() {
    if (this.docEditing) this.captureDocDraft();
    this.docHistoryOpen = !this.docHistoryOpen;
    if (!this.docHistoryOpen) this.docHistoryId = '';
    this.render();
  },

  openDocRevision(id) {
    this.docHistoryOpen = true;
    this.docHistoryId = id || '';
    this.render();
  },

  restoreDocRevision(id) {
    const store = this.load();
    const item = store.library.find((row) => row.id === this.selectedDocId);
    const revision = item && (item.revisions || []).find((row) => row.id === id);
    if (!item || !revision) return;
    this.recordDocRevision(item, 'restore');
    item.title = revision.title || 'Untitled document';
    item.body = revision.body || '';
    item.demo = false;
    item.updatedAt = this.now();
    if (item.type === 'plan') store.strategySummary = item.body.split('\n')[0];
    if (item.type === 'goals') store.priorities = item.body.split('\n').map((line) => line.replace(/^\d+\.\s*/, '').trim()).filter(Boolean).slice(0, 5);
    this.ensureDocThreads(store);
    const chat = (store.chats || []).find((row) => row.id === item.chatId);
    if (chat) chat.title = item.title;
    this.syncDemoFlag(store);
    this.log(store, 'Restored ' + item.title);
    this.persist(store);
    this.docEditing = false;
    this.docDraft = null;
    this.docHistoryId = '';
    this.render();
  },

  saveDoc(shouldRender) {
    const store = this.load();
    const item = store.library.find((row) => row.id === this.selectedDocId);
    if (!item) return;
    this.captureDocDraft();
    const title = this.docDraft && this.docDraft.id === item.id
      ? this.docDraft.title
      : (document.getElementById('mkt-doc-title')?.value || item.title);
    const body = this.docDraft && this.docDraft.id === item.id
      ? this.docDraft.body
      : (document.getElementById('mkt-doc-body')?.value || item.body);
    const changed = this.applyDocFields(item, title, body);
    if (item.type === 'plan') store.strategySummary = item.body.split('\n')[0];
    if (item.type === 'goals') store.priorities = item.body.split('\n').map((line) => line.replace(/^\d+\.\s*/, '').trim()).filter(Boolean).slice(0, 5);
    this.ensureDocThreads(store);
    const chat = (store.chats || []).find((row) => row.id === item.chatId);
    if (chat) chat.title = item.title;
    this.syncDemoFlag(store);
    if (changed) this.log(store, 'Updated ' + item.title);
    this.persist(store);
    this.docEditing = false;
    this.docDraft = null;
    if (shouldRender !== false) this.render();
  },

  archiveDoc(id) {
    const store = this.load();
    const item = store.library.find((row) => row.id === id);
    if (!item) return;
    item.archived = !item.archived;
    item.updatedAt = this.now();
    this.log(store, (item.archived ? 'Archived ' : 'Restored ') + item.title);
    this.persist(store);
    this.render();
  },

  linkSelectedDoc() {
    const store = this.load();
    const item = store.library.find((row) => row.id === this.selectedDocId);
    const linkId = document.getElementById('mkt-doc-link')?.value || '';
    if (!item || !linkId) return;
    item.links = Array.from(new Set([...(item.links || []), linkId]));
    const other = store.library.find((row) => row.id === linkId);
    if (other) other.links = Array.from(new Set([...(other.links || []), item.id]));
    item.updatedAt = this.now();
    this.persist(store);
    this.render();
  },

  createContent(status) {
    const store = this.load();
    const brief = this.contextBrief(store);
    const item = {
      id: this.uid('cnt'),
      type: status === 'idea' ? 'idea' : 'post',
      title: status === 'idea' ? 'New idea' : 'Untitled content',
      body: [brief.voice && ('Voice: ' + brief.voice.body), brief.icp && ('Audience: ' + brief.icp.body)].filter(Boolean).join('\n\n'),
      status: status || 'draft',
      platform: 'Instagram',
      campaign: '',
      topic: '',
      goal: (store.priorities || [])[0] || '',
      date: '',
      time: '12:00',
      liveUrl: '',
      assetIds: [],
      linkedDocIds: [brief.voice && brief.voice.id, brief.icp && brief.icp.id].filter(Boolean),
      demo: false,
      createdAt: this.now(),
      updatedAt: this.now()
    };
    store.content.unshift(item);
    this.syncDemoFlag(store);
    this.log(store, 'Created ' + item.title);
    this.persist(store);
    this.studioView = 'board';
    this.openContent(item.id);
  },

  contentFromDoc(id) {
    const store = this.load();
    const doc = store.library.find((row) => row.id === id);
    if (!doc) return;
    this.createContent('draft');
    const next = this.load();
    const item = next.content.find((row) => row.id === this.selectedContentId);
    if (!item) return;
    item.title = doc.title;
    item.body = doc.body;
    item.linkedDocIds = [doc.id];
    this.persist(next);
    this.render();
  },

  readContentForm(item) {
    item.type = document.getElementById('mkt-cnt-type')?.value || item.type;
    item.status = document.getElementById('mkt-cnt-status')?.value || item.status;
    item.platform = document.getElementById('mkt-cnt-platform')?.value || item.platform;
    item.title = (document.getElementById('mkt-cnt-title')?.value || '').trim() || 'Untitled content';
    item.body = document.getElementById('mkt-cnt-body')?.value || '';
    item.campaign = document.getElementById('mkt-cnt-campaign')?.value || '';
    item.topic = document.getElementById('mkt-cnt-topic')?.value || '';
    item.goal = document.getElementById('mkt-cnt-goal')?.value || '';
    item.date = document.getElementById('mkt-cnt-date')?.value || '';
    item.liveUrl = document.getElementById('mkt-cnt-url')?.value || '';
    if (item.status === 'scheduled' && !item.date) item.status = 'ready';
    if (item.date && item.status !== 'published') item.status = item.status === 'idea' || item.status === 'draft' ? 'scheduled' : item.status;
    item.demo = false;
    item.updatedAt = this.now();
  },

  saveContent() {
    const store = this.load();
    const item = store.content.find((row) => row.id === this.selectedContentId);
    if (!item) return;
    this.readContentForm(item);
    this.syncDemoFlag(store);
    this.log(store, 'Updated ' + item.title);
    this.persist(store);
    this.refreshCalendars();
    this.render();
  },

  moveContent(id, status) {
    const store = this.load();
    const item = store.content.find((row) => row.id === id);
    if (!item) return;
    item.status = status;
    if (status === 'scheduled' && !item.date) {
      this.selectedContentId = id;
      this.studioView = 'board';
      this.pane = 'studio';
      this.render();
      return;
    }
    if (status === 'published') item.publishedAt = this.now();
    item.updatedAt = this.now();
    item.demo = false;
    this.syncDemoFlag(store);
    this.persist(store);
    this.refreshCalendars();
    this.render();
  },

  markPublished() {
    const store = this.load();
    const item = store.content.find((row) => row.id === this.selectedContentId);
    if (!item) return;
    this.readContentForm(item);
    item.status = 'published';
    item.publishedAt = this.now();
    if (!item.date) item.date = this.now().slice(0, 10);
    this.persist(store);
    this.refreshCalendars();
    this.render();
  },

  createScheduledFromCalendar(input) {
    const store = this.load();
    const item = {
      id: this.uid('cnt'),
      type: 'post',
      title: input.title,
      body: input.caption || '',
      status: 'scheduled',
      platform: input.platform || 'Instagram',
      campaign: '',
      topic: '',
      goal: '',
      date: input.date,
      time: '12:00',
      liveUrl: '',
      assetIds: [],
      linkedDocIds: [],
      demo: false,
      createdAt: this.now(),
      updatedAt: this.now()
    };
    store.content.unshift(item);
    this.persist(store);
    this.refreshCalendars();
  },

  attachAsset() {
    const store = this.load();
    const item = store.content.find((row) => row.id === this.selectedContentId);
    if (!item) return;
    this.readContentForm(item);
    let files = [];
    try {
      if (typeof MEDIA_VAULT !== 'undefined' && MEDIA_VAULT.load) files = MEDIA_VAULT.load() || [];
      else files = JSON.parse(localStorage.getItem('dimad_media_vault') || '[]');
    } catch (err) { files = []; }
    const first = files.find((file) => file && (file.id || file.name));
    if (!first) {
      item.assetIds = item.assetIds || [];
      this.persist(store);
      if (typeof switchTab === 'function') switchTab('creator-vault');
      return;
    }
    const id = String(first.id || first.name);
    item.assetIds = Array.from(new Set([...(item.assetIds || []), id]));
    this.persist(store);
    this.render();
  },

  setContentQuery(value) {
    this.contentQuery = value;
    this.render();
  },

  setContentFilter(key, value) {
    if (key === 'status') this.contentStatus = value;
    if (key === 'platform') this.contentPlatform = value;
    if (key === 'type') this.contentType = value;
    if (key === 'campaign') this.contentCampaign = value;
    if (key === 'topic') this.contentTopic = value;
    this.render();
  },

  startOwnWorkspace() {
    const store = this.load();
    store.library = store.library.filter((item) => !item.demo);
    store.content = store.content.filter((item) => !item.demo);
    store.activity = [];
    store.usingDemo = false;
    store.onboarded = false;
    store.profile = { name: '', description: '', audience: '' };
    store.strategySummary = '';
    store.priorities = [];
    store.importedScheduler = false;
    this.importScheduler(store);
    this.persist(store);
    this.openProfile();
    this.pane = 'home';
    this.render();
  },

  openProfile() {
    const store = this.load();
    const modal = document.getElementById('mkt-profile-modal');
    const name = document.getElementById('mkt-profile-name');
    const desc = document.getElementById('mkt-profile-desc');
    const audience = document.getElementById('mkt-profile-audience');
    if (name) name.value = store.profile.name || '';
    if (desc) desc.value = store.profile.description || '';
    if (audience) audience.value = store.profile.audience || '';
    if (modal) {
      modal.classList.remove('hidden');
      modal.classList.add('flex');
    }
  },

  closeProfile() {
    const modal = document.getElementById('mkt-profile-modal');
    if (!modal) return;
    modal.classList.add('hidden');
    modal.classList.remove('flex');
  },

  saveProfile(event) {
    event.preventDefault();
    const store = this.load();
    store.profile.name = (document.getElementById('mkt-profile-name')?.value || '').trim() || 'Your business';
    store.profile.description = (document.getElementById('mkt-profile-desc')?.value || '').trim();
    store.profile.audience = (document.getElementById('mkt-profile-audience')?.value || '').trim();
    this.syncDemoFlag(store);
    this.log(store, 'Updated business profile');
    this.persist(store);
    this.closeProfile();
    this.render();
  },

  refreshCalendars() {
    if (typeof SCHEDULER !== 'undefined' && SCHEDULER.render) SCHEDULER.render();
    if (typeof DIMAD_CAL !== 'undefined' && DIMAD_CAL.renderFull) DIMAD_CAL.renderFull();
    if (typeof CALENDAR_NAV !== 'undefined' && CALENDAR_NAV.render) CALENDAR_NAV.render();
  },

  sendAi(event) {
    event.preventDefault();
    const form = event.target;
    const input = (form && form.querySelector('textarea')) || document.getElementById(this.aiExpanded ? 'mkt-ai-overlay-input' : 'mkt-ai-input');
    const prompt = (input?.value || '').trim();
    if (!prompt) return;
    if (input) {
      input.value = '';
      this.growAiInput(input);
    }
    const other = document.getElementById(input && input.id === 'mkt-ai-overlay-input' ? 'mkt-ai-input' : 'mkt-ai-overlay-input');
    if (other) {
      other.value = '';
      this.growAiInput(other);
    }
    this.ask(prompt);
  },

  growAiInput(el) {
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = Math.min(el.scrollHeight, 152) + 'px';
  },

  ask(prompt) {
    const store = this.load();
    const reply = this.reply(prompt, store);
    store.ai.push({ id: this.uid('ai'), role: 'user', text: prompt, at: this.now() });
    store.ai.push({ id: this.uid('ai'), role: 'ai', text: reply.text, artifact: reply.artifact || null, at: this.now() });
    store.ai = store.ai.slice(-60);
    this.syncActiveChat(store);
    if (reply.documentUpdate) {
      this.persist(store);
      if (this.docEditing) this.lockDoc(false);
      const fresh = this.load();
      const item = (fresh.library || []).find((row) => row.id === reply.documentUpdate.id);
      if (item && String(item.body || '') !== String(reply.documentUpdate.body || '')) {
        this.recordDocRevision(item, 'ai');
        item.body = reply.documentUpdate.body;
        item.demo = false;
        item.updatedAt = this.now();
        if (item.type === 'plan') fresh.strategySummary = String(item.body || '').split('\n')[0];
        this.log(fresh, 'Revised ' + item.title);
      }
      this.persist(fresh);
      this.render();
      return;
    }
    this.persist(store);
    this.renderAi();
  },

  askAiForDoc() {
    this.pane = 'library';
    this.render();
    this.ask('Develop a marketing strategy document from what Library already knows.');
  },

  askAiForContent() {
    this.pane = 'studio';
    this.render();
    this.ask('Draft an Instagram caption in our brand voice.');
  },

  regenerateContent() {
    const store = this.load();
    const item = store.content.find((row) => row.id === this.selectedContentId);
    if (item) this.readContentForm(item);
    this.persist(store);
    this.ask('Revise this Studio draft in our brand voice:\n' + ((item && (item.title + '\n' + item.body)) || ''));
  },

  reviewArtifact(messageId) {
    const store = this.load();
    const msg = store.ai.find((row) => row.id === messageId)
      || (store.chats || []).flatMap((chat) => chat.messages || []).find((row) => row.id === messageId);
    if (!msg || !msg.artifact) return;
    this.review = { messageId, ...msg.artifact };
    const modal = document.getElementById('mkt-review-modal');
    const title = document.getElementById('mkt-review-title');
    const note = document.getElementById('mkt-review-note');
    const name = document.getElementById('mkt-review-name');
    const body = document.getElementById('mkt-review-body');
    if (title) title.textContent = msg.artifact.destination === 'library' ? 'Review Library document' : 'Review Studio draft';
    if (note) {
      note.textContent = msg.artifact.overwriteId
        ? 'A saved document already covers this topic. Saving will update that record only after you approve this revision.'
        : 'Edit anything you want, then save it as a real record. Chat history alone does not become business knowledge.';
    }
    if (name) name.value = msg.artifact.title || '';
    if (body) body.value = msg.artifact.body || '';
    if (modal) {
      modal.classList.remove('hidden');
      modal.classList.add('flex');
    }
  },

  closeReview() {
    this.review = null;
    const modal = document.getElementById('mkt-review-modal');
    if (!modal) return;
    modal.classList.add('hidden');
    modal.classList.remove('flex');
  },

  approveReview() {
    if (!this.review) return;
    const store = this.load();
    const title = (document.getElementById('mkt-review-name')?.value || '').trim() || this.review.title;
    const body = document.getElementById('mkt-review-body')?.value || this.review.body;
    if (this.review.destination === 'library') {
      if (this.review.overwriteId) {
        const existing = store.library.find((row) => row.id === this.review.overwriteId);
        if (existing) {
          if (String(existing.title || '') !== String(title) || String(existing.body || '') !== String(body)) {
            this.recordDocRevision(existing, 'ai');
          }
          existing.title = title;
          existing.body = body;
          existing.demo = false;
          existing.updatedAt = this.now();
          this.selectedDocId = existing.id;
          this.bindChatToDoc(store, existing);
        }
      } else {
        const doc = {
          id: this.uid('doc'),
          category: this.review.category || 'strategy',
          type: this.review.type || 'plan',
          title,
          body,
          tags: ['from-ai'],
          links: [],
          archived: false,
          demo: false,
          source: 'ai',
          revisions: [],
          createdAt: this.now(),
          updatedAt: this.now()
        };
        store.library.unshift(doc);
        this.selectedDocId = doc.id;
        this.bindChatToDoc(store, doc);
      }
      this.pane = 'library';
    } else {
      const item = {
        id: this.uid('cnt'),
        type: this.review.type || 'post',
        title,
        body,
        status: 'draft',
        platform: this.review.platform || 'Instagram',
        campaign: '',
        topic: '',
        goal: (store.priorities || [])[0] || '',
        date: '',
        time: '12:00',
        liveUrl: '',
        assetIds: [],
        linkedDocIds: [],
        demo: false,
        createdAt: this.now(),
        updatedAt: this.now()
      };
      store.content.unshift(item);
      this.selectedContentId = item.id;
      this.pane = 'studio';
      this.studioView = 'board';
    }
    this.syncDemoFlag(store);
    this.log(store, 'Saved AI work as ' + title);
    this.persist(store);
    this.closeReview();
    this.render();
  },

  bindChatToDoc(store, doc) {
    this.ensureChats(store);
    const chat = this.activeChat(store);
    if (!chat || !doc) return;
    if (doc.chatId && doc.chatId !== chat.id) {
      const existing = (store.chats || []).find((row) => row.id === doc.chatId);
      if (existing) {
        existing.messages = (existing.messages || []).concat(chat.messages.filter((msg) => msg.role === 'user' || msg.artifact));
        existing.updatedAt = this.now();
        existing.title = doc.title;
        store.activeChatId = existing.id;
        store.ai = existing.messages;
        return;
      }
    }
    chat.docId = doc.id;
    chat.title = doc.title;
    doc.chatId = chat.id;
  },

  reviseDocumentBody(doc, prompt, store) {
    const brief = this.contextBrief(store);
    const audience = brief.icp ? brief.icp.body : (store.profile.audience || 'the people you already help');
    const voice = brief.voice ? brief.voice.body : 'Keep the voice clear and specific.';
    const shorter = /shorter|tighten|concise/.test(prompt.toLowerCase());
    const base = String(doc.body || '').trim();
    if (doc.type === 'plan' || doc.category === 'strategy') {
      const lines = base.split('\n').filter(Boolean);
      const kept = shorter ? lines.slice(0, Math.max(4, Math.ceil(lines.length * 0.7))) : lines;
      return kept.join('\n') + '\n\nRevision: ' + prompt.replace(/^revise this document[:\s]*/i, '').trim() + '\nAudience stays: ' + audience;
    }
    if (/audience/.test(prompt.toLowerCase())) {
      return (shorter ? base.split('\n').slice(0, 4).join('\n') : base) + '\n\nAudience revision: ' + audience;
    }
    return (shorter ? base.split(/\n+/).slice(0, 6).join('\n') : base) + '\n\nRevision: ' + prompt + '\nVoice: ' + voice;
  },

  reply(prompt, store) {
    const brief = this.contextBrief(store);
    const lower = prompt.toLowerCase();
    const openDoc = this.openLibraryDoc(store);
    if (openDoc && (/revise|rewrite|update|tighten|shorter|expand|edit|change|improve|clearer|specific/.test(lower) || /make it/.test(lower))) {
      return {
        text: 'I revised ' + openDoc.title + ' from this thread. The open document is updated.',
        documentUpdate: {
          id: openDoc.id,
          title: openDoc.title,
          body: this.reviseDocumentBody(openDoc, prompt, store)
        }
      };
    }
    const voice = brief.voice ? brief.voice.body : 'Keep the voice clear and specific.';
    const audience = brief.icp ? brief.icp.body : (store.profile.audience || 'the people you already help');
    const plan = brief.plan ? brief.plan.body : (store.strategySummary || 'Keep one offer and a weekly publishing habit.');
    const offer = brief.offer ? brief.offer.body : 'the offer you most want remembered';
    if (/strategy|marketing plan|develop a marketing/.test(lower)) {
      const existing = store.library.find((item) => item.type === 'plan' && !item.archived && !item.demo);
      return {
        text: 'I drafted a marketing plan from the saved Library. Review it before it becomes the saved strategy.' + (existing ? ' A plan is already saved, so approving this will update that record.' : ''),
        artifact: {
          destination: 'library',
          category: 'strategy',
          type: 'plan',
          title: existing ? existing.title : 'Marketing plan',
          body: `${/^direction:/i.test(plan) ? plan : 'Direction: ' + plan}\n\nAudience: ${audience}\n\nOffer: ${offer}\n\nVoice: ${voice}\n\nThis quarter: publish consistently, keep the offer obvious, and save audience questions back into Library.`,
          overwriteId: existing ? existing.id : ''
        }
      };
    }
    if (/revise|caption|instagram post|linkedin post|newsletter|article|studio draft|draft a |draft an /.test(lower) || (/draft|post|content/.test(lower) && !/document|library|strategy|profile|guidelines/.test(lower))) {
      return {
        text: 'I drafted a Studio piece from the saved voice, audience, and strategy. Review it, then save it into Studio if it should become a real record.',
        artifact: {
          destination: 'studio',
          type: /newsletter|article/.test(lower) ? 'newsletter' : 'post',
          platform: /instagram/.test(lower) ? 'Instagram' : 'LinkedIn',
          title: 'Owner note draft',
          body: `${store.profile.name || 'The business'}: ${store.profile.description || plan}\n\nIf you help ${audience}, say the result first, then one proof, then one next step toward ${offer}.\n\nVoice: ${voice}`
        }
      };
    }
    if (/brand voice document|voice guidelines|how should we sound|develop a brand|draft a brand voice|save a brand voice/.test(lower) || (/brand voice/.test(lower) && /document|library|guidelines|develop|save/.test(lower))) {
      const existing = store.library.find((item) => item.type === 'voice' && !item.archived && !item.demo);
      return {
        text: 'I drafted a brand voice document from the saved Library. Review it before it becomes saved identity. Established brand records are never overwritten unless you approve the change.',
        artifact: {
          destination: 'library',
          category: 'brand',
          type: 'voice',
          title: existing ? existing.title : 'Brand voice',
          body: `${voice}\n\nKeep sentences short. Name the person you help. Avoid hype and borrowed slogans.`,
          overwriteId: existing ? existing.id : ''
        }
      };
    }
    if (/audience profile|ideal customer|describe who you help|who we help/.test(lower) || (/audience|talking to/.test(lower) && /draft|develop|create|save|profile/.test(lower))) {
      const existing = store.library.find((item) => (item.type === 'icp' || item.category === 'audience') && !item.archived && !item.demo);
      return {
        text: 'I drafted an audience profile from the saved Library. Review it before it becomes saved knowledge.',
        artifact: {
          destination: 'library',
          category: 'audience',
          type: 'icp',
          title: existing ? existing.title : 'Ideal customer',
          body: `You are speaking to ${audience}.\n\nThey care about sounding like themselves and keeping marketing from disappearing into chat history.\n\nVoice to use with them: ${voice}`,
          overwriteId: existing ? existing.id : ''
        }
      };
    }
    if (/who are we|audience|talking to/.test(lower)) {
      return { text: 'You are speaking to ' + audience + '\n\nBrand voice: ' + voice + '\n\nIf this is still thin, ask me to draft an audience profile you can review and save into Library.' };
    }
    if (/revise|draft|caption|post|newsletter|article|instagram|content/.test(lower)) {
      return {
        text: 'I drafted a Studio piece from the saved voice, audience, and strategy. Review it, then save it into Studio if it should become a real record.',
        artifact: {
          destination: 'studio',
          type: /newsletter|article/.test(lower) ? 'newsletter' : 'post',
          platform: /instagram/.test(lower) ? 'Instagram' : 'LinkedIn',
          title: 'Owner note draft',
          body: `${store.profile.name || 'The business'}: ${store.profile.description || plan}\n\nIf you help ${audience}, say the result first, then one proof, then one next step toward ${offer}.\n\nVoice: ${voice}`
        }
      };
    }
    return {
      text: `Here is the current Marketing context.\n\nBusiness: ${store.profile.name || 'Your business'}\n${store.profile.description || ''}\n\nAudience: ${audience}\nStrategy: ${plan}\n\nAsk me to draft a caption, recap the audience, or develop a strategy document. I will offer a save action instead of leaving the work in chat.`
    };
  },

  isMarketingPrompt(prompt) {
    return /marketing|caption|instagram|audience|brand voice|content calendar|newsletter|linkedin post|studio draft/i.test(String(prompt || ''));
  },

  offerFromElsewhere(prompt) {
    if (!this.isMarketingPrompt(prompt)) return '';
    return '\n\nThis looks like marketing work. Open Marketing to save it as a Library document or Studio record, using the business knowledge already stored there.';
  }
};

window.MARKETING = MARKETING;
