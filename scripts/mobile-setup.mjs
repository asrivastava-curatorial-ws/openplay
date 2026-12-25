#!/usr/bin/env node
// Finishes the project that "tauri android init" or "tauri ios init" makes. Run it once after init:
//   node scripts/mobile-setup.mjs android
//   node scripts/mobile-setup.mjs ios
//
// 1. OpenPlay's own icons: init only puts in the Tauri logo.
// 2. Android: target API 36. From API 37 (Android 17) an app is cut off from the local network until
//    the player grants a new permission, and WiFi games would not find each other. Apps that target 36
//    keep their access: https://developer.android.com/privacy-and-security/local-network-permission
// 3. Android: full screen, as games should be; swipe from an edge to see the clock.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), tauri = path.join(root, 'src-tauri'), which = process.argv[2];
const fail = (m) => { console.error(m); process.exit(1); };
const find = (dir, name) => { for (const e of fs.readdirSync(dir, { withFileTypes: true })) { const p = path.join(dir, e.name); if (e.isDirectory()) { const q = find(p, name); if (q) return q; } else if (e.name === name) return p; } return null; };

if (which === 'android') {
  const app = path.join(tauri, 'gen', 'android', 'app');
  if (!fs.existsSync(app)) fail('Run "npx tauri android init" first.');
  fs.cpSync(path.join(tauri, 'icons', 'android'), path.join(app, 'src', 'main', 'res'), { recursive: true });

  const gradle = path.join(app, 'build.gradle.kts'), src = fs.readFileSync(gradle, 'utf8'), m = src.match(/targetSdk = (\d+)/);
  if (!m) fail('build.gradle.kts has no targetSdk line: this Tauri version makes a different project, please check scripts/mobile-setup.mjs.');
  if (+m[1] > 36) fs.writeFileSync(gradle, src.replace(m[0], 'targetSdk = 36'));

  const main = find(path.join(app, 'src', 'main', 'java'), 'MainActivity.kt');
  if (!main) fail('MainActivity.kt not found.');
  const pkg = fs.readFileSync(main, 'utf8').match(/^package .+$/m)[0];
  fs.writeFileSync(main, `${pkg}

import android.os.Bundle
import androidx.activity.enableEdgeToEdge
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat

class MainActivity : TauriActivity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    enableEdgeToEdge()
    super.onCreate(savedInstanceState)
    hideBars()
  }

  override fun onWindowFocusChanged(hasFocus: Boolean) {
    super.onWindowFocusChanged(hasFocus)
    if (hasFocus) hideBars()
  }

  /** the whole screen for the game; a swipe from the edge brings the bars back for a moment */
  private fun hideBars() {
    val bars = WindowCompat.getInsetsController(window, window.decorView)
    bars.systemBarsBehavior = WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
    bars.hide(WindowInsetsCompat.Type.systemBars())
  }
}
`);
  console.log(`Android project ready: OpenPlay icons, target API ${Math.min(36, +m[1])}, full screen.`);
} else if (which === 'ios') {
  const set = path.join(tauri, 'gen', 'apple', 'Assets.xcassets', 'AppIcon.appiconset');
  if (!fs.existsSync(set)) fail('Run "npx tauri ios init" first.');
  let n = 0;
  for (const f of fs.readdirSync(path.join(tauri, 'icons', 'ios'))) { fs.copyFileSync(path.join(tauri, 'icons', 'ios', f), path.join(set, f)); n++; }
  console.log(`iOS project ready: ${n} OpenPlay icons.`);
} else fail('Usage: node scripts/mobile-setup.mjs android|ios');
