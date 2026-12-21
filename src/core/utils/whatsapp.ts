import { Alert, Linking, NativeModules, Platform } from 'react-native';

interface InstalledWhatsAppApp {
  packageName: string;
  label: string;
}

const WhatsAppHelper = NativeModules.WhatsAppHelper as
  | {
      getInstalledApps: () => Promise<InstalledWhatsAppApp[]>;
      openChat: (packageName: string, url: string) => Promise<boolean>;
    }
  | undefined;

export const formatWhatsAppPhone = (phone: string): string => {
  const cleanPhone = String(phone || '').replace(/\D/g, '');
  if (!cleanPhone) return '';
  if (cleanPhone.length === 10) return `91${cleanPhone}`;
  if (cleanPhone.startsWith('91') && cleanPhone.length === 12) return cleanPhone;
  return cleanPhone;
};

const openFallbackUrl = (phoneWithCountry: string, text?: string) => {
  const query = text ? `?text=${encodeURIComponent(text)}` : '';
  const nativeUrl = `whatsapp://send?phone=${phoneWithCountry}${
    text ? `&text=${encodeURIComponent(text)}` : ''
  }`;
  const webUrl = `https://wa.me/${phoneWithCountry}${query}`;

  Linking.canOpenURL(nativeUrl)
    .then(supported => {
      if (supported) {
        return Linking.openURL(nativeUrl);
      }
      return Linking.openURL(webUrl);
    })
    .catch(() => {
      Linking.openURL(webUrl).catch(() => {});
    });
};

/**
 * Opens WhatsApp for the given phone number.
 * On Android, checks which WhatsApp apps are installed (WhatsApp / WhatsApp Business):
 * - 1 installed: opens directly in that app
 * - 2+ installed: prompts the user to pick which WhatsApp app to open
 * - 0 installed: falls back to wa.me web link
 */
export const openWhatsAppChat = async (
  phone: string,
  text?: string,
): Promise<void> => {
  const phoneWithCountry = formatWhatsAppPhone(phone);
  if (!phoneWithCountry) return;

  if (Platform.OS === 'android' && WhatsAppHelper?.getInstalledApps) {
    try {
      const apps = await WhatsAppHelper.getInstalledApps();
      const targetUrl = `whatsapp://send?phone=${phoneWithCountry}${
        text ? `&text=${encodeURIComponent(text)}` : ''
      }`;

      if (Array.isArray(apps) && apps.length === 1) {
        await WhatsAppHelper.openChat(apps[0].packageName, targetUrl);
        return;
      }

      if (Array.isArray(apps) && apps.length > 1) {
        Alert.alert(
          'Open WhatsApp',
          'Choose which WhatsApp app to open:',
          [
            ...apps.map(app => ({
              text: app.label,
              onPress: () => {
                WhatsAppHelper.openChat(app.packageName, targetUrl).catch(() => {
                  openFallbackUrl(phoneWithCountry, text);
                });
              },
            })),
            { text: 'Cancel', style: 'cancel' },
          ],
          { cancelable: true },
        );
        return;
      }
    } catch {
      // Fall through to standard URL handling
    }
  }

  openFallbackUrl(phoneWithCountry, text);
};
