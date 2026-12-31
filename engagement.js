const WORKSPACE = {
  accountId: '',
  dealId: '',
  section: 'overview',
  conversationsKey: 'dimad_conversations',
  templatesKey: 'dimad_work_templates',
  pollTimer: null,
  compose: { to: '', subject: '', body: '', threadId: '', mediaIds: [] },
  unmatched: [],
  mailError: '',
  payError: '',
  overviewEditing: false,
  overviewDraft: null,
  attachPicker: { open: false, source: 'vault', query: '', selectedId: '', label: '', target: 'documents' },
  documentNote: '',
  documentOwnerKey: '',
  documentEditId: '',
  documentRemoveId: '',

  escape(value) {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  },

  js(value) {
    return "'" + String(value ?? '').replace(/\\/g, '\\\\').replace(/'/g, "\\'") + "'";
  },

  apiBase() {
    if (typeof window.DIMAD_AURINKO?.apiBase === 'function') return window.DIMAD_AURINKO.apiBase();
    const host = window.location.hostname;
    if (host === '127.0.0.1' || host === 'localhost') return 'http://localhost:3000';
    return '';
  },

  async token() {
    if (typeof resolveDimadIdToken === 'function') return resolveDimadIdToken();
    const user = window.DIMAD_FIREBASE?.auth?.currentUser;
    if (!user) throw new Error('not_signed_in');
    return user.getIdToken();
  },

  isAccountView() {
    return !!this.accountId && !this.dealId;
  },

  deal() {
    return typeof PIPELINE !== 'undefined' && this.dealId ? PIPELINE.dealById(this.dealId) : null;
  },

  account() {
    if (typeof PIPELINE === 'undefined') return null;
    if (this.accountId) return PIPELINE.accountById(this.accountId);
    const deal = this.deal();
    return deal ? PIPELINE.accountById(deal.accountId) : null;
  },

  contacts() {
    const account = this.account();
    return account && typeof PIPELINE !== 'undefined' ? PIPELINE.contactsForAccount(account.id) : [];
  },

  remember() {
    try {
      localStorage.setItem('dimad_workspace_account', this.accountId || '');
      localStorage.setItem('dimad_workspace_deal', this.dealId || '');
    } catch (err) { /* ignore */ }
  },

  loadConversations() {
    try {
      const rows = JSON.parse(localStorage.getItem(this.conversationsKey) || '[]');
      return Array.isArray(rows) ? rows : [];
    } catch (err) {
      return [];
    }
  },

  saveConversations(rows) {
    localStorage.setItem(this.conversationsKey, JSON.stringify(rows || []));
    void this.pushConversationsCloud(rows || []);
  },

  conversationsForDeal(dealId) {
    return this.loadConversations().filter((row) => String(row.dealId) === String(dealId || this.dealId));
  },

  conversationsForAccount(accountId) {
    const id = String(accountId || this.accountId || '');
    return this.loadConversations().filter((row) => String(row.accountId) === id);
  },

  async pushConversationsCloud(rows) {
    if (typeof PIPELINE === 'undefined' || !PIPELINE.cloudCtx) return;
    const ctx = await PIPELINE.cloudCtx();
    if (!ctx) return;
    try {
      await Promise.all((rows || []).map((row) => ctx.fs.setDoc(ctx.fs.doc(ctx.db, 'users', ctx.uid, 'conversations', String(row.id)), row, { merge: true })));
    } catch (err) {
      console.warn('Conversation cloud save skipped', err);
    }
  },

  openAccount(accountId, section) {
    this.captureDocumentLabels();
    this.accountId = String(accountId || '');
    this.dealId = '';
    this.section = section || 'overview';
    this.overviewEditing = false;
    this.overviewDraft = null;
    this.documentEditId = '';
    this.documentRemoveId = '';
    this.remember();
    if (typeof PIPELINE !== 'undefined') PIPELINE.closeDetail();
    if (typeof switchTab === 'function') switchTab('engagement-workspace');
    else this.mount();
  },

  open(dealId, section) {
    this.captureDocumentLabels();
    const deal = typeof PIPELINE !== 'undefined' ? PIPELINE.dealById(dealId || this.dealId) : null;
    this.dealId = String((deal && deal.id) || dealId || this.dealId || '');
    this.accountId = String((deal && deal.accountId) || this.accountId || '');
    this.section = section || 'overview';
    this.overviewEditing = false;
    this.overviewDraft = null;
    this.documentEditId = '';
    this.documentRemoveId = '';
    this.remember();
    if (typeof PIPELINE !== 'undefined') PIPELINE.closeDetail();
    if (typeof switchTab === 'function') switchTab('engagement-workspace');
    else this.mount();
  },

  close() {
    this.captureDocumentLabels();
    this.stopPoll();
    if (this.dealId && this.accountId) {
      this.openAccount(this.accountId);
      return;
    }
    this.accountId = '';
    this.dealId = '';
    this.remember();
    if (typeof switchTab === 'function') switchTab('creator-pipeline');
  },

  mount() {
    if (!this.accountId && !this.dealId) {
      try {
        this.accountId = localStorage.getItem('dimad_workspace_account') || '';
        this.dealId = localStorage.getItem('dimad_workspace_deal') || '';
      } catch (err) { /* ignore */ }
    }
    if (this.dealId && !this.accountId && typeof PIPELINE !== 'undefined') {
      const deal = PIPELINE.dealById(this.dealId);
      if (deal) this.accountId = deal.accountId;
    }
    if (typeof PIPELINE !== 'undefined') PIPELINE.loadStore();
    if (typeof INVOICES !== 'undefined') {
      INVOICES.load();
      void INVOICES.hydrateCloud();
    }
    this.render();
    if (this.section === 'conversations' || this.section === 'overview') void this.syncMail();
    this.startPoll();
  },

  startPoll() {
    this.stopPoll();
    this.pollTimer = window.setInterval(() => {
      const view = document.getElementById('view-engagement-workspace');
      if (!view || view.classList.contains('hidden') || (!this.dealId && !this.accountId)) return;
      void this.syncMail({ quiet: true });
    }, 45000);
  },

  stopPoll() {
    if (this.pollTimer) window.clearInterval(this.pollTimer);
    this.pollTimer = null;
  },

  setSection(section) {
    this.captureDocumentLabels();
    this.section = section || 'overview';
    this.overviewEditing = false;
    this.overviewDraft = null;
    this.documentEditId = '';
    this.documentRemoveId = '';
    this.closeAttachPicker();
    this.render();
    if (this.section === 'conversations') void this.syncMail();
  },

  sections() {
    if (this.isAccountView()) {
      return [
        { id: 'overview', label: 'Overview' },
        { id: 'conversations', label: 'Conversations' },
        { id: 'documents', label: 'Documents' },
        { id: 'activity', label: 'Activity History' }
      ];
    }
    return [
      { id: 'overview', label: 'Overview' },
      { id: 'conversations', label: 'Conversations' },
      { id: 'work', label: 'Work & Deliverables' },
      { id: 'documents', label: 'Documents' },
      { id: 'invoices', label: 'Invoices & Payments' },
      { id: 'activity', label: 'Activity History' }
    ];
  },

  ownerKey() {
    return `${this.dealId || ''}:${this.accountId || ''}:${this.section || ''}`;
  },

  render() {
    this.captureOverviewDraft();
    if (this.documentOwnerKey && this.documentOwnerKey === this.ownerKey()) this.captureDocumentLabels();
    const header = document.getElementById('ew-header');
    const nav = document.getElementById('ew-nav');
    const body = document.getElementById('ew-body');
    if (!header || !nav || !body) return;
    const deal = this.deal();
    const account = this.account();
    if (!account) {
      this.closeAttachPicker();
      header.innerHTML = `<div class="flex items-center justify-between gap-2">
        <div><h1 class="page-title">Accounts</h1><p class="page-subtitle">Open an account from the pipeline to continue.</p></div>
        <button type="button" onclick="WORKSPACE.close()" class="px-3 py-1.5 rounded-full ring-1 ring-white/[0.08] text-[10px] font-bold text-slate-200">Back to Pipeline</button>
      </div>`;
      nav.innerHTML = '';
      body.innerHTML = '<p class="text-sm text-slate-400">No account is selected.</p>';
      this.documentOwnerKey = this.ownerKey();
      this.paintAttachPicker();
      return;
    }
    const accountView = this.isAccountView() || !deal;
    const unread = (accountView ? this.conversationsForAccount(account.id) : this.conversationsForDeal(deal.id)).some((row) => row.unread);
    header.innerHTML = accountView
      ? `<div class="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div class="min-w-0">
            <button type="button" onclick="WORKSPACE.close()" class="text-[10px] font-bold text-amber-300 hover:text-amber-200">← Pipeline</button>
            <h1 class="page-title truncate">${this.escape(account.name)}</h1>
            <p class="page-subtitle truncate">${PIPELINE.dealsForAccount(account.id).filter((row) => row.status === 'Pitched').length} lead${PIPELINE.dealsForAccount(account.id).filter((row) => row.status === 'Pitched').length === 1 ? '' : 's'} · ${PIPELINE.dealsForAccount(account.id).filter((row) => row.status !== 'Pitched').length} contract${PIPELINE.dealsForAccount(account.id).filter((row) => row.status !== 'Pitched').length === 1 ? '' : 's'}</p>
          </div>
          <div class="flex flex-wrap gap-1.5">
            <button type="button" onclick="WORKSPACE.newLead()" class="px-3 py-1.5 rounded-full bg-amber-500 text-slate-950 text-[10px] font-bold">New Lead</button>
            <button type="button" onclick="WORKSPACE.setSection('conversations')" class="px-3 py-1.5 rounded-full ring-1 ring-white/[0.08] text-[10px] font-bold text-slate-200">Send Email</button>
          </div>
        </div>`
      : `<div class="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div class="min-w-0">
            <button type="button" onclick="WORKSPACE.close()" class="text-[10px] font-bold text-amber-300 hover:text-amber-200">← ${this.escape(account.name)}</button>
            <h1 class="page-title truncate">${this.escape(deal.title || 'Untitled contract')}</h1>
            <p class="page-subtitle truncate">${this.escape(account.name)} · ${this.escape(PIPELINE.displayStatus(deal.status))} · ${this.escape(deal.estValue || 'No value yet')}</p>
          </div>
          <div class="flex flex-wrap gap-1.5">
            <button type="button" onclick="WORKSPACE.setSection('conversations')" class="px-3 py-1.5 rounded-full ring-1 ring-white/[0.08] text-[10px] font-bold text-slate-200">Send Email</button>
          </div>
        </div>`;
    nav.innerHTML = this.sections().map((item) => {
      const on = this.section === item.id;
      const badge = item.id === 'conversations' && unread ? '<span class="ml-1 inline-block w-1.5 h-1.5 rounded-full bg-amber-400"></span>' : '';
      return `<button type="button" onclick="WORKSPACE.setSection(${this.js(item.id)})" class="px-3 py-1.5 rounded-full text-[10px] font-bold whitespace-nowrap ${on ? 'bg-amber-500/15 text-amber-300 ring-1 ring-amber-500/35' : 'text-slate-400 ring-1 ring-white/[0.06] hover:text-slate-200'}">${this.escape(item.label)}${badge}</button>`;
    }).join('');
    const painters = accountView
      ? {
          overview: () => this.paintAccountOverview(account),
          conversations: () => this.paintConversations(null, account),
          documents: () => this.paintDocuments(account, true),
          activity: () => this.paintActivity(null, account)
        }
      : {
          overview: () => this.paintOverview(deal, account),
          conversations: () => this.paintConversations(deal, account),
          work: () => this.paintWork(deal),
          documents: () => this.paintDocuments(deal, false),
          invoices: () => this.paintInvoices(deal, account),
          activity: () => this.paintActivity(deal, account)
        };
    body.innerHTML = (painters[this.section] || painters.overview)();
    this.documentOwnerKey = this.ownerKey();
    this.paintAttachPicker();
  },

  contactLabel(contact, account) {
    if (!contact) return (account && account.contactInfo) || '';
    if (contact.email && contact.name && contact.name !== contact.email) return `${contact.name} · ${contact.email}`;
    return contact.email || contact.name || (account && account.contactInfo) || '';
  },

  field(label, value) {
    return `<div><p class="text-[10px] text-slate-500">${this.escape(label)}</p><p class="text-[13px] text-slate-100">${this.escape(value || '—')}</p></div>`;
  },

  editField(id, label, value) {
    return `<label class="block"><span class="block text-[10px] text-slate-500">${this.escape(label)}</span>
      <input id="${id}" type="text" value="${this.escape(value || '')}" class="mt-1 w-full bg-white/[0.03] ring-1 ring-white/[0.08] rounded-xl px-3 py-1.5 text-[13px] text-slate-100">
    </label>`;
  },

  captureOverviewDraft() {
    if (!this.overviewEditing) return;
    const name = document.getElementById('ew-edit-name');
    if (!name) return;
    this.overviewDraft = {
      name: name.value,
      contactName: document.getElementById('ew-edit-contact-name')?.value || '',
      contactEmail: document.getElementById('ew-edit-contact-email')?.value || '',
      website: document.getElementById('ew-edit-website')?.value || '',
      notes: document.getElementById('ew-notes')?.value || ''
    };
  },

  invoicesFor(deal) {
    if (!deal || typeof INVOICES === 'undefined') return [];
    INVOICES.load();
    return (INVOICES.invoices || []).filter((inv) => String(inv.pipelineDealId || '') === String(deal.id) || String(inv.id) === String(deal.billing && deal.billing.invoiceId));
  },

  accountMoney(account) {
    const deals = PIPELINE.dealsForAccount(account.id);
    let outstanding = 0;
    deals.forEach((deal) => {
      this.invoicesFor(deal).forEach((inv) => {
        outstanding += INVOICES.invoiceBalance ? INVOICES.invoiceBalance(inv).remaining : 0;
      });
    });
    return { paid: PIPELINE.lifetimeRevenue(account.id), outstanding };
  },

  tasksFor(deal) {
    if (!deal || typeof TASK_MANAGER === 'undefined' || !TASK_MANAGER.tasksForDeal) return [];
    return TASK_MANAGER.tasksForDeal(deal.id);
  },

  paintAccountOverview(account) {
    const contacts = this.contacts();
    const deals = PIPELINE.dealsForAccount(account.id).slice().sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')));
    const leads = deals.filter((deal) => deal.status === 'Pitched');
    const contracts = deals.filter((deal) => deal.status !== 'Pitched');
    const money = this.accountMoney(account);
    const recentMail = this.conversationsForAccount(account.id).flatMap((row) => row.messages || []).sort((a, b) => String(b.receivedAt || '').localeCompare(String(a.receivedAt || ''))).slice(0, 3);
    const primary = contacts[0] || null;
    const draft = this.overviewDraft || {};
    const contactName = draft.contactName != null ? draft.contactName : ((primary && primary.name && primary.name !== primary.email) ? primary.name : '');
    const contactEmail = draft.contactEmail != null ? draft.contactEmail : ((primary && primary.email) || this.emailFromContact(account.contactInfo) || '');
    const website = draft.website != null ? draft.website : (account.website || '');
    const notes = draft.notes != null ? draft.notes : (account.notes || '');
    const accountName = draft.name != null ? draft.name : account.name;
    return `<div class="space-y-4">
      <div class="flex items-center justify-between gap-2">
        <p class="text-[10px] font-bold tracking-[0.14em] text-amber-300">Overview</p>
        ${this.overviewEditing
          ? `<div class="flex items-center gap-1">
              <button type="button" onclick="WORKSPACE.cancelOverviewEdit()" class="px-2 py-1 rounded-full text-[10px] font-bold text-slate-400">Cancel</button>
              <button type="button" onclick="WORKSPACE.saveOverviewEdit()" class="px-2 py-1 rounded-full bg-amber-500 text-slate-950 text-[10px] font-bold">Save</button>
            </div>`
          : `<button type="button" onclick="WORKSPACE.startOverviewEdit()" class="px-2 py-1 rounded-full ring-1 ring-white/[0.08] text-[10px] font-bold text-slate-200 hover:text-amber-200">Edit</button>`}
      </div>
      ${this.overviewEditing
        ? `<div class="grid grid-cols-1 md:grid-cols-2 gap-3">
            ${this.editField('ew-edit-name', 'Account', accountName)}
            ${this.editField('ew-edit-website', 'Website', website)}
            ${this.editField('ew-edit-contact-name', 'Contact Name', contactName)}
            ${this.editField('ew-edit-contact-email', 'Contact Email', contactEmail)}
            ${this.field('Paid', money.paid ? PIPELINE.formatMoney(money.paid) : '—')}
            ${this.field('Outstanding', money.outstanding ? PIPELINE.formatMoney(money.outstanding) : '—')}
          </div>`
        : `<div class="grid grid-cols-2 lg:grid-cols-4 gap-3">
            ${this.field('Contact', this.contactLabel(contacts[0], account))}
            ${this.field('Website', account.website)}
            ${this.field('Paid', money.paid ? PIPELINE.formatMoney(money.paid) : '—')}
            ${this.field('Outstanding', money.outstanding ? PIPELINE.formatMoney(money.outstanding) : '—')}
          </div>`}
      <div class="rounded-xl ring-1 ring-white/[0.06] p-3 space-y-2">
        <div class="flex items-center justify-between gap-2">
          <p class="text-[10px] font-bold tracking-[0.14em] text-amber-300">Leads</p>
          <button type="button" onclick="WORKSPACE.newLead()" class="text-[10px] font-bold text-amber-300">New Lead</button>
        </div>
        ${leads.length ? leads.map((deal) => `<button type="button" onclick="WORKSPACE.openLead(${this.js(deal.id)})" class="w-full flex items-center justify-between gap-2 rounded-xl ring-1 ring-white/[0.06] px-3 py-2 text-left hover:bg-white/[0.03]">
          <span class="min-w-0">
            <span class="block text-[13px] font-bold text-slate-50 truncate">${this.escape(deal.title || account.name)}</span>
            <span class="block text-[11px] text-slate-500">${this.escape(deal.followUpDate || 'No follow-up')}</span>
          </span>
          <span class="text-[11px] font-mono text-amber-200">${this.escape(deal.estValue || '—')}</span>
        </button>`).join('') : '<p class="text-[12px] text-slate-500">No open leads on this account.</p>'}
      </div>
      <div class="rounded-xl ring-1 ring-white/[0.06] p-3 space-y-2">
        <p class="text-[10px] font-bold tracking-[0.14em] text-amber-300">Contracts</p>
        ${contracts.length ? contracts.map((deal) => `<button type="button" onclick="WORKSPACE.open(${this.js(deal.id)})" class="w-full flex items-center justify-between gap-2 rounded-xl ring-1 ring-white/[0.06] px-3 py-2 text-left hover:bg-white/[0.03]">
          <span class="min-w-0">
            <span class="block text-[13px] font-bold text-slate-50 truncate">${this.escape(deal.title || 'Untitled contract')}</span>
            <span class="block text-[11px] text-slate-500">${this.escape(PIPELINE.displayStatus(deal.status))}</span>
          </span>
          <span class="text-[11px] font-mono text-amber-200">${this.escape(deal.estValue || '—')}</span>
        </button>`).join('') : '<p class="text-[12px] text-slate-500">No contracts yet. Start one from a lead when they respond.</p>'}
      </div>
      <div class="rounded-xl ring-1 ring-white/[0.06] p-3 space-y-1">
        <p class="text-[10px] font-bold tracking-[0.14em] text-amber-300">Recent Messages</p>
        ${recentMail.length ? recentMail.map((msg) => `<p class="text-[12px] text-slate-300 truncate">${this.escape(msg.subject || msg.snippet || 'Message')}</p>`).join('') : '<p class="text-[12px] text-slate-500">No messages with this account yet.</p>'}
      </div>
      ${this.overviewEditing
        ? `<label class="space-y-1 block"><span class="text-[11px] text-slate-400">Notes</span>
            <textarea id="ew-notes" rows="3" class="w-full bg-white/[0.03] ring-1 ring-white/[0.08] rounded-xl px-3 py-2 text-sm text-slate-200">${this.escape(notes)}</textarea>
          </label>`
        : this.field('Notes', account.notes)}
      ${this.paintContacts(account)}
    </div>`;
  },

  paintOverview(deal, account) {
    const tasks = this.tasksFor(deal).filter((task) => !task.completed);
    const deliverables = (deal.production && deal.production.deliverables) || [];
    const openDeliverables = deliverables.filter((item) => !item.done);
    const invoices = this.invoicesFor(deal);
    const remaining = invoices.reduce((sum, inv) => sum + (INVOICES.invoiceBalance ? INVOICES.invoiceBalance(inv).remaining : 0), 0);
    const files = Array.isArray(deal.mediaIds) ? deal.mediaIds.length : 0;
    return `<div class="space-y-4">
      <div class="grid grid-cols-2 lg:grid-cols-4 gap-3">
        ${this.field('Value', `${deal.estValue || '—'} ${deal.currency || ''}`)}
        ${this.field('Status', PIPELINE.displayStatus(deal.status))}
        ${this.field('Project', deal.projectStatus || 'Not Started')}
        ${this.field('Payment', deal.financialStatus || 'Unbilled')}
        ${this.field('Follow-Up', deal.followUpDate)}
        ${this.field('Expected Close', deal.expectedCloseDate)}
        ${this.field('Account', account.name)}
      </div>
      <div class="grid grid-cols-1 lg:grid-cols-3 gap-3">
        <div class="rounded-xl ring-1 ring-white/[0.06] p-3 space-y-1">
          <p class="text-[10px] font-bold tracking-[0.14em] text-amber-300">Needs Attention</p>
          <p class="text-[12px] text-slate-300">${openDeliverables.length} open deliverable${openDeliverables.length === 1 ? '' : 's'}</p>
          <p class="text-[12px] text-slate-300">${tasks.length} open task${tasks.length === 1 ? '' : 's'}</p>
          <p class="text-[12px] text-slate-300">${remaining ? `Outstanding ${PIPELINE.formatMoney(remaining)}` : 'No outstanding balance'}</p>
        </div>
        <div class="rounded-xl ring-1 ring-white/[0.06] p-3 space-y-1">
          <p class="text-[10px] font-bold tracking-[0.14em] text-amber-300">Files</p>
          <p class="text-[12px] text-slate-300">${files} contract file${files === 1 ? '' : 's'}</p>
          <p class="text-[12px] text-slate-300">Invoice: ${this.escape((invoices[0] && invoices[0].status) || 'None yet')}</p>
        </div>
        <div class="rounded-xl ring-1 ring-white/[0.06] p-3 space-y-1">
          <p class="text-[10px] font-bold tracking-[0.14em] text-amber-300">Scope</p>
          <p class="text-[12px] text-slate-300">${this.escape(deal.description || 'No scope note yet.')}</p>
        </div>
      </div>
      <div class="flex flex-wrap gap-1.5">
        <button type="button" onclick="WORKSPACE.setSection('work')" class="px-3 py-1.5 rounded-full ring-1 ring-white/[0.08] text-[10px] font-bold text-slate-200">Work</button>
        <button type="button" onclick="WORKSPACE.setSection('documents')" class="px-3 py-1.5 rounded-full ring-1 ring-white/[0.08] text-[10px] font-bold text-slate-200">Attach File</button>
        <button type="button" onclick="WORKSPACE.createInvoice()" class="px-3 py-1.5 rounded-full ring-1 ring-white/[0.08] text-[10px] font-bold text-slate-200">Create Invoice</button>
      </div>
      <label class="space-y-1 block"><span class="text-[11px] text-slate-400">Project Status</span>
        <select onchange="WORKSPACE.setProjectStatus(this.value)" class="w-full bg-white/[0.03] ring-1 ring-white/[0.08] rounded-xl px-3 py-2 text-sm text-slate-200">
          ${['Not Started', 'Active', 'Awaiting Client', 'Awaiting Approval', 'Completed', 'Closed'].map((status) => `<option ${deal.projectStatus === status ? 'selected' : ''}>${status}</option>`).join('')}
        </select>
      </label>
    </div>`;
  },

  paintContacts(account) {
    const contacts = this.contacts();
    return `<div class="rounded-xl ring-1 ring-white/[0.06] p-3 space-y-2">
      <div class="flex items-center justify-between"><p class="text-[10px] font-bold tracking-[0.14em] text-amber-300">Contacts</p></div>
      ${contacts.map((row) => `<p class="text-[12px] text-slate-200">${this.escape(row.name)} <span class="text-slate-500">${this.escape(row.email || row.phone || row.position || '')}</span></p>`).join('') || '<p class="text-[12px] text-slate-500">No contacts yet. Individual clients can live on the account itself.</p>'}
      <div class="grid grid-cols-1 md:grid-cols-3 gap-2">
        <input id="ew-ct-name" placeholder="Name" class="bg-white/[0.03] ring-1 ring-white/[0.08] rounded-xl px-3 py-1.5 text-sm text-slate-200">
        <input id="ew-ct-email" placeholder="Email" class="bg-white/[0.03] ring-1 ring-white/[0.08] rounded-xl px-3 py-1.5 text-sm text-slate-200">
        <input id="ew-ct-role" placeholder="Position" class="bg-white/[0.03] ring-1 ring-white/[0.08] rounded-xl px-3 py-1.5 text-sm text-slate-200">
      </div>
      <button type="button" onclick="WORKSPACE.addContact()" class="px-3 py-1.5 rounded-full ring-1 ring-white/[0.08] text-[10px] font-bold text-slate-200">Add Contact</button>
    </div>`;
  },

  paintConversations(deal, account) {
    const contacts = this.contacts();
    const to = this.compose.to || (contacts[0] && contacts[0].email) || account.contactInfo || '';
    const threads = deal ? this.conversationsForDeal(deal.id) : this.conversationsForAccount(account.id);
    const deals = PIPELINE.dealsForAccount(account.id);
    return `<div class="space-y-4">
      <div class="rounded-xl ring-1 ring-white/[0.06] p-3 space-y-2">
        <p class="text-[10px] font-bold tracking-[0.14em] text-amber-300">Compose</p>
        <input id="ew-mail-to" value="${this.escape(to)}" placeholder="To" class="w-full bg-white/[0.03] ring-1 ring-white/[0.08] rounded-xl px-3 py-2 text-sm text-slate-200">
        <input id="ew-mail-subject" value="${this.escape(this.compose.subject || (deal && deal.title) || account.name)}" placeholder="Subject" class="w-full bg-white/[0.03] ring-1 ring-white/[0.08] rounded-xl px-3 py-2 text-sm text-slate-200">
        <textarea id="ew-mail-body" rows="5" placeholder="Write from this relationship" class="w-full bg-white/[0.03] ring-1 ring-white/[0.08] rounded-xl px-3 py-2 text-sm text-slate-200">${this.escape(this.compose.body || '')}</textarea>
        <div class="flex flex-wrap gap-1.5">
          <button type="button" onclick="WORKSPACE.openAttachPicker('vault', 'email')" class="px-3 py-1.5 rounded-full ring-1 ring-white/[0.08] text-[10px] font-bold text-slate-200">Attach From Vault</button>
          <button type="button" onclick="WORKSPACE.openAttachPicker('drive', 'email')" class="px-3 py-1.5 rounded-full ring-1 ring-white/[0.08] text-[10px] font-bold text-slate-200">Attach From dimDrive</button>
          <button type="button" onclick="WORKSPACE.sendMail()" class="px-3 py-1.5 rounded-full bg-amber-500 text-slate-950 text-[10px] font-bold">Send</button>
          <button type="button" onclick="WORKSPACE.syncMail()" class="px-3 py-1.5 rounded-full ring-1 ring-white/[0.08] text-[10px] font-bold text-slate-200">Sync Mail</button>
        </div>
        ${(this.compose.mediaIds || []).length ? `<p class="text-[11px] text-slate-400">Attached: ${this.compose.mediaIds.map((id) => this.escape(this.assetTitle(id))).join(', ')}</p>` : ''}
        <p id="ew-mail-status" class="text-[11px] text-slate-400">${this.escape(this.mailError || 'Conversations stay with this relationship. Dimad does not replace Gmail or Outlook.')}</p>
      </div>
      ${this.unmatched.length ? `<div class="rounded-xl ring-1 ring-amber-500/25 p-3 space-y-2">
        <p class="text-[10px] font-bold tracking-[0.14em] text-amber-300">Unmatched Conversations</p>
        ${this.unmatched.slice(0, 6).map((msg) => `<div class="flex items-center justify-between gap-2"><p class="text-[12px] text-slate-300 truncate">${this.escape(msg.subject)} · ${this.escape((msg.from && msg.from.address) || '')}</p><button type="button" onclick="WORKSPACE.associateMessage(${this.js(msg.id)})" class="text-[10px] font-bold text-amber-300">Associate</button></div>`).join('')}
      </div>` : ''}
      <div class="space-y-3">
        ${threads.length ? threads.map((thread) => {
          const filed = deals.find((row) => String(row.id) === String(thread.dealId));
          return `<div class="rounded-xl ring-1 ring-white/[0.06] p-3 space-y-2">
          <div class="flex items-center justify-between gap-2">
            <p class="text-[13px] font-bold text-slate-50">${this.escape(thread.subject || 'Conversation')}${thread.unread ? ' · Unread' : ''}</p>
            <div class="flex gap-2">
              <button type="button" onclick="WORKSPACE.reply(${this.js(thread.id)})" class="text-[10px] font-bold text-amber-300">Reply</button>
              <button type="button" onclick="WORKSPACE.markReviewed(${this.js(thread.id)})" class="text-[10px] font-bold text-slate-400">Mark Reviewed</button>
            </div>
          </div>
          ${!deal ? `<label class="block text-[11px] text-slate-400">File to contract
            <select onchange="WORKSPACE.fileThread(${this.js(thread.id)}, this.value)" class="mt-1 w-full bg-white/[0.03] ring-1 ring-white/[0.08] rounded-xl px-2 py-1.5 text-slate-200">
              <option value="">Account only</option>
              ${deals.map((row) => `<option value="${this.escape(row.id)}" ${String(thread.dealId) === String(row.id) ? 'selected' : ''}>${this.escape(row.title || 'Untitled contract')}</option>`).join('')}
            </select>
          </label>` : (filed ? '' : '')}
          ${(thread.messages || []).map((msg) => `<div class="text-[12px] text-slate-300 border-t border-white/[0.05] pt-2"><p class="text-slate-500">${this.escape((msg.from && (msg.from.name || msg.from.address)) || '')} · ${this.escape(msg.receivedAt || '')}</p><p>${this.escape(msg.snippet || msg.body || '')}</p></div>`).join('')}
        </div>`;
        }).join('') : `<p class="text-[12px] text-slate-500">${deal ? 'No conversations filed to this contract yet.' : 'No conversations with this account yet.'}</p>`}
      </div>
    </div>`;
  },

  paintWork(deal) {
    const tasks = this.tasksFor(deal);
    const deliverables = (deal.production && deal.production.deliverables) || [];
    return `<div class="space-y-4">
      <div class="flex flex-wrap gap-1.5">
        <button type="button" onclick="WORKSPACE.applyTemplate('freelancer')" class="px-3 py-1.5 rounded-full ring-1 ring-white/[0.08] text-[10px] font-bold text-slate-200">Freelancer Template</button>
        <button type="button" onclick="WORKSPACE.applyTemplate('creator')" class="px-3 py-1.5 rounded-full ring-1 ring-white/[0.08] text-[10px] font-bold text-slate-200">Creator Template</button>
      </div>
      <div class="grid grid-cols-1 lg:grid-cols-2 gap-3">
        <div class="space-y-2">
          <p class="text-[10px] font-bold tracking-[0.14em] text-amber-300">Tasks</p>
          ${tasks.map((task) => `<label class="flex items-start gap-2 text-[12px] text-slate-200"><input type="checkbox" ${task.completed ? 'checked' : ''} onchange="TASK_MANAGER.toggleTask(${this.js(task.id)})"><span>${this.escape(task.title)}<span class="block text-[10px] text-slate-500">${this.escape(task.date || '')} · ${this.escape(task.priority || 'Normal')}</span></span></label>`).join('') || '<p class="text-[12px] text-slate-500">No tasks on this contract.</p>'}
          <input id="ew-task-title" placeholder="Task title" class="w-full bg-white/[0.03] ring-1 ring-white/[0.08] rounded-xl px-3 py-1.5 text-sm text-slate-200">
          <div class="grid grid-cols-2 gap-2">
            <input id="ew-task-due" type="date" class="bg-white/[0.03] ring-1 ring-white/[0.08] rounded-xl px-3 py-1.5 text-sm text-slate-200 [color-scheme:dark]">
            <select id="ew-task-priority" class="bg-white/[0.03] ring-1 ring-white/[0.08] rounded-xl px-3 py-1.5 text-sm text-slate-200"><option>Normal</option><option>High</option><option>Low</option></select>
          </div>
          <button type="button" onclick="WORKSPACE.addTask()" class="px-3 py-1.5 rounded-full bg-amber-500 text-slate-950 text-[10px] font-bold">Add Task</button>
        </div>
        <div class="space-y-2">
          <p class="text-[10px] font-bold tracking-[0.14em] text-amber-300">Deliverables</p>
          ${deliverables.map((item) => `<div class="rounded-lg ring-1 ring-white/[0.06] p-2 space-y-1">
            <label class="flex items-start gap-2 text-[12px] text-slate-200"><input type="checkbox" ${item.done ? 'checked' : ''} onchange="WORKSPACE.toggleDeliverable(${this.js(item.id)})"><span>${this.escape(item.text)}</span></label>
            <p class="text-[10px] text-slate-500">${this.escape(item.status || '')}${item.due ? ` · Due ${this.escape(item.due)}` : ''}${item.approvalRequired ? ` · Approval ${this.escape(item.approvalStatus || 'Pending')}` : ''}</p>
            ${item.approvalRequired ? `<button type="button" onclick="WORKSPACE.setApproval(${this.js(item.id)}, 'Approved')" class="text-[10px] font-bold text-amber-300">Mark Approved</button>` : ''}
          </div>`).join('') || '<p class="text-[12px] text-slate-500">No deliverables on this contract yet.</p>'}
          <input id="ew-del-title" placeholder="Deliverable name" class="w-full bg-white/[0.03] ring-1 ring-white/[0.08] rounded-xl px-3 py-1.5 text-sm text-slate-200">
          <div class="flex items-center gap-2">
            <input id="ew-del-due" type="date" class="flex-1 bg-white/[0.03] ring-1 ring-white/[0.08] rounded-xl px-3 py-1.5 text-sm text-slate-200 [color-scheme:dark]">
            <label class="text-[11px] text-slate-400 flex items-center gap-1"><input id="ew-del-approval" type="checkbox"> Needs Approval</label>
          </div>
          <button type="button" onclick="WORKSPACE.addDeliverable()" class="px-3 py-1.5 rounded-full bg-amber-500 text-slate-950 text-[10px] font-bold">Add Deliverable</button>
        </div>
      </div>
    </div>`;
  },

  paintDocuments(owner, accountLevel) {
    const ids = Array.isArray(owner.mediaIds) ? owner.mediaIds : [];
    const empty = accountLevel
      ? 'No account files yet. Attach an NDA, brand guidelines, or other files that stay with this relationship.'
      : 'No contract files yet. Attach the agreement, brief, or signed copy from the vault or dimDrive.';
    return `<div class="space-y-3">
      <div class="flex flex-wrap gap-1.5">
        <button type="button" onclick="WORKSPACE.openAttachPicker('vault')" class="px-3 py-1.5 rounded-full bg-amber-500 text-slate-950 text-[10px] font-bold">Attach From Vault</button>
        <button type="button" onclick="WORKSPACE.openAttachPicker('drive')" class="px-3 py-1.5 rounded-full ring-1 ring-white/[0.08] text-[10px] font-bold text-slate-200">Attach From dimDrive</button>
      </div>
      <p class="text-[11px] text-slate-500">Title each attachment by what the file is, such as NDA, contract, or media kit. The stored file name stays the same.</p>
      ${this.documentNote ? `<p class="text-[11px] text-amber-300">${this.escape(this.documentNote)}</p>` : ''}
      ${ids.length ? ids.map((id) => this.paintDocumentRow(owner, id)).join('') : `<p class="text-[12px] text-slate-500">${empty}</p>`}
    </div>`;
  },

  paintDocumentRow(owner, id) {
    const label = this.documentLabel(owner, id);
    const fileName = this.assetTitle(id);
    const source = this.documentSource(id);
    const editing = String(this.documentEditId) === String(id);
    const confirming = String(this.documentRemoveId) === String(id);
    const titleBlock = editing
      ? `<div class="flex-1 min-w-0 space-y-1">
          <span class="text-[11px] text-slate-400">What Is This File</span>
          <div class="flex gap-1.5">
            <input data-ew-doc-label="${this.escape(id)}" value="${this.escape(label)}" placeholder="NDA, contract, media kit…" onkeydown="if(event.key==='Enter'){event.preventDefault();WORKSPACE.saveDocumentEdit(${this.js(id)});}if(event.key==='Escape'){WORKSPACE.cancelDocumentEdit();}" class="flex-1 min-w-0 bg-white/[0.03] ring-1 ring-amber-500/40 rounded-xl px-3 py-1.5 text-sm text-slate-200">
            <button type="button" onclick="WORKSPACE.saveDocumentEdit(${this.js(id)})" class="px-2.5 py-1.5 rounded-full bg-amber-500 text-slate-950 text-[10px] font-bold">Save</button>
            <button type="button" onclick="WORKSPACE.cancelDocumentEdit()" class="px-2.5 py-1.5 rounded-full ring-1 ring-white/[0.08] text-[10px] font-bold text-slate-200">Cancel</button>
          </div>
        </div>`
      : `<div class="flex-1 min-w-0">
          <p class="text-[11px] text-slate-400">What Is This File</p>
          <p class="text-[13px] text-slate-100">${this.escape(label || 'Not titled yet')}</p>
        </div>`;
    const actions = confirming
      ? `<div class="flex flex-wrap items-center gap-2 shrink-0">
          <span class="text-[11px] text-slate-300">Remove this file?</span>
          <button type="button" onclick="WORKSPACE.confirmRemoveDocument(${this.js(id)})" class="text-[10px] font-bold text-rose-300">Remove</button>
          <button type="button" onclick="WORKSPACE.cancelRemoveDocument()" class="text-[10px] font-bold text-slate-400">Cancel</button>
        </div>`
      : `<div class="flex items-center gap-2 shrink-0">
          ${editing ? '' : `<button type="button" onclick="WORKSPACE.startDocumentEdit(${this.js(id)})" class="text-[10px] font-bold text-amber-300">Edit</button>`}
          <button type="button" onclick="WORKSPACE.askRemoveDocument(${this.js(id)})" class="w-6 h-6 rounded-full ring-1 ring-white/[0.08] text-[12px] leading-none text-slate-400 hover:text-rose-300" aria-label="Remove file">×</button>
        </div>`;
    return `<div class="rounded-xl ring-1 ring-white/[0.06] px-3 py-2 space-y-2">
      <div class="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
        ${titleBlock}
        ${actions}
      </div>
      <button type="button" onclick="WORKSPACE.viewDocument(${this.js(id)})" class="block max-w-full text-left text-[11px] text-slate-500 hover:text-amber-300 truncate">${this.escape(fileName)}${source ? ` · ${this.escape(source)}` : ''}</button>
    </div>`;
  },

  startDocumentEdit(fileId) {
    this.captureDocumentLabels();
    this.documentEditId = String(fileId || '');
    this.documentRemoveId = '';
    this.documentNote = '';
    this.render();
    const input = document.querySelector(`[data-ew-doc-label="${CSS.escape(String(fileId || ''))}"]`);
    if (input) {
      input.focus();
      input.select();
    }
  },

  saveDocumentEdit(fileId) {
    const input = document.querySelector('[data-ew-doc-label]');
    this.saveDocumentLabel(fileId, input ? input.value : '', { silent: true });
    this.documentEditId = '';
    this.render();
  },

  cancelDocumentEdit() {
    this.documentEditId = '';
    this.render();
  },

  askRemoveDocument(fileId) {
    this.captureDocumentLabels();
    this.documentRemoveId = String(fileId || '');
    this.documentEditId = '';
    this.documentNote = '';
    this.render();
  },

  cancelRemoveDocument() {
    this.documentRemoveId = '';
    this.render();
  },

  confirmRemoveDocument(fileId) {
    this.documentRemoveId = '';
    this.documentEditId = '';
    this.removeDocument(fileId);
  },

  documentLabel(owner, id) {
    const labels = owner && owner.mediaLabels && typeof owner.mediaLabels === 'object' ? owner.mediaLabels : {};
    return String(labels[id] || labels[String(id)] || '').trim();
  },

  documentSource(id) {
    if (typeof MEDIA_VAULT !== 'undefined' && MEDIA_VAULT.load && MEDIA_VAULT.load().some((row) => String(row.id) === String(id))) return 'Vault';
    if (typeof DIMDRIVE !== 'undefined' && DIMDRIVE.get && DIMDRIVE.get(id)) return 'dimDrive';
    return '';
  },

  captureDocumentLabels() {
    if (!this.documentEditId) return;
    document.querySelectorAll('[data-ew-doc-label]').forEach((input) => {
      const id = input.getAttribute('data-ew-doc-label');
      if (!id || String(id) !== String(this.documentEditId)) return;
      this.saveDocumentLabel(id, input.value, { silent: true });
    });
  },

  saveDocumentLabel(fileId, value, opts) {
    const account = this.account();
    const deal = this.deal();
    if (!fileId || (!account && !deal)) return;
    const label = String(value || '').trim();
    const owner = deal || account;
    if (this.documentLabel(owner, fileId) === label) return;
    if (deal) PIPELINE.setMediaLabel(deal.id, fileId, label);
    else PIPELINE.setAccountMediaLabel(account.id, fileId, label);
    if (!(opts && opts.silent)) this.render();
  },

  paintInvoices(deal, account) {
    const rows = this.invoicesFor(deal);
    return `<div class="space-y-3">
      <button type="button" onclick="WORKSPACE.createInvoice()" class="px-3 py-1.5 rounded-full bg-amber-500 text-slate-950 text-[10px] font-bold">Create Invoice</button>
      ${rows.map((inv) => {
        const balance = INVOICES.invoiceBalance ? INVOICES.invoiceBalance(inv) : { total: inv.total, paid: 0, remaining: inv.total };
        return `<div class="rounded-xl ring-1 ring-white/[0.06] p-3 space-y-1">
          <p class="text-[13px] font-bold text-slate-50">${this.escape(inv.number || inv.id)} · ${this.escape(inv.status)}</p>
          <p class="text-[12px] text-slate-300">Amount ${this.escape(String(balance.total))} · Paid ${this.escape(String(balance.paid))} · Remaining ${this.escape(String(balance.remaining))}</p>
          ${(inv.payments || []).map((pay) => `<p class="text-[11px] text-slate-500">${this.escape(pay.at || '')} · ${this.escape(String(pay.amount))} · ${this.escape(pay.source || '')}</p>`).join('')}
          ${balance.remaining > 0 ? `<button type="button" onclick="WORKSPACE.startCheckout(${this.js(inv.id)})" class="px-3 py-1.5 rounded-full ring-1 ring-white/[0.08] text-[10px] font-bold text-slate-200">Create Payment Link</button>` : ''}
          ${inv.stripeLink ? `<a href="${this.escape(inv.stripeLink)}" target="_blank" rel="noopener" class="block text-[11px] text-amber-300">Open payment link</a>` : ''}
          <p class="text-[10px] text-slate-500">Payment status updates from verified Stripe events. Opening a link does not mark the invoice paid.</p>
        </div>`;
      }).join('') || '<p class="text-[12px] text-slate-500">No invoices on this contract yet.</p>'}
      ${this.payError ? `<p class="text-[11px] text-rose-300">${this.escape(this.payError)}</p>` : ''}
    </div>`;
  },

  paintActivity(deal, account) {
    const rows = PIPELINE.historyForAccount(account.id).filter((evt) => !deal || !evt.dealId || String(evt.dealId) === String(deal.id));
    const kind = (type) => {
      if (/mail|email|reply/.test(type)) return 'Email';
      if (/invoice|payment|billing/.test(type)) return 'Financial';
      if (/task|deliverable/.test(type)) return 'Work';
      if (/note/.test(type)) return 'Note';
      if (/file/.test(type)) return 'File';
      return 'System';
    };
    return `<div class="space-y-2">${rows.length ? rows.map((evt) => `<div class="rounded-xl ring-1 ring-white/[0.06] px-3 py-2">
      <p class="text-[10px] text-slate-500">${this.escape(PIPELINE.formatHistoryWhen(evt.createdAt))} · ${this.escape(kind(evt.type || ''))}</p>
      <p class="text-[12px] text-slate-200">${this.escape(PIPELINE.formatHistorySummary(evt.summary))}</p>
    </div>`).join('') : '<p class="text-[12px] text-slate-500">History will appear as this relationship moves.</p>'}</div>`;
  },

  assetTitle(id) {
    if (typeof MEDIA_VAULT !== 'undefined' && MEDIA_VAULT.fileLabel) {
      const titled = MEDIA_VAULT.fileLabel(id);
      if (titled && titled !== 'File') return titled;
    }
    if (typeof DIMDRIVE !== 'undefined' && DIMDRIVE.get) {
      const file = DIMDRIVE.get(id);
      if (file && file.name) return file.name;
    }
    return id;
  },

  newLead() {
    const account = this.account();
    if (!account) return;
    if (typeof switchTab === 'function') switchTab('creator-pipeline');
    PIPELINE.listTab = 'leads';
    PIPELINE.openCreate(account.id);
  },

  openLead(dealId) {
    if (typeof switchTab === 'function') switchTab('creator-pipeline');
    PIPELINE.listTab = 'leads';
    PIPELINE.render();
    PIPELINE.openDetail(dealId);
  },

  setProjectStatus(status) {
    const deal = this.deal();
    if (!deal) return;
    PIPELINE.saveDealRecord({ ...deal, projectStatus: status, kind: deal.status === 'Pitched' ? deal.kind : 'engagement' });
    PIPELINE.logAccountEvent(deal.accountId, { type: 'project_status', dealId: deal.id, summary: `Project status set to ${status}` });
    this.render();
  },

  emailFromContact(value) {
    const match = String(value || '').match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i);
    return match ? match[0] : '';
  },

  startOverviewEdit() {
    this.overviewEditing = true;
    this.overviewDraft = null;
    this.render();
  },

  cancelOverviewEdit() {
    this.overviewEditing = false;
    this.overviewDraft = null;
    this.render();
  },

  saveOverviewEdit() {
    const account = this.account();
    if (!account) return;
    this.captureOverviewDraft();
    const draft = this.overviewDraft || {};
    const name = String(draft.name || account.name).trim() || account.name;
    const contactName = String(draft.contactName || '').trim();
    const contactEmail = String(draft.contactEmail || '').trim();
    const website = String(draft.website || '').trim();
    const notes = String(draft.notes || '').trim();
    const contactInfo = [contactName, contactEmail].filter(Boolean).join(' · ') || account.contactInfo || '';
    PIPELINE.upsertAccount({ ...account, name, website, notes, contactInfo });
    const primary = this.contacts()[0];
    if (contactName || contactEmail) {
      PIPELINE.upsertContact({
        id: primary ? primary.id : undefined,
        accountId: account.id,
        name: contactName || contactEmail,
        email: contactEmail,
        phone: primary ? primary.phone : '',
        position: primary ? primary.position : ''
      });
    }
    if ((account.notes || '') !== notes) {
      PIPELINE.logAccountEvent(account.id, { type: 'note_added', summary: notes ? `Note: ${notes}` : 'Cleared note' });
    }
    this.overviewEditing = false;
    this.overviewDraft = null;
    this.render();
  },

  saveNotes() {
    const account = this.account();
    if (!account) return;
    const notes = (document.getElementById('ew-notes')?.value || '').trim();
    PIPELINE.upsertAccount({ ...account, notes });
    PIPELINE.logAccountEvent(account.id, { type: 'note_added', summary: notes ? `Note: ${notes}` : 'Cleared note' });
    this.render();
  },

  addContact() {
    const account = this.account();
    const deal = this.deal();
    if (!account) return;
    const contact = PIPELINE.upsertContact({
      accountId: account.id,
      name: (document.getElementById('ew-ct-name')?.value || '').trim(),
      email: (document.getElementById('ew-ct-email')?.value || '').trim(),
      position: (document.getElementById('ew-ct-role')?.value || '').trim()
    });
    if (deal && contact) {
      const ids = Array.from(new Set([...(deal.contactIds || []), contact.id]));
      PIPELINE.saveDealRecord({ ...deal, contactIds: ids });
    }
    this.render();
  },

  addTask() {
    const deal = this.deal();
    if (!deal || typeof TASK_MANAGER === 'undefined') return;
    TASK_MANAGER.addEngagementTask(deal.id, {
      title: document.getElementById('ew-task-title')?.value || '',
      date: document.getElementById('ew-task-due')?.value || '',
      priority: document.getElementById('ew-task-priority')?.value || 'Normal'
    });
    PIPELINE.logAccountEvent(deal.accountId, { type: 'task_created', dealId: deal.id, summary: 'Task added' });
    this.render();
  },

  addDeliverable() {
    const deal = this.deal();
    if (!deal) return;
    const text = (document.getElementById('ew-del-title')?.value || '').trim();
    if (!text) return;
    const production = PIPELINE.normalizeProduction(deal.production);
    production.deliverables.push(PIPELINE.normalizeDeliverable({
      id: `d-${Date.now()}`,
      text,
      due: document.getElementById('ew-del-due')?.value || '',
      approvalRequired: !!document.getElementById('ew-del-approval')?.checked
    }, production.deliverables.length));
    PIPELINE.saveDealRecord({ ...deal, production });
    PIPELINE.logAccountEvent(deal.accountId, { type: 'deliverable_added', dealId: deal.id, summary: `Deliverable added: ${text}` });
    this.render();
  },

  toggleDeliverable(id) {
    const deal = this.deal();
    if (!deal) return;
    const production = PIPELINE.normalizeProduction(deal.production);
    production.deliverables = production.deliverables.map((item) => {
      if (String(item.id) !== String(id)) return item;
      const done = !item.done;
      return { ...item, done, status: done ? 'Completed' : 'Active', completedAt: done ? new Date().toISOString() : '' };
    });
    PIPELINE.saveDealRecord({ ...deal, production });
    const item = production.deliverables.find((row) => String(row.id) === String(id));
    PIPELINE.logAccountEvent(deal.accountId, { type: 'deliverable_updated', dealId: deal.id, summary: `${item && item.done ? 'Completed' : 'Reopened'} deliverable: ${item ? item.text : id}` });
    this.render();
  },

  setApproval(id, status) {
    const deal = this.deal();
    if (!deal) return;
    const production = PIPELINE.normalizeProduction(deal.production);
    production.deliverables = production.deliverables.map((item) => String(item.id) === String(id) ? { ...item, approvalStatus: status } : item);
    PIPELINE.saveDealRecord({ ...deal, production });
    PIPELINE.logAccountEvent(deal.accountId, { type: 'deliverable_approval', dealId: deal.id, summary: `Deliverable ${status.toLowerCase()}` });
    this.render();
  },

  applyTemplate(kind) {
    const deal = this.deal();
    if (!deal) return;
    const sets = {
      freelancer: ['Initial Consultation', 'Website Audit', 'Homepage Design', 'Client Revisions', 'Final Website Delivery'],
      creator: ['Receive Product', 'Produce Photography', 'Submit Sponsored Content For Approval', 'Publish Instagram Post', 'Publish Newsletter Placement', 'Submit Performance Report']
    };
    const names = sets[kind] || [];
    const production = PIPELINE.normalizeProduction(deal.production);
    names.forEach((text) => {
      if (production.deliverables.some((item) => item.text === text)) return;
      production.deliverables.push(PIPELINE.normalizeDeliverable({ id: `d-${Date.now()}-${production.deliverables.length}`, text, approvalRequired: /approval/i.test(text) }, production.deliverables.length));
    });
    PIPELINE.saveDealRecord({ ...deal, production, category: deal.category || (kind === 'creator' ? 'Sponsorship' : 'Freelance') });
    PIPELINE.logAccountEvent(deal.accountId, { type: 'template_applied', dealId: deal.id, summary: `Applied ${kind} deliverable template` });
    this.render();
  },

  pickDocument(target) {
    this.openAttachPicker('vault', target || 'documents');
  },

  openAttachPicker(source, target) {
    this.captureCompose();
    this.attachPicker = {
      open: true,
      source: source === 'drive' ? 'drive' : 'vault',
      query: '',
      selectedId: '',
      label: '',
      target: target || 'documents'
    };
    this.documentNote = '';
    this.paintAttachPicker();
  },

  closeAttachPicker() {
    this.attachPicker = { open: false, source: 'vault', query: '', selectedId: '', label: '', target: 'documents' };
    this.paintAttachPicker();
  },

  pickerFiles() {
    const source = this.attachPicker.source;
    const query = String(this.attachPicker.query || '').trim().toLowerCase();
    let rows = [];
    if (source === 'drive' && typeof DIMDRIVE !== 'undefined') {
      rows = DIMDRIVE.load().filter((file) => !file.trashed).map((file) => ({
        id: String(file.id),
        title: String(file.name || 'Untitled'),
        meta: (DIMDRIVE.cloudFolderName && DIMDRIVE.cloudFolderName(file.folder)) || file.type || 'File'
      }));
    } else if (typeof MEDIA_VAULT !== 'undefined' && MEDIA_VAULT.load) {
      rows = MEDIA_VAULT.load().map((asset) => ({
        id: String(asset.id),
        title: String(asset.title || 'Untitled'),
        meta: String(asset.type || 'Media')
      }));
    }
    rows.sort((a, b) => a.title.localeCompare(b.title));
    if (!query) return rows;
    return rows.filter((row) => `${row.title} ${row.meta}`.toLowerCase().includes(query));
  },

  attachPickerListHtml() {
    const rows = this.pickerFiles();
    const empty = this.attachPicker.source === 'drive' ? 'No dimDrive files yet.' : 'No vault files yet.';
    if (!rows.length) return `<p class="text-[12px] text-slate-500 px-1 py-6 text-center">${empty}</p>`;
    return rows.map((row) => {
      const on = String(this.attachPicker.selectedId) === String(row.id);
      return `<button type="button" onclick="WORKSPACE.selectAttachFile(${this.js(row.id)})" class="w-full text-left px-3 py-2 rounded-xl ${on ? 'bg-amber-500/15 ring-1 ring-amber-500/35' : 'ring-1 ring-white/[0.06] hover:bg-white/[0.04]'}">
        <p class="text-[12px] text-slate-100 truncate">${this.escape(row.title)}</p>
        <p class="text-[10px] text-slate-500 truncate">${this.escape(row.meta)}</p>
      </button>`;
    }).join('');
  },

  paintAttachPicker() {
    const modal = document.getElementById('ew-attach-modal');
    if (!modal) return;
    if (!this.attachPicker.open) {
      modal.classList.add('hidden');
      modal.classList.remove('flex');
      modal.innerHTML = '';
      return;
    }
    const sourceLabel = this.attachPicker.source === 'drive' ? 'dimDrive' : 'Vault';
    const needsLabel = this.attachPicker.target !== 'email';
    const canAttach = !!this.attachPicker.selectedId;
    modal.classList.remove('hidden');
    modal.classList.add('flex');
    modal.innerHTML = `<div class="w-full max-w-lg rounded-2xl bg-[#0b0d12] ring-1 ring-white/[0.08] shadow-2xl overflow-hidden">
      <div class="flex items-start justify-between gap-3 px-4 pt-4 pb-3">
        <div>
          <p class="text-[10px] font-bold tracking-[0.14em] text-amber-300">Attach From ${this.escape(sourceLabel)}</p>
          <p class="text-[11px] text-slate-500">Choose a file without leaving this workspace.</p>
        </div>
        <button type="button" onclick="WORKSPACE.closeAttachPicker()" class="text-[10px] font-bold text-slate-400">Close</button>
      </div>
      <div class="px-4 pb-3">
        <input id="ew-attach-search" value="${this.escape(this.attachPicker.query)}" placeholder="Search files" oninput="WORKSPACE.filterAttachPicker(this.value)" class="w-full bg-white/[0.03] ring-1 ring-white/[0.08] rounded-xl px-3 py-2 text-sm text-slate-200">
      </div>
      <div id="ew-attach-list" class="px-4 max-h-64 overflow-y-auto space-y-1.5">${this.attachPickerListHtml()}</div>
      ${needsLabel ? `<div class="px-4 pt-3">
        <label class="block space-y-1">
          <span class="text-[11px] text-slate-400">What Is This File</span>
          <input id="ew-attach-label" value="${this.escape(this.attachPicker.label)}" placeholder="NDA, contract, media kit…" oninput="WORKSPACE.attachPicker.label=this.value" class="w-full bg-white/[0.03] ring-1 ring-white/[0.08] rounded-xl px-3 py-2 text-sm text-slate-200">
        </label>
      </div>` : ''}
      <div class="flex justify-end gap-2 px-4 py-4">
        <button type="button" onclick="WORKSPACE.closeAttachPicker()" class="px-3 py-1.5 rounded-full ring-1 ring-white/[0.08] text-[10px] font-bold text-slate-200">Cancel</button>
        <button type="button" onclick="WORKSPACE.confirmAttach()" ${canAttach ? '' : 'disabled'} class="px-3 py-1.5 rounded-full bg-amber-500 text-slate-950 text-[10px] font-bold disabled:opacity-40">Attach</button>
      </div>
    </div>`;
  },

  filterAttachPicker(value) {
    this.attachPicker.query = String(value || '');
    const list = document.getElementById('ew-attach-list');
    if (list) list.innerHTML = this.attachPickerListHtml();
  },

  selectAttachFile(fileId) {
    const labelInput = document.getElementById('ew-attach-label');
    if (labelInput) this.attachPicker.label = labelInput.value;
    this.attachPicker.selectedId = String(fileId || '');
    this.paintAttachPicker();
    const label = document.getElementById('ew-attach-label');
    if (label) label.focus();
    else {
      const search = document.getElementById('ew-attach-search');
      if (search) search.focus();
    }
  },

  confirmAttach() {
    const labelInput = document.getElementById('ew-attach-label');
    if (labelInput) this.attachPicker.label = labelInput.value;
    if (!this.attachPicker.selectedId) return;
    this.attachMedia(this.attachPicker.selectedId, this.attachPicker.label);
  },

  attachMedia(fileId, label) {
    const account = this.account();
    const deal = this.deal();
    if (!account || !fileId) return;
    const purpose = String(label || '').trim();
    const fileName = this.assetTitle(fileId);
    const summary = purpose ? `Attached ${purpose}: ${fileName}` : `Attached ${fileName}`;
    const target = this.attachPicker.target || this._attachTarget || 'documents';
    if (target === 'email') {
      this.compose.mediaIds = Array.from(new Set([...(this.compose.mediaIds || []), String(fileId)]));
      this.section = 'conversations';
    } else if (deal) {
      PIPELINE.attachMedia(deal.id, fileId, purpose);
      PIPELINE.logAccountEvent(account.id, { type: 'file_uploaded', dealId: deal.id, summary });
      this.section = 'documents';
    } else {
      PIPELINE.attachAccountMedia(account.id, fileId, purpose);
      PIPELINE.logAccountEvent(account.id, { type: 'file_uploaded', summary });
      this.section = 'documents';
    }
    this._attachTarget = 'documents';
    this.closeAttachPicker();
    this.render();
  },

  documentUrl(fileId) {
    const file = typeof DIMDRIVE !== 'undefined' && DIMDRIVE.get ? DIMDRIVE.get(fileId) : null;
    if (file) {
      const payload = file.payload || {};
      const src = file.downloadURL || payload.dataUrl || (payload.media && payload.media.url) || payload.url || '';
      if (src) return src;
    }
    if (typeof MEDIA_VAULT !== 'undefined' && MEDIA_VAULT.load) {
      const asset = MEDIA_VAULT.load().find((row) => String(row.id) === String(fileId));
      if (asset) return asset.url || asset.thumbnail || '';
    }
    return '';
  },

  viewDocument(fileId) {
    const src = this.documentUrl(fileId);
    if (src) {
      window.open(src, '_blank', 'noopener');
      return;
    }
    this.documentNote = 'This file is attached, but it has no preview link yet.';
    this.render();
  },

  removeDocument(fileId) {
    const account = this.account();
    const deal = this.deal();
    this.documentNote = '';
    if (deal) PIPELINE.removeMedia(deal.id, fileId);
    else if (account) PIPELINE.removeAccountMedia(account.id, fileId);
    this.render();
  },

  createInvoice() {
    const deal = this.deal();
    const account = this.account();
    if (!deal || !account) return;
    const due = deal.billing && deal.billing.dueDate
      ? deal.billing.dueDate
      : new Date(Date.now() + 15 * 86400000).toISOString().slice(0, 10);
    const withDue = { ...deal, billing: PIPELINE.normalizeBilling({ ...deal.billing, dueDate: due, amount: deal.billing.amount || deal.estValue }) };
    PIPELINE.saveDealRecord(withDue);
    const joined = PIPELINE.joinDeal(PIPELINE.dealById(deal.id), account);
    const synced = INVOICES.upsertFromPipeline(joined);
    if (synced && !synced.error) {
      PIPELINE.saveDealRecord({ ...deal, billing: PIPELINE.normalizeBilling({ ...deal.billing, ...synced, invoiceId: synced.invoiceId }), financialStatus: deal.financialStatus === 'Paid' ? 'Paid' : 'Payment Request' });
      PIPELINE.logAccountEvent(account.id, { type: 'invoice_generated', dealId: deal.id, summary: `Invoice generated for ${deal.title || account.name}` });
    }
    this.section = 'invoices';
    this.render();
  },

  async startCheckout(invoiceId) {
    const deal = this.deal();
    if (typeof INVOICES === 'undefined') return;
    INVOICES.load();
    const inv = INVOICES.invoices.find((row) => String(row.id) === String(invoiceId));
    if (!inv) return;
    const balance = INVOICES.invoiceBalance(inv);
    try {
      const token = await this.token();
      const res = await fetch(`${this.apiBase()}/api/invoices/checkout`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          invoiceId: inv.id,
          dealId: deal && deal.id,
          amount: balance.remaining,
          currency: inv.currency || 'USD',
          title: inv.title || inv.number,
          customerEmail: (this.contacts()[0] && this.contacts()[0].email) || ''
        })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.url) throw new Error(data.error || 'Could not create a payment link.');
      inv.stripeLink = data.url;
      INVOICES.persist();
      if (deal) PIPELINE.saveDealRecord({ ...deal, billing: PIPELINE.normalizeBilling({ ...deal.billing, paymentLink: data.url, invoiceId: inv.id }) });
      this.payError = '';
      window.open(data.url, '_blank', 'noopener');
      this.render();
    } catch (err) {
      this.payError = err.message || 'Payment link failed.';
      this.render();
    }
  },

  captureCompose() {
    this.compose.to = document.getElementById('ew-mail-to')?.value || this.compose.to;
    this.compose.subject = document.getElementById('ew-mail-subject')?.value || this.compose.subject;
    this.compose.body = document.getElementById('ew-mail-body')?.value || this.compose.body;
  },

  async attachmentPayloads() {
    const ids = this.compose.mediaIds || [];
    if (!ids.length) return [];
    const out = [];
    for (const id of ids) {
      const title = this.assetTitle(id) || 'attachment';
      const src = this.documentUrl(id);
      if (String(src).startsWith('data:')) {
        out.push({ name: title, content: src, contentType: 'application/octet-stream' });
        continue;
      }
      if (/^https?:/i.test(src)) {
        try {
          const res = await fetch(src);
          const blob = await res.blob();
          const content = await new Promise((resolve) => {
            const reader = new FileReader();
            reader.onload = () => resolve(String(reader.result || ''));
            reader.readAsDataURL(blob);
          });
          out.push({ name: title, content, contentType: blob.type || 'application/octet-stream' });
        } catch (err) {
          this.compose.body = `${this.compose.body || ''}\n\n${title}: ${src}`.trim();
        }
      }
    }
    return out;
  },

  async sendMail() {
    const deal = this.deal();
    const account = this.account();
    if (!account) return;
    this.captureCompose();
    const status = document.getElementById('ew-mail-status');
    try {
      const token = await this.token();
      const attachments = await this.attachmentPayloads();
      const res = await fetch(`${this.apiBase()}/api/email/send`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          to: this.compose.to,
          subject: this.compose.subject,
          body: this.compose.body,
          threadId: this.compose.threadId || '',
          attachments
        })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data.ok === false) throw new Error(data.error || 'Send failed.');
      const sent = data.sent || {};
      const threadId = String(sent.threadId || sent.id || this.compose.threadId || `local-${Date.now()}`);
      this.upsertConversation({
        threadId,
        dealId: deal ? deal.id : '',
        accountId: account.id,
        contactId: (deal && deal.contactIds && deal.contactIds[0]) || '',
        subject: this.compose.subject,
        unread: false,
        message: {
          id: String(sent.id || `out-${Date.now()}`),
          threadId,
          subject: this.compose.subject,
          snippet: String(this.compose.body || '').slice(0, 160),
          body: this.compose.body,
          from: { name: 'Me', address: '' },
          to: [{ name: '', address: this.compose.to }],
          receivedAt: new Date().toISOString(),
          unread: false,
          direction: 'outbound'
        }
      });
      PIPELINE.logAccountEvent(account.id, { type: 'email_sent', dealId: deal ? deal.id : '', summary: `Email sent: ${this.compose.subject}` });
      this.compose = { to: this.compose.to, subject: '', body: '', threadId: '', mediaIds: [] };
      this.mailError = 'Message sent and linked to this relationship.';
      this.render();
    } catch (err) {
      this.mailError = err.message || 'Could not send email. Connect Gmail or Outlook first.';
      if (status) status.textContent = this.mailError;
      else this.render();
    }
  },

  upsertConversation(payload) {
    const rows = this.loadConversations();
    let thread = rows.find((row) => String(row.threadId) === String(payload.threadId) && String(row.accountId || '') === String(payload.accountId || ''));
    if (!thread) {
      thread = rows.find((row) => String(row.threadId) === String(payload.threadId) && String(row.dealId) === String(payload.dealId || ''));
    }
    if (!thread) {
      thread = {
        id: `cv-${Date.now()}`,
        threadId: payload.threadId,
        dealId: payload.dealId || '',
        accountId: payload.accountId,
        contactId: payload.contactId || '',
        subject: payload.subject || '',
        unread: !!payload.unread,
        messages: []
      };
      rows.unshift(thread);
    }
    if (payload.accountId) thread.accountId = payload.accountId;
    if (payload.dealId && !thread.dealId) thread.dealId = payload.dealId;
    if (payload.message && !(thread.messages || []).some((msg) => String(msg.id) === String(payload.message.id))) {
      thread.messages = [...(thread.messages || []), payload.message].sort((a, b) => String(a.receivedAt || '').localeCompare(String(b.receivedAt || '')));
    }
    thread.unread = !!payload.unread || thread.unread;
    thread.subject = thread.subject || payload.subject || '';
    this.saveConversations(rows);
    return thread;
  },

  fileThread(conversationId, dealId) {
    const rows = this.loadConversations().map((row) => String(row.id) === String(conversationId) ? { ...row, dealId: dealId || '' } : row);
    this.saveConversations(rows);
    this.render();
  },

  reply(conversationId) {
    const thread = this.loadConversations().find((row) => String(row.id) === String(conversationId));
    if (!thread) return;
    const last = (thread.messages || [])[thread.messages.length - 1] || {};
    this.compose = {
      to: (last.from && last.from.address) || this.compose.to,
      subject: String(thread.subject || '').startsWith('Re:') ? thread.subject : `Re: ${thread.subject || ''}`,
      body: '',
      threadId: thread.threadId,
      mediaIds: []
    };
    this.section = 'conversations';
    this.render();
  },

  markReviewed(conversationId) {
    const rows = this.loadConversations().map((row) => String(row.id) === String(conversationId) ? { ...row, unread: false } : row);
    this.saveConversations(rows);
    this.render();
  },

  associateMessage(messageId) {
    const msg = this.unmatched.find((row) => String(row.id) === String(messageId));
    const deal = this.deal();
    const account = this.account();
    if (!msg || !account) return;
    this.upsertConversation({
      threadId: msg.threadId || msg.id,
      dealId: deal ? deal.id : '',
      accountId: account.id,
      subject: msg.subject,
      unread: !!msg.unread,
      message: msg
    });
    this.unmatched = this.unmatched.filter((row) => String(row.id) !== String(messageId));
    PIPELINE.logAccountEvent(account.id, { type: 'email_linked', dealId: deal ? deal.id : '', summary: `Linked conversation: ${msg.subject}` });
    this.render();
  },

  addressesOf(msg) {
    const list = [];
    if (msg && msg.from && msg.from.address) list.push(String(msg.from.address).toLowerCase());
    (msg && msg.to || []).forEach((row) => { if (row && row.address) list.push(String(row.address).toLowerCase()); });
    return list;
  },

  async syncMail(opts) {
    const deal = this.deal();
    const account = this.account();
    if (!account) return;
    const emails = this.contacts().map((row) => String(row.email || '').toLowerCase()).filter(Boolean);
    if (account.contactInfo && account.contactInfo.includes('@')) emails.push(account.contactInfo.toLowerCase());
    try {
      const token = await this.token();
      const headers = { Authorization: `Bearer ${token}` };
      const folderRes = await fetch(`${this.apiBase()}/api/email/folders`, { headers });
      const folderData = await folderRes.json().catch(() => ({}));
      const folders = Array.isArray(folderData.folders) ? folderData.folders : [];
      const wanted = folders.filter((folder) => /inbox|sent/i.test(`${folder.type || ''} ${folder.name || ''} ${folder.id || ''}`));
      const folderIds = wanted.length ? wanted.map((folder) => folder.id) : [''];
      const messages = [];
      for (const folderId of folderIds) {
        const url = folderId ? `${this.apiBase()}/api/email/messages?folderId=${encodeURIComponent(folderId)}` : `${this.apiBase()}/api/email/messages`;
        const res = await fetch(url, { headers });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || 'Mailbox sync failed.');
        (data.messages || []).forEach((msg) => messages.push(msg));
      }
      const knownThreads = new Set(this.conversationsForAccount(account.id).map((row) => String(row.threadId)));
      const unmatched = [];
      messages.forEach((msg) => {
        const addrs = this.addressesOf(msg);
        const match = emails.some((email) => addrs.some((addr) => addr.includes(email) || email.includes(addr)));
        const tracked = knownThreads.has(String(msg.threadId || msg.id));
        if (match || tracked) {
          const inbound = msg.from && emails.includes(String(msg.from.address || '').toLowerCase());
          const before = this.conversationsForAccount(account.id).some((row) => (row.messages || []).some((item) => String(item.id) === String(msg.id)));
          this.upsertConversation({
            threadId: msg.threadId || msg.id,
            dealId: deal ? deal.id : '',
            accountId: account.id,
            contactId: (deal && deal.contactIds && deal.contactIds[0]) || '',
            subject: msg.subject,
            unread: !!inbound && !!msg.unread,
            message: msg
          });
          if (!before && inbound) {
            PIPELINE.logAccountEvent(account.id, { type: 'email_received', dealId: deal ? deal.id : '', summary: `Reply received: ${msg.subject || 'message'}` });
          }
        } else if (msg.unread) {
          unmatched.push(msg);
        }
      });
      this.unmatched = unmatched;
      this.mailError = '';
      if (!(opts && opts.quiet) || this.section === 'conversations' || this.section === 'overview') this.render();
    } catch (err) {
      this.mailError = err.message || 'Connect Gmail or Outlook to sync conversations.';
      if (!(opts && opts.quiet)) this.render();
    }
  },

  renderDash() {
    const root = document.getElementById('cc-attention-list');
    if (!root || typeof PIPELINE === 'undefined') return;
    const today = PIPELINE.todayKey();
    const deals = PIPELINE.load();
    if (typeof INVOICES !== 'undefined') INVOICES.load();
    const items = [];
    deals.filter((row) => row.followUpDate && row.followUpDate <= today && row.status !== 'Paid' && row.status !== 'Cancelled' && row.status !== 'Closed').slice(0, 4).forEach((row) => {
      items.push({ dealId: row.id, label: `Follow-up · ${row.name}`, detail: row.title || row.followUpDate });
    });
    this.loadConversations().filter((row) => row.unread).slice(0, 4).forEach((row) => {
      const deal = PIPELINE.dealById(row.dealId);
      const account = PIPELINE.accountById(row.accountId);
      items.push({ dealId: row.dealId, accountId: row.accountId, label: `Unread reply · ${(deal && deal.name) || (account && account.name) || 'Client'}`, detail: row.subject || 'Conversation' });
    });
    (typeof INVOICES !== 'undefined' ? INVOICES.invoices : []).filter((inv) => inv.status !== 'Paid' && inv.status !== 'Draft').slice(0, 6).forEach((inv) => {
      const overdue = inv.status === 'Overdue' || (inv.dueDate && inv.dueDate < today);
      items.push({ dealId: inv.pipelineDealId, label: `${overdue ? 'Overdue' : 'Awaiting payment'} · ${inv.clientName || inv.number}`, detail: inv.number || '' });
    });
    if (typeof TASK_MANAGER !== 'undefined') {
      TASK_MANAGER.ensure();
      TASK_MANAGER.state.tasks.filter((task) => !task.completed && task.pipelineDealId && task.date <= today).slice(0, 4).forEach((task) => {
        items.push({ dealId: task.pipelineDealId, label: `Work due · ${task.title}`, detail: task.date });
      });
    }
    root.innerHTML = items.length
      ? items.slice(0, 8).map((item) => {
          const action = item.dealId ? `WORKSPACE.open(${PIPELINE.js(item.dealId)})` : (item.accountId ? `WORKSPACE.openAccount(${PIPELINE.js(item.accountId)})` : `switchTab('creator-pipeline')`);
          return `<button type="button" onclick="${action}" class="w-full text-left bg-white/[0.03] border border-white/10 rounded-lg px-2 py-1.5 hover:border-gold-soft transition">
          <span class="block text-[11px] font-semibold text-slate-100">${PIPELINE.escape(item.label)}</span>
          <span class="block text-[9px] text-slate-500">${PIPELINE.escape(item.detail || '')}</span>
        </button>`;
        }).join('')
      : '<p class="text-slate-500 px-1 py-2">Nothing needs attention right now.</p>';
  }
};

window.WORKSPACE = WORKSPACE;
