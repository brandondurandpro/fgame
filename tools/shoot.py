#!/usr/bin/env python3
"""Drive headless Chrome over the DevTools pipe: load the game, visit views, save screenshots.

  python3 tools/shoot.py [view ...] [--q med] [--out shots] [--eval JS]
Requires `python3 serve.py` to be running. No third-party packages.
"""
import argparse, base64, json, os, shutil, subprocess, sys, tempfile, time

ap = argparse.ArgumentParser()
ap.add_argument('views', nargs='*')
ap.add_argument('--q', default='med')
ap.add_argument('--out', default=os.path.join(os.path.dirname(__file__), '..', 'shots'))
ap.add_argument('--port', default='8000')
ap.add_argument('--size', default='1600x900')
ap.add_argument('--eval', action='append', default=[])
ap.add_argument('--save', action='append', default=[], metavar='FILE=JS', help='write the base64 string returned by JS to FILE')
ap.add_argument('--shot', action='append', default=[], metavar='NAME=JS', help='evaluate JS, then capture the whole page as NAME.jpg')
ap.add_argument('--pre', help='JS evaluated before the views')
ap.add_argument('--nohud', action='store_true')
ap.add_argument('--query', default='')
ap.add_argument('--path', default='tidewater/', help='tidewater/, crique/, zombie/ or ferme/')
a = ap.parse_args()
os.makedirs(a.out, exist_ok=True)
w, h = map(int, a.size.split('x'))

profile = tempfile.mkdtemp(prefix='shoot-')
to_r, to_w = os.pipe()
from_r, from_w = os.pipe()
# Chrome reads commands on fd 3 and writes replies on fd 4
def wire():
    r, wr = os.dup(to_r), os.dup(from_w)
    os.dup2(r, 3); os.dup2(wr, 4)

# WSL has no Vulkan driver for the GPU: go through Mesa's OpenGL-on-D3D12 instead
env = dict(os.environ)
gpu = ['--use-angle=vulkan', '--enable-features=Vulkan']
if os.path.exists('/dev/dxg'):
    gpu = ['--use-angle=gl']
    env.setdefault('GALLIUM_DRIVER', 'd3d12')
    if os.path.exists('/usr/lib/wsl/lib/nvidia-smi'):
        env.setdefault('MESA_D3D12_DEFAULT_ADAPTER_NAME', 'NVIDIA')

proc = subprocess.Popen([shutil.which('google-chrome') or os.path.expanduser('~/.local/bin/google-chrome'), '--headless=new', '--remote-debugging-pipe', f'--user-data-dir={profile}',
                         *gpu, '--ignore-gpu-blocklist', '--enable-gpu',
                         '--no-first-run', '--hide-scrollbars', f'--window-size={w},{h}', 'about:blank'],
                        env=env, preexec_fn=wire, pass_fds=(3, 4), stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
os.close(to_r); os.close(from_w)

buf = b''
seq = 0
logs = []

def read():
    global buf
    while b'\0' not in buf:
        chunk = os.read(from_r, 1 << 20)
        if not chunk:
            raise SystemExit('chrome closed the pipe')
        buf += chunk
    msg, buf = buf.split(b'\0', 1)
    m = json.loads(msg)
    if m.get('method') == 'Runtime.consoleAPICalled' and m['params']['type'] in ('error', 'warning'):
        logs.append(' '.join(str(x.get('value', x.get('description', ''))) for x in m['params']['args'])[:600])
    if m.get('method') == 'Runtime.exceptionThrown':
        logs.append(m['params']['exceptionDetails'].get('exception', {}).get('description', 'exception')[:600])
    if m.get('method') == 'Log.entryAdded' and m['params']['entry']['level'] == 'error':
        e = m['params']['entry']; logs.append(e['text'] + ' ' + e.get('url', ''))
    return m

def call(method, params=None, session=None):
    global seq
    seq += 1
    msg = {'id': seq, 'method': method, 'params': params or {}}
    if session:
        msg['sessionId'] = session
    os.write(to_w, json.dumps(msg).encode() + b'\0')
    want = seq
    while True:
        m = read()
        if m.get('id') == want:
            if 'error' in m:
                raise SystemExit(f'{method}: {m["error"]}')
            return m['result']

try:
    target = next(t for t in call('Target.getTargets')['targetInfos'] if t['type'] == 'page')
    s = call('Target.attachToTarget', {'targetId': target['targetId'], 'flatten': True})['sessionId']
    for d in ('Runtime', 'Log', 'Page'):
        call(d + '.enable', session=s)
    call('Emulation.setDeviceMetricsOverride', {'width': w, 'height': h, 'deviceScaleFactor': 1, 'mobile': False}, s)
    call('Page.navigate', {'url': f'http://localhost:{a.port}/{a.path}?q={a.q}{a.query}'}, s)

    def js(expr, timeout=240000):
        r = call('Runtime.evaluate', {'expression': expr, 'returnByValue': True, 'awaitPromise': True, 'timeout': timeout}, s)
        if 'exceptionDetails' in r:
            return 'EXCEPTION ' + r['exceptionDetails'].get('exception', {}).get('description', '')
        return r['result'].get('value')

    t0 = time.time()
    while True:
        time.sleep(1)
        state = js('window.__ready ? "ok" : (window.__error || "")')
        if state == 'ok':
            break
        if state or time.time() - t0 > 400:
            print('LOAD FAILED:', state or 'timeout'); print('\n'.join(logs[:20])); sys.exit(1)
    print(f'loaded in {time.time() - t0:.0f}s')
    print('GPU:', js('(()=>{const g=GAME.renderer.getContext();const e=g.getExtension("WEBGL_debug_renderer_info");return g.getParameter(e.UNMASKED_RENDERER_WEBGL)})()'))
    js('GAME.stop()')
    if a.pre:
        print('pre:', js(a.pre))
    if a.nohud:
        js('document.getElementById("hud").style.display = "none"')
    for name in a.views:
        r = js(f'GAME.view("{name}"); GAME.advance(45); GAME.renderer.getContext().finish(); JSON.stringify(GAME.stats())')
        # time real frames for an honest fps figure
        fps = js('(()=>{const g=GAME.renderer.getContext(),p=new Uint8Array(4);for(let i=0;i<4;i++){GAME.advance(1);}g.readPixels(0,0,1,1,g.RGBA,g.UNSIGNED_BYTE,p);const t=performance.now();for(let i=0;i<8;i++){GAME.advance(1);g.readPixels(0,0,1,1,g.RGBA,g.UNSIGNED_BYTE,p);}return 8000/(performance.now()-t)})()')
        shot = call('Page.captureScreenshot', {'format': 'jpeg', 'quality': 90}, s)['data']
        with open(os.path.join(a.out, name + '.jpg'), 'wb') as f:
            f.write(base64.b64decode(shot))
        print(name, r, f'fps={fps:.1f}' if isinstance(fps, float) else fps)
    for e in a.eval:
        print('eval:', js(e))
    for e in a.shot:
        name, expr = e.split('=', 1); r = js(expr); js('GAME.renderer.getContext().finish()')
        with open(os.path.join(a.out, name + '.jpg'), 'wb') as f:
            f.write(base64.b64decode(call('Page.captureScreenshot', {'format': 'jpeg', 'quality': 90}, s)['data']))
        print(name, r)
    for e in a.save:
        path, expr = e.split('=', 1); r = js(expr, 580000)
        if not isinstance(r, str) or r.startswith('EXCEPTION'):
            print('save failed:', path, r); continue
        os.makedirs(os.path.dirname(os.path.abspath(path)), exist_ok=True)
        with open(path, 'wb') as f:
            f.write(base64.b64decode(r))
        print('saved', path, os.path.getsize(path))
    if logs:
        print('--- console errors/warnings ---'); print('\n'.join(dict.fromkeys(logs)))
finally:
    proc.terminate()
    try:
        proc.wait(10)
    except subprocess.TimeoutExpired:
        proc.kill()
    shutil.rmtree(profile, ignore_errors=True)
