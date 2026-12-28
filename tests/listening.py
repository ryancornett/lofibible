"""Run with Python Playwright and Chromium against a local static server on port 8010."""
import io
import shutil
import wave
from playwright.sync_api import sync_playwright, expect

base = "http://127.0.0.1:8010/"
buffer = io.BytesIO()
with wave.open(buffer, "wb") as wav:
    wav.setparams((1, 2, 8000, 0, "NONE", ""))
    wav.writeframes(bytes(8000 * 2 * 30))

def run(browser, width, height, mobile):
    page = browser.new_page(viewport=dict(width=width, height=height),
                            is_mobile=mobile, has_touch=mobile,
                            permissions=["clipboard-read", "clipboard-write"])
    page.set_default_timeout(8000)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    # Simulate a fetch implementation that cannot cancel a late response.
    page.add_init_script("""
        const media = navigator.mediaSession;
        window.actions = {};
        const register = media.setActionHandler.bind(media);
        media.setActionHandler = (name, callback) => {
            register(name, callback);
            actions[name] = callback;
        };
        const now = Date.now;
        window.elapsed = 0;
        Date.now = () => now() + window.elapsed;
        const fetchOriginal = window.fetch;
        window.fetch = (url) => fetchOriginal(url);
        const create = AudioContext.prototype.createGain;
        AudioContext.prototype.createGain = function() {
            return window.mix = create.call(this);
        };
        const play = HTMLMediaElement.prototype.play;
        HTMLMediaElement.prototype.play = function() {
            if (!this.id) window.music = this;
            if (this.id && window.rejectPlay) return Promise.reject(Error('blocked'));
            return play.call(this);
        };
    """)
    failures = set()
    delayed = []
    def respond(route):
        url = route.request.url
        if url.endswith(".mp3"):
            kind = "music" if "/assets/audio/" in url else "voice"
            if kind in failures:
                return route.abort()
            data = buffer.getvalue()
            start = int(route.request.headers.get("range", "bytes=0-")[6:].split("-")[0])
            return route.fulfill(status=206, body=data[start:], content_type="audio/wav",
                                 headers={"Accept-Ranges": "bytes",
                                          "Content-Range": f"bytes {start}-{len(data)-1}/{len(data)}"})
        if "bible.helloao.org" in url:
            if "text" in failures:
                return route.fulfill(status=503, headers={"Access-Control-Allow-Origin": "*"})
            if url.endswith("/JHN/3.json") and "delay" in failures:
                delayed.append(route)
                return
            code, file = url.split("/")[-2:]
            n = int(file.split(".")[0])
            verse = dict(type="verse", number=1, content=[
                dict(poem=1, text=f"{code} {n}"), dict(noteId=1),
                dict(poem=1, text="continued"), dict(poem=2, text="second line")])
            return route.fulfill(json=dict(book=dict(id=code), chapter=dict(number=n, content=[verse])),
                                 headers={"Access-Control-Allow-Origin": "*"})
        if url.startswith(base):
            return route.continue_()
        route.abort()
    page.route("**/*", respond)
    loc = page.locator
    js = page.evaluate
    wait = page.wait_for_function
    play = loc(".play-controls .play-pause")
    voice = loc("#bible-player")
    chapter = loc("#chapter-selector")
    title = loc("#passage")
    page.goto(base)
    expect(title).to_have_text("John 1 · BSB")
    assert js("!window.mix && document.querySelector('audio').paused")
    skip = loc("#next-track")
    expect(skip).to_have_accessible_name("Next background track")
    skip.press("Enter")
    first = loc("#song-title").inner_text()
    assert first != "Track" and js("!window.music && !window.mix")
    loc("#lofi-volume").press("ArrowRight")
    loc("#mute").press("Space")
    play.press("Enter")
    wait("document.querySelector('audio').currentTime > .1")
    assert js("mix.gain.value === 0 && mix.context.state === 'running'")
    assert loc("#song-title").inner_text() == first
    old = js("music.src")
    voice.evaluate("a=>a.currentTime=7")
    skip.click()
    wait("!music.paused && music.currentTime > 0")
    assert js("music.src") != old and js("mix.gain.value === 0")
    assert voice.evaluate("a=>!a.paused && a.currentTime >= 7")
    loc("#mute").press("Enter")
    assert abs(js("mix.gain.value") - .28) < .001
    play.click()
    old = js("music.src")
    skip.press("Space")
    assert js("music.paused && document.querySelector('audio').paused")
    assert js("music.src") != old
    expect(loc("#copy-link")).to_have_accessible_name("Copy passage link")
    if mobile:
        expect(loc('a[href="#reader"]')).to_have_accessible_name("Read along")
        expect(loc('a[href="#reader"] svg')).to_have_count(2)
    seek = loc("#seek")
    expect(seek).to_be_enabled()
    seek.press("Home")
    seek.press("ArrowRight")
    assert voice.evaluate("a=>a.paused && a.currentTime === 1")
    js("actions.seekto({seekTime: 12})")
    js("actions.seekbackward({})")
    assert voice.evaluate("a=>a.currentTime === 2")
    js("actions.seekforward({seekOffset: 3})")
    expect(seek).to_have_value("5")
    js("actions.nexttrack()")
    assert js("navigator.mediaSession.metadata.title === 'John 2 · BSB'")
    js("actions.previoustrack()")
    expect(title).to_have_text("John 1 · BSB")
    assert voice.evaluate("a=>a.paused")
    js("actions.play()")
    wait("document.querySelector('audio').currentTime > .1")
    assert js("navigator.mediaSession.playbackState === 'playing'")
    seek.click(position={"x": 120, "y": 12})
    assert voice.evaluate("a=>!a.paused && a.currentTime > 10")
    js("actions.pause()")
    assert js("music.paused && navigator.mediaSession.playbackState === 'paused'")
    menu = loc("#sleep")
    menu.select_option("chapter")
    play.click()
    voice.evaluate("a=>a.currentTime=a.duration-.15")
    expect(menu).to_have_value("off")
    expect(title).to_have_text("John 1 · BSB")
    assert js("music.paused && document.querySelector('audio').paused")
    menu.select_option("60")
    menu.select_option("off")
    play.click()
    wait("!document.querySelector('audio').paused")
    js("window.elapsed += 3600001; document.dispatchEvent(new Event('visibilitychange'))")
    assert not voice.evaluate("a=>a.paused")
    for minutes in (15, 30, 45, 60):
        menu.select_option(str(minutes))
        if minutes != 15:
            play.click()
        wait("!document.querySelector('audio').paused")
        js("ms=>{window.elapsed += ms; document.dispatchEvent(new Event('visibilitychange'))}", minutes*60000-1000)
        assert not voice.evaluate("a=>a.paused")
        js("window.elapsed += 1001; document.dispatchEvent(new Event('visibilitychange'))")
        expect(menu).to_have_value("off")
        assert js("music.paused && document.querySelector('audio').paused")
    loc(".switcher").press("Space")
    assert js("document.querySelector('#reader').classList.contains('light')")
    loc("#playback-rate-selector").press("Enter")
    chapter.select_option("2")
    loc(".translation-picker").press("Space")
    expect(title).to_have_text("John 2 · KJV")
    assert voice.evaluate("a=>a.paused") and js("music.paused")
    play.click()
    loc(".translation-picker").press("Enter")
    wait("document.querySelector('audio').currentTime > .1")
    assert "BSB" in voice.get_attribute("src")
    assert voice.evaluate("a=>a.playbackRate === 1.25")
    failures.add("delay")
    chapter.select_option("3")
    wait("document.querySelector('audio').currentTime > .1")
    assert delayed
    chapter.select_option("4")
    expect(loc(".verse")).to_contain_text("JHN 4")
    failures.clear()
    respond(delayed.pop())
    page.wait_for_timeout(150)
    expect(loc(".verse")).to_have_count(1)
    expect(loc(".verse")).to_contain_text("JHN 4")
    assert "004.mp3" in voice.get_attribute("src")
    failures.add("text")
    chapter.select_option("5")
    expect(loc("#chapter-text button")).to_be_visible()
    wait("document.querySelector('audio').currentTime > .1")
    failures.clear()
    loc("#chapter-text button").click()
    expect(loc(".verse")).to_contain_text("JHN 5")
    failures.add("music")
    loc(".playlist-selector").click()
    expect(loc("#song-title")).to_contain_text("unavailable")
    assert not voice.evaluate("a=>a.paused")
    failures.clear()
    skip.click()
    wait("!music.paused && music.currentTime > 0")
    assert not voice.evaluate("a=>a.paused")
    assert "/hymns/" in js("music.src")
    failures.add("voice")
    chapter.select_option("6")
    expect(loc("#retry")).to_be_visible()
    expect(play).to_have_accessible_name("Play")
    assert js("music.paused")
    failures.clear()
    loc("#retry").click()
    wait("document.querySelector('audio').currentTime > .1")
    play.click()
    js("window.rejectPlay = true")
    play.click()
    expect(loc("#retry")).to_be_visible()
    js("window.rejectPlay = false")
    play.click()
    wait("document.querySelector('audio').currentTime > .1")
    chapter.select_option("21")
    wait("document.querySelector('audio').currentTime > .1")
    voice.evaluate("a=>a.currentTime=a.duration-.15")
    expect(title).to_have_text("Acts 1 · BSB")
    wait("document.querySelector('audio').currentTime > .1")
    play.click()
    loc(".previous").click()
    expect(title).to_have_text("John 21 · BSB")
    loc("#book-selector").select_option(label="Genesis")
    loc(".previous").click()
    expect(title).to_have_text("Revelation 22 · BSB")
    loc(".next").click()
    expect(title).to_have_text("Genesis 1 · BSB")
    assert voice.evaluate("a=>a.paused")
    for method in ("Escape", "close", "backdrop"):
        loc("#info-clickable").press("Enter")
        expect(loc("#close-info")).to_be_focused()
        if method == "Escape":
            page.keyboard.press("Escape")
        elif method == "close":
            page.keyboard.press("Space")
        else:
            page.mouse.click(2, 2)
        wait("!document.querySelector('.dialog-opened')")
        expect(loc("#info-clickable")).to_be_focused()
    page.goto(base+"?ref=1-john-2&translation=kjv")
    expect(title).to_have_text("1 John 2 · KJV")
    loc("#copy-link").click()
    expect(loc("#copy-status")).to_have_text("Link copied")
    expect(loc("#copy-status span")).to_be_visible()
    page.wait_for_timeout(550)
    loc("#copy-link").click()
    page.wait_for_timeout(2600)
    expect(loc("#copy-status span")).to_be_visible()
    expect(loc("#copy-status")).to_be_empty(timeout=2000)
    link = js("navigator.clipboard.readText()")
    assert link == base+"?ref=1-john-2&translation=KJV"
    page.goto(base+"?ref=song-of-solomon-4")
    expect(title).to_have_text("Song of Solomon 4 · BSB")
    page.goto(base+"?ref=psalm-23")
    expect(title).to_have_text("Psalm 23 · BSB")
    expect(loc(".poem-line")).to_have_count(2)
    lines = loc(".poem-line").evaluate_all("els=>els.map(e=>[e.offsetTop,parseFloat(getComputedStyle(e).paddingLeft)])")
    assert lines[1][0] > lines[0][0] and lines[1][1] > lines[0][1]
    if mobile:
        loc('a[href="#reader"]').tap()
        expect(loc("#reader")).to_be_focused()
        loc('a[href="#top"]').tap()
    play.click()
    wait("document.querySelector('audio').currentTime > .1")
    voice.evaluate("a=>a.currentTime=12")
    play.click()
    loc(".play-controls").wait_for()
    loc(".interactive-controls .restart").click()
    assert voice.evaluate("a=>a.currentTime === 0 && a.paused")
    voice.evaluate("a=>a.currentTime=12")
    page.goto(base)
    page.reload()
    expect(loc("#continue")).to_contain_text("00:12")
    expect(loc("#playback-rate-selector")).to_have_text("1.25x")
    assert voice.evaluate("a=>a.playbackRate === 1.25")
    assert js("document.querySelector('#reader').classList.contains('light')")
    expect(loc(".switcher img")).to_have_attribute("src", "assets/icons/moon.webp")
    assert voice.evaluate("a=>a.paused")
    expect(loc("#lofi-volume")).to_have_value("0.28")
    expect(loc(".playlist-selector")).to_have_accessible_name("Change playlist, currently hymns")
    loc("#continue").click()
    wait("document.querySelector('audio').currentTime > 12")
    page.goto(link)
    expect(title).to_have_text("1 John 2 · KJV")
    expect(loc("#continue")).to_be_hidden()
    assert voice.evaluate("a=>a.paused")
    page.goto(base+"?ref=genesis-22")
    expect(title).to_have_text("Genesis 22 · BSB")
    page.goto(base+"?ref=genesis-999")
    expect(title).to_have_text("Psalm 23 · BSB")
    assert js("document.documentElement.scrollWidth <= innerWidth")
    assert not errors, errors
    print("PASS", width, height)
    page.context.close()

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
    for config in [(1280, 800, False), (390, 844, True), (360, 800, True)]:
        run(browser, *config)
    browser.close()
