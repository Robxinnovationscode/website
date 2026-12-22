// Privacy-strict domain categorization: only domain hostname -> category & duration
// during an explicitly started work session. Zero page text, keystrokes, or URLs stored.
const CATEGORY_RULES = [
  { match: 'github.com', category: 'Engineering (GitHub)' },
  { match: 'gitlab.com', category: 'Engineering (GitLab)' },
  { match: 'chatgpt.com', category: 'AI Tools (ChatGPT)' },
  { match: 'claude.ai', category: 'AI Tools (Claude)' },
  { match: 'docs.google.com', category: 'Documentation (Docs)' },
  { match: 'drive.google.com', category: 'Cloud Drive' },
  { match: 'youtube.com', category: 'Video / Learning (YouTube)' },
  { match: 'web.whatsapp.com', category: 'Messaging (WhatsApp Web)' },
  { match: 'standalonerobotics.in', category: 'Standalone Robotics Portal' },
  { match: 'localhost', category: 'Local Development' },
];

function classifyHost(url) {
  try {
    const host = new URL(url).hostname.toLowerCase();
    for (const rule of CATEGORY_RULES) {
      if (host === rule.match || host.endsWith('.' + rule.match)) {
        return rule.category;
      }
    }
    return 'Other Web';
  } catch {
    return null;
  }
}

async function tickCategoryTime() {
  const state = await chrome.storage.local.get(['sessionActive', 'categories']);
  if (!state.sessionActive) return;

  const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
  if (!tab || !tab.url || tab.incognito) return; // Never track incognito

  const cat = classifyHost(tab.url);
  if (!cat) return;

  const categories = state.categories || {};
  categories[cat] = (categories[cat] || 0) + 15; // 15-second tick
  await chrome.storage.local.set({ categories });
}

chrome.alarms.create('sr_worktime_tick', { periodInMinutes: 0.25 });
chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === 'sr_worktime_tick') {
    tickCategoryTime();
  }
});
