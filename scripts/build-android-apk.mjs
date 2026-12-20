import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { spawnSync } from 'child_process';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);
const {
  AndroidSdkTools,
  BUILD_TOOLS_VERSION,
  Config,
  ConsoleLog,
  GradleWrapper,
  JarSigner,
  JdkHelper,
  KeyTool,
  TwaGenerator,
  TwaManifest,
} = require('@bubblewrap/core');
const { loadOrCreateConfig } = require('@bubblewrap/cli/dist/lib/config');
const { InquirerPrompt } = require('@bubblewrap/cli/dist/lib/Prompt');

const ROOT_DIR = process.cwd();
const ANDROID_DIR = path.join(ROOT_DIR, 'android');
const TWA_MANIFEST_PATH = path.join(ANDROID_DIR, 'twa-manifest.json');
const KEYSTORE_PATH = path.join(ANDROID_DIR, 'pssmx-expols-release.keystore');
const CREDENTIALS_PATH = path.join(ANDROID_DIR, 'keystore-credentials.txt');
const ASSETLINKS_PATH = path.join(ROOT_DIR, 'public', '.well-known', 'assetlinks.json');

const APP_CONFIG = {
  packageId: 'ng.com.expols.app',
  host: 'expols.com.ng',
  name: 'PSSMx Expols',
  launcherName: 'PSSMx Expols',
  keyAlias: 'pssmx_expols',
  themeColor: '#0F2342',
  backgroundColor: '#0F2342',
  navigationColor: '#0F2342',
  navigationDividerColor: '#0F2342',
  startUrl: '/',
  iconUrl: 'https://expols.com.ng/icons/icon-512x512.png',
  maskableIconUrl: 'https://expols.com.ng/icons/icon-512x512.png',
  webManifestUrl: 'https://expols.com.ng/manifest.webmanifest',
  fullScopeUrl: 'https://expols.com.ng/',
};

class AutoConfirmPrompt extends InquirerPrompt {
  async printMessage(message) {
    console.log(message);
  }
  async promptConfirm(message) {
    console.log(`[auto-yes] ${message}`);
    return true;
  }
}

function findSdkManager(sdkRoot) {
  const ext = process.platform === 'win32' ? '.bat' : '';
  const candidates = [
    path.join(sdkRoot, 'cmdline-tools', 'latest', 'bin', `sdkmanager${ext}`),
    path.join(sdkRoot, 'cmdline-tools', 'bin', `sdkmanager${ext}`),
    path.join(sdkRoot, 'tools', 'bin', `sdkmanager${ext}`),
    path.join(sdkRoot, 'bin', `sdkmanager${ext}`),
  ];
  return candidates.find((p) => fs.existsSync(p)) || null;
}

function runSdkManager(sdkManagerPath, args, env) {
  const yesInput = 'y\n'.repeat(40);
  const res = spawnSync(sdkManagerPath, args, {
    env,
    input: yesInput,
    encoding: 'utf8',
    shell: process.platform === 'win32',
    stdio: ['pipe', 'inherit', 'inherit'],
  });
  if (res.status !== 0) {
    throw new Error(`sdkmanager exited with status ${res.status}`);
  }
}

function loadOrGenerateCredentials() {
  if (process.env.ANDROID_KEYSTORE_PASSWORD && process.env.ANDROID_KEY_PASSWORD) {
    return {
      keystorePassword: process.env.ANDROID_KEYSTORE_PASSWORD,
      keyPassword: process.env.ANDROID_KEY_PASSWORD,
      source: 'env',
    };
  }

  if (fs.existsSync(CREDENTIALS_PATH)) {
    const raw = fs.readFileSync(CREDENTIALS_PATH, 'utf8');
    const ksMatch = raw.match(/^KEYSTORE_PASSWORD=(.+)$/m);
    const keyMatch = raw.match(/^KEY_PASSWORD=(.+)$/m);
    if (ksMatch && keyMatch) {
      return {
        keystorePassword: ksMatch[1].trim(),
        keyPassword: keyMatch[1].trim(),
        source: 'file',
      };
    }
  }

  const keystorePassword = crypto.randomBytes(18).toString('base64url');
  const keyPassword = crypto.randomBytes(18).toString('base64url');
  fs.mkdirSync(ANDROID_DIR, { recursive: true });
  fs.writeFileSync(
    CREDENTIALS_PATH,
    [
      '# PSSMx Expols Android Release Keystore Credentials (GITIGNORED — BACK UP SAFELY!)',
      `KEYSTORE_FILE=${KEYSTORE_PATH}`,
      `KEY_ALIAS=${APP_CONFIG.keyAlias}`,
      `KEYSTORE_PASSWORD=${keystorePassword}`,
      `KEY_PASSWORD=${keyPassword}`,
      '',
    ].join('\n'),
    { encoding: 'utf8', mode: 0o600 }
  );
  return { keystorePassword, keyPassword, source: 'generated' };
}

async function resolveBubblewrapConfig(log) {
  const envJdk = process.env.JAVA_HOME;
  const envSdk = process.env.ANDROID_HOME || process.env.ANDROID_SDK_ROOT;
  if (envJdk && envSdk && fs.existsSync(envJdk) && fs.existsSync(envSdk)) {
    console.log(`Using pre-installed JDK (${envJdk}) and Android SDK (${envSdk}).`);
    return new Config(envJdk, envSdk);
  }
  const prompt = new AutoConfirmPrompt();
  return loadOrCreateConfig(log, prompt);
}

function writeAssetLinks(sha256Fingerprint) {
  fs.mkdirSync(path.dirname(ASSETLINKS_PATH), { recursive: true });
  const existing = fs.existsSync(ASSETLINKS_PATH)
    ? JSON.parse(fs.readFileSync(ASSETLINKS_PATH, 'utf8').replace(/^\uFEFF/, ''))
    : [];
  const existingFps = Array.isArray(existing)
    ? existing
        .filter((e) => e?.target?.package_name === APP_CONFIG.packageId)
        .flatMap((e) => e?.target?.sha256_cert_fingerprints || [])
    : [];
  const fingerprints = [...new Set([sha256Fingerprint, ...existingFps])];

  const payload = [
    {
      relation: ['delegate_permission/common.handle_all_urls'],
      target: {
        namespace: 'android_app',
        package_name: APP_CONFIG.packageId,
        sha256_cert_fingerprints: fingerprints,
      },
    },
  ];
  fs.writeFileSync(ASSETLINKS_PATH, `${JSON.stringify(payload, null, 2)}\n`, 'utf8');
  return fingerprints;
}

async function main() {
  const fingerprintOnly = process.argv.includes('--fingerprint-only');
  const log = new ConsoleLog('pssmx-android');

  fs.mkdirSync(ANDROID_DIR, { recursive: true });

  console.log('=== Step 1: Checking / Installing JDK 17 & Android SDK ===');
  const config = await resolveBubblewrapConfig(log);
  const jdkHelper = new JdkHelper(process, config);
  const androidSdkTools = await AndroidSdkTools.create(process, config, jdkHelper, log);

  console.log('=== Step 2: Ensuring Android Release Signing Keystore ===');
  const keyTool = new KeyTool(jdkHelper, log);
  const creds = loadOrGenerateCredentials();

  if (!fs.existsSync(KEYSTORE_PATH)) {
    console.log(`Creating new release signing keystore at ${KEYSTORE_PATH}...`);
    await keyTool.createSigningKey(
      {
        path: KEYSTORE_PATH,
        alias: APP_CONFIG.keyAlias,
        password: creds.keystorePassword,
        keypassword: creds.keyPassword,
        fullName: 'PSSMx Expols Secretariat',
        organizationalUnit: '2014 Alumni Set',
        organization: 'Police Secondary School Minna Alumni',
        country: 'NG',
      },
      false
    );
  }

  const keyInfo = await keyTool.keyInfo({
    path: KEYSTORE_PATH,
    alias: APP_CONFIG.keyAlias,
    password: creds.keystorePassword,
    keypassword: creds.keyPassword,
  });

  const sha256 = keyInfo.fingerprints.get('SHA256') || keyInfo.fingerprints.get('SHA-256');
  if (!sha256) {
    throw new Error('Could not extract SHA-256 fingerprint from signing keystore.');
  }
  console.log(`Release Keystore SHA-256: ${sha256}`);

  const allFingerprints = writeAssetLinks(sha256);
  console.log(`Updated ${ASSETLINKS_PATH} with ${allFingerprints.length} fingerprint(s).`);

  if (fingerprintOnly) {
    console.log('Fingerprint sync complete.');
    return;
  }

  console.log('=== Step 3: Installing Android Build Tools & Accepting Licenses ===');
  const sdkRoot = androidSdkTools.getAndroidHome();
  const sdkManager = findSdkManager(sdkRoot);
  if (sdkManager) {
    const sdkEnv = androidSdkTools.getEnv();
    runSdkManager(sdkManager, ['--licenses', `--sdk_root=${sdkRoot}`], sdkEnv);
    if (!(await androidSdkTools.checkBuildTools())) {
      runSdkManager(
        sdkManager,
        ['--install', `build-tools;${BUILD_TOOLS_VERSION}`, `--sdk_root=${sdkRoot}`],
        sdkEnv
      );
    }
  } else if (!(await androidSdkTools.checkBuildTools())) {
    await androidSdkTools.installBuildTools();
  }

  console.log('=== Step 4: Generating TWA Android Gradle Project ===');
  const twaManifestJson = {
    packageId: APP_CONFIG.packageId,
    host: APP_CONFIG.host,
    name: APP_CONFIG.name,
    launcherName: APP_CONFIG.launcherName,
    display: 'standalone',
    themeColor: APP_CONFIG.themeColor,
    themeColorDark: APP_CONFIG.themeColor,
    navigationColor: APP_CONFIG.navigationColor,
    navigationColorDark: APP_CONFIG.navigationColor,
    navigationDividerColor: APP_CONFIG.navigationDividerColor,
    navigationDividerColorDark: APP_CONFIG.navigationDividerColor,
    backgroundColor: APP_CONFIG.backgroundColor,
    enableNotifications: true,
    startUrl: APP_CONFIG.startUrl,
    iconUrl: APP_CONFIG.iconUrl,
    maskableIconUrl: APP_CONFIG.maskableIconUrl,
    splashScreenFadeOutDuration: 300,
    signingKey: {
      path: './pssmx-expols-release.keystore',
      alias: APP_CONFIG.keyAlias,
    },
    appVersionCode: Number(process.env.ANDROID_VERSION_CODE || 1),
    appVersion: process.env.ANDROID_VERSION_NAME || '1.0.0',
    shortcuts: [],
    generatorApp: 'bubblewrap-cli',
    webManifestUrl: APP_CONFIG.webManifestUrl,
    fallbackType: 'customtabs',
    features: {},
    alphaDependencies: { enabled: false },
    enableSiteSettingsShortcut: true,
    isChromeOSOnly: false,
    isMetaQuest: false,
    fullScopeUrl: APP_CONFIG.fullScopeUrl,
    minSdkVersion: 23,
    orientation: 'portrait-primary',
    fingerprints: [{ name: 'release', value: sha256 }],
    additionalTrustedOrigins: ['https://www.expols.com.ng'],
    retainedBundles: [],
  };

  const twaManifest = new TwaManifest(twaManifestJson);
  const validationError = twaManifest.validate();
  if (validationError) {
    throw new Error(`Invalid TWA manifest: ${validationError}`);
  }
  await twaManifest.saveToFile(TWA_MANIFEST_PATH);

  const generator = new TwaGenerator();
  await generator.createTwaProject(ANDROID_DIR, twaManifest, log);

  console.log('=== Step 5: Compiling Release APK & Google Play AAB ===');
  const gradleWrapper = new GradleWrapper(process, androidSdkTools, ANDROID_DIR);
  await gradleWrapper.assembleRelease();
  await gradleWrapper.bundleRelease();

  const unsignedApk = path.join(
    ANDROID_DIR,
    'app',
    'build',
    'outputs',
    'apk',
    'release',
    'app-release-unsigned.apk'
  );
  const alignedApk = path.join(ANDROID_DIR, 'app-release-unsigned-aligned.apk');
  const signedApk = path.join(ANDROID_DIR, 'pssmx-expols-release.apk');

  const unsignedAab = path.join(
    ANDROID_DIR,
    'app',
    'build',
    'outputs',
    'bundle',
    'release',
    'app-release.aab'
  );
  const signedAab = path.join(ANDROID_DIR, 'pssmx-expols-release.aab');

  console.log('=== Step 6: Aligning & Signing APK and AAB ===');
  await androidSdkTools.zipalign(unsignedApk, alignedApk);
  await androidSdkTools.apksigner(
    KEYSTORE_PATH,
    creds.keystorePassword,
    APP_CONFIG.keyAlias,
    creds.keyPassword,
    alignedApk,
    signedApk
  );

  const jarSigner = new JarSigner(jdkHelper);
  await jarSigner.sign(
    { path: KEYSTORE_PATH, alias: APP_CONFIG.keyAlias },
    creds.keystorePassword,
    creds.keyPassword,
    unsignedAab,
    signedAab
  );

  // Clean temporary aligned unsigned APK
  if (fs.existsSync(alignedApk)) {
    fs.unlinkSync(alignedApk);
  }

  const apkSizeMB = (fs.statSync(signedApk).size / (1024 * 1024)).toFixed(2);
  const aabSizeMB = (fs.statSync(signedAab).size / (1024 * 1024)).toFixed(2);

  console.log('\n==========================================');
  console.log('ANDROID BUILD COMPLETE!');
  console.log(`Signed APK : ${signedApk} (${apkSizeMB} MB)`);
  console.log(`Signed AAB : ${signedAab} (${aabSizeMB} MB)`);
  console.log(`Package ID : ${APP_CONFIG.packageId}`);
  console.log(`SHA-256    : ${sha256}`);
  console.log(`AssetLinks : ${ASSETLINKS_PATH}`);
  console.log('==========================================\n');
}

main().catch((err) => {
  console.error('Android build failed:', err?.message || 'Unexpected error');
  process.exit(1);
});
