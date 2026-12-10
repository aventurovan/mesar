"""Ratownik wychodzi z akcji: ekrany puste od razu, akcja od razu w menu do powrotu, po powrocie wracają jego dane (sektor, zespół, wiadomości).
Dawniej: zakładka „Wiadomości” — wpisy od dowódcy, zadania, alarmy, system i własne meldunki; licznik nieprzeczytanych,
„Przyjąłem”, filtry, odporność na tę samą ramkę z radia i internetu („radio + internet")."""
import http.server, threading, functools, os, re
from playwright.sync_api import sync_playwright
T = '/home/claude/mesar/app/tests'; WWW = os.path.join(T, '..', 'www')
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8854), functools.partial(Q, directory=WWW)); threading.Thread(target=srv.serve_forever, daemon=True).start()
with sync_playwright() as p:
    b = p.chromium.launch()
    r = b.new_page(viewport={'width': 390, 'height': 844}, device_scale_factor=2); errs = []
    r.on('pageerror', lambda e: errs.append(str(e) + (e.stack or '')[:300]))
    r.route(re.compile(r'.*(tile|tiles/|terrarium).*'), lambda x: x.fulfill(status=204))
    r.add_init_script("if(!sessionStorage.getItem('x')){sessionStorage.setItem('x','1');localStorage.clear(); localStorage.setItem('mesar.roleChosen','true'); localStorage.setItem('mesar.myId','37'); localStorage.setItem('mesar.screen','\"start\"');}")
    r.goto('http://127.0.0.1:8854/index.html'); r.wait_for_timeout(600)
    r.evaluate("(document.querySelector('#fullDemoBtn') || (document.querySelector('[data-go=ustawienia]').click(), document.querySelector('#fullDemoBtn'))).click()"); r.wait_for_selector('#joinBtn', timeout=8000); r.click('#joinBtn')
    r.wait_for_function("(localStorage.getItem('mesar.myApproval') || '').includes('4821')", timeout=25000); r.wait_for_timeout(4000)
    q = lambda js: r.evaluate("import('./js/sar.js').then((M) => { const { A, me } = M; return " + js + "; })")
    before = q("[A.sectors.size, A.mySector, me.team, A.inbox.length, A.action.id, A.action.startedAt, [...A.members.values()].reduce((n, m) => n + (m.track || []).length, 0)]")
    assert before[6] > 0, before
    assert before[0] > 0 and before[1] and before[2], before
    r.click('#tabs [data-go="start"], [data-go="start"]'); r.wait_for_timeout(600)
    r.click('#endBtn'); r.wait_for_timeout(300); (r.click('[data-yes]') if r.query_selector('[data-yes]') else None); r.wait_for_timeout(800)
    after = q("[A.sectors.size, A.mySector, me.team, A.inbox.length, !!A.action, A.offered && A.offered.id, A.offered && A.offered.back]")
    assert after[:5] == [0, 0, 0, 0, False] and after[5] == before[4] and after[6], after
    r.wait_for_timeout(500)
    assert r.query_selector('#joinBtn') and 'Wróć do akcji' in r.inner_text('#joinBtn'), r.inner_text('body')[:500]
    r.click('#joinBtn'); r.wait_for_timeout(800)
    back = q("[A.sectors.size, A.mySector, me.team, A.inbox.length >= " + str(before[3]) + ", A.action.id, A.action.startedAt, [...A.members.values()].reduce((n, m) => n + (m.track || []).length, 0)]")
    assert back[6] >= before[6], (before, back)
    assert back[0] == before[0] and back[1] == before[1] and back[2] == before[2] and back[3] and back[4] == before[4] and back[5] == before[5], (before, back)
    # nazwa akcji od dowódcy (ramka NAZWA) — ratownik aktualizuje nazwę i dostaje wpis w Wiadomościach
    r.evaluate("""Promise.all([import('./js/sar.js'), import('./js/sarproto.js')]).then(([M, P]) => M.onText('x', P.toText({ type: P.T.NAME, id: 0, seq: 61001, action: M.A.action.id, name: 'Las Kozy' }, null), { via: 'net' }))"""); r.wait_for_timeout(300)
    assert q("A.action.name") == 'Las Kozy', q("A.action.name")
    # nazwa innej akcji nie zmienia bieżącej
    r.evaluate("""Promise.all([import('./js/sar.js'), import('./js/sarproto.js')]).then(([M, P]) => M.onText('x', P.toText({ type: P.T.NAME, id: 0, seq: 61002, action: 1, name: 'Obca' }, null), { via: 'net' }))"""); r.wait_for_timeout(200)
    assert q("A.action.name") == 'Las Kozy'
    # koniec akcji od dowódcy: wszystko znika, ratownik wylogowany, jeden wpis w Wiadomościach (droga: internet)
    r.evaluate("""Promise.all([import('./js/sar.js'), import('./js/sarproto.js')]).then(([M, P]) => M.onText('x', P.toText({ type: P.T.ACTION, id: 0, seq: 61003, action: M.A.action.id, baseLat: M.A.action.baseLat, baseLon: M.A.action.baseLon, interval: 60, flags: P.ACTION_FLAG.END }, null), { via: 'net' }))"""); r.wait_for_timeout(500)
    st = q("[!!A.action, A.sectors.size, A.teams.size, A.tasks.size, me.team, A.mySector, A.inbox.length, A.inbox[0] && A.inbox[0].title, A.inbox[0] && A.inbox[0].via, !!A.offered]")
    assert st == [False, 0, 0, 0, 0, 0, 1, 'Dowódca zakończył akcję', 'net', False], st
    assert not errs, errs
    print('OK wyjście i powrót do akcji', before, after, back)
