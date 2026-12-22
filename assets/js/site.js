{
  // When the form service is set up, paste its web address between the quotes.
  // Until then, the form opens the visitor's email app with the message filled in.
  const FORM_ADDRESS = '';
  const EMAIL = 'ethan@catesvideo.com';

  // Videos: put a file in assets/video with the name shown on the slot and it appears.
  // Each one loads as the visitor gets close, plays while it is on screen, and pauses when it leaves.
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const videos = [...document.querySelectorAll('video[data-src]')];
  const held = new Set(calm ? videos.filter(video => !video.closest('.hero')) : []); // paused by the visitor, so scrolling won't restart them

  const phone = matchMedia('(max-width: 860px)').matches;
  const seen = new Set(); // on screen right now

  // iPhones in Low Power Mode refuse to autoplay. Then the film shows a normal play button instead.
  const start = video => video.play().catch(error => {
    if (error.name !== 'NotAllowedError' || !video.closest('.show')) return;
    video.closest('.slot').classList.add('ready');
    video.controls = true;
  });

  // Films are cut into short chunks (play.m3u8) so they stream a few seconds at a time.
  // iPhones, iPads and Safari play that on their own. Other browsers use the small player in hls.min.js.
  const safari = /^((?!chrome|chromium|android|crios|fxios|edg).)*safari/i.test(navigator.userAgent) || /iP(hone|ad|od)/.test(navigator.userAgent);
  let player;
  const load = video => {
    const src = video.dataset.src;
    if (!src.endsWith('.m3u8') || safari) { video.src = src; return; }
    player ??= new Promise((done, fail) => {
      const script = document.createElement('script');
      script.src = 'assets/js/hls.min.js';
      script.onload = done; script.onerror = fail;
      document.head.append(script);
    });
    player.then(() => {
      if (!window.Hls?.isSupported()) { video.src = src; return; }
      const hls = new Hls({ maxBufferLength: 20 });
      hls.loadSource(src);
      hls.attachMedia(video);
      hls.on(Hls.Events.MANIFEST_PARSED, () => { if (seen.has(video) && !held.has(video)) start(video); });
    }, () => { video.src = src; });
  };

  const nearby = new IntersectionObserver(entries => entries.forEach(({ target, isIntersecting }) => {
    if (!isIntersecting) return;
    nearby.unobserve(target);
    if (target.src) { onScreen.observe(target); return; } // the home banner already started itself
    // Small screens get the lighter "-phone" copy. If one is missing, the full version plays instead.
    const light = target.dataset.src.replace('films/', '').replace('/play.m3u8', '-phone.mp4').replace('.mp4', '-phone.mp4').replace('-phone-phone', '-phone');
    target.preload = phone ? 'metadata' : 'auto';
    if (phone && target.dataset.phone !== undefined) {
      target.addEventListener('error', () => { load(target); if (seen.has(target)) start(target); }, { once: true });
      target.src = light;
    } else load(target);
    onScreen.observe(target);
  }), { rootMargin: '600px' });

  const onScreen = new IntersectionObserver(entries => entries.forEach(({ target, isIntersecting }) => {
    if (isIntersecting) seen.add(target); else seen.delete(target);
    if (isIntersecting && !held.has(target)) start(target);
    else target.pause();
  }), { threshold: 0.4 });

  const label = (button, text) => { if (button) button.textContent = text; };
  const toggle = video => {
    if (video.paused) { held.delete(video); video.play().catch(() => {}); }
    else { held.add(video); video.pause(); }
  };

  // YouTube: paste a link into data-youtube="" on a page and it replaces the file in that slot.
  const youtube = (slot, id) => {
    slot.querySelector('video').remove();
    slot.querySelectorAll('.chip, .tag').forEach(item => item.remove());
    const hero = slot.classList.contains('screen');
    const frame = document.createElement('iframe');
    frame.title = 'Video';
    frame.allow = 'autoplay; encrypted-media; fullscreen';
    frame.referrerPolicy = 'strict-origin-when-cross-origin';
    const url = `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&mute=1&loop=1&playlist=${id}&playsinline=1&rel=0&enablejsapi=1&controls=${hero ? 0 : 1}`;
    new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting && !frame.src) { if (!calm) frame.src = url; else frame.src = url.replace('autoplay=1', 'autoplay=0'); return slot.append(frame); }
      if (!frame.src || calm) return;
      const func = entry.isIntersecting ? 'playVideo' : 'pauseVideo';
      frame.contentWindow?.postMessage(JSON.stringify({ event: 'command', func, args: [] }), 'https://www.youtube-nocookie.com');
    }, { threshold: 0.4 }).observe(slot);
  };
  document.querySelectorAll('[data-youtube]').forEach(slot => {
    const id = slot.dataset.youtube.match(/(?:v=|youtu\.be\/|shorts\/|embed\/|^)([\w-]{11})(?:$|[?&#])/)?.[1];
    if (!id) return;
    videos.splice(videos.indexOf(slot.querySelector('video')), 1);
    youtube(slot, id);
  });

  // On the home page the banner goes first. The videos below wait until it is playing, or 4 seconds at most.
  const banner = document.querySelector('.hero video');
  const bannerUp = new Promise(done => {
    if (!banner || calm || (!banner.paused && banner.readyState > 2)) return done();
    banner.addEventListener('playing', done, { once: true });
    setTimeout(done, 4000);
  });

  // The banner plays by itself. If a browser holds it back, try again when the video is ready,
  // when the visitor comes back to the page, and on the first tap or key press.
  if (banner) {
    const again = () => { if (banner.paused && !held.has(banner) && (seen.has(banner) || scrollY < 200)) banner.play().catch(() => {}); };
    ['loadeddata', 'canplay', 'canplaythrough'].forEach(name => banner.addEventListener(name, again, { once: true }));
    addEventListener('pageshow', again);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) again(); });
    ['touchend', 'click', 'keydown'].forEach(name => addEventListener(name, event => { if (!event.target.closest?.('.pause')) again(); }, { once: true, passive: true }));
    again();
  }

  videos.forEach(video => {
    const slot = video.closest('.slot');
    const sound = slot.querySelector('.sound');
    const pause = slot.querySelector('.pause');
    video.muted = true;
    if (video.readyState > 1) slot.classList.add('ready');
    video.addEventListener('loadeddata', () => slot.classList.add('ready'));
    // Safari reports 0 x 0 at first for streamed films, so keep the page's own layout until the real size is known.
    ['loadedmetadata', 'loadeddata', 'resize', 'playing'].forEach(name => video.addEventListener(name, () => {
      const show = video.closest('.show');
      if (!show || !video.videoWidth || !video.videoHeight) return;
      const tall = video.videoHeight > video.videoWidth;
      show.classList.toggle('tall', tall);
      show.classList.toggle('wide', !tall);
    }));
    video.addEventListener('play', () => label(pause, 'Pause video'));
    video.addEventListener('pause', () => label(pause, 'Play video'));
    if (video.paused) label(pause, 'Play video');
    pause?.addEventListener('click', () => toggle(video));
    sound?.addEventListener('click', () => {
      const turnOn = video.muted;
      videos.forEach(other => { other.muted = true; label(other.closest('.slot').querySelector('.sound'), 'Turn sound on'); });
      if (turnOn) {
        video.muted = false;
        held.delete(video);
        video.play().catch(() => {});
        label(sound, 'Turn sound off');
      }
    });
    if (sound) video.addEventListener('click', () => { if (!video.controls) toggle(video); });
    if (video === banner || !banner) nearby.observe(video);
    else bannerUp.then(() => nearby.observe(video));
  });

  // The boat crosses the water as its section moves up the screen.
  const voyage = document.querySelector('.voyage');
  const sail = () => {
    const { top } = voyage.getBoundingClientRect();
    const sailed = Math.min(1, Math.max(0, 1 - top / innerHeight));
    voyage.style.setProperty('--sailed', sailed.toFixed(4));
  };
  if (!calm) { addEventListener('scroll', sail, { passive: true }); sail(); }

  // Home sections: a click anywhere on the section opens it.
  document.querySelectorAll('.choice').forEach(section => {
    section.addEventListener('click', event => { if (!event.target.closest('a')) section.querySelector('.button').click(); });
  });

  // Contact form, shared by every page
  document.body.insertAdjacentHTML('beforeend', `
    <dialog id="contact" aria-labelledby="contact-title">
      <form id="contact-form">
        <h2 id="contact-title">Let's talk</h2>
        <label>Your name <input id="c-name" name="name" autocomplete="name" required></label>
        <label>Email <input id="c-email" name="email" type="email" autocomplete="email" required></label>
        <label>What do you need?
          <select id="c-topic" name="topic">
            <option>Social strategy</option><option>Brand storytelling</option><option>Real estate</option><option>Not sure yet</option>
          </select>
        </label>
        <label>Tell me about it <textarea id="c-message" name="message" required></textarea></label>
        <div class="row"><button class="button">${FORM_ADDRESS ? 'Send message' : 'Open in email'}</button><button class="button plain" type="button" id="c-close">Close</button></div>
        <p id="c-status" role="status">Or write to <a href="mailto:${EMAIL}">${EMAIL}</a></p>
      </form>
    </dialog>`);
  const box = document.getElementById('contact');
  const form = document.getElementById('contact-form');
  const status = document.getElementById('c-status');
  document.getElementById('c-topic').value = document.body.dataset.topic;
  document.querySelectorAll('a.contact').forEach(link => link.addEventListener('click', event => {
    event.preventDefault();
    box.showModal();
  }));
  document.getElementById('c-close').addEventListener('click', () => box.close());
  box.addEventListener('click', event => { if (event.target === box) box.close(); });

  form.addEventListener('submit', async event => {
    event.preventDefault();
    const data = new FormData(form);
    if (!FORM_ADDRESS) {
      const text = `${data.get('message')}\n\n${data.get('name')}\n${data.get('email')}`;
      location.href = `mailto:${EMAIL}?subject=${encodeURIComponent('Video inquiry: ' + data.get('topic'))}&body=${encodeURIComponent(text)}`;
      status.textContent = `If your email app didn't open, write to ${EMAIL}.`;
      return;
    }
    status.textContent = 'Sending your message.';
    try {
      const reply = await fetch(FORM_ADDRESS, { method: 'POST', body: data, headers: { Accept: 'application/json' } });
      if (!reply.ok) throw new Error();
      form.reset();
      status.textContent = 'Message sent. I will get back to you by email.';
    } catch {
      status.textContent = `The message didn't send. Please write to ${EMAIL}.`;
    }
  });
}
