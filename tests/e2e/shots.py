#!/usr/bin/env python3
"""Visual smoke test: drives WebKitGTK (the Linux app's engine) through OpenPlay screens and saves screenshots.
Usage: python3 tests/e2e/shots.py http://localhost:4173 out_dir [steps.json]"""
import json, os, sys, time
from selenium import webdriver
from selenium.webdriver.common.by import By

base = sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:4173'
out = sys.argv[2] if len(sys.argv) > 2 else '/tmp/shots'
steps = json.load(open(sys.argv[3])) if len(sys.argv) > 3 else []
os.makedirs(out, exist_ok=True)
opts = webdriver.WebKitGTKOptions()
opts.binary_location = '/usr/lib/x86_64-linux-gnu/webkit2gtk-4.1/MiniBrowser'
opts.add_argument('--automation')
opts.add_argument('--geometry=1280x860')
d = webdriver.WebKitGTK(options=opts)
d.set_window_size(1280, 860)
errors = []
def shot(name):
    d.save_screenshot(os.path.join(out, name + '.png'))
def js(code):
    return d.execute_script(code)
d.get(base + '/')
time.sleep(1.5)
js("window.__errs=[];window.addEventListener('error',e=>window.__errs.push(String(e.message)));window.addEventListener('unhandledrejection',e=>window.__errs.push('rej:'+String(e.reason)))")
for st in steps:
    kind = st[0]
    if kind == 'go':
        d.get(base + '/#' + st[1]); time.sleep(st[2] if len(st) > 2 else 1.2)
        js("window.__errs=window.__errs||[];window.addEventListener('error',e=>window.__errs.push(String(e.message)))")
    elif kind == 'click':  # css selector or text
        sel = st[1]
        try:
            if sel.startswith('text='):
                els = [e for e in d.find_elements(By.CSS_SELECTOR, 'button') if e.text.strip() == sel[5:]]
                els[0].click()
            else:
                d.find_element(By.CSS_SELECTOR, sel).click()
        except Exception as e:
            errors.append(f'click {sel}: {e.__class__.__name__}')
        time.sleep(st[2] if len(st) > 2 else 0.8)
    elif kind == 'js':
        try: js(st[1])
        except Exception as e: errors.append(f'js: {e}')
        time.sleep(st[2] if len(st) > 2 else 0.5)
    elif kind == 'shot':
        shot(st[1])
    elif kind == 'wait':
        time.sleep(st[1])
    elif kind == 'size':
        d.set_window_size(st[1], st[2]); time.sleep(0.8)
    errs = js("return (window.__errs||[]).splice(0)") or []
    for e in errs: errors.append(f'{st}: {e}')
print(json.dumps({'errors': errors}, indent=1))
d.quit()
