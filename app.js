// ================= GLOBAL STATE =================
let currentUser = null;
let conversations = [];
let activeChatId = null;

const settings = {
  tone: 'helpful',
  soundEnabled: true,
  welcomeMessage: "Hi! I'm Franklin, your AI customer care assistant. I can help you track orders, answer policy questions, and resolve any issues. What can I help you with today?"
};

// Mock Order Database
const mockOrders = {
  'FR-9824': {
    id: 'FR-9824',
    item: 'UltraBass Headphones',
    status: 'In Transit',
    eta: 'June 28, 2026',
    progress: 70,
    carrier: 'FedEx (9400100000000000)'
  }
};

// Sound Effect Generator (Web Audio API)
function playNotificationSound() {
  if (!settings.soundEnabled) return;
  try {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    const ctx = new AudioContext();
    
    // Low frequency hum/ping
    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const gainNode = ctx.createGain();
    
    osc1.connect(gainNode);
    osc2.connect(gainNode);
    gainNode.connect(ctx.destination);
    
    osc1.type = 'sine';
    osc2.type = 'triangle';
    
    // Nice friendly chime chord
    osc1.frequency.setValueAtTime(523.25, ctx.currentTime); // C5
    osc1.frequency.setValueAtTime(659.25, ctx.currentTime + 0.08); // E5
    
    osc2.frequency.setValueAtTime(783.99, ctx.currentTime + 0.16); // G5
    
    gainNode.gain.setValueAtTime(0.08, ctx.currentTime);
    gainNode.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.4);
    
    osc1.start();
    osc2.start();
    
    osc1.stop(ctx.currentTime + 0.45);
    osc2.stop(ctx.currentTime + 0.45);
  } catch (e) {
    console.warn("AudioContext failed to play:", e);
  }
}

// ================= SELECTORS =================
const dom = {
  authView: document.getElementById('auth-view'),
  appView: document.getElementById('app-view'),
  
  loginForm: document.getElementById('login-form'),
  signupForm: document.getElementById('signup-form'),
  toggleToSignup: document.getElementById('toggle-to-signup'),
  toggleToLogin: document.getElementById('toggle-to-login'),
  
  loginEmail: document.getElementById('login-email'),
  loginPassword: document.getElementById('login-password'),
  signupName: document.getElementById('signup-name'),
  signupEmail: document.getElementById('signup-email'),
  signupPassword: document.getElementById('signup-password'),
  
  newChatBtn: document.getElementById('new-conversation-btn'),
  recentList: document.getElementById('recent-list'),
  
  chatMessages: document.getElementById('chat-messages-container'),
  messageForm: document.getElementById('message-form'),
  messageInput: document.getElementById('message-input'),
  sendButton: document.getElementById('send-button'),
  
  headerClearBtn: document.getElementById('header-clear-btn'),
  
  adminBtn: document.getElementById('admin-btn'),
  adminOverlay: document.getElementById('admin-overlay'),
  adminCloseBtn: document.getElementById('admin-close-btn'),
  adminAgentMode: document.getElementById('admin-agent-mode'),
  adminCustomGreeting: document.getElementById('admin-custom-greeting'),
  saveAdminSettings: document.getElementById('save-admin-settings'),
  queriesLogBody: document.getElementById('queries-log-body'),
  statActiveChats: document.getElementById('stat-active-conversations'),
  
  settingsBtn: document.getElementById('settings-btn'),
  settingsOverlay: document.getElementById('settings-overlay'),
  settingsCloseBtn: document.getElementById('settings-close-btn'),
  settingsUsername: document.getElementById('settings-username'),
  settingsEmail: document.getElementById('settings-email'),
  settingsTone: document.getElementById('settings-tone'),
  settingsSound: document.getElementById('settings-sound'),
  clearAllHistoryBtn: document.getElementById('clear-all-history-btn'),
  logoutBtn: document.getElementById('logout-btn'),
  
  suggestionChips: document.getElementById('suggestion-chips')
};

// ================= AUTH CONTROLLER =================
function initAuth() {
  // Check if session exists
  const session = localStorage.getItem('franklin_session');
  if (session) {
    currentUser = JSON.parse(session);
    showAppView();
  }

  dom.toggleToSignup.addEventListener('click', () => {
    dom.loginForm.classList.remove('active');
    dom.signupForm.classList.add('active');
  });

  dom.toggleToLogin.addEventListener('click', () => {
    dom.signupForm.classList.remove('active');
    dom.loginForm.classList.add('active');
  });

  dom.loginForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const email = dom.loginEmail.value.trim();
    const password = dom.loginPassword.value;

    if (email && password) {
      // Simulate successful login
      currentUser = {
        name: email.split('@')[0].toUpperCase(),
        email: email
      };
      localStorage.setItem('franklin_session', JSON.stringify(currentUser));
      showAppView();
    }
  });

  dom.signupForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const name = dom.signupName.value.trim();
    const email = dom.signupEmail.value.trim();
    const password = dom.signupPassword.value;

    if (name && email && password) {
      currentUser = { name, email };
      localStorage.setItem('franklin_session', JSON.stringify(currentUser));
      showAppView();
    }
  });

  dom.logoutBtn.addEventListener('click', () => {
    localStorage.removeItem('franklin_session');
    currentUser = null;
    dom.appView.classList.remove('active');
    dom.settingsOverlay.classList.remove('active');
    dom.authView.classList.add('active');
    
    // Clear states
    conversations = [];
    activeChatId = null;
    dom.recentList.innerHTML = '';
  });
}

function showAppView() {
  dom.authView.classList.remove('active');
  dom.appView.classList.add('active');
  
  // Populate settings fields
  dom.settingsUsername.value = currentUser.name;
  dom.settingsEmail.value = currentUser.email;

  // Load chat conversations
  loadConversations();
  lucide.createIcons();
}

// ================= CONVERSATIONS CONTROLLER =================
function loadConversations() {
  const saved = localStorage.getItem(`franklin_chats_${currentUser.email}`);
  if (saved) {
    conversations = JSON.parse(saved);
  }

  if (conversations.length === 0) {
    createNewConversation();
  } else {
    activeChatId = conversations[0].id;
    renderRecentList();
    renderActiveChat();
  }
}

function saveConversations() {
  localStorage.setItem(`franklin_chats_${currentUser.email}`, JSON.stringify(conversations));
  renderRecentList();
  updateAdminStats();
}

function createNewConversation() {
  const newId = 'chat_' + Date.now();
  const newChat = {
    id: newId,
    title: 'New conversation',
    messages: [
      {
        sender: 'ai',
        text: settings.welcomeMessage,
        time: formatTime(new Date())
      }
    ]
  };
  
  conversations.unshift(newChat);
  activeChatId = newId;
  saveConversations();
  renderActiveChat();
}

function renderRecentList() {
  dom.recentList.innerHTML = '';
  conversations.forEach(chat => {
    const item = document.createElement('div');
    item.className = `recent-item ${chat.id === activeChatId ? 'active' : ''}`;
    item.dataset.chatId = chat.id;
    
    item.innerHTML = `
      <i data-lucide="message-square"></i>
      <span class="recent-item-text">${chat.title}</span>
    `;

    item.addEventListener('click', () => {
      activeChatId = chat.id;
      renderRecentList();
      renderActiveChat();
    });

    dom.recentList.appendChild(item);
  });
  lucide.createIcons();
}

function getActiveChat() {
  return conversations.find(c => c.id === activeChatId);
}

function renameActiveChat(firstUserMessage) {
  const chat = getActiveChat();
  if (chat && chat.title === 'New conversation') {
    // Truncate to first 4 words or 25 chars
    let title = firstUserMessage.split(' ').slice(0, 3).join(' ');
    if (title.length > 25) title = title.substring(0, 22) + '...';
    chat.title = title || 'Active Chat';
    saveConversations();
  }
}

// ================= CHAT WORKSPACE CONTROLLER =================
function renderActiveChat() {
  const chat = getActiveChat();
  if (!chat) return;

  dom.chatMessages.innerHTML = '';
  chat.messages.forEach(msg => {
    appendMessageToDOM(msg.sender, msg.text, msg.time, msg.widget);
  });

  scrollToBottom();
}

function appendMessageToDOM(sender, text, time, widgetData = null) {
  const row = document.createElement('div');
  row.className = `chat-message-row ${sender === 'ai' ? 'ai-message' : 'user-message'}`;

  let avatarHTML = '';
  if (sender === 'ai') {
    avatarHTML = `
      <div class="avatar-container">
        <div class="bot-avatar">
          <svg width="20" height="20" viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="24" fill="#0c66e4"/>
            <rect x="25" y="32" width="50" height="40" rx="12" fill="white"/>
            <circle cx="42" cy="48" r="5" fill="#0c66e4"/>
            <circle cx="58" cy="48" r="5" fill="#0c66e4"/>
            <path d="M42 60 C42 60 48 64 58 60" stroke="#0c66e4" stroke-width="4" stroke-linecap="round"/>
            <line x1="50" y1="32" x2="50" y2="20" stroke="white" stroke-width="6" stroke-linecap="round"/>
            <circle cx="50" cy="18" r="6" fill="white"/>
          </svg>
        </div>
      </div>
    `;
  } else {
    avatarHTML = `
      <div class="avatar-container">
        <div class="user-avatar">
          <i data-lucide="user"></i>
        </div>
      </div>
    `;
  }

  // Format text content for linebreaks / bullet list formatting
  const formattedText = text.replace(/\n/g, '<br>');

  let widgetHTML = '';
  if (widgetData) {
    widgetHTML = renderWidget(widgetData);
  }

  row.innerHTML = `
    ${avatarHTML}
    <div class="message-content-wrapper">
      <div class="message-bubble">
        ${formattedText}
        ${widgetHTML}
      </div>
      <div class="message-time">${time}</div>
    </div>
  `;

  dom.chatMessages.appendChild(row);
  lucide.createIcons();
  
  // Attach listeners to interactive elements inside widgets
  attachWidgetListeners(row);
}

function renderWidget(widget) {
  if (widget.type === 'order-status') {
    return `
      <div class="widget-container" id="order-widget-${widget.orderId}">
        <div class="widget-header">
          <span>Order ${widget.orderId}</span>
          <span class="widget-status status-shipped">${widget.status}</span>
        </div>
        <div class="widget-detail-row">
          <span class="widget-label">Items:</span>
          <span>${widget.item}</span>
        </div>
        <div class="widget-detail-row">
          <span class="widget-label">Estimated Delivery:</span>
          <span>${widget.eta}</span>
        </div>
        <div class="widget-progress-bar">
          <div class="widget-progress-fill" style="width: ${widget.progress}%"></div>
        </div>
        <button class="widget-btn action-carrier" data-carrier="${widget.carrier}">Track Package via FedEx</button>
      </div>
    `;
  }
  
  if (widget.type === 'cancel-subscription') {
    return `
      <div class="widget-container" id="cancel-widget">
        <div class="widget-header">
          <span>Manage Subscription</span>
          <span class="widget-status" style="background-color: rgba(231, 76, 60, 0.15); color: #ff6b6b">Active</span>
        </div>
        <div class="widget-detail-row">
          <span class="widget-label">Plan:</span>
          <span>Franklin Premium Pro</span>
        </div>
        <div class="widget-detail-row">
          <span class="widget-label">Price:</span>
          <span>$19.99/month</span>
        </div>
        <button class="widget-btn btn-danger action-confirm-cancel" style="border: 1px solid var(--accent-danger); margin-top: 8px;">Confirm Cancellation</button>
      </div>
    `;
  }

  if (widget.type === 'report-form') {
    return `
      <div class="widget-container" id="report-widget" style="width: 100%; max-width: 320px;">
        <div class="widget-header">
          <span>Submit Support Ticket</span>
        </div>
        <div class="control-group" style="margin-top: 8px;">
          <label style="font-size: 11px;">Issue Category</label>
          <select id="ticket-category" class="form-input" style="padding: 6px 12px; font-size: 13px;">
            <option value="Delivery">Delivery / Shipping</option>
            <option value="Billing">Billing / Refund</option>
            <option value="Technical">Technical Error</option>
            <option value="Other">Other Inquiry</option>
          </select>
        </div>
        <div class="control-group">
          <label style="font-size: 11px;">Description</label>
          <textarea id="ticket-desc" class="form-input" style="padding: 8px 12px; font-size: 13px; min-height: 60px;" placeholder="Describe what went wrong..."></textarea>
        </div>
        <button class="widget-btn action-submit-ticket" style="background-color: var(--accent-blue); color: white; border: none; font-weight: 500;">Submit Ticket</button>
      </div>
    `;
  }

  return '';
}

function attachWidgetListeners(container) {
  // Carrier click
  const carrierBtn = container.querySelector('.action-carrier');
  if (carrierBtn) {
    carrierBtn.addEventListener('click', () => {
      alert(`Simulating redirection to carrier details: ${carrierBtn.dataset.carrier}`);
    });
  }

  // Cancel Subscription click
  const cancelBtn = container.querySelector('.action-confirm-cancel');
  if (cancelBtn) {
    cancelBtn.addEventListener('click', () => {
      cancelBtn.disabled = true;
      cancelBtn.textContent = 'Processing...';
      
      setTimeout(() => {
        // Update widget view
        const parent = document.getElementById('cancel-widget');
        if (parent) {
          parent.innerHTML = `
            <div class="widget-header">
              <span>Subscription Status</span>
              <span class="widget-status" style="background-color: rgba(255, 255, 255, 0.05); color: var(--text-muted)">Canceled</span>
            </div>
            <div style="font-size: 13px; color: var(--text-muted); margin-top: 8px; line-height: 1.4;">
              Your subscription will end on July 14, 2026. You will not be charged again.
            </div>
          `;
        }
        
        // Log query in dashboard
        addQueryToAdminLog(currentUser.email, 'Cancel Subscription', 'Resolved');
        
        // Push chatbot follow-up
        simulateResponse("I've successfully canceled your subscription. You will receive a confirmation email shortly. Is there anything else I can assist you with?");
      }, 1000);
    });
  }

  // Submit Ticket click
  const ticketBtn = container.querySelector('.action-submit-ticket');
  if (ticketBtn) {
    ticketBtn.addEventListener('click', () => {
      const category = container.querySelector('#ticket-category').value;
      const desc = container.querySelector('#ticket-desc').value.trim();

      if (!desc) {
        alert('Please fill out the ticket description.');
        return;
      }

      ticketBtn.disabled = true;
      ticketBtn.textContent = 'Submitting...';

      setTimeout(() => {
        const ticketId = 'TK-' + Math.floor(Math.random() * 9000 + 1000);
        
        // Update widget
        const parent = document.getElementById('report-widget');
        if (parent) {
          parent.innerHTML = `
            <div class="widget-header">
              <span>Ticket Submitted</span>
              <span class="widget-status status-shipped" style="background-color: rgba(12, 102, 228, 0.15); color: var(--text-link)">#${ticketId}</span>
            </div>
            <div style="font-size: 13px; color: var(--text-main); margin-top: 8px; line-height: 1.4;">
              <strong>Category:</strong> ${category}<br>
              <strong>Description:</strong> ${desc}<br>
              <span style="color: var(--text-muted); display: block; margin-top: 8px; font-size: 11px;">Our support agents will respond via email within 2 hours.</span>
            </div>
          `;
        }

        // Add log entry
        addQueryToAdminLog(currentUser.email, `Report Issue (${category})`, 'Submitted');
        
        // AI reply
        simulateResponse(`Thank you for submitting ticket #${ticketId}. I've logged your request regarding "${category}" and alerted our systems. Our live support team will reach out directly.`);
      }, 1200);
    });
  }
}

// ================= CONVERSATIONAL ENGINE (AI SIMULATOR) =================
function handleUserMessageSubmit(text) {
  const chat = getActiveChat();
  if (!chat || !text.trim()) return;

  const time = formatTime(new Date());
  
  // 1. Append user message to memory & DOM
  const userMsg = { sender: 'user', text, time };
  chat.messages.push(userMsg);
  appendMessageToDOM('user', text, time);
  renameActiveChat(text);
  saveConversations();

  // Reset textarea
  dom.messageInput.value = '';
  dom.sendButton.disabled = true;
  dom.messageInput.style.height = 'auto';

  // 2. Trigger typing indicator
  showTypingIndicator();

  // 3. Process reply based on text matcher
  setTimeout(() => {
    removeTypingIndicator();
    const reply = generateAIReply(text);
    
    const replyMsg = {
      sender: 'ai',
      text: reply.text,
      time: formatTime(new Date()),
      widget: reply.widget || null
    };

    chat.messages.push(replyMsg);
    saveConversations();
    
    appendMessageToDOM('ai', replyMsg.text, replyMsg.time, replyMsg.widget);
    playNotificationSound();
    scrollToBottom();
  }, 1200);
}

function showTypingIndicator() {
  const row = document.createElement('div');
  row.className = 'chat-message-row ai-message typing-indicator-row';
  row.innerHTML = `
    <div class="avatar-container">
      <div class="bot-avatar">
        <svg width="20" height="20" viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg">
          <rect width="100" height="100" rx="24" fill="#0c66e4"/>
          <rect x="25" y="32" width="50" height="40" rx="12" fill="white"/>
          <circle cx="42" cy="48" r="5" fill="#0c66e4"/>
          <circle cx="58" cy="48" r="5" fill="#0c66e4"/>
          <path d="M42 60 C42 60 48 64 58 60" stroke="#0c66e4" stroke-width="4" stroke-linecap="round"/>
          <line x1="50" y1="32" x2="50" y2="20" stroke="white" stroke-width="6" stroke-linecap="round"/>
          <circle cx="50" cy="18" r="6" fill="white"/>
        </svg>
      </div>
    </div>
    <div class="message-content-wrapper">
      <div class="message-bubble" style="padding: 10px 16px;">
        <div class="typing-indicator">
          <span class="typing-dot"></span>
          <span class="typing-dot"></span>
          <span class="typing-dot"></span>
        </div>
      </div>
    </div>
  `;
  dom.chatMessages.appendChild(row);
  scrollToBottom();
}

function removeTypingIndicator() {
  const row = dom.chatMessages.querySelector('.typing-indicator-row');
  if (row) row.remove();
}

function simulateResponse(text) {
  showTypingIndicator();
  setTimeout(() => {
    removeTypingIndicator();
    const chat = getActiveChat();
    const time = formatTime(new Date());
    const replyMsg = { sender: 'ai', text, time };
    
    if (chat) {
      chat.messages.push(replyMsg);
      saveConversations();
    }
    appendMessageToDOM('ai', text, time);
    playNotificationSound();
    scrollToBottom();
  }, 1000);
}

function generateAIReply(input) {
  const clean = input.toLowerCase();
  
  // Categorize for Admin logs
  let category = 'General Chat';
  let categoryLog = 'Handled';

  // 1. Order tracking query
  if (clean.includes('track') || clean.includes('order') || clean.includes('status') || clean.includes('delivery')) {
    category = 'Order Inquiry';
    addQueryToAdminLog(currentUser.email, category, categoryLog);
    
    // Check if order number FR-9824 matches
    if (clean.includes('9824')) {
      return {
        text: "I found your order! Here is the live status tracker for order #FR-9824:",
        widget: {
          type: 'order-status',
          orderId: 'FR-9824',
          status: 'In Transit',
          item: 'UltraBass Headphones',
          eta: 'June 28, 2026',
          progress: 70,
          carrier: 'FedEx (9400100000000000)'
        }
      };
    }
    
    return {
      text: "I can search your order history. Did you mean order #FR-9824? (If not, please type the specific Order ID like 'FR-XXXX')",
      widget: {
        type: 'order-status',
        orderId: 'FR-9824',
        status: 'In Transit',
        item: 'UltraBass Headphones',
        eta: 'June 28, 2026',
        progress: 70,
        carrier: 'FedEx (9400100000000000)'
      }
    };
  }

  // 2. Return Policy
  if (clean.includes('return') || clean.includes('refund') || clean.includes('exchange') || clean.includes('policy')) {
    category = 'Return/Refund Inquiry';
    addQueryToAdminLog(currentUser.email, category, categoryLog);

    return {
      text: "Our returns policy is highly accommodating:\n\n• Return period: 30 days from product receipt.\n• Return cost: Free return shipping labels provided.\n• Processing: Full refunds are processed within 3-5 business days upon item return.\n\nWould you like me to generate a return shipping label for your recent Headphones order #FR-9824?"
    };
  }

  // 3. Cancel Subscription
  if (clean.includes('cancel') || clean.includes('subscription') || clean.includes('membership')) {
    category = 'Subscription Cancel';
    addQueryToAdminLog(currentUser.email, category, categoryLog);

    return {
      text: "I can assist you with your active membership. Please review details below before proceeding:",
      widget: {
        type: 'cancel-subscription'
      }
    };
  }

  // 4. Report Issue
  if (clean.includes('issue') || clean.includes('report') || clean.includes('problem') || clean.includes('support') || clean.includes('broken')) {
    category = 'Issue Ticket';
    addQueryToAdminLog(currentUser.email, category, categoryLog);

    return {
      text: "I'm sorry to hear that you are facing issues. Let me log a formal report. Fill out this quick form and our agents will instantly investigate:",
      widget: {
        type: 'report-form'
      }
    };
  }

  // Greetings
  if (clean.includes('hi') || clean.includes('hello') || clean.includes('hey') || clean.includes('good morning') || clean.includes('good afternoon')) {
    addQueryToAdminLog(currentUser.email, 'Greeting', 'Handled');
    return {
      text: `Hello ${currentUser.name}! I am Franklin. How can I help you today? You can select any query below or type details directly.`
    };
  }

  // Fallback
  addQueryToAdminLog(currentUser.email, 'General Query', 'Escalated');
  
  let toneResponse = "I'm here to support you. I can assist with order tracking, return queries, subscription cancellation, and technical tickets. Please choose a chip below or describe your request in details!";
  if (settings.tone === 'formal') {
    toneResponse = "Thank you for contacting Franklin Customer Support. Our agent system specializes in order logistics, policy questions, subscription renewals, and issue ticketing. Please state your exact inquiry or select one of the default options.";
  } else if (settings.tone === 'concise') {
    toneResponse = "I support order tracking, refunds, cancelations, and bug reporting. Choose a button below or type a direct question.";
  }

  return {
    text: toneResponse
  };
}

// ================= ADMIN DASHBOARD =================
function initAdminDashboard() {
  dom.adminBtn.addEventListener('click', () => {
    dom.adminOverlay.classList.add('active');
    updateAdminStats();
  });

  dom.adminCloseBtn.addEventListener('click', () => {
    dom.adminOverlay.classList.remove('active');
  });

  dom.saveAdminSettings.addEventListener('click', () => {
    const textVal = dom.adminCustomGreeting.value.trim();
    if (textVal) {
      settings.welcomeMessage = textVal;
      alert('Welcome message updated successfully for new conversations!');
    }
  });

  // Load default log rows
  addQueryToAdminLog('customer@example.com', 'Greeting / General', 'Handled');
}

function updateAdminStats() {
  dom.statActiveChats.textContent = conversations.length;
}

function addQueryToAdminLog(user, category, status) {
  const tbody = dom.queriesLogBody;
  const row = document.createElement('tr');
  
  const dateStr = formatTime(new Date());
  let badgeClass = 'badge-success';
  if (status === 'Submitted') badgeClass = 'badge-success'; // customized
  if (status === 'Escalated') badgeClass = 'badge';
  
  row.innerHTML = `
    <td>${user}</td>
    <td>${category}</td>
    <td><span class="badge ${badgeClass}">${status}</span></td>
    <td>${dateStr}</td>
  `;
  
  tbody.insertBefore(row, tbody.firstChild);
}

// ================= SETTINGS CONTROLLER =================
function initSettings() {
  dom.settingsBtn.addEventListener('click', () => {
    dom.settingsOverlay.classList.add('active');
  });

  dom.settingsCloseBtn.addEventListener('click', () => {
    dom.settingsOverlay.classList.remove('active');
  });

  dom.settingsTone.addEventListener('change', (e) => {
    settings.tone = e.target.value;
  });

  dom.settingsSound.addEventListener('change', (e) => {
    settings.soundEnabled = e.target.checked;
  });

  dom.settingsUsername.addEventListener('input', (e) => {
    const nameVal = e.target.value.trim();
    if (nameVal && currentUser) {
      currentUser.name = nameVal;
      localStorage.setItem('franklin_session', JSON.stringify(currentUser));
    }
  });

  dom.clearAllHistoryBtn.addEventListener('click', () => {
    if (confirm('Are you sure you want to delete all conversation logs? This action is irreversible.')) {
      conversations = [];
      localStorage.removeItem(`franklin_chats_${currentUser.email}`);
      createNewConversation();
      dom.settingsOverlay.classList.remove('active');
      alert('Conversation histories deleted.');
    }
  });
}

// ================= EVENT LISTENERS & LOGIC =================
function initChatInteractions() {
  // Input tracking to enable/disable send button & auto grow
  dom.messageInput.addEventListener('input', (e) => {
    const val = e.target.value;
    dom.sendButton.disabled = !val.trim();
    
    // Auto grow height
    dom.messageInput.style.height = 'auto';
    dom.messageInput.style.height = (dom.messageInput.scrollHeight) + 'px';
  });

  // Enter to send
  dom.messageInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      const text = dom.messageInput.value.trim();
      if (text) {
        handleUserMessageSubmit(text);
      }
    }
  });

  // Send form submit
  dom.messageForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const text = dom.messageInput.value.trim();
    if (text) {
      handleUserMessageSubmit(text);
    }
  });

  // Suggestions chips click
  dom.suggestionChips.addEventListener('click', (e) => {
    const chip = e.target.closest('.chip');
    if (chip) {
      const query = chip.dataset.query;
      handleUserMessageSubmit(query);
    }
  });

  // Header options
  dom.headerClearBtn.addEventListener('click', () => {
    if (confirm('Clear all messages in the active conversation thread?')) {
      const chat = getActiveChat();
      if (chat) {
        chat.messages = [
          {
            sender: 'ai',
            text: settings.welcomeMessage,
            time: formatTime(new Date())
          }
        ];
        saveConversations();
        renderActiveChat();
      }
    }
  });

  dom.newChatBtn.addEventListener('click', () => {
    createNewConversation();
  });
}

// ================= UTILITY FUNCTIONS =================
function formatTime(date) {
  let hours = date.getHours();
  let minutes = date.getMinutes();
  const ampm = hours >= 12 ? 'PM' : 'AM';
  hours = hours % 12;
  hours = hours ? hours : 12; // 0 is 12
  minutes = minutes < 10 ? '0' + minutes : minutes;
  return `${hours}:${minutes} ${ampm}`;
}

function scrollToBottom() {
  dom.chatMessages.scrollTop = dom.chatMessages.scrollHeight;
}

// ================= INITIALIZATION =================
document.addEventListener('DOMContentLoaded', () => {
  initAuth();
  initAdminDashboard();
  initSettings();
  initChatInteractions();
  
  // Custom time for static welcome time
  const gt = document.getElementById('greeting-time');
  if (gt) gt.textContent = formatTime(new Date());
});
