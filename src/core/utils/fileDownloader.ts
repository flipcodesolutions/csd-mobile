import { NativeModules, PermissionsAndroid, Platform } from 'react-native';
import ReactNativeBlobUtil from 'react-native-blob-util';

export interface DownloadFileOptions {
  url: string;
  fileName: string;
  mimeType?: string;
  headers?: Record<string, string>;
  openAfterDownload?: boolean;
  description?: string;
}

export interface SaveTextFileOptions {
  content: string;
  fileName: string;
  mimeType?: string;
  description?: string;
  openAfterDownload?: boolean;
}

const sanitizeFileName = (name: string): string => {
  return String(name || 'document')
    .replace(/[/\\?%*:|"<>]/g, '_')
    .replace(/\s+/g, '_');
};

async function ensureLegacyAndroidPermission(): Promise<boolean> {
  if (Platform.OS !== 'android') return true;
  if (Number(Platform.Version) >= 29) return true;
  try {
    const granted = await PermissionsAndroid.request(
      PermissionsAndroid.PERMISSIONS.WRITE_EXTERNAL_STORAGE,
      {
        title: 'Storage Permission Required',
        message: 'Allow storage access to save downloaded files to your Downloads folder.',
        buttonPositive: 'Allow',
        buttonNegative: 'Cancel',
      },
    );
    return granted === PermissionsAndroid.RESULTS.GRANTED;
  } catch {
    return false;
  }
}

async function ensureNotificationPermission(): Promise<void> {
  if (Platform.OS !== 'android' || Number(Platform.Version) < 33) return;
  try {
    await PermissionsAndroid.request(
      PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS,
    );
  } catch {}
}

/**
 * Downloads an authenticated file from a remote URL.
 * On Android, uses native DownloadManager so a clickable system notification
 * appears in the status bar and saves directly to Downloads/.
 */
export async function downloadAndSaveFile({
  url,
  fileName,
  mimeType = 'application/pdf',
  headers = {},
  openAfterDownload = false,
  description = 'Tap to open downloaded file',
}: DownloadFileOptions): Promise<string> {
  const safeName = sanitizeFileName(fileName);
  const ext = safeName.includes('.') ? safeName.split('.').pop() || 'pdf' : 'pdf';

  const hasPerm = await ensureLegacyAndroidPermission();
  if (!hasPerm) {
    throw new Error('Storage permission denied.');
  }

  const { dirs } = ReactNativeBlobUtil.fs;

  if (Platform.OS === 'android') {
    const destPath = `${dirs.DownloadDir}/${safeName}`;
    const res = await ReactNativeBlobUtil.config({
      fileCache: true,
      addAndroidDownloads: {
        useDownloadManager: true,
        notification: true,
        title: safeName,
        description,
        mime: mimeType,
        mediaScannable: true,
        path: destPath,
      },
    }).fetch('GET', url, headers);

    const savedPath = res.path() || destPath;
    if (openAfterDownload) {
      try {
        await ReactNativeBlobUtil.android.actionViewIntent(savedPath, mimeType);
      } catch {}
    }
    return savedPath;
  }

  // iOS
  const res = await ReactNativeBlobUtil.config({
    fileCache: true,
    appendExt: ext,
  }).fetch('GET', url, headers);

  const status = res.info()?.status;
  const cachedPath = res.path();
  if (status && (status < 200 || status >= 300)) {
    try {
      await ReactNativeBlobUtil.fs.unlink(cachedPath);
    } catch {}
    throw new Error(`Download failed with server status ${status}`);
  }

  const iosDir = `${dirs.DocumentDir}/CSD`;
  if (!(await ReactNativeBlobUtil.fs.isDir(iosDir))) {
    await ReactNativeBlobUtil.fs.mkdir(iosDir);
  }
  const iosPath = `${iosDir}/${safeName}`;
  if (await ReactNativeBlobUtil.fs.exists(iosPath)) {
    await ReactNativeBlobUtil.fs.unlink(iosPath);
  }
  await ReactNativeBlobUtil.fs.cp(cachedPath, iosPath);
  try {
    await ReactNativeBlobUtil.fs.unlink(cachedPath);
  } catch {}

  if (openAfterDownload) {
    try {
      await ReactNativeBlobUtil.ios.openDocument(iosPath);
    } catch {}
  }

  return iosPath;
}

export async function openDownloadedFile(fileName: string, mimeType = 'application/pdf'): Promise<void> {
  const safeName = sanitizeFileName(fileName);
  const { dirs } = ReactNativeBlobUtil.fs;
  if (Platform.OS === 'android') {
    const cachePath = `${dirs.CacheDir}/${safeName}`;
    if (await ReactNativeBlobUtil.fs.exists(cachePath)) {
      await ReactNativeBlobUtil.android.actionViewIntent(cachePath, mimeType);
      return;
    }
    const publicPath = `${dirs.DownloadDir}/CSD/${safeName}`;
    await ReactNativeBlobUtil.android.actionViewIntent(publicPath, mimeType);
    return;
  }
  const iosPath = `${dirs.DocumentDir}/CSD/${safeName}`;
  await ReactNativeBlobUtil.ios.openDocument(iosPath);
}

/**
 * Saves an existing local file (e.g. generated PDF) to Downloads/CSD (Android)
 * or Documents/CSD (iOS) and shows a clickable system download notification.
 */
export async function saveLocalFileAndNotify(
  sourcePath: string,
  fileName: string,
  mimeType = 'application/pdf',
  description = 'Tap to open downloaded file',
): Promise<string> {
  const safeName = sanitizeFileName(fileName);
  const hasPerm = await ensureLegacyAndroidPermission();
  if (!hasPerm) {
    throw new Error('Storage permission denied.');
  }

  const { dirs } = ReactNativeBlobUtil.fs;
  const cleanSource = sourcePath.replace(/^file:\/\//, '');

  if (Platform.OS === 'android') {
    const downloadDir = `${dirs.DownloadDir}/CSD`;
    const publicPath = `${downloadDir}/${safeName}`;
    let savedResult = publicPath;

    if (Number(Platform.Version) >= 29) {
      try {
        const mediaUri = await ReactNativeBlobUtil.MediaCollection.copyToMediaStore(
          {
            name: safeName,
            parentFolder: 'CSD',
            mimeType,
          },
          'Download',
          cleanSource,
        );
        savedResult = mediaUri || publicPath;
      } catch {
        if (!(await ReactNativeBlobUtil.fs.isDir(downloadDir))) {
          await ReactNativeBlobUtil.fs.mkdir(downloadDir);
        }
        if (await ReactNativeBlobUtil.fs.exists(publicPath)) {
          await ReactNativeBlobUtil.fs.unlink(publicPath);
        }
        await ReactNativeBlobUtil.fs.cp(cleanSource, publicPath);
        savedResult = publicPath;
      }
    } else {
      if (!(await ReactNativeBlobUtil.fs.isDir(downloadDir))) {
        await ReactNativeBlobUtil.fs.mkdir(downloadDir);
      }
      if (await ReactNativeBlobUtil.fs.exists(publicPath)) {
        await ReactNativeBlobUtil.fs.unlink(publicPath);
      }
      await ReactNativeBlobUtil.fs.cp(cleanSource, publicPath);
      savedResult = publicPath;
    }

    try {
      await ReactNativeBlobUtil.fs.scanFile([{ path: publicPath, mime: mimeType }]);
    } catch {}

    await ensureNotificationPermission();

    let notified = false;
    try {
      if (NativeModules.DownloadNotification?.showDownloadNotification) {
        await NativeModules.DownloadNotification.showDownloadNotification(
          safeName,
          savedResult || cleanSource,
          mimeType,
        );
        notified = true;
      }
    } catch {}

    if (!notified) {
      try {
        await ReactNativeBlobUtil.android.addCompleteDownload({
          title: safeName,
          description,
          mime: mimeType,
          path: publicPath,
          showNotification: true,
        });
      } catch {}
    }

    return savedResult;
  }

  const iosDir = `${dirs.DocumentDir}/CSD`;
  if (!(await ReactNativeBlobUtil.fs.isDir(iosDir))) {
    await ReactNativeBlobUtil.fs.mkdir(iosDir);
  }
  const iosPath = `${iosDir}/${safeName}`;
  if (await ReactNativeBlobUtil.fs.exists(iosPath)) {
    await ReactNativeBlobUtil.fs.unlink(iosPath);
  }
  await ReactNativeBlobUtil.fs.cp(cleanSource, iosPath);
  return iosPath;
}

/**
 * Saves locally generated PDF/text content to Downloads/CSD (Android) or
 * Documents/CSD (iOS), attaches a system download notification, and opens it.
 */
export async function saveTextFileAndNotify({
  content,
  fileName,
  mimeType = 'application/pdf',
  description = 'Tap to open downloaded file',
  openAfterDownload = false,
}: SaveTextFileOptions): Promise<string> {
  const safeName = sanitizeFileName(fileName);
  const hasPerm = await ensureLegacyAndroidPermission();
  if (!hasPerm) {
    throw new Error('Storage permission denied.');
  }

  const { dirs } = ReactNativeBlobUtil.fs;

  if (Platform.OS === 'android') {
    const cachePath = `${dirs.CacheDir}/${safeName}`;
    await ReactNativeBlobUtil.fs.writeFile(cachePath, content, 'utf8');

    const downloadDir = `${dirs.DownloadDir}/CSD`;
    const publicPath = `${downloadDir}/${safeName}`;
    let savedResult = publicPath;

    if (Number(Platform.Version) >= 29) {
      try {
        const mediaUri = await ReactNativeBlobUtil.MediaCollection.copyToMediaStore(
          {
            name: safeName,
            parentFolder: 'CSD',
            mimeType,
          },
          'Download',
          cachePath,
        );
        savedResult = mediaUri || publicPath;
      } catch {
        try {
          if (!(await ReactNativeBlobUtil.fs.isDir(downloadDir))) {
            await ReactNativeBlobUtil.fs.mkdir(downloadDir);
          }
          await ReactNativeBlobUtil.fs.cp(cachePath, publicPath);
          savedResult = publicPath;
        } catch {}
      }
    } else {
      if (!(await ReactNativeBlobUtil.fs.isDir(downloadDir))) {
        await ReactNativeBlobUtil.fs.mkdir(downloadDir);
      }
      if (await ReactNativeBlobUtil.fs.exists(publicPath)) {
        await ReactNativeBlobUtil.fs.unlink(publicPath);
      }
      await ReactNativeBlobUtil.fs.cp(cachePath, publicPath);
      savedResult = publicPath;
    }

    try {
      await ReactNativeBlobUtil.fs.scanFile([{ path: publicPath, mime: mimeType }]);
    } catch {}

    await ensureNotificationPermission();

    // Show clickable system download notification via native DownloadNotification module
    let notified = false;
    try {
      if (NativeModules.DownloadNotification?.showDownloadNotification) {
        await NativeModules.DownloadNotification.showDownloadNotification(
          safeName,
          savedResult || cachePath,
          mimeType,
        );
        notified = true;
      }
    } catch {}

    if (!notified) {
      try {
        await ReactNativeBlobUtil.android.addCompleteDownload({
          title: safeName,
          description,
          mime: mimeType,
          path: publicPath,
          showNotification: true,
        });
      } catch {}
    }

    if (openAfterDownload) {
      try {
        await ReactNativeBlobUtil.android.actionViewIntent(cachePath, mimeType);
      } catch {}
    }

    return savedResult;
  }

  // iOS
  const iosDir = `${dirs.DocumentDir}/CSD`;
  if (!(await ReactNativeBlobUtil.fs.isDir(iosDir))) {
    await ReactNativeBlobUtil.fs.mkdir(iosDir);
  }
  const iosPath = `${iosDir}/${safeName}`;
  await ReactNativeBlobUtil.fs.writeFile(iosPath, content, 'utf8');
  if (openAfterDownload) {
    try {
      await ReactNativeBlobUtil.ios.openDocument(iosPath);
    } catch {}
  }
  return iosPath;
}
