import * as Notifications from 'expo-notifications';
import Constants from 'expo-constants';
import { Platform } from 'react-native';
import { registerPush } from './api';

Notifications.setNotificationHandler({ handleNotification: async () => ({ shouldShowAlert: true, shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }) });

// Registers this phone with the proxy, which watches the wallet and pushes when a poisoning or scam transfer arrives.
export async function enableAlerts(address: string) {
  if (Platform.OS === 'android') await Notifications.setNotificationChannelAsync('default', { name: 'Vouch alerts', importance: Notifications.AndroidImportance.HIGH });
  const { status } = await Notifications.requestPermissionsAsync();
  if (status !== 'granted') throw new Error('Notifications are off for Vouch.');
  const projectId = (Constants.expoConfig?.extra as any)?.eas?.projectId ?? (Constants as any).easConfig?.projectId;
  const { data } = await Notifications.getExpoPushTokenAsync({ projectId });
  await registerPush(address, data);
}
