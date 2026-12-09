import { AppRegistry } from 'react-native';
import { RNAndroidNotificationListenerHeadlessJsName } from 'react-native-android-notification-listener';
import { registerRootComponent } from 'expo';
import App from './App';
import { handleNotification } from './bleNav';

AppRegistry.registerHeadlessTask(
  RNAndroidNotificationListenerHeadlessJsName,
  () => handleNotification
);

registerRootComponent(App);