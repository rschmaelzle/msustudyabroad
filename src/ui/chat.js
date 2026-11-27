// chat.js — the side panel: a transcript of everything the guide says, a text box, and push-to-talk.
// Voice input uses the browser's SpeechRecognition (Chrome/Edge/Safari); the mic button hides elsewhere.
export function createChat({ onSend }) {
  const root = document.getElementById('chat');
  const msgs = root.querySelector('.msgs');
  const form = root.querySelector('form');
  const input = form.querySelector('input');
  const mic = form.querySelector('.mic');
  const toggle = root.querySelector('.toggle');

  toggle.addEventListener('click', () => root.classList.toggle('collapsed'));
  if (window.innerWidth < 1100) root.classList.add('collapsed'); // small screens: the scene comes first

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const text = input.value.trim();
    if (!text) return;
    input.value = '';
    add('user', text);
    onSend(text);
  });
  // keep WASD/arrow keys typed in the box from also turning the camera
  input.addEventListener('keydown', (e) => e.stopPropagation());

  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) {
    mic.hidden = true;
  } else {
    let rec = null;
    mic.addEventListener('click', () => {
      if (rec) { rec.stop(); return; }
      rec = new SR();
      rec.lang = 'en-US';
      rec.interimResults = true;
      rec.onresult = (e) => {
        input.value = Array.from(e.results).map((r) => r[0].transcript).join(' ');
      };
      rec.onend = () => {
        mic.classList.remove('live');
        rec = null;
        if (input.value.trim()) form.requestSubmit();
      };
      rec.onerror = () => {};
      mic.classList.add('live');
      rec.start();
    });
  }

  function add(role, text) {
    const div = document.createElement('div');
    div.className = `msg ${role}`;
    div.textContent = text;
    msgs.appendChild(div);
    msgs.scrollTop = msgs.scrollHeight;
  }

  function setPlace(name) {
    const div = document.createElement('div');
    div.className = 'msg place';
    div.textContent = name;
    msgs.appendChild(div);
  }

  return { add, setPlace };
}
