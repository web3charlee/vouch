import * as Notifications from 'expo-notifications';
import Constants from 'expo-constants';
import { Platform } from 'react-native';
import { activity, registerPush } from './api';

Notifications.setNotificationHandler({ handleNotification: async () => ({ shouldShowAlert: true, shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }) });

let timer: any = null;
// Tries real push through the proxy. Without Firebase set up, falls back to watching while the app is open.
export async function enableAlerts(address: string): Promise<'push' | 'local'> {
  const { status } = await Notifications.requestPermissionsAsync();
  if (status !== 'granted') throw new Error('Notifications are off for Vouch.');
  if (Platform.OS === 'android') await Notifications.setNotificationChannelAsync('default', { name: 'Vouch alerts', importance: Notifications.AndroidImportance.HIGH });
  try {
    const projectId = (Constants.expoConfig?.extra as any)?.eas?.projectId ?? (Constants as any).easConfig?.projectId;
    const { data } = await Notifications.getExpoPushTokenAsync({ projectId });
    await registerPush(address, data);
    return 'push';
  } catch {
    clearInterval(timer);
    let seen: Set<string> | null = null;
    const tick = async () => {
      try {
        const { items } = await activity(address, 10);
        if (seen) for (const x of items) if (x.flag && !seen.has(x.sig)) await Notifications.scheduleNotificationAsync({ content: { title: 'Vouch alert', body: x.flag }, trigger: null });
        seen = new Set(items.map((x: any) => x.sig));
      } catch {}
    };
    await tick();
    timer = setInterval(tick, 60000);
    return 'local';
  }
}
