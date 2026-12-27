import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import {
  WINDOWS_APP_VERSION,
  WINDOWS_INSTALLER_ZIP_NAME,
  WINDOWS_SETUP_BAT_NAME,
  encodeUtf8WithBom,
  generateWindowsInstallerHtml,
  generateOfflineRuntimePs1,
  generateWindowsInstallerServerPs1,
  generateNativeWindowsInstallerPs1,
  generateEmbeddedElectronMainCjs,
  generateEmbeddedElectronPreloadCjs,
  generateSetupBatchScript,
  stripExternalLinksForDesktopHtml,
  createIcoFromPngBytes,
  sanitizeWindowsAppName,
  sanitizeWindowsVersion,
  computeWindowsAppInstanceId,
  computePreferredLoopbackPort,
  getDefaultWindowsInstallPath,
  formatWindowsInstallerZipName,
  formatWindowsSetupBatName,
  formatWindowsExeName,
} from './windowsInstallerBuilder.ts';

test('Windows release artifact names match MotionTools-Windows-x64-Setup.zip, Setup-MotionTools.bat, and MotionTools.exe', () => {
  assert.equal(WINDOWS_INSTALLER_ZIP_NAME, 'MotionTools-Windows-x64-Setup.zip');
  assert.equal(WINDOWS_SETUP_BAT_NAME, 'Setup-MotionTools.bat');
  assert.equal(
    formatWindowsInstallerZipName('MotionTools', WINDOWS_APP_VERSION),
    'MotionTools-Windows-x64-Setup.zip'
  );
  assert.equal(formatWindowsSetupBatName('MotionTools'), 'Setup-MotionTools.bat');
  assert.equal(formatWindowsExeName('MotionTools'), 'MotionTools.exe');
  assert.equal(formatWindowsExeName('SVGA Studio'), 'SVGA-Studio.exe');
});

test('Sanitization & custom naming helpers generate isolated ZIP, BAT, install directory, appId, and port', () => {
  assert.equal(sanitizeWindowsAppName('  My<App>:Pro*  '), 'My App Pro');
  assert.equal(sanitizeWindowsVersion(' 2.0.5 '), '2.0.5');

  assert.equal(
    formatWindowsInstallerZipName('SVGA Studio', '2.1.0'),
    'SVGA-Studio-v2.1.0-Windows-x64-Setup.zip'
  );
  assert.equal(
    formatWindowsInstallerZipName('MotionTools', '1.0.24', 'r2'),
    'MotionTools-v1.0.24-r2-Windows-x64-Setup.zip'
  );
  assert.equal(formatWindowsSetupBatName('SVGA Studio'), 'Setup-SVGA-Studio.bat');
  assert.equal(
    getDefaultWindowsInstallPath('SVGA Studio', '2.1.0', 'r2'),
    'C:\\Users\\%USERNAME%\\AppData\\Local\\Programs\\SVGA Studio-v2.1.0-r2'
  );

  const idV1 = computeWindowsAppInstanceId('MotionTools', '1.0.24');
  const idV2 = computeWindowsAppInstanceId('MotionTools', '1.0.25');
  const idV1Tag = computeWindowsAppInstanceId('MotionTools', '1.0.24', 'b99');
  assert.notEqual(idV1, idV2);
  assert.notEqual(idV1, idV1Tag);

  const portV1 = computePreferredLoopbackPort(idV1);
  const portV2 = computePreferredLoopbackPort(idV2);
  const portV1Tag = computePreferredLoopbackPort(idV1Tag);
  assert.ok(portV1 >= 47821 && portV1 < 48999);
  assert.ok(portV2 >= 47821 && portV2 < 48999);
  assert.notEqual(portV1, portV2);
  assert.notEqual(portV1, portV1Tag);
});

test('encodeUtf8WithBom prepends EF BB BF BOM bytes for Windows PowerShell 5.1 UTF-8 parsing', () => {
  const bytes = encodeUtf8WithBom('Write-Output "مرحباً"');
  assert.equal(bytes[0], 0xef);
  assert.equal(bytes[1], 0xbb);
  assert.equal(bytes[2], 0xbf);
});

test('Native Windows Installer & Desktop Runtime have ZERO dependency on Edge, Chrome, Firefox, or browser URLs', () => {
  const installerPs1 = generateNativeWindowsInstallerPs1({
    brandTitle: 'Ahmed Pro SVGA',
    appName: 'MotionTools',
    version: WINDOWS_APP_VERSION,
  });
  const runtimePs1 = generateOfflineRuntimePs1('MotionTools');
  const mainCjs = generateEmbeddedElectronMainCjs({
    brandTitle: 'Ahmed Pro SVGA',
    appName: 'MotionTools',
    version: WINDOWS_APP_VERSION,
    appId: 'MotionTools-v1-0-24',
  });
  const repoMainCjs = fs.readFileSync(path.resolve(process.cwd(), 'electron/main.cjs'), 'utf-8');

  for (const script of [installerPs1, runtimePs1]) {
    assert.equal(/msedge\.exe/i.test(script), false, 'Must not reference msedge.exe');
    assert.equal(/chrome\.exe/i.test(script), false, 'Must not reference chrome.exe');
    assert.equal(/Find-AppBrowser/i.test(script), false, 'Must not use browser finder');
    assert.equal(/--app=http/i.test(script), false, 'Must not launch browser --app URLs');
    assert.equal(/HttpListener/i.test(script), false, 'Must not spin up browser HTTP server');
    assert.equal(script.includes('Add-Type -AssemblyName System.Net'), false);
    assert.equal(/^\s*\$args\s*=/m.test(script), false);
    assert.equal(script.includes('Add-Type -AssemblyName System.Windows.Forms'), true);
    assert.equal(script.includes('[System.Windows.Forms.MessageBox]::Show'), true);
  }

  // Native WinForms Installer builds a real standalone .exe and registers direct .exe shortcuts + .svga associations
  assert.ok(installerPs1.includes('New-Object System.Windows.Forms.Form'));
  assert.ok(installerPs1.includes("Rename-Item -LiteralPath $rawExe -NewName 'MotionTools.exe'"));
  assert.ok(installerPs1.includes('$smShortcut.TargetPath = $brandedExe'));
  assert.ok(installerPs1.includes('$deskShortcut.TargetPath = $brandedExe'));
  assert.ok(installerPs1.includes("$openCmd = ('\"' + $brandedExe + '\" \"%1\"')"));
  assert.ok(installerPs1.includes('svga-file-icon.ico'));

  // Regression guard: NEVER use Register-ObjectEvent inside WinForms modal loop (causes infinite hang on PowerShell 5.1)
  assert.equal(/Register-ObjectEvent/i.test(installerPs1), false, 'Must never use Register-ObjectEvent (deadlocks WinForms)');
  assert.ok(installerPs1.includes('public class MtNativeSetupWorker'));
  assert.ok(installerPs1.includes('StartDownload'));
  assert.ok(installerPs1.includes('StartExtractZip'));
  assert.ok(installerPs1.includes('StartCopyDirectory'));
  assert.ok(installerPs1.includes('Test-ValidRuntimeDir'));
  assert.ok(installerPs1.includes('Test-ValidZipFile'));
  assert.ok(installerPs1.includes('Download-WithCurlFallback'));
  assert.ok(installerPs1.includes('cdn.npmmirror.com/binaries/electron/'));
  assert.ok(installerPs1.includes('runtime-ready.txt'));
  // Exact C# & PowerShell backslash escaping checks
  assert.ok(installerPs1.includes("Path.GetFullPath(srcDir).TrimEnd('\\\\', '/')"));
  assert.ok(installerPs1.includes("srcFile.Substring(fullSrc.Length).TrimStart('\\\\', '/')"));
  assert.ok(installerPs1.includes("[System.IO.Path]::GetFullPath($srcDir).TrimEnd('\\', '/')"));
  assert.ok(installerPs1.includes('`"$partPath`" `"$url`"'));

  // Both embedded & repo electron/main.cjs use native app:// protocol, block external browser links,
  // and auto-save all exports/downloads directly to Windows Downloads folder (zero Save-As prompt)
  for (const electronCode of [mainCjs, repoMainCjs]) {
    assert.ok(electronCode.includes("protocol.registerSchemesAsPrivileged"));
    assert.ok(electronCode.includes("protocol.handle(APP_SCHEME"));
    assert.ok(electronCode.includes("setWindowOpenHandler(() => ({ action: 'deny' }))"));
    assert.ok(electronCode.includes("will-navigate"));
    assert.ok(electronCode.includes("sess.on('will-download'"));
    assert.ok(electronCode.includes("item.setSavePath(savePath)"));
    assert.ok(electronCode.includes("app.getPath('downloads')"));
    assert.ok(electronCode.includes("desktop-download-update"));
    assert.ok(electronCode.includes("open-downloaded-file"));
    assert.ok(electronCode.includes("show-downloaded-in-folder"));
    assert.ok(electronCode.includes("shell.openPath"));
    assert.ok(electronCode.includes("shell.showItemInFolder"));
    assert.ok(electronCode.includes("handleDesktopVideoLinksRoute"));
    assert.ok(electronCode.includes("configurePersistentDesktopStorage"));
    assert.ok(electronCode.includes("desktopVlPersistentCacheDir"));
    assert.ok(electronCode.includes("/api/video-links/desktop-cache-asset"));
    assert.ok(electronCode.includes("get-cache-stats"));
    assert.ok(electronCode.includes("clear-all-cached-data"));
    assert.ok(electronCode.includes("persistentCacheBytes"));
    assert.ok(electronCode.includes("chromiumCacheBytes"));
    assert.ok(electronCode.includes("desktopGiftFinderCacheDir"));
    assert.ok(electronCode.includes("cache-gift-finder-file"));
    assert.ok(electronCode.includes("cache-gift-finder-file-from-path"));
    assert.ok(electronCode.includes("read-gift-finder-file"));
    assert.ok(electronCode.includes("remove-gift-finder-cache-items"));
    assert.ok(electronCode.includes("get-gift-finder-disk-cache-stats"));
    assert.ok(electronCode.includes("clear-gift-finder-disk-cache"));
    assert.ok(electronCode.includes("cache-uploaded-file"));
    assert.ok(electronCode.includes("read-cached-uploaded-file"));
    assert.ok(electronCode.includes("remove-cached-uploaded-file"));
    assert.ok(electronCode.includes("persistent-storage"));
    assert.ok(electronCode.includes("enable-gpu-rasterization"));
    assert.ok(electronCode.includes("backgroundThrottling: true"));
    assert.ok(electronCode.includes("focus-feature"));
    assert.ok(electronCode.includes("setBackgroundThrottling"));
    assert.ok(electronCode.includes("os.setPriority"));
    assert.ok(electronCode.includes("/api/video-links/chunk"));
    assert.ok(electronCode.includes("/api/video-links/progress"));
    assert.ok(electronCode.includes("/api/video-links/process"));
    assert.ok(electronCode.includes("/api/video-links/gallery/clear"));
    assert.ok(electronCode.includes("/api/video-links/gallery/publish"));
    assert.ok(electronCode.includes("desktopVlContentSignature"));
    assert.ok(electronCode.includes("desktopVlPublishToShipPage"));
    assert.ok(electronCode.includes("DESKTOP_VL_ARCHIVE_EXTS"));
    assert.ok(electronCode.includes("DESKTOP_VL_DIRECT_ASSET_EXTS"));
    assert.ok(electronCode.includes("DESKTOP_VL_MAX_BYTES = Number.MAX_SAFE_INTEGER"));
    assert.ok(electronCode.includes("desktopVlNormalizeBaseUrl"));
    assert.ok(electronCode.includes("desktopVlUploadToRemoteServer"));
    assert.ok(electronCode.includes("desktopVlSeedPersistentAssetCache"));
    assert.ok(electronCode.includes("permanentBaseUrl"));
    assert.ok(electronCode.includes("body.hostMode"));
    assert.ok(electronCode.includes("https.request"));
    assert.ok(electronCode.includes("https://catbox.moe/user/api.php"));
    assert.ok(electronCode.includes("https://pomf2.lain.la/upload.php"));
    assert.ok(electronCode.includes("https://w.buzzheavier.com/"));
    assert.ok(electronCode.includes("https://api.gofile.io/servers"));
    assert.equal(electronCode.includes("حجم الفيديو يتجاوز الحد الأقصى (200 MB)."), false, "Must allow unlimited upload size");
    assert.equal(
      /ipcMain\.handle\(\s*['"]reload-app['"][^}]*clearCache/s.test(electronCode),
      false,
      'reload-app must NOT wipe persistent Chromium cache'
    );
    assert.doesNotThrow(() => new vm.Script(electronCode));
    assert.equal(/showSaveDialog/i.test(electronCode), false, 'Must not prompt user with Save-As dialog');
    assert.equal(/openExternal/i.test(electronCode), false, 'Must never open external browser links');
    assert.equal(/http\.createServer/i.test(electronCode), false, 'Must not rely on HTTP server');
  }

  const repoVdDesktopCjs = fs.readFileSync(
    path.resolve(process.cwd(), 'electron/videoDownloaderDesktop.cjs'),
    'utf-8'
  );
  assert.doesNotThrow(() => new vm.Script(repoVdDesktopCjs));
  assert.ok(repoMainCjs.includes("require('./videoDownloaderDesktop.cjs')"));
  assert.ok(repoMainCjs.includes('handleDesktopVideoDownloaderRoute'));

  for (const vdRuntime of [mainCjs, repoVdDesktopCjs]) {
    assert.ok(vdRuntime.includes('handleDesktopVideoDownloaderRoute'));
    assert.ok(vdRuntime.includes('/api/video-downloader/analyze'));
    assert.ok(vdRuntime.includes('/api/video-downloader/download'));
    assert.ok(vdRuntime.includes('/api/munazzil/analyze'));
    assert.ok(vdRuntime.includes('/api/munazzil/download'));
    assert.ok(vdRuntime.includes('/api/munazzil/pick-folder'));
    assert.ok(vdRuntime.includes('desktopVdValidatePublicUrl'));
    assert.ok(vdRuntime.includes('desktopVdDownloadHls'));
    assert.ok(vdRuntime.includes('desktopVdTryZeroCookieResolver'));
    assert.ok(vdRuntime.includes('pinterest.com'));
    assert.equal(/showSaveDialog/i.test(vdRuntime), false, 'Desktop downloader must not use Save-As dialog');
    assert.equal(/openExternal/i.test(vdRuntime), false, 'Desktop downloader must never open external browser');
    assert.equal(/http\.createServer/i.test(vdRuntime), false, 'Desktop downloader must not spin up HTTP server');
  }

  const videoLinksStudioSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/features/video-links/VideoLinksStudio.tsx'),
    'utf-8'
  );
  assert.equal(
    videoLinksStudioSrc.includes("{!isDesktopApp && processMode !== 'compress-only'"),
    false,
    'Link Hosting Provider options must remain visible in the Windows desktop app'
  );
  assert.equal(
    videoLinksStudioSrc.includes("hostMode: isDesktopApp ? 'auto'"),
    false,
    'Windows desktop app must preserve user-selected hostMode'
  );
  assert.ok(videoLinksStudioSrc.includes("Catbox CDN"));
  assert.ok(videoLinksStudioSrc.includes("خادم التطبيق (/v/)"));

  const motionToolsSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/engine/motionTools.ts'), 'utf-8');
  assert.equal(/showSaveFilePicker/i.test(motionToolsSrc), false, 'Must not force OS save picker on export');

  const preloadCjs = generateEmbeddedElectronPreloadCjs();
  const repoPreloadCjs = fs.readFileSync(path.resolve(process.cwd(), 'electron/preload.cjs'), 'utf-8');
  for (const pre of [preloadCjs, repoPreloadCjs]) {
    assert.ok(pre.includes('browserFree: true'));
    assert.ok(pre.includes('readOpenFile'));
    assert.ok(pre.includes('onDownloadUpdate'));
    assert.ok(pre.includes('openDownloadedFile'));
    assert.ok(pre.includes('showDownloadedInFolder'));
    assert.ok(pre.includes('openDownloadsFolder'));
    assert.ok(pre.includes('getCacheStats'));
    assert.ok(pre.includes('clearAllCachedData'));
    assert.ok(pre.includes('webUtils'));
    assert.ok(pre.includes('getPathForFile'));
    assert.ok(pre.includes('cacheGiftFinderFile'));
    assert.ok(pre.includes('cacheGiftFinderFileFromPath'));
    assert.ok(pre.includes('readGiftFinderFile'));
    assert.ok(pre.includes('clearGiftFinderDiskCache'));
    assert.ok(pre.includes('cacheUploadedFile'));
    assert.ok(pre.includes('readCachedUploadedFile'));
    assert.ok(pre.includes('removeCachedUploadedFile'));
    assert.ok(pre.includes('focusFeature'));
    assert.ok(pre.includes('trimMemoryCache'));
    assert.ok(pre.includes('webFrame'));
  }
});

test('Native Windows Installer isolates appId, exe name, shortcuts, and registry keys per build', () => {
  const customId = computeWindowsAppInstanceId('Studio Pro', '2.4.0', 'vip');
  const runtimePs1 = generateOfflineRuntimePs1({
    appName: 'Studio Pro',
    version: '2.4.0',
    appId: customId,
  });

  assert.ok(runtimePs1.includes(`$expectedAppId = '${customId}'`));
  assert.ok(runtimePs1.includes("'Studio-Pro.exe'"));

  const installerPs1 = generateWindowsInstallerServerPs1({
    brandTitle: 'Royal Brand',
    appName: 'Studio Pro',
    version: '2.4.0',
    appId: customId,
    instanceTag: 'vip',
  });
  assert.ok(installerPs1.includes('Studio Pro-v2.4.0-vip'));
  assert.ok(installerPs1.includes('Studio Pro v2.4.0 (vip).lnk'));
  assert.ok(installerPs1.includes('Studio-Pro.exe'));
  assert.ok(
    installerPs1.includes(`HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\${customId}`)
  );
  assert.ok(installerPs1.includes('Royal Brand · Studio Pro (v2.4.0)'));
});

test('Setup-MotionTools.bat launches native WinForms installer-gui.ps1 in STA mode with Bypass and CRLF endings', () => {
  const bat = generateSetupBatchScript();
  assert.ok(bat.includes('\r\n'));
  assert.ok(bat.includes('-STA -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden'));
  assert.ok(bat.includes('installer\\installer-gui.ps1'));
  assert.ok(bat.includes('MotionTools-Windows-x64-Setup.zip'));

  const customBat = generateSetupBatchScript({
    zipFileName: 'MyApp-v2.0-Windows-x64-Setup.zip',
    batFileName: 'Setup-MyApp.bat',
    appName: 'MyApp',
  });
  assert.ok(customBat.includes('MyApp-v2.0-Windows-x64-Setup.zip'));
  assert.ok(customBat.includes('Setup-MyApp.bat'));
});

test('stripExternalLinksForDesktopHtml strips external font and CDN links cleanly for offline desktop HTML', () => {
  const sample = `<!doctype html><html><head>
    <link rel="preconnect" href="https://fonts.googleapis.com" />
    <link href="https://fonts.googleapis.com/css2?family=Cairo&display=swap" rel="stylesheet" />
    <link rel="icon" href="./favicon.ico" />
    <script src="https://cdnjs.cloudflare.com/ajax/libs/example.js"></script>
    <script src="./mp4-muxer.js"></script>
  </head><body></body></html>`;
  const cleaned = stripExternalLinksForDesktopHtml(sample);
  assert.equal(cleaned.includes('https://fonts.googleapis.com'), false);
  assert.equal(cleaned.includes('https://cdnjs.cloudflare.com'), false);
  assert.equal(cleaned.includes('./favicon.ico'), true);
  assert.equal(cleaned.includes('./mp4-muxer.js'), true);
});

test('installer HTML preview retains Arabic labels and icon link', () => {
  const html = generateWindowsInstallerHtml({
    brandTitle: 'Ahmed Pro SVGA',
    appName: 'MotionTools',
    installDir: 'C:\\Users\\%USERNAME%\\AppData\\Local\\Programs\\MotionTools',
    createDesktopShortcut: true,
    launchAfterInstall: true,
    version: WINDOWS_APP_VERSION,
    hasLogo: true,
    hasIcon: true,
  });
  assert.ok(html.includes('تثبيت التطبيق — Ahmed Pro SVGA · MotionTools (v1.0.24)'));
  assert.ok(html.includes('إضافة اختصار على سطح المكتب'));
  assert.ok(html.includes('تشغيل التطبيق بعد التثبيت'));
  assert.ok(html.includes('./app-icon.ico'));
});

test('createIcoFromPngBytes builds valid ICO header wrapping PNG bytes', () => {
  const dummyPng = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
  const ico = createIcoFromPngBytes(dummyPng);
  assert.equal(ico.length, 22 + dummyPng.length);
  assert.equal(ico[2], 1); // ICO type
  assert.equal(ico[4], 1); // 1 image
});
