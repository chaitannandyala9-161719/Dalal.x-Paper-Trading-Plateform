export type MobileChannel = 'sms' | 'whatsapp';

export interface MobileMessagingStatus {
  smsConfigured: boolean;
  whatsappConfigured: boolean;
  smsProvider: 'twilio' | 'msg91' | null;
  whatsappProvider: 'twilio' | null;
  note: string;
}

export interface MobileSendResult {
  sent: boolean;
  provider: string | null;
  error?: string;
}

function getTwilioConfig() {
  const sid = (process.env['TWILIO_ACCOUNT_SID'] || '').trim();
  const token = (process.env['TWILIO_AUTH_TOKEN'] || '').trim();
  const fromSms = (process.env['TWILIO_FROM_NUMBER'] || '').trim();
  const fromWhatsapp = (process.env['TWILIO_WHATSAPP_FROM'] || '').trim();
  return { sid, token, fromSms, fromWhatsapp };
}

function getMsg91Config() {
  const authKey = (process.env['MSG91_AUTH_KEY'] || '').trim();
  const templateId = (process.env['MSG91_SMS_TEMPLATE_ID'] || '').trim();
  return { authKey, templateId };
}

export function getMobileMessagingStatus(): MobileMessagingStatus {
  const pref = (process.env['SMS_PROVIDER'] || '').trim().toLowerCase();
  const twilio = getTwilioConfig();
  const msg91 = getMsg91Config();

  const twilioSmsReady = Boolean(twilio.sid && twilio.token && twilio.fromSms);
  const twilioWhatsappReady = Boolean(twilio.sid && twilio.token && twilio.fromWhatsapp);
  const msg91SmsReady = Boolean(msg91.authKey && msg91.templateId);

  let smsProvider: 'twilio' | 'msg91' | null = null;
  if (pref === 'msg91' && msg91SmsReady) smsProvider = 'msg91';
  else if (pref === 'twilio' && twilioSmsReady) smsProvider = 'twilio';
  else if (twilioSmsReady) smsProvider = 'twilio';
  else if (msg91SmsReady) smsProvider = 'msg91';

  const whatsappProvider: 'twilio' | null = twilioWhatsappReady ? 'twilio' : null;

  let note = 'Connect Twilio or MSG91 keys in server Secrets to deliver real SMS/WhatsApp alerts.';
  if (smsProvider && whatsappProvider) {
    note = `Live SMS (${smsProvider.toUpperCase()}) and WhatsApp (Twilio) delivery are active.`;
  } else if (smsProvider) {
    note = `Live SMS (${smsProvider.toUpperCase()}) delivery is active. Add TWILIO_WHATSAPP_FROM to enable WhatsApp.`;
  } else if (whatsappProvider) {
    note = 'Live WhatsApp (Twilio) delivery is active. Add an SMS sender number or MSG91 key for SMS.';
  }

  return {
    smsConfigured: Boolean(smsProvider),
    whatsappConfigured: Boolean(whatsappProvider),
    smsProvider,
    whatsappProvider,
    note,
  };
}

export function normalizeE164(raw: string): string {
  const cleaned = raw.trim().replace(/[^\d+]/g, '');
  if (/^\d{10}$/.test(cleaned)) return `+91${cleaned}`;
  return cleaned.startsWith('+') ? cleaned : `+${cleaned}`;
}

async function sendViaTwilio(
  toNumber: string,
  body: string,
  channel: MobileChannel,
): Promise<MobileSendResult> {
  const { sid, token, fromSms, fromWhatsapp } = getTwilioConfig();
  const from = channel === 'whatsapp' ? fromWhatsapp : fromSms;
  if (!sid || !token || !from) {
    return {
      sent: false,
      provider: 'twilio',
      error: `Twilio ${channel.toUpperCase()} credentials are not configured on the server.`,
    };
  }

  const formattedTo = channel === 'whatsapp' ? `whatsapp:${toNumber}` : toNumber;
  const formattedFrom =
    channel === 'whatsapp' && !from.startsWith('whatsapp:') ? `whatsapp:${from}` : from;

  const params = new URLSearchParams({
    To: formattedTo,
    From: formattedFrom,
    Body: body,
  });

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10_000);
  try {
    const authHeader = Buffer.from(`${sid}:${token}`).toString('base64');
    const url = `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(sid)}/Messages.json`;
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        Authorization: `Basic ${authHeader}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: params.toString(),
      signal: controller.signal,
    });
    if (!res.ok) {
      const errData = (await res.json().catch(() => ({}))) as { message?: string };
      return {
        sent: false,
        provider: 'twilio',
        error: errData.message || `Twilio returned HTTP ${res.status}.`,
      };
    }
    return { sent: true, provider: 'twilio' };
  } catch (err) {
    return {
      sent: false,
      provider: 'twilio',
      error: err instanceof Error ? err.message : 'Twilio request failed.',
    };
  } finally {
    clearTimeout(timer);
  }
}

async function sendViaMsg91(toNumber: string, message: string): Promise<MobileSendResult> {
  const { authKey, templateId } = getMsg91Config();
  if (!authKey || !templateId) {
    return {
      sent: false,
      provider: 'msg91',
      error: 'MSG91_AUTH_KEY and MSG91_SMS_TEMPLATE_ID must be configured on the server.',
    };
  }
  const mobileDigits = toNumber.replace(/[^\d]/g, '');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10_000);
  try {
    const res = await fetch('https://control.msg91.com/api/v5/flow/', {
      method: 'POST',
      headers: {
        authkey: authKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        template_id: templateId,
        recipients: [{ mobiles: mobileDigits, message }],
      }),
      signal: controller.signal,
    });
    if (!res.ok) {
      return {
        sent: false,
        provider: 'msg91',
        error: `MSG91 returned HTTP ${res.status}.`,
      };
    }
    return { sent: true, provider: 'msg91' };
  } catch (err) {
    return {
      sent: false,
      provider: 'msg91',
      error: err instanceof Error ? err.message : 'MSG91 request failed.',
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function dispatchMobileNotification(
  rawPhone: string,
  channel: MobileChannel,
  message: string,
): Promise<MobileSendResult> {
  const toNumber = normalizeE164(rawPhone);
  if (!/^\+[1-9]\d{7,14}$/.test(toNumber)) {
    return { sent: false, provider: null, error: 'Saved mobile number is not in a valid format.' };
  }

  const status = getMobileMessagingStatus();
  if (channel === 'whatsapp') {
    if (!status.whatsappConfigured) {
      return {
        sent: false,
        provider: null,
        error:
          'WhatsApp delivery is not connected yet. Add TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, and TWILIO_WHATSAPP_FROM in server Secrets.',
      };
    }
    return sendViaTwilio(toNumber, message, 'whatsapp');
  }

  if (!status.smsConfigured || !status.smsProvider) {
    return {
      sent: false,
      provider: null,
      error:
        'SMS delivery is not connected yet. Add Twilio (TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_FROM_NUMBER) or MSG91 (MSG91_AUTH_KEY, MSG91_SMS_TEMPLATE_ID) in server Secrets.',
    };
  }

  return status.smsProvider === 'msg91'
    ? sendViaMsg91(toNumber, message)
    : sendViaTwilio(toNumber, message, 'sms');
}
