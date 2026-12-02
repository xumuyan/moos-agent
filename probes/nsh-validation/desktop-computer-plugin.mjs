import { mkdir, writeFile, copyFile, chmod } from 'node:fs/promises';
import { join, resolve } from 'node:path';

export const computerPluginRelative = 'Contents/Helpers/MuMa Computer Use.app/Contents/MacOS/muma-computer-use';
/** Build-only: no launch, permission request, signing-key access or user data. */
export async function packageComputerPlugin({ app, run, icon, source = resolve('apps/electron/computer-use-helper.swift'), identity = process.env.MOOS_SIGN_IDENTITY ?? '-' }) {
  const bundle = join(app, 'Contents/Helpers/MuMa Computer Use.app'), contents = join(bundle, 'Contents');
  await mkdir(join(contents, 'MacOS'), { recursive: true }); await mkdir(join(contents, 'Resources'), { recursive: true });
  const binary = join(contents, 'MacOS/muma-computer-use');
  run('/usr/bin/xcrun', ['swiftc', '-swift-version', '5', '-Osize', '-parse-as-library', '-target', 'arm64-apple-macos14', '-framework', 'AppKit', '-framework', 'ScreenCaptureKit', '-framework', 'ApplicationServices', source, '-o', binary]);
  await chmod(binary, 0o755); await copyFile(icon, join(contents, 'Resources/moos.icns'));
  await writeFile(join(contents, 'Info.plist'), `<?xml version="1.0" encoding="UTF-8"?><!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd"><plist version="1.0"><dict>
<key>CFBundleIdentifier</key><string>dev.muma.computer-use</string><key>CFBundleName</key><string>沐码 Computer Use</string><key>CFBundleDisplayName</key><string>沐码 Computer Use</string>
<key>CFBundleExecutable</key><string>muma-computer-use</string><key>CFBundlePackageType</key><string>APPL</string><key>CFBundleIconFile</key><string>moos.icns</string>
<key>CFBundleVersion</key><string>1</string><key>CFBundleShortVersionString</key><string>0.1.0</string><key>LSMinimumSystemVersion</key><string>14.0</string><key>LSUIElement</key><true/><key>NSHighResolutionCapable</key><true/>
</dict></plist>`, { mode: 0o644 });
  run('/usr/bin/codesign', ['--force', '--sign', identity, bundle]);
  run('/usr/bin/codesign', ['--verify', '--deep', '--strict', bundle]);
  return { bundle, binary, identifier: 'dev.muma.computer-use', backgroundOnly: true, installed: false };
}
