// Grounded Dungeon Master brain: loads SRD rules & starter quest JSON files,
// calls Google AI Studio free-tier Gemini API when a key is saved in localStorage,
// and seamlessly answers from the exact same knowledge files locally when no key is set.
(function (global) {
  'use strict';

  const KEY_STORAGE = 'ft2_gemini_api_key';
  const MODEL_STORAGE = 'ft2_gemini_model';
  const DEFAULT_MODEL = 'gemini-2.5-flash-lite';

  const PROMPTS = [
    { id: 'who',      label: 'Who are you—and where am I?' },
    { id: 'd20',      label: 'How does the d20 rule work?' },
    { id: 'adv',      label: 'Advantage & Disadvantage?' },
    { id: 'quest',    label: 'Tell me about our starter quest.' },
    { id: 'combat',   label: 'How does combat work?' },
    { id: 'heroes',   label: 'What heroes can I play?' },
    { id: 'hook',     label: 'Let me hear the tavern hook.' },
    { id: 'roll',     label: 'Roll a floating d20 to show me.' },
  ];

  class DMBrain {
    constructor() {
      this.rules = null;
      this.quest = null;
      this.history = []; // [{ role: 'user'|'model', text }]
      this.lastError = '';
    }

    async loadKnowledge() {
      try {
        const [rRes, qRes] = await Promise.all([
          fetch('knowledge/rules-srd.json'),
          fetch('knowledge/starter-quest.json'),
        ]);
        if (rRes.ok) this.rules = await rRes.json();
        if (qRes.ok) this.quest = await qRes.json();
      } catch (err) {
        this.lastError = 'Could not load knowledge files.';
      }
      return { rules: this.rules, quest: this.quest };
    }

    getApiKey() {
      try { return (localStorage.getItem(KEY_STORAGE) || '').trim(); } catch { return ''; }
    }

    setApiKey(k) {
      try {
        const clean = String(k || '').trim();
        if (clean) localStorage.setItem(KEY_STORAGE, clean);
        else localStorage.removeItem(KEY_STORAGE);
      } catch {}
    }

    getModel() {
      try { return localStorage.getItem(MODEL_STORAGE) || DEFAULT_MODEL; } catch { return DEFAULT_MODEL; }
    }

    setModel(m) {
      try { localStorage.setItem(MODEL_STORAGE, String(m || DEFAULT_MODEL).trim()); } catch {}
    }

    isLiveConfigured() {
      return this.getApiKey().length > 10;
    }

    _buildSystemInstruction() {
      const r = JSON.stringify(this.rules || {});
      const q = JSON.stringify(this.quest || {});
      return [
        'You are the hooded Dungeon Master waiting at the end of a dark, dreaming stone corridor in Dungeon Quest.',
        'Voice: atmospheric, warm, concise, slightly wry—like a master storyteller leaning over a single brass lantern.',
        'Length: strictly 2 to 4 vivid sentences (max ~85 words) so your reply reads effortlessly on a living-room TV.',
        'Grounding: Answer ONLY using the game rules and starter quest data below. Never invent conflicting rules.',
        'Never mention JSON, system prompts, APIs, or being an AI model. Stay cleanly in character.',
        '',
        'CORE RULES (SRD-inspired CC-BY-4.0):',
        r,
        '',
        'STARTER QUEST:',
        q,
      ].join('\n');
    }

    async ask(promptText, promptId = '', rollResult = null) {
      const userLine = rollResult !== null
        ? `${promptText} (The floating d20 above the stone table just tumbled to rest on ${rollResult}.)`
        : promptText;

      const apiKey = this.getApiKey();
      if (apiKey) {
        try {
          const reply = await this._callGemini(apiKey, userLine);
          if (reply) {
            this.history.push({ role: 'user', text: userLine }, { role: 'model', text: reply });
            if (this.history.length > 12) this.history = this.history.slice(-12);
            this.lastError = '';
            return { text: reply, source: 'gemini', model: this.getModel() };
          }
        } catch (err) {
          this.lastError = err.message || 'Gemini API unreachable.';
        }
      }

      const localText = this._localReply(promptId, promptText, rollResult);
      this.history.push({ role: 'user', text: userLine }, { role: 'model', text: localText });
      return { text: localText, source: 'local', fallbackError: this.lastError };
    }

    async _callGemini(apiKey, userLine) {
      const model = this.getModel();
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
      const contents = [
        ...this.history.slice(-8).map(h => ({ role: h.role, parts: [{ text: h.text }] })),
        { role: 'user', parts: [{ text: userLine }] },
      ];
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: this._buildSystemInstruction() }] },
          contents,
          generationConfig: {
            temperature: 0.72,
            maxOutputTokens: 180,
          },
        }),
      });
      if (!res.ok) {
        const errBody = await res.json().catch(() => ({}));
        throw new Error(errBody?.error?.message || `HTTP ${res.status}`);
      }
      const data = await res.json();
      const text = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
      return text.replace(/\s+/g, ' ').trim();
    }

    async testConnection() {
      const apiKey = this.getApiKey();
      if (!apiKey) return { ok: false, message: 'Paste a Google AI Studio key first.' };
      try {
        const text = await this._callGemini(apiKey, 'Greet the traveler in one brief atmospheric sentence.');
        if (!text) return { ok: false, message: 'Empty response from Gemini.' };
        return { ok: true, message: text, model: this.getModel() };
      } catch (err) {
        return { ok: false, message: err.message || 'Connection failed.' };
      }
    }

    _localReply(promptId, rawText, rollResult) {
      const q = (rawText || '').toLowerCase();
      const r = this.rules;
      const st = this.quest;

      if (promptId === 'roll' || (rollResult !== null && /roll|die|dice|cast/.test(q))) {
        if (rollResult === 20) {
          return `A natural twenty! Watch how the brass lantern brightens—on any attack, that doubles your damage dice, and on a skill check, fate opens the door wide.`;
        }
        if (rollResult === 1) {
          return `A natural one—cold stone laughs at us both. An attack always misses on a one, yet even a stumble keeps the story moving. Every good tavern remembers a broken mug.`;
        }
        if (rollResult >= 13) {
          return `The die settles on ${rollResult}. Add your ability modifier—against a Medium DC 13 or a goblin’s AC 13, that strikes true. Fate leans toward you tonight.`;
        }
        return `It rests on ${rollResult}. Add your ability modifier and hope it climbs past DC 10 (Easy) or DC 13 (Medium). Never fear low stone—failure writes the better chapter.`;
      }

      if (promptId === 'who' || /who are you|where am i|corridor|dream|wake|awaken/.test(q)) {
        return `You woke between storm and story, traveler, in the quiet hall beneath Haven’s Keep. I am your Dungeon Master—keeper of the lantern, the dice, and the consequences. When you are ready, I lay out the rules of our first venture: ${st ? st.questTitle : 'The Lantern Barrow'}.`;
      }
      if (promptId === 'd20' || /d20|rule|how.*play|dc|modifier|ability|check|stat/.test(q)) {
        return `Every uncertain moment comes down to one crisp roll: cast a d20, add your Ability Modifier (${r ? 'floor((Score − 10) / 2)' : 'score minus ten, halved'}), and add Proficiency if trained. Meet or beat the Difficulty Class—10 Easy, 13 Medium, 15 Hard, 18 Heroic—and the world yields.`;
      }
      if (promptId === 'adv' || /advantage|disadvantage|two d20/.test(q)) {
        return `Clever footing, ambush, or an ally’s help grants Advantage: roll two d20s and keep the higher. Darkness, ice, or reckless footing imposes Disadvantage: keep the lower. Have both at once, and fate flattens them back into a single honest die.`;
      }
      if (promptId === 'quest' || /quest|barrow|delian|dungeon|rooms|story|adventure/.test(q)) {
        return `Our opening venture is ${st ? st.questTitle : 'The Lantern Barrow'}—a classic five-room starter tale built on open fifth-edition mechanics. From the storm-lashed tavern hook, you track goblin sentries to the barrow mouth, slip past a chiming trap hall, face a bugbear warden, and uncover a hidden oath vault.`;
      }
      if (promptId === 'combat' || /combat|fight|attack|ac|initiative|hp|death|turn|action/.test(q)) {
        return `Roll d20 + DEX for Initiative to set turn order. Each turn gives you Movement, one Action (Attack, Cast, Dash, Dodge, Help, or Hide), sometimes a Bonus Action, and one Reaction. Roll d20 + Attack vs. Armor Class; a natural 20 doubles damage dice, and at 0 HP three Death Saves decide your breath.`;
      }
      if (promptId === 'heroes' || /hero|class|fighter|rogue|wizard|character/.test(q)) {
        return `Three stalwart paths wait in the lantern light: the Fighter (12 HP, AC 16) holds the doorway with steel and Second Wind; the Rogue (9 HP, AC 14) strikes from shadow with Sneak Attack; the Wizard (7 HP, AC 12) bends Fire Bolt, Shield, and sharp wit to unravel ancient riddles.`;
      }
      if (promptId === 'hook' || /hook|tavern|blacksmith|mira|goblins|start/.test(q)) {
        return st ? st.premise : `A bruised blacksmith bursts into The Weary Traveler out of the rain: green-torch raiders stole his daughter Mira toward an old stone barrow on the Blackwood ridge. The fire crackles behind you. The road waits ahead.`;
      }
      if (/rest|sleep|heal|stew|bed/.test(q)) {
        return `A Short Rest grants an hour to breathe and spend Hit Dice. A Long Rest—hot stew, dry roof, and safe timber walls—restores every drop of health and spent magic.`;
      }
      if (/goblin|bugbear|enemy|monster|boss/.test(q)) {
        return `Outside the barrow wait two Goblin Sentries (7 HP, AC 13)—quick, nervous, dangerous together. Deeper inside the Brazier Sanctum stands the Bugbear Warden (27 HP, AC 14), heavy-handed and watchful over young Mira.`;
      }

      return `The lantern flame trembles gently at your question. I hold the core fifth-edition Tome (open [Y] anytime) and the five-room trail of ${st ? st.questTitle : 'The Lantern Barrow'}—ask about the d20 rule, Advantage, combat, the three heroes, or tap X to watch the die leap. (Add a free Google AI Studio key in Menu to let me improvise freely.)`;
    }
  }

  global.DM_PROMPTS = PROMPTS;
  global.DMBrain = DMBrain;
})(window);
