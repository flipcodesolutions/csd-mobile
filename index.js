import 'react-native-gesture-handler';
import { AppRegistry } from 'react-native';
import {
  getMessaging,
  setBackgroundMessageHandler,
} from '@react-native-firebase/messaging';
import notifee, { EventType } from '@notifee/react-native';
import App from './App';
import { name as appName } from './app.json';
import { displayLocalNotification } from './src/core/notifications/notificationService';

try {
  setBackgroundMessageHandler(getMessaging(), async remoteMessage => {
    console.log('[FCM BACKGROUND PUSH]', JSON.stringify(remoteMessage));
    if (!remoteMessage?.notification) {
      await displayLocalNotification(remoteMessage);
    }
  });
} catch {
  // Native Firebase module unavailable until Android/iOS rebuild
}

try {
  notifee.onBackgroundEvent(async ({ type }) => {
    if (type === EventType.PRESS) {
      // App launch tap is handled in App.tsx
    }
  });
} catch {
  // Native Notifee module unavailable until Android/iOS rebuild
}

AppRegistry.registerComponent(appName, () => App);
