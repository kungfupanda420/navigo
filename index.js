import { registerRootComponent } from 'expo';
import { AppRegistry } from 'react-native';
import { RNAndroidNotificationListenerHeadlessJsName } from 'react-native-android-notification-listener';
import App from './App';
import { handleNotification } from './bleNav';

AppRegistry.registerHeadlessTask(
  RNAndroidNotificationListenerHeadlessJsName,
  () => async (data) => {
    try {
      await handleNotification(data);
    } catch (e) {
      console.log('headless err', e);
    }
  }
);

registerRootComponent(App);