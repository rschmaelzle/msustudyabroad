// dialogue.js — the guide's "brain". Today: offline, scripted, keyword-based (no server, no key).
// Later: set GUIDE.llmEndpoint in config.js to a small proxy that calls an LLM. The rest of the app
// doesn't change: respond(text, placeId) always resolves to a string.
//
// The coaching arc this is meant to grow into (see docs/DESIGN.md):
//   Imagine (scene)  ->  Explore (hotspots: language / culture / career)  ->  Commit (1-3 written goals)
const TOPICS = [
  { id: 'language', re: /language|speak|mandarin|chinese|spanish|español|yoruba|pidgin|igbo|hausa|fluen|word|vocab/i },
  { id: 'culture', re: /cultur|food|eat|people|custom|life|music|friend|norm|religio|festival/i },
  { id: 'career', re: /career|job|work|résumé|resume|cv|intern|compan|future|industry|employ/i },
];

export function createDialogue({ countries, hub, endpoint = null, log }) {
  const history = [];
  const goals = [];
  let pendingGoal = false;

  async function respond(text, placeId) {
    history.push({ role: 'user', content: text, place: placeId });
    let reply = null;
    if (endpoint) {
      try {
        const r = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ place: placeId, messages: history.map(({ role, content }) => ({ role, content })) }),
        });
        if (r.ok) reply = (await r.json()).reply;
      } catch (e) {
        console.warn('[dialogue] LLM endpoint failed, using script', e);
      }
    }
    reply ||= scripted(text, placeId);
    history.push({ role: 'assistant', content: reply, place: placeId });
    return reply;
  }

  function scripted(text, placeId) {
    const c = countries[placeId];
    if (!c) {
      const named = Object.values(countries).find((k) => new RegExp(k.name, 'i').test(text));
      if (named) return `${named.name}, great choice. Step through that door and I'll meet you there.`;
      return 'Good question. Pick one of the doors first, and we can talk about it on the other side.';
    }
    if (pendingGoal) {
      pendingGoal = false;
      goals.push({ place: placeId, goal: text });
      log?.event('goal', { place: placeId, goal: text });
      return `Thank you. I've written that down as your goal for ${c.name}: "${text}". Want to look at one of the other markers?`;
    }
    const topic = TOPICS.find((t) => t.re.test(text));
    if (topic) {
      const h = c.hotspots.find((x) => x.id === topic.id);
      return `Let's think about that together. ${h.line}`;
    }
    pendingGoal = true;
    return `That's helpful to know. If you had to turn that into one concrete goal for your time in ${c.name}, how would you phrase it?`;
  }

  return {
    respond,
    history,
    goals,
    // a hotspot can open a goal question, so the next chat turn is stored as a goal
    expectGoal() { pendingGoal = true; },
  };
}
